"""Minimal AI provenance helpers for founder-confirmed Case writeback."""

from __future__ import annotations

from datetime import UTC, datetime
from functools import lru_cache
import hashlib
from typing import Literal

from config import PROMPTS_DIR, get_settings
from validation.schemas import (
    AiProvenance,
    AssistActionProposal,
    CreateAssumptionRequest,
    CreateExperimentRequest,
)

ModelRuntime = Literal["local", "deepseek"]


@lru_cache
def prompt_bundle_id() -> str:
    """Content-addressed id of every Jinja template under src/prompts/.

    No manual bumps. Edit a prompt → this value changes. Stamp is a 12-char
    sha256 prefix of (sorted filename + contents), enough to bisect "which
    prompt set produced this run" without remembering plan phases.
    """
    digest = hashlib.sha256()
    paths = sorted(PROMPTS_DIR.glob("*.jinja2"))
    if not paths:
        digest.update(b"empty-prompts")
    for path in paths:
        digest.update(path.name.encode("utf-8"))
        digest.update(b"\0")
        digest.update(path.read_bytes())
        digest.update(b"\0")
    return digest.hexdigest()[:12]


def resolve_provider_model(
    runtime: ModelRuntime | str | None = None,
) -> tuple[str, str]:
    """Return (provider, model) for the given runtime. Assists default to deepseek."""
    settings = get_settings()
    if runtime == "local":
        return "ollama", settings.local_model
    return "deepseek", settings.deepseek_model


def infer_runtime(provider: str | None, model: str | None) -> ModelRuntime:
    """Infer runtime from a partial provenance stamp so we never mix provider/model."""
    if provider == "ollama":
        return "local"
    if provider == "deepseek":
        return "deepseek"
    if model and (model.startswith("ollama:") or model.startswith("ollama")):
        return "local"
    return "deepseek"


def build_assist_provenance(
    assist_type: str,
    *,
    source_run_id: str | None = None,
    source_evidence_ids: list[str] | None = None,
    prompt_version: str | None = None,
    confirmed: bool = True,
    model_runtime: ModelRuntime | str | None = "deepseek",
) -> AiProvenance:
    provider, model = resolve_provider_model(model_runtime)
    return AiProvenance(
        assist_type=assist_type,
        source_run_id=source_run_id,
        source_evidence_ids=list(source_evidence_ids or []),
        provider=provider,
        model=model,
        prompt_version=prompt_version or prompt_bundle_id(),
        founder_confirmed_at=datetime.now(UTC) if confirmed else None,
    )


def finalize_writeback_provenance(draft: AiProvenance | None) -> AiProvenance | None:
    """Fill provider/model/prompt_version and confirm on durable Case writes.

    If either provider or model is missing, resolve *both* from one inferred
    runtime so we never persist a mixed ollama+deepseek pair.
    """
    if draft is None:
        return None
    if draft.provider and draft.model:
        provider, model = draft.provider, draft.model
    else:
        provider, model = resolve_provider_model(infer_runtime(draft.provider, draft.model))
    return AiProvenance(
        assist_type=draft.assist_type,
        source_run_id=draft.source_run_id,
        source_evidence_ids=list(draft.source_evidence_ids or []),
        provider=provider,
        model=model,
        prompt_version=draft.prompt_version or prompt_bundle_id(),
        founder_confirmed_at=draft.founder_confirmed_at or datetime.now(UTC),
    )


def run_provenance_stamp(model_runtime: ModelRuntime | str) -> dict[str, str]:
    """Stamp attached to run metrics / belief links for traceability."""
    provider, model = resolve_provider_model(model_runtime)
    return {
        "provider": provider,
        "model": model,
        "prompt_version": prompt_bundle_id(),
        "model_runtime": str(model_runtime),
    }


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
