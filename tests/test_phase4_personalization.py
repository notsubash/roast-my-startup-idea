"""Phase 4: stage context, constraints, eligibility cadence, memory exclude."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from api.workspace_store import WorkspaceStore
from validation.eligibility import evaluate_review_eligibility, weekly_cadence_due
from validation.fixtures import SAMPLE_WORKSHEET
from validation.schemas import (
    CreateAssumptionRequest,
    CreateEvidenceRequest,
    CreateExperimentRequest,
    Experiment,
    FounderConstraints,
    UpdateExperimentRequest,
)
from validation.stage_context import (
    build_stage_snapshot,
    constraints_prompt_block,
    stable_cross_idea_id,
    state_change_lines,
)


class Phase4PersonalizationTest(unittest.TestCase):
    def setUp(self):
        self._tmpdir = tempfile.TemporaryDirectory()
        self.store = WorkspaceStore(db_path=Path(self._tmpdir.name) / "workspaces.db")
        self.workspace, _, _ = self.store.create_workspace(SAMPLE_WORKSHEET)

    def tearDown(self):
        self.store.close()
        self._tmpdir.cleanup()

    def test_constraints_roundtrip_and_exclude(self):
        saved = self.store.set_founder_constraints(
            self.workspace.id,
            FounderConstraints(
                hours_per_week=4,
                budget_dollars=100,
                access="customers",
                risk_tolerance="low",
                weekly_cadence=True,
                excluded_memory_ids=["ev1"],
            ),
        )
        loaded = self.store.get_founder_constraints(self.workspace.id)
        self.assertEqual(loaded.hours_per_week, 4)
        self.assertEqual(loaded.excluded_memory_ids, ["ev1"])
        self.assertTrue(loaded.weekly_cadence)
        self.assertIn("4 h/week", constraints_prompt_block(saved))

    def test_stage_snapshot_uses_active_experiment_and_rejects(self):
        assumption = self.store.create_assumption(
            self.workspace.id,
            CreateAssumptionRequest(statement="Buyers will pay before a polished UI ships."),
        )
        experiment = self.store.create_experiment(
            self.workspace.id,
            CreateExperimentRequest(
                title="Five ICP pricing calls",
                hypothesis="At least 3 of 5 name a price they would pay this quarter.",
                assumption_id=assumption.id,
                pass_fail_threshold="3 of 5 name a price",
                status="active",
            ),
        )
        self.store.record_assist_event(
            self.workspace.id,
            assist_type="validation_coach",
            outcome="rejected",
            object_type="experiment",
            object_id="x",
        )
        evidence = self.store.create_evidence(
            self.workspace.id,
            CreateEvidenceRequest(
                type="founder_note",
                content="Two calls booked with ICP buyers for next week.",
                strength="weak",
            ),
        )
        constraints = FounderConstraints(excluded_memory_ids=[evidence.id])
        stage = build_stage_snapshot(
            assumptions=self.store.list_assumptions(self.workspace.id),
            evidence=self.store.list_evidence(self.workspace.id),
            experiments=self.store.list_experiments(self.workspace.id),
            belief_updates=[],
            assist_events=self.store.list_assist_events(self.workspace.id),
            focus_stage="willingness_to_pay",
            constraints=constraints,
        )
        self.assertEqual(stage.active_experiment_title, experiment.title)
        self.assertTrue(any("rejected" in r for r in stage.recent_rejected))
        self.assertTrue(any(c.id == experiment.id for c in stage.memory.citations))
        self.assertFalse(any(c.id == evidence.id for c in stage.memory.citations))
        self.assertIn("Founder constraints", stage.prompt_block)

    def test_weekly_cadence_eligibility(self):
        self.assertTrue(weekly_cadence_due(enabled=True, last_weekly_review_at=None))
        self.assertFalse(weekly_cadence_due(enabled=False, last_weekly_review_at=None))
        recent = datetime.now(UTC) - timedelta(days=2)
        self.assertFalse(weekly_cadence_due(enabled=True, last_weekly_review_at=recent))
        old = datetime.now(UTC) - timedelta(days=8)
        self.assertTrue(weekly_cadence_due(enabled=True, last_weekly_review_at=old))

        eligibility = evaluate_review_eligibility(
            evidence=[],
            experiments=[],
            current_version=self.store.get_current_version(self.workspace.id),
            baseline_version_id=None,
            weekly_cadence=True,
            last_weekly_review_at=None,
        )
        self.assertTrue(eligibility.weekly_due)
        self.assertTrue(eligibility.eligible)
        self.assertEqual(eligibility.suggested_assist, "weekly_review")
        self.assertTrue(eligibility.fingerprint.startswith("weekly:"))

        self.store.touch_weekly_review(self.workspace.id)
        after = evaluate_review_eligibility(
            evidence=[],
            experiments=[],
            current_version=self.store.get_current_version(self.workspace.id),
            baseline_version_id=None,
            weekly_cadence=True,
            last_weekly_review_at=self.store.get_last_weekly_review_at(self.workspace.id),
        )
        self.assertFalse(after.weekly_due)
        self.assertNotEqual(eligibility.fingerprint, after.fingerprint)

    def test_fingerprint_changes_when_new_evidence_arrives(self):
        first = self.store.create_evidence(
            self.workspace.id,
            CreateEvidenceRequest(
                type="founder_note",
                content="First signal from two ICP calls this week.",
                strength="weak",
            ),
        )
        version = self.store.get_current_version(self.workspace.id)
        before = evaluate_review_eligibility(
            evidence=self.store.list_evidence(self.workspace.id),
            experiments=[],
            current_version=version,
            baseline_version_id=version.id if version else None,
        )
        self.assertIn(first.id, before.fingerprint)

        second = self.store.create_evidence(
            self.workspace.id,
            CreateEvidenceRequest(
                type="founder_note",
                content="Second signal: buyer named a budget range out loud.",
                strength="moderate",
            ),
        )
        after = evaluate_review_eligibility(
            evidence=self.store.list_evidence(self.workspace.id),
            experiments=[],
            current_version=version,
            baseline_version_id=version.id if version else None,
        )
        # Fingerprint keeps lexicographically-last evidence id + count (ev:{id}:{n}).
        self.assertRegex(after.fingerprint, r"^ev:[0-9a-f-]+:2$")
        self.assertIn(max(first.id, second.id), after.fingerprint)
        self.assertNotEqual(before.fingerprint, after.fingerprint)

    def test_evidence_defaults_occurred_at(self):
        evidence = self.store.create_evidence(
            self.workspace.id,
            CreateEvidenceRequest(
                type="founder_note",
                content="Logged without an explicit occurred_at from the client.",
                strength="weak",
            ),
        )
        self.assertIsNotNone(evidence.occurred_at)
        loaded = self.store.get_evidence(self.workspace.id, evidence.id)
        assert loaded is not None
        self.assertIsNotNone(loaded.occurred_at)

    def test_completed_experiment_stamps_completed_at(self):
        assumption = self.store.create_assumption(
            self.workspace.id,
            CreateAssumptionRequest(statement="Buyers will pay before a polished UI ships."),
        )
        experiment = self.store.create_experiment(
            self.workspace.id,
            CreateExperimentRequest(
                title="Five pricing calls",
                hypothesis="At least 3 of 5 name a price they would pay this quarter.",
                assumption_id=assumption.id,
                status="active",
            ),
        )
        self.assertIsNone(experiment.completed_at)
        updated = self.store.update_experiment(
            self.workspace.id,
            experiment.id,
            UpdateExperimentRequest(
                status="completed", decision="continue", result="3 named prices"
            ),
        )
        assert updated is not None
        self.assertEqual(updated.status, "completed")
        self.assertIsNotNone(updated.completed_at)

        eligibility = evaluate_review_eligibility(
            evidence=[],
            experiments=self.store.list_experiments(self.workspace.id),
            current_version=self.store.get_current_version(self.workspace.id),
            baseline_version_id=self.store.get_current_version(self.workspace.id).id,
        )
        self.assertTrue(eligibility.completed_experiment)
        self.assertIn(updated.id, eligibility.fingerprint)

    def test_state_change_lines_ignore_stale_open_experiments(self):
        old = Experiment(
            id="old",
            workspace_id=self.workspace.id,
            title="Ancient outreach",
            hypothesis="Buyers will reply within a week of cold email.",
            status="planned",
            created_at=datetime.now(UTC) - timedelta(days=30),
        )
        recent = Experiment(
            id="new",
            workspace_id=self.workspace.id,
            title="Fresh LOI calls",
            hypothesis="Three buyers sign LOIs naming price this month.",
            status="active",
            created_at=datetime.now(UTC) - timedelta(days=1),
        )
        lines = state_change_lines(evidence=[], experiments=[old, recent], belief_updates=[])
        self.assertTrue(any("Fresh LOI" in line for line in lines))
        self.assertFalse(any("Ancient" in line for line in lines))

    def test_cross_idea_id_is_stable(self):
        line = "VC: ICP still vague; Customer: workaround never named"
        self.assertEqual(stable_cross_idea_id(line), stable_cross_idea_id(line))
        self.assertTrue(stable_cross_idea_id(line).startswith("cross:"))
        self.assertNotEqual(stable_cross_idea_id(line), stable_cross_idea_id(line + "!"))


if __name__ == "__main__":
    unittest.main()
