import json
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from debate.nodes import (
    _coerce_structured_synthesis,
    _invoke_structured_synthesis,
    _parse_json_object,
    make_moderator_node,
)
from judges.synthesis import OverallRecommendation, Synthesis
import tests  # noqa: F401


class FakeResponse:
    def __init__(self, content: str):
        self.content = content
        self.response_metadata = {}


class StructuredFailModel:
    def __init__(self):
        self.prose_prompts: list[str] = []
        self.structured_attempts = 0
        self.methods: list[str | None] = []

    def with_structured_output(self, _schema, **kwargs):
        parent = self
        parent.methods.append(kwargs.get("method"))

        class Structured:
            def invoke(self, _messages, **_kwargs):
                parent.structured_attempts += 1
                raise ValueError("structured output unavailable")

        return Structured()

    def invoke(self, messages, **_kwargs):
        self.prose_prompts.append(messages[0]["content"])
        return FakeResponse(
            "**1. Overall recommendation:** NO-GO\n"
            "**2. Confidence:** LOW\n"
            "**3. Consensus points**\n"
            "- Buyers are unconvinced.\n"
            "\n"
            "**4. Main disagreements**\n"
            "- Proof bar vs urgency.\n"
            "\n"
            "**5. Highest-priority proof step and recommended experiment for the founder**\n"
            "- Run five ICP interviews this week."
        )


_VALID_SYNTHESIS_JSON = {
    "overall_recommendation": "ITERATE",
    "confidence": "MEDIUM",
    "top_strengths": ["Clear wedge."],
    "top_risks": ["Unproven buyer urgency."],
    "top_problems": [
        "Buyer urgency is unproven.",
        "Distribution path is vague.",
        "Moat is thin.",
    ],
    "highest_priority": "Prove buyers will pay for the workflow.",
    "biggest_disagreement": "VC wants a narrower wedge than the PM.",
    "recommended_experiment": {
        "title": "5 buyer LOI calls",
        "audience": "Solo technical founders validating ideas",
        "hypothesis": "At least 3 of 5 buyers sign a lightweight LOI.",
        "questions": [
            "Do they name validation as a top pain unprompted?",
            "Would they sign an LOI this month?",
            "What tool do they use today?",
        ],
        "effort_minutes": 120,
    },
    "confidence_dimensions": [
        {
            "dimension": "demand",
            "value": 45,
            "driver": "No live buyer conversations yet.",
            "next_action": "Run five ICP interviews this week.",
        },
        {
            "dimension": "pricing",
            "value": 40,
            "driver": "Willingness to pay is untested.",
            "next_action": "Ask for LOI or deposit on calls.",
        },
        {
            "dimension": "competition",
            "value": 50,
            "driver": "Incumbents could copy the workflow.",
            "next_action": "Map incumbent gaps in discovery calls.",
        },
        {
            "dimension": "moat",
            "value": 35,
            "driver": "No proprietary data advantage yet.",
            "next_action": "Document a data or distribution wedge.",
        },
    ],
}


class SalvageThenSucceedModel:
    """function_calling returns include_raw with JSON in content; no tool parse."""

    def __init__(self):
        self.methods: list[str | None] = []

    def with_structured_output(self, _schema, **kwargs):
        parent = self
        method = kwargs.get("method")
        parent.methods.append(method)
        raw_json = json.dumps(_VALID_SYNTHESIS_JSON)

        class Structured:
            def invoke(self, _messages, **_kwargs):
                if method == "json_mode":
                    raise AssertionError("json_mode should not run after salvage")
                return {
                    "raw": FakeResponse(raw_json),
                    "parsed": None,
                    "parsing_error": ValueError("no tool call"),
                }

        return Structured()


class JsonModeFallbackModel:
    def __init__(self):
        self.methods: list[str | None] = []
        self.prompts: list[str] = []

    def with_structured_output(self, _schema, **kwargs):
        parent = self
        method = kwargs.get("method")
        parent.methods.append(method)

        class Structured:
            def invoke(self, messages, **_kwargs):
                parent.prompts.append(messages[0]["content"])
                if method != "json_mode":
                    return {"raw": FakeResponse(""), "parsed": None, "parsing_error": None}
                return {
                    "raw": FakeResponse("ok"),
                    "parsed": Synthesis.model_validate(_VALID_SYNTHESIS_JSON),
                    "parsing_error": None,
                }

        return Structured()


