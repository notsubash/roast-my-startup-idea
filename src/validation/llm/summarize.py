"""LLM: summarize interview notes into a uniform schema."""

from __future__ import annotations

from langchain_core.messages import HumanMessage, SystemMessage
from pydantic import BaseModel, Field

from idea_context import wrap_untrusted
from llm_resilience import call_with_llm_retry
from validation.llm import build_assist_model
from validation.llm.prompts import render_validation_prompt
from validation.schemas import Assumption, AssumptionLinkProposal

# Fixed label order — UI and export parse these lines.
SUMMARY_SECTION_ORDER = (
    ("Situation", "situation"),
    ("Pain", "pain"),
    ("Workaround", "workaround"),
    ("Signal", "signal"),
    ("Objections", "objections"),
)


class _SummarizeResult(BaseModel):
    """Uniform interview summary schema (all sections required; use 'None noted' if absent)."""

    situation: str = Field(
        min_length=5,
        max_length=500,
        description="Who they are and interview context in one short line.",
    )
    pain: str = Field(
        min_length=5,
        max_length=800,
        description="Problem / cost they feel today.",
    )
    workaround: str = Field(
        min_length=5,
        max_length=800,
        description="How they cope today (tools, process, or 'none noted').",
    )
    signal: str = Field(
        min_length=5,
        max_length=800,
        description="Willingness, switch trigger, or commitment signal (or 'none noted').",
    )
    objections: str = Field(
        min_length=5,
        max_length=800,
        description="Pushback, risks, or blockers they raised (or 'none noted').",
    )
    extracted_quotes: list[str] = Field(default_factory=list, max_length=10)
    suggested_assumption_statements: list[str] = Field(default_factory=list, max_length=5)


def format_interview_summary(result: _SummarizeResult) -> str:
    """Compose a stable labeled summary string for storage and display."""
    lines: list[str] = []
    for label, attr in SUMMARY_SECTION_ORDER:
        value = getattr(result, attr).strip() or "None noted."
        lines.append(f"{label}: {value}")
    return "\n".join(lines)


def summarize_interview(
    notes: str,
    assumptions: list[Assumption],
    *,
    person_label: str | None = None,
    segment: str | None = None,
) -> tuple[str, list[str], list[str], list[AssumptionLinkProposal]]:
    model = build_assist_model()
    structured = model.with_structured_output(_SummarizeResult)
    assumption_lines = "\n".join(f"- {a.id}: {a.statement}" for a in assumptions)
    messages = [
        SystemMessage(
            content=render_validation_prompt("validation_summarize_interview_system.jinja2")
        ),
        HumanMessage(
            content=render_validation_prompt(
                "validation_summarize_interview_user.jinja2",
                notes=wrap_untrusted(notes, "interview_notes"),
                person_label=person_label or "Unknown",
                segment=segment or "Unspecified",
                assumptions=wrap_untrusted(assumption_lines, "assumptions"),
            )
        ),
    ]

    def _invoke() -> _SummarizeResult:
        result = structured.invoke(messages)
        if result is None:
            raise ValueError("LLM returned no summary")
        return _SummarizeResult.model_validate(result)

    out = call_with_llm_retry(_invoke, label="summarize-interview")
    summary = format_interview_summary(out)
    id_by_statement = {a.statement.lower(): a.id for a in assumptions}
    suggested_ids: list[str] = []
    for stmt in out.suggested_assumption_statements:
        for a in assumptions:
            if a.id not in suggested_ids and (
                stmt.lower() in a.statement.lower() or a.statement.lower() in stmt.lower()
            ):
                suggested_ids.append(a.id)
                break
        else:
            matched = id_by_statement.get(stmt.lower())
            if matched:
                suggested_ids.append(matched)
    # ponytail: founder reviews support/contradict on accept; LLM only suggests IDs.
    proposals = [
        AssumptionLinkProposal(assumption_id=aid, direction="unclear") for aid in suggested_ids
    ]
    return summary, out.extracted_quotes, suggested_ids, proposals
