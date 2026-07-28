"""Unit checks for post-roast handoff item construction and effective-panel selection."""

from pathlib import Path
import sys
from types import SimpleNamespace
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from api.run_manager import _effective_panel_for_run
from judges.schemas import RoastPanel, Verdict
from validation.ingest import build_run_handoff


def _verdict(judge: str, **extra) -> Verdict:
    return Verdict(
        judge=judge,
        verdict="FAIL",
        roast="The go-to-market path is unclear and the wedge is too weak to win attention.",
        score=3,
        key_concern="Weak distribution.",
        **extra,
    )


def _panel(*asks: tuple[str, str]) -> RoastPanel:
    by_judge = {judge: ask for judge, ask in asks}
    return RoastPanel(
        verdicts=[
            _verdict(j, evidence_to_change_verdict=by_judge[j]) if j in by_judge else _verdict(j)
            for j in ("vc", "engineer", "pm", "customer", "competitor")
        ]
    )


class _FakeStore:
    """Minimal stand-in for RunStore.get_latest_event."""

    def __init__(self, events: dict[str, dict | None]) -> None:
        self._events = events

    def get_latest_event(self, run_id: str, event_type: str):
        payload = self._events.get(event_type)
        if payload is None:
            return None
        return SimpleNamespace(payload=payload)


class HandoffIngestTest(unittest.TestCase):
    def test_build_run_handoff_from_verdicts_and_synthesis(self):
        panel = RoastPanel(
            verdicts=[
                _verdict(
                    "vc",
                    recommended_fix="Interview five buyers before the next sprint.",
                    evidence_to_change_verdict="Two signed LOIs from the target ICP.",
                ),
                _verdict("engineer"),
                _verdict("pm"),
                _verdict("customer"),
                _verdict("competitor"),
            ]
        )
        debate_result = {
            "structured_synthesis": {
                "overall_recommendation": "ITERATE",
                "confidence": "MEDIUM",
                "top_problems": [
                    "Buyer urgency is still unproven in live conversations.",
                    "Buyer urgency is still unproven in live conversations.",
                ],
                "biggest_disagreement": "VC wants a narrower wedge than the PM.",
                "recommended_experiment": {
                    "title": "Run five buyer interviews this week.",
                    "audience": "Solo technical founders",
                    "hypothesis": "Buyers rank validation as a top weekly pain.",
                    "questions": [
                        "Do they rank validation in their top three pains?",
                        "What tools do they use today?",
                        "Would they pilot a workflow that saves an hour?",
                    ],
                    "effort_minutes": 120,
                },
            }
        }

        items = build_run_handoff(roast_panel=panel, debate_result=debate_result)
        self.assertGreaterEqual(len(items), 3)
        kinds = {item.kind for item in items}
        self.assertIn("assumption", kinds)
        self.assertIn("evidence_target", kinds)
        self.assertIn("experiment", kinds)
        # Duplicate top_problems collapse via kind+title dedupe.
        assumptions = [i for i in items if i.kind == "assumption"]
        self.assertEqual(len(assumptions), 1)

    def test_effective_panel_prefers_revised_verdicts_for_handoff(self):
        initial = _panel(("vc", "Initial ask that should not appear after revote."))
        revised = _panel(("vc", "Two signed LOIs from the target ICP."))
        store = _FakeStore(
            {
                "run_completed": {
                    "roast_panel": initial.model_dump(mode="json"),
                    "debate_result": {
                        "revised_verdicts": [v.model_dump(mode="json") for v in revised.verdicts]
                    },
                }
            }
        )
        panel_raw = _effective_panel_for_run(store, "run-1")
        self.assertIsNotNone(panel_raw)
        panel = RoastPanel.model_validate(panel_raw)
        titles = [
            i.title
            for i in build_run_handoff(roast_panel=panel, debate_result=None)
            if i.kind == "evidence_target"
        ]
        self.assertEqual(titles, ["Two signed LOIs from the target ICP."])

    def test_effective_panel_prefers_appeal_revised_panel(self):
        initial = _panel(("vc", "Pre-appeal ask."))
        after_appeal = _panel(("vc", "Post-appeal LOI proof bar."))
        store = _FakeStore(
            {
                "run_completed": {
                    "roast_panel": initial.model_dump(mode="json"),
                    "debate_result": {},
                },
                "appeal_completed": {
                    "revised_panel": after_appeal.model_dump(mode="json"),
                },
            }
        )
        panel_raw = _effective_panel_for_run(store, "run-1")
        panel = RoastPanel.model_validate(panel_raw)
        titles = [
            i.title
            for i in build_run_handoff(roast_panel=panel, debate_result=None)
            if i.kind == "evidence_target"
        ]
        self.assertEqual(titles, ["Post-appeal LOI proof bar."])

    def test_build_run_handoff_empty_without_actionable_fields(self):
        panel = RoastPanel(
            verdicts=[
                _verdict("vc"),
                _verdict("engineer"),
                _verdict("pm"),
                _verdict("customer"),
                _verdict("competitor"),
            ]
        )
        self.assertEqual(build_run_handoff(roast_panel=panel, debate_result=None), [])


if __name__ == "__main__":
    unittest.main()
