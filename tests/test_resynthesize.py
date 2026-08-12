from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from debate.resynthesize import build_moderator_state_for_resynthesis
import tests  # noqa: F401


class ResynthesizeHelpersTest(unittest.TestCase):
    def test_build_state_drops_moderator_and_prefers_revised_verdicts(self):
        state = build_moderator_state_for_resynthesis(
            startup_idea="AI journal for founders",
            roast_panel={
                "verdicts": [
                    {"judge": "vc", "verdict": "FAIL", "score": 3, "key_concern": "moat"},
                ]
            },
            debate_result={
                "initial_verdicts": [
                    {"judge": "vc", "verdict": "FAIL", "score": 3, "key_concern": "moat"},
                ],
                "revised_verdicts": [
                    {
                        "judge": "vc",
                        "verdict": "CONDITIONAL",
                        "score": 5,
                        "key_concern": "moat",
                    },
                ],
                "debate_messages": [
                    {"speaker": "vc", "round": 1, "content": "Still thin."},
                    {
                        "speaker": "moderator",
                        "round": 1,
                        "content": "**1. Overall recommendation:** ITERATE",
                    },
                ],
            },
        )
        self.assertEqual(len(state["debate_messages"]), 1)
        self.assertEqual(state["debate_messages"][0]["speaker"], "vc")
        self.assertEqual(state["verdicts"][0]["score"], 5)
        self.assertEqual(state["initial_verdicts"][0]["score"], 3)
        self.assertEqual(state["round"], 1)


if __name__ == "__main__":
    unittest.main()