def _moderator_state(*, revised_score: int | None = None) -> dict:
    initial = [
        {
            "judge": "vc",
            "verdict": "FAIL",
            "score": 3,
            "key_concern": "No defensibility.",
        }
    ]
    panel = [
        {
            "judge": "vc",
            "verdict": "FAIL" if (revised_score or 3) <= 3 else "CONDITIONAL",
            "score": revised_score if revised_score is not None else 3,
            "key_concern": "No defensibility.",
        }
    ]
    return {
        "startup_idea": "AI tool that summarizes privacy policies.",
        "verdicts": panel,
        "initial_verdicts": initial,
        "debate_messages": [
            {"speaker": "vc", "round": 1, "content": "Still no moat."},
        ],
        "round": 1,
    }


class ModeratorNodeTest(unittest.TestCase):
    def test_moderator_falls_back_to_legacy_prose_prompt(self):
        model = StructuredFailModel()
        result = make_moderator_node(model)(_moderator_state())

        self.assertIsNone(result["structured_synthesis"])
        self.assertIn("**1. Overall recommendation:** NO-GO", result["final_synthesis"])
        self.assertEqual(model.structured_attempts, 2)
        self.assertEqual(model.methods, ["function_calling", "json_mode"])
        self.assertEqual(len(model.prose_prompts), 1)
        self.assertIn("Produce a final synthesis of the debate", model.prose_prompts[0])
        self.assertIn("GO, ITERATE, or NO-GO", model.prose_prompts[0])
        self.assertNotIn("PASS, FAIL, or CONDITIONAL", model.prose_prompts[0])
        self.assertNotIn("overall_recommendation:", model.prose_prompts[0])
        self.assertIn("Judge verdicts (summary):", model.prose_prompts[0])
        self.assertNotIn("Original judge verdicts", model.prose_prompts[0])

    def test_moderator_prompt_shows_pre_and_post_revote_when_scores_moved(self):
        model = StructuredFailModel()
        make_moderator_node(model)(_moderator_state(revised_score=5))

        prompt = model.prose_prompts[0]
        self.assertIn("Pre-debate judge verdicts:", prompt)
        self.assertIn("Post-debate / re-vote judge verdicts", prompt)
        self.assertIn("VC (FAIL, 3/10)", prompt)
        self.assertIn("VC (CONDITIONAL, 5/10)", prompt)

    def test_moderator_prompt_template_is_evidence_aware(self):
        from config import PROMPTS_DIR

        text = (PROMPTS_DIR / "moderator_node_prompt.jinja2").read_text(encoding="utf-8")
        self.assertIn("missing proof alone is not a blocker", text.lower())
        self.assertIn(
            "never choose no-go merely because two or more judges are fail",
            text.lower(),
        )
        self.assertIn("absence of proof alone", text.lower())
        self.assertIn("contradictory evidence", text.lower())
        self.assertIn("not a startup grade", text.lower())

    def test_salvages_json_from_raw_content_when_tool_call_missing(self):
        model = SalvageThenSucceedModel()
        synthesis, _raw = _invoke_structured_synthesis(model, "synthesize")
        self.assertIsNotNone(synthesis)
        assert synthesis is not None
        self.assertEqual(synthesis.overall_recommendation, OverallRecommendation.ITERATE)
        self.assertEqual(model.methods, ["function_calling"])

    def test_falls_through_to_json_mode_when_function_calling_empty(self):
        model = JsonModeFallbackModel()
        synthesis, _raw = _invoke_structured_synthesis(model, "synthesize")
        self.assertIsNotNone(synthesis)
        assert synthesis is not None
        self.assertEqual(synthesis.overall_recommendation, OverallRecommendation.ITERATE)
        self.assertEqual(model.methods, ["function_calling", "json_mode"])
        self.assertIn("json", model.prompts[-1].lower())

    def test_coerce_and_parse_helpers(self):
        fenced = "```json\n" + json.dumps(_VALID_SYNTHESIS_JSON) + "\n```"
        self.assertEqual(_parse_json_object(fenced)["overall_recommendation"], "ITERATE")

        synthesis, raw = _coerce_structured_synthesis(
            {
                "raw": FakeResponse(json.dumps(_VALID_SYNTHESIS_JSON)),
                "parsed": None,
                "parsing_error": ValueError("no tool call"),
            }
        )
        self.assertIsInstance(synthesis, Synthesis)
        self.assertIsInstance(raw, FakeResponse)


if __name__ == "__main__":
    unittest.main()
