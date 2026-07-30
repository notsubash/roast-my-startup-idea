"""Belief-update grounding: refuse uncited belief changes."""

from __future__ import annotations

from validation.schemas import (
    AssumptionLinkProposal,
    BeliefKind,
    CreateBeliefUpdateRequest,
    SupportDirection,
)

_DIRECTION_TO_KIND: dict[SupportDirection, BeliefKind | None] = {
    "supports": "strengthened",
    "contradicts": "weakened",
    "mixed": "reframed",
    "irrelevant": None,
    "unclear": None,
}


def belief_kind_from_direction(direction: SupportDirection) -> BeliefKind | None:
    return _DIRECTION_TO_KIND.get(direction)


def require_cited_state(body: CreateBeliefUpdateRequest) -> None:
    """Every belief change must cite evidence, experiment, worksheet version, or run."""
    if body.evidence_ids or body.experiment_id or body.worksheet_version_id or body.run_id:
        return
    raise ValueError(
        "Belief update must cite evidence_ids, experiment_id, worksheet_version_id, or run_id"
    )


def belief_drafts_from_links(
    links: list[AssumptionLinkProposal],
    *,
    evidence_id: str,
    worksheet_version_id: str | None = None,
    experiment_id: str | None = None,
    run_id: str | None = None,
) -> list[CreateBeliefUpdateRequest]:
    """Derive immutable belief events from founder-accepted evidence links."""
    drafts: list[CreateBeliefUpdateRequest] = []
    for link in links:
        kind = belief_kind_from_direction(link.direction)
        if kind is None:
            continue
        rationale = (link.rationale or "").strip()
        if len(rationale) < 10:
            rationale = (
                f"Evidence link marked {link.direction} for this assumption "
                f"(evidence {evidence_id[:8]})."
            )
        drafts.append(
            CreateBeliefUpdateRequest(
                assumption_id=link.assumption_id,
                kind=kind,
                rationale=rationale[:1000],
                evidence_ids=[evidence_id],
                experiment_id=experiment_id,
                worksheet_version_id=worksheet_version_id,
                run_id=run_id,
            )
        )
    return drafts


def merge_assumption_ids(
    assumption_ids: list[str],
    links: list[AssumptionLinkProposal],
) -> list[str]:
    """Keep assumption_ids as the union of explicit IDs and link targets."""
    ordered: list[str] = []
    for aid in list(assumption_ids) + [link.assumption_id for link in links]:
        if aid and aid not in ordered:
            ordered.append(aid)
    return ordered
