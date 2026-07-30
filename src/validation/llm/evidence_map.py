"""LLM: map evidence to assumptions with support-direction proposals."""

from __future__ import annotations

from langchain_core.messages import HumanMessage, SystemMessage
from pydantic import BaseModel, Field

from idea_context import wrap_untrusted
from llm_resilience import call_with_llm_retry
from validation.llm import build_assist_model
from validation.llm.prompts import render_validation_prompt
from validation.schemas import Assumption, AssumptionLinkProposal, EvidenceType, SupportDirection


class _LinkDraft(BaseModel):
    assumption_id: str
    direction: SupportDirection = "unclear"
    rationale: str | None = Field(default=None, max_length=500)


class _MapResult(BaseModel):
    links: list[_LinkDraft] = Field(default_factory=list, max_length=5)
    # Legacy field — kept so older prompt/model shapes still parse.
    assumption_ids: list[str] = Field(default_factory=list, max_length=5)
    rationale: str | None = Field(default=None, max_length=500)


def map_evidence_to_assumptions(
    content: str,
    evidence_type: EvidenceType,
    assumptions: list[Assumption],
    *,
    existing_ids: list[str] | None = None,
) -> tuple[list[str], str | None, list[AssumptionLinkProposal]]:
    if not assumptions:
        ids = list(existing_ids or [])
        return ids, None, [AssumptionLinkProposal(assumption_id=aid) for aid in ids]

    model = build_assist_model()
    structured = model.with_structured_output(_MapResult)
    catalog = "\n".join(f"{a.id}: [{a.type}] {a.statement}" for a in assumptions)
    messages = [
        SystemMessage(content=render_validation_prompt("validation_map_evidence_system.jinja2")),
        HumanMessage(
            content=render_validation_prompt(
                "validation_map_evidence_user.jinja2",
                content=wrap_untrusted(content, "evidence"),
                evidence_type=evidence_type,
                assumptions=wrap_untrusted(catalog, "assumptions"),
            )
        ),
    ]

    def _invoke() -> _MapResult:
        result = structured.invoke(messages)
        if result is None:
            raise ValueError("LLM returned no mapping")
        return _MapResult.model_validate(result)

    out = call_with_llm_retry(_invoke, label="map-evidence")
    valid_ids = {a.id for a in assumptions}
    proposals: list[AssumptionLinkProposal] = []
    seen: set[str] = set()
    for link in out.links:
        if link.assumption_id not in valid_ids or link.assumption_id in seen:
            continue
        seen.add(link.assumption_id)
        proposals.append(
            AssumptionLinkProposal(
                assumption_id=link.assumption_id,
                direction=link.direction,
                rationale=link.rationale or out.rationale,
            )
        )
    for aid in out.assumption_ids:
        if aid in valid_ids and aid not in seen:
            seen.add(aid)
            proposals.append(
                AssumptionLinkProposal(
                    assumption_id=aid, direction="unclear", rationale=out.rationale
                )
            )
    if existing_ids:
        for aid in existing_ids:
            if aid in valid_ids and aid not in seen:
                seen.add(aid)
                proposals.append(AssumptionLinkProposal(assumption_id=aid, direction="unclear"))
    suggested = [p.assumption_id for p in proposals]
    return suggested, out.rationale, proposals
