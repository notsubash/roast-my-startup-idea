from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from judges.schemas import Verdict
import tests  # noqa: F401


class VerdictSchemaLimitsTest(unittest.TestCase):
    def test_verdict_keeps_full_recommended_fix(self):
        long_fix = ("Interview ten target buyers and ask for a signed LOI. " * 20).strip()
        verdict = Verdict(
            judge="vc",
            verdict="FAIL",
            roast="A" * 50,
            score=3,
            key_concern="Demand is not proven.",
            recommended_fix=long_fix,
        )
        self.assertEqual(verdict.recommended_fix, long_fix)
        self.assertFalse(verdict.recommended_fix.endswith("..."))

    def test_verdict_keeps_full_evidence(self):
        long_evidence = ("Three signed LOIs from ICP buyers within 30 days. " * 20).strip()
        verdict = Verdict(
            judge="vc",
            verdict="FAIL",
            roast="A" * 50,
            score=3,
            key_concern="Demand is not proven.",
            evidence_to_change_verdict=long_evidence,
        )
        self.assertEqual(verdict.evidence_to_change_verdict, long_evidence)
        self.assertFalse(verdict.evidence_to_change_verdict.endswith("..."))

    def test_legacy_verdict_json_without_fix_fields_loads(self):
        legacy_json = (
            '{"judge":"vc","verdict":"FAIL","roast":"The market is crowded and unclear.",'
            '"score":3,"key_concern":"No clear buyer path."}'
        )
        verdict = Verdict.model_validate_json(legacy_json)
        self.assertIsNone(verdict.recommended_fix)
        self.assertIsNone(verdict.evidence_to_change_verdict)

    def test_verdict_keeps_full_roast(self):
        long_roast = ("The market is crowded and the buyer path is still unclear. " * 20).strip()
        verdict = Verdict(
            judge="vc",
            verdict="FAIL",
            roast=long_roast,
            score=3,
            key_concern="Demand is not proven.",
        )
        self.assertEqual(verdict.roast, long_roast)
        self.assertFalse(verdict.roast.endswith("..."))

    def test_verdict_accepts_critique_alias(self):
        verdict = Verdict.model_validate(
            {
                "judge": "vc",
                "verdict": "FAIL",
                "critique": "Market is crowded and the buyer is unclear.",
                "score": 3,
                "key_concern": "No clear buyer path.",
            }
        )
        self.assertEqual(verdict.roast, "Market is crowded and the buyer is unclear.")
        self.assertEqual(verdict.model_dump()["roast"], verdict.roast)


if __name__ == "__main__":
    unittest.main()
