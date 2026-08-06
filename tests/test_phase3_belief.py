"""Phase 3: belief updates, eligibility, criterion matching, support direction."""

from __future__ import annotations

from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from api.workspace_store import WorkspaceStore
from appeal.coaching import appeal_evidence_outcome, criterion_artifact_match
from judges.schemas import Verdict, VerdictLabel, judgeLabel
from validation.belief import (
    belief_drafts_from_links,
    belief_kind_from_direction,
    require_cited_state,
)
from validation.eligibility import evaluate_review_eligibility, meaningful_new_evidence
from validation.fixtures import SAMPLE_WORKSHEET
from validation.schemas import (
    AssumptionLinkProposal,
    CreateAssumptionRequest,
    CreateBeliefUpdateRequest,
    CreateEvidenceRequest,
    CreateExperimentRequest,
    CreateInterviewRequest,
)

SAMPLE = SAMPLE_WORKSHEET


def _verdict(**kwargs) -> Verdict:
    defaults = dict(
        judge=judgeLabel.VC,
        verdict=VerdictLabel.CONDITIONAL,
        score=4,
        key_concern="No LOIs from target buyers yet.",
        recommended_fix="Collect five signed letters of intent.",
        evidence_to_change_verdict="Five LOIs from ICP buyers with price named.",
        roast="Demand is still a story, not a signed commitment from buyers.",
    )
    defaults.update(kwargs)
    return Verdict(**defaults)


