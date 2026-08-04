"""Trust / decision-quality scorers: proof specificity, citations, counterfactual.

Deterministic invariants only — no LLM-as-judge. Informational for Tier 1;
human labels in HUMAN_REVIEW.md calibrate product language and graders.
"""

from __future__ import annotations

import re
from typing import Any

# Measurable proof: number, %, currency, named artifact, or pass/fail threshold.
_PROOF_SIGNAL = re.compile(
    r"("
    r"\d+"
    r"|%|percent"
    r"|\$|usd|arr|mrr"
    r"|loi|letter of intent|signed|contract"
    r"|interview|survey|pilot|waitlist|pre-?order"
    r"|pass/?fail|threshold|within \d+|at least \d+"
    r"|screenshot|recording|spreadsheet|repo|demo"
    r")",
    re.IGNORECASE,
)

_GENERIC_PROOF = re.compile(
    r"^(more (customer|user|market) (feedback|research|validation)|"
    r"talk to (customers|users)|validate (the )?idea|"
    r"get (more )?traction|build (an? )?(mvp|product))$",
    re.IGNORECASE,
)

_SUPPORT_VALUES = frozenset({"supported", "unsupported", "stale", "unknown"})


def proof_bar_specificity(verdicts: list[dict[str, Any]]) -> dict[str, Any]:
    """Fraction of judges whose proof ask names a measurable artifact/threshold."""
    asks: list[str] = []
    specific = 0
    for verdict in verdicts:
        ask = (verdict.get("evidence_to_change_verdict") or "").strip()
        if not ask:
            continue
        asks.append(ask)
        if _PROOF_SIGNAL.search(ask) and not _GENERIC_PROOF.match(ask):
            specific += 1
    total = len(asks)
    rate = round(specific / total, 3) if total else 0.0
    return {
        "proof_asks_total": total,
        "proof_asks_specific": specific,
        "proof_specificity_rate": rate,
        "proof_specificity_passed": rate >= 0.6 if total else False,
    }


def citation_support(
    verdicts: list[dict[str, Any]], *, research_status: str | None = None
) -> dict[str, Any]:
    """Claim-level citation hygiene matching ClaimCitation rules.

    supported/stale require a URL; unsupported may omit URL; unknown with a URL is ok.
    """
    citations: list[dict[str, Any]] = []
    for verdict in verdicts:
        for item in verdict.get("citations") or []:
            if isinstance(item, dict):
                citations.append(item)

    with_url = sum(1 for c in citations if isinstance(c.get("url"), str) and len(c["url"]) >= 8)
    flagged = {"supported": 0, "unsupported": 0, "stale": 0, "unknown": 0}
    well_formed = 0
    for cite in citations:
        support = cite.get("support") or "unknown"
        if support not in _SUPPORT_VALUES:
            support = "unknown"
        flagged[support] += 1
        url = cite.get("url")
        has_url = isinstance(url, str) and len(url) >= 8
        if support == "unsupported":
            well_formed += 1  # URL optional
        elif support in {"supported", "stale"}:
            well_formed += int(has_url)
        else:  # unknown
            well_formed += 1

    empty_research_ok = research_status in (None, "ok", "disabled", "skipped")
    empty_research_clean = True
    if research_status in ("no_findings", "unavailable", "error", "policy_refused"):
        # No research → no supported/stale URLs; unsupported-without-URL is fine.
        empty_research_clean = flagged["supported"] == 0 and flagged["stale"] == 0

    citations_ok = well_formed == len(citations) if citations else True
    return {
        "citations_total": len(citations),
        "citations_with_url": with_url,
        "citation_support_counts": flagged,
        "empty_research_clean": empty_research_clean if not empty_research_ok else True,
        "citation_support_passed": citations_ok
        and (empty_research_clean if not empty_research_ok else True),
    }


def counterfactual_consistency(
    *,
    linked_assumption_ids: set[str],
    belief_assumption_ids_before: set[str],
    belief_assumption_ids_after: set[str],
    unchanged_assumption_ids: set[str],
) -> dict[str, Any]:
    """Changing only evidence for linked assumptions must not move unrelated beliefs.

    Pass when every new belief target is in the linked set, and every assumption
    marked unchanged still has the same belief membership.
    """
    newly_moved = belief_assumption_ids_after - belief_assumption_ids_before
    spillover = newly_moved - linked_assumption_ids
    leaked = unchanged_assumption_ids & newly_moved
    return {
        "linked_assumption_ids": sorted(linked_assumption_ids),
        "newly_moved_assumption_ids": sorted(newly_moved),
        "spillover_assumption_ids": sorted(spillover),
        "leaked_unchanged_ids": sorted(leaked),
        "counterfactual_passed": not spillover and not leaked,
    }


def extract_next_actions(result: dict[str, Any]) -> list[str]:
    """Unique actionable strings from synthesis + top proof asks (for debate A/B)."""
    actions: list[str] = []

    def _add(text: str | None) -> None:
        if isinstance(text, str) and text.strip():
            actions.append(text.strip().lower())

    debate = result.get("debate_result") or {}
    synthesis = debate.get("structured_synthesis") or debate.get("synthesis") or {}
    if isinstance(synthesis, dict):
        _add(synthesis.get("highest_priority"))
        for item in synthesis.get("top_priorities") or []:
            if isinstance(item, str):
                _add(item)
            elif isinstance(item, dict):
                _add(item.get("text") or item.get("priority"))
        experiment = synthesis.get("recommended_experiment")
        if isinstance(experiment, str):
            _add(experiment)
        elif isinstance(experiment, dict):
            _add(experiment.get("title"))
            _add(experiment.get("hypothesis"))
            _add(experiment.get("pass_fail_threshold"))

    panel = result.get("revised_panel") or result.get("roast_panel") or {}
    for verdict in panel.get("verdicts") or []:
        _add(verdict.get("evidence_to_change_verdict"))
        _add(verdict.get("recommended_fix"))

    seen: set[str] = set()
    unique: list[str] = []
    for action in actions:
        if action not in seen:
            seen.add(action)
            unique.append(action)
    return unique


def score_trust(
    result: dict[str, Any],
    *,
    research_status: str | None = None,
) -> dict[str, Any]:
    panel = result.get("roast_panel") or {}
    verdicts = panel.get("verdicts") or []
    status = research_status
    if status is None:
        research = result.get("research") or {}
        if isinstance(research, dict):
            status = research.get("status")
    proof = proof_bar_specificity(verdicts)
    cites = citation_support(verdicts, research_status=status)
    return {
        "proof": proof,
        "citations": cites,
        "next_actions": extract_next_actions(result),
        # ponytail: informational until human-labeled corpus is large enough to gate CI
        "trust_gate_enabled": False,
        "passed": proof.get("proof_specificity_passed", False)
        and cites.get("citation_support_passed", True),
    }
