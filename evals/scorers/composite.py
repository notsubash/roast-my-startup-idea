"""Structural scoring for Tier 1 local eval (no keyword heuristics)."""

from __future__ import annotations

from typing import Any

from evals.scorers.appeal import score_appeal_discrimination
from evals.scorers.debate_readability import score_debate_readability
from evals.scorers.lens import score_lens_differentiation
from evals.scorers.reliability import score_reliability
from evals.scorers.trust import score_trust


def score_idea_result(
    result: dict[str, Any],
    *,
    max_debate_rounds: int,
    expected_delta_direction: dict[str, str] | None = None,
    **_ignored: Any,
) -> dict[str, Any]:
    """Score pipeline structural reliability only. Quality is judged in Tier 2."""
    roast_panel = result.get("roast_panel") or {}
    debate_result = result.get("debate_result") or {}

    verdicts = roast_panel.get("verdicts", [])
    reliability = score_reliability(
        judge_attempts=result.get("judge_attempts", []),
        roast_panel=roast_panel,
        debate_result=debate_result,
        max_debate_rounds=max_debate_rounds,
    )
    lens = score_lens_differentiation(verdicts)
    debate_readability = score_debate_readability(debate_result, verdicts=verdicts)
    trust = score_trust(result)

    legacy_output = reliability.get("fix_fields_legacy") or reliability.get("synthesis_legacy")
    revote_legacy = reliability.get("revote_legacy", True)
    fix_ok = reliability.get("fix_fields_complete", False)
    synthesis_ok = reliability.get("synthesis_parses", False)
    fixes_ok = fix_ok and not reliability.get("panel_fixes_degenerate", False)
    revote_ok = (
        reliability.get("revote_passed", True)
        if revote_legacy
        else reliability.get("revote_passed", False)
    )
    lens_legacy = lens.get("lens_legacy", True)
    lens_ok = lens.get("lens_differentiation_passed", True) if not lens_legacy else True
    debate_legacy = debate_readability.get("debate_readability_legacy", True)
    debate_ok = (
        debate_readability.get("debate_readability_passed", True)
        if debate_legacy
        else debate_readability.get("debate_readability_passed", False)
    )

    appeal = score_appeal_discrimination(
        result,
        expected_delta_direction=expected_delta_direction,
    )
    appeal_ok = appeal.get("appeal_discrimination_passed", True)
    if not result.get("appeal_weak") and not result.get("appeal_strong"):
        appeal_ok = True

    passed = (
        reliability.get("judge_parse_success_rate", 0) >= 0.95
        and reliability.get("panel_complete", False)
        and reliability.get("debate_complete", False)
        and reliability.get("debate_structure_ok", False)
        and reliability.get("passed", False)
        and (legacy_output or (fixes_ok and synthesis_ok))
        and revote_ok
        and lens_ok
        and debate_ok
        and appeal_ok
    )

    return {
        "reliability": reliability,
        "lens": lens,
        "debate_readability": debate_readability,
        "appeal": appeal,
        "trust": trust,
        "passed": passed,
    }
