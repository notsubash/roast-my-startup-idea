from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from judges.service import build_judge_user_prompt, judge_system_prompt
import tests  # noqa: F401


class JudgePromptContextTest(unittest.TestCase):
    def test_build_judge_user_prompt_includes_memory_and_research_context(self):
        prompt = build_judge_user_prompt(
            startup_idea="AI compliance copilot for hospitals",
            memory_context="- Prior pitch avg 4.2/10",
            research_context=(
                "Web research:\n"
                "- Source: https://example.com/compliance-market\n"
                "  Finding: Compliance spend is growing."
            ),
        )

        self.assertIn("Evaluate this startup idea", prompt)
        self.assertIn("Prior review / Case context", prompt)
        self.assertIn("Web research", prompt)
        self.assertIn("https://example.com/compliance-market", prompt)

    def test_build_judge_user_prompt_flags_structured_claims(self):
        prompt = build_judge_user_prompt(
            startup_idea=(
                "AI journal for founders\n\nTarget customer: Solo founders\n\nPricing: $29/mo"
            ),
        )
        self.assertIn("founder claims to verify skeptically", prompt)
        self.assertIn("<idea>", prompt)
        self.assertIn("recommended_fix", prompt)
        self.assertIn("evidence_to_change_verdict", prompt)

    def test_judge_system_prompt_includes_lens_isolation(self):
        for judge in ("vc", "engineer", "pm", "customer", "competitor"):
            prompt = judge_system_prompt(judge)
            self.assertIn("Lens isolation (mandatory)", prompt, judge)
            self.assertIn("Never overlap another judge", prompt, judge)
            self.assertIn("evidence_to_change_verdict", prompt, judge)

    def test_judge_system_prompt_leads_with_falsification_deliverables(self):
        prompt = judge_system_prompt("vc")
        self.assertIn("Deliverables (priority order)", prompt)
        self.assertIn("blunt and specific, evidence-gated", prompt)
        self.assertNotIn("ruthless", prompt.lower())
        concern_pos = prompt.index("key_concern")
        roast_pos = prompt.index('Output format rules for the "roast" field')
        self.assertLess(concern_pos, roast_pos)
        user = build_judge_user_prompt("An idea")
        self.assertIn("Priority order: key_concern", user)
        self.assertIn("brief rationale last", user)

    def test_customer_and_pm_rubrics_use_directional_or_language(self):
        for judge in ("customer", "pm"):
            prompt = judge_system_prompt(judge)
            self.assertIn("do not require every criterion", prompt.lower(), judge)
            self.assertNotIn(
                "No user will pay, no real problem, no urgency",
                prompt,
                judge,
            )
            self.assertNotIn(
                "No user pain point, no product market fit, no Ideal Customer Profile",
                prompt,
                judge,
            )


if __name__ == "__main__":
    unittest.main()