class Phase3BeliefTest(unittest.TestCase):
    def setUp(self):
        self._tmpdir = tempfile.TemporaryDirectory()
        self.store = WorkspaceStore(db_path=Path(self._tmpdir.name) / "workspaces.db")
        self.workspace, _, _ = self.store.create_workspace(SAMPLE)

    def tearDown(self):
        self.store.close()
        self._tmpdir.cleanup()

    def test_belief_requires_citation(self):
        with self.assertRaises(ValueError):
            require_cited_state(
                CreateBeliefUpdateRequest(
                    assumption_id="a1",
                    kind="strengthened",
                    rationale="Looks better somehow.",
                )
            )

    def test_direction_to_kind(self):
        self.assertEqual(belief_kind_from_direction("supports"), "strengthened")
        self.assertEqual(belief_kind_from_direction("contradicts"), "weakened")
        self.assertEqual(belief_kind_from_direction("mixed"), "reframed")
        self.assertIsNone(belief_kind_from_direction("unclear"))

    def test_evidence_links_persist_and_emit_belief(self):
        assumption = self.store.create_assumption(
            self.workspace.id,
            CreateAssumptionRequest(
                statement="Buyers will pay before a polished UI ships.",
            ),
        )
        interview = self.store.create_interview(
            self.workspace.id,
            CreateInterviewRequest(
                person_label="Buyer A",
                notes="Would pay for a spreadsheet MVP.",
            ),
        )
        evidence = self.store.create_evidence(
            self.workspace.id,
            CreateEvidenceRequest(
                type="interview_quote",
                content="Two buyers said they would pay for a spreadsheet MVP.",
                interview_id=interview.id,
                assumption_links=[
                    AssumptionLinkProposal(
                        assumption_id=assumption.id,
                        direction="supports",
                        rationale="Direct willingness-to-pay quotes from ICP buyers.",
                    )
                ],
            ),
        )
        self.assertEqual(len(evidence.assumption_links), 1)
        self.assertEqual(evidence.assumption_links[0].direction, "supports")
        self.assertIn(assumption.id, evidence.assumption_ids)

        reloaded = self.store.get_evidence(self.workspace.id, evidence.id)
        assert reloaded is not None
        self.assertEqual(reloaded.assumption_links[0].direction, "supports")

        beliefs = self.store.list_belief_updates(self.workspace.id)
        self.assertEqual(len(beliefs), 1)
        self.assertEqual(beliefs[0].kind, "strengthened")
        self.assertEqual(beliefs[0].evidence_ids, [evidence.id])
        self.assertEqual(beliefs[0].assumption_id, assumption.id)

    def test_uncited_belief_create_rejected(self):
        assumption = self.store.create_assumption(
            self.workspace.id,
            CreateAssumptionRequest(statement="Channel CAC stays under fifty dollars."),
        )
        with self.assertRaises(ValueError):
            self.store.create_belief_update(
                self.workspace.id,
                CreateBeliefUpdateRequest(
                    assumption_id=assumption.id,
                    kind="unchanged",
                    rationale="Nothing material changed this week.",
                ),
            )

    def test_belief_drafts_from_links(self):
        drafts = belief_drafts_from_links(
            [
                AssumptionLinkProposal(assumption_id="a1", direction="supports"),
                AssumptionLinkProposal(assumption_id="a2", direction="unclear"),
            ],
            evidence_id="ev-1",
        )
        self.assertEqual(len(drafts), 1)
        self.assertEqual(drafts[0].kind, "strengthened")
        self.assertEqual(drafts[0].evidence_ids, ["ev-1"])

    def test_eligibility_flags(self):
        from datetime import UTC, datetime, timedelta

        assumption = self.store.create_assumption(
            self.workspace.id,
            CreateAssumptionRequest(statement="Customers already pay for a workaround."),
        )
        self.store.create_evidence(
            self.workspace.id,
            CreateEvidenceRequest(
                type="founder_note",
                content="Logged a competitor pricing page screenshot today.",
                occurred_at=datetime.now(UTC),
            ),
        )
        self.store.create_experiment(
            self.workspace.id,
            CreateExperimentRequest(
                title="Five buyer interviews",
                hypothesis="Buyers name a paid workaround they already use each week.",
                assumption_id=assumption.id,
                pass_fail_threshold="3 of 5 name a paid workaround",
                status="completed",
                due_date=(datetime.now(UTC) - timedelta(days=1)).date().isoformat(),
            ),
        )
        version = self.store.get_current_version(self.workspace.id)
        eligibility = evaluate_review_eligibility(
            evidence=self.store.list_evidence(self.workspace.id),
            experiments=self.store.list_experiments(self.workspace.id),
            current_version=version,
            baseline_version_id="not-current",
        )
        self.assertTrue(eligibility.meaningful_new_evidence)
        self.assertTrue(eligibility.completed_experiment)
        self.assertTrue(eligibility.worksheet_version_changed)
        self.assertTrue(eligibility.eligible)

    def test_meaningful_evidence_undated_does_not_count(self):
        from datetime import UTC, datetime, timedelta

        from validation.schemas import Evidence

        items = [
            Evidence(
                id="e1",
                workspace_id="w",
                type="founder_note",
                content="Note without timestamp.",
            )
        ]
        self.assertFalse(
            meaningful_new_evidence(items, since=datetime.now(UTC) - timedelta(days=1))
        )

    def test_criterion_artifact_match(self):
        ask = "Five LOIs from ICP buyers with price named."
        self.assertEqual(
            criterion_artifact_match(ask, ["https://drive.example/lois.pdf"], None),
            "unmatched",
        )
        self.assertEqual(
            criterion_artifact_match(
                ask,
                ["Signed LOIs from five ICP buyers naming $99/mo"],
                None,
            ),
            "matched",
        )
        self.assertEqual(
            criterion_artifact_match(ask, [], None),
            "no_artifacts",
        )

    def test_update_evidence_emits_belief_for_new_links(self):
        assumption = self.store.create_assumption(
            self.workspace.id,
            CreateAssumptionRequest(statement="Buyers will pay before polished UI ships."),
        )
        evidence = self.store.create_evidence(
            self.workspace.id,
            CreateEvidenceRequest(
                type="founder_note",
                content="Initial note with no directed link yet.",
            ),
        )
        self.assertEqual(len(self.store.list_belief_updates(self.workspace.id)), 0)
        from validation.schemas import UpdateEvidenceRequest

        self.store.update_evidence(
            self.workspace.id,
            evidence.id,
            UpdateEvidenceRequest(
                assumption_links=[
                    AssumptionLinkProposal(
                        assumption_id=assumption.id,
                        direction="contradicts",
                        rationale="Buyer said they will wait for a full product.",
                    )
                ]
            ),
        )
        beliefs = self.store.list_belief_updates(self.workspace.id)
        self.assertEqual(len(beliefs), 1)
        self.assertEqual(beliefs[0].kind, "weakened")

    def test_appeal_outcome_prefers_criterion_match(self):
        original = _verdict()
        raised = original.model_copy(update={"score": 7})
        self.assertEqual(
            appeal_evidence_outcome(
                original,
                raised,
                experiment_context={
                    "artifact_links": ["Five LOIs from ICP buyers with price named on each letter"],
                    "changed_assumption": "Buyers will sign before UI polish",
                },
            ),
            "Ask matched",
        )
        # Without artifacts, score movement stays a neutral judge label.
        self.assertEqual(appeal_evidence_outcome(original, raised), "Judge changed")


if __name__ == "__main__":
    unittest.main()
