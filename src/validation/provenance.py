"""Minimal AI provenance helpers for founder-confirmed Case writeback."""

from __future__ import annotations

from datetime import UTC, datetime

from config import get_settings
from validation.schemas import (
    AiProvenance,
    AssistActionProposal,
    CreateAssumptionRequest,
    CreateExperimentRequest,
)


def build_assist_provenance(
    assist_type: str,
    *,
    source_run_id: str | None = None,
    source_evidence_ids: list[str] | None = None,
    prompt_version: str = "v1",
    confirmed: bool = True,
) -> AiProvenance:
    settings = get_settings()
    return AiProvenance(
        assist_type=assist_type,
        source_run_id=source_run_id,
        source_evidence_ids=list(source_evidence_ids or []),
        provider="deepseek",
        model=settings.deepseek_model,
        prompt_version=prompt_version,
        founder_confirmed_at=datetime.now(UTC) if confirmed else None,
    )


def finalize_writeback_provenance(draft: AiProvenance | None) -> AiProvenance | None:
    """Fill provider/model/prompt_version and confirm on durable Case writes."""
    if draft is None:
        return None
    settings = get_settings()
    return AiProvenance(
        assist_type=draft.assist_type,
        source_run_id=draft.source_run_id,
        source_evidence_ids=list(draft.source_evidence_ids or []),
        provider=draft.provider or "deepseek",
        model=draft.model or settings.deepseek_model,
        prompt_version=draft.prompt_version or "v1",
        founder_confirmed_at=draft.founder_confirmed_at or datetime.now(UTC),
    )


def proposals_from_action_strings(
    actions: list[str],
    *,
    kind: str = "experiment",
) -> list[AssistActionProposal]:
    """ponytail: turn free-text coach/weekly lines into typed drafts when LLM omits structured proposals."""
    out: list[AssistActionProposal] = []
    for raw in actions[:3]:
        label = raw.strip()
        if not label:
            continue
        if kind == "assumption":
            statement = label if len(label) >= 10 else f"{label} remains untested."
            out.append(
                AssistActionProposal(
                    kind="assumption",
                    title=label[:200],
                    assumption=CreateAssumptionRequest(statement=statement[:500]),
                )
            )
            continue
        hypothesis = label if len(label) >= 10 else f"{label} — run a concrete proof step."
        out.append(
            AssistActionProposal(
                kind="experiment",
                title=label[:200],
                experiment=CreateExperimentRequest(
                    title=label[:500],
                    hypothesis=hypothesis[:2000],
                    status="planned",
                    pass_fail_threshold="Decide pass/fail before starting.",
                ),
            )
        )
    return out


def stamp_proposal_provenance(
    proposal: AssistActionProposal,
    assist_type: str,
) -> AssistActionProposal:
    provenance = build_assist_provenance(assist_type, confirmed=False)
    if proposal.assumption is not None:
        return proposal.model_copy(
            update={
                "assumption": proposal.assumption.model_copy(update={"ai_provenance": provenance})
            }
        )
    if proposal.experiment is not None:
        return proposal.model_copy(
            update={
                "experiment": proposal.experiment.model_copy(update={"ai_provenance": provenance})
            }
        )
    return proposal
