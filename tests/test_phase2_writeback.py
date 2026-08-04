"""Phase 2 writeback: provenance, typed proposals, assist events."""

from __future__ import annotations

from pathlib import Path
import sys
import tempfile
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from api.workspace_store import WorkspaceStore
from validation.fixtures import SAMPLE_WORKSHEET
from validation.provenance import (
    build_assist_provenance,
    finalize_writeback_provenance,
    prompt_bundle_id,
    proposals_from_action_strings,
)
from validation.schemas import (
    AiProvenance,
    CreateAssumptionRequest,
    CreateEvidenceRequest,
    CreateExperimentRequest,
    CreateInterviewRequest,
    InterviewQuestion,
)

SAMPLE = SAMPLE_WORKSHEET


class Phase2WritebackTest(unittest.TestCase):
    def setUp(self):
        self._tmpdir = tempfile.TemporaryDirectory()
        self.store = WorkspaceStore(db_path=Path(self._tmpdir.name) / "workspaces.db")
        self.workspace, _, _ = self.store.create_workspace(SAMPLE)

    def tearDown(self):
        self.store.close()
        self._tmpdir.cleanup()

    def test_finalize_fills_provider_model(self):
        draft = AiProvenance(assist_type="handoff", source_run_id="run-1")
        finalized = finalize_writeback_provenance(draft)
        assert finalized is not None
        self.assertEqual(finalized.provider, "deepseek")
        self.assertTrue(finalized.model)
        self.assertEqual(finalized.prompt_version, prompt_bundle_id())
        self.assertIsNotNone(finalized.founder_confirmed_at)
        self.assertEqual(finalized.source_run_id, "run-1")

    def test_assumption_stores_enriched_provenance(self):
        created = self.store.create_assumption(
            self.workspace.id,
            CreateAssumptionRequest(
                statement="Customers will pay before a polished UI ships.",
                ai_provenance=AiProvenance(assist_type="extract_assumptions"),
            ),
        )
        self.assertIsNotNone(created.ai_provenance)
        assert created.ai_provenance is not None
        self.assertEqual(created.ai_provenance.assist_type, "extract_assumptions")
        self.assertEqual(created.ai_provenance.provider, "deepseek")
        self.assertTrue(created.ai_provenance.model)
        self.assertIsNotNone(created.ai_provenance.founder_confirmed_at)

        reloaded = self.store.get_assumption(self.workspace.id, created.id)
        assert reloaded is not None
        assert reloaded.ai_provenance is not None
        self.assertEqual(reloaded.ai_provenance.provider, "deepseek")

    def test_experiment_and_evidence_provenance_roundtrip(self):
        provenance = build_assist_provenance("validation_coach", confirmed=True)
        experiment = self.store.create_experiment(
            self.workspace.id,
            CreateExperimentRequest(
                title="Interview 5 buyers this week",
                hypothesis="Buyers will describe a paid workaround they already use.",
                pass_fail_threshold="3 of 5 name a paid workaround",
                ai_provenance=provenance,
            ),
        )
        assert experiment.ai_provenance is not None
        self.assertEqual(experiment.ai_provenance.assist_type, "validation_coach")
        self.assertTrue(experiment.ai_provenance.model)

        evidence = self.store.create_evidence(
            self.workspace.id,
            CreateEvidenceRequest(
                type="competitor_research",
                content="Competitor X positions as automated idea scoring.",
                source="Competitor X — https://example.com/x",
                ai_provenance=AiProvenance(assist_type="competitor_scan"),
            ),
        )
        self.assertEqual(evidence.source, "Competitor X — https://example.com/x")
        assert evidence.ai_provenance is not None
        self.assertEqual(evidence.ai_provenance.assist_type, "competitor_scan")
        self.assertEqual(evidence.ai_provenance.provider, "deepseek")

    def test_interview_planned_questions_roundtrip(self):
        questions = [
            InterviewQuestion(question="What did you try last time?", rationale="Past behavior"),
        ]
        note = self.store.create_interview(
            self.workspace.id,
            CreateInterviewRequest(
                person_label="Question plan",
                notes="Saved question set for upcoming interviews.",
                planned_questions=questions,
                ai_provenance=build_assist_provenance(
                    "suggest_interview_questions", confirmed=True
                ),
            ),
        )
        self.assertEqual(len(note.planned_questions), 1)
        reloaded = self.store.get_interview(self.workspace.id, note.id)
        assert reloaded is not None
        self.assertEqual(reloaded.planned_questions[0].question, questions[0].question)

    def test_proposals_from_action_strings(self):
        proposals = proposals_from_action_strings(["Run five buyer interviews this week", "short"])
        self.assertEqual(len(proposals), 2)
        self.assertEqual(proposals[0].kind, "experiment")
        self.assertIsNotNone(proposals[0].experiment)
        assert proposals[0].experiment is not None
        self.assertIsNotNone(proposals[0].experiment.pass_fail_threshold)

    def test_assist_event_recorded(self):
        event_id = self.store.record_assist_event(
            self.workspace.id,
            assist_type="validation_coach",
            outcome="accepted",
            object_type="experiment",
            object_id="exp-1",
        )
        self.assertTrue(event_id)


if __name__ == "__main__":
    unittest.main()
