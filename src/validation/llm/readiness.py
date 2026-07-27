"""LLM: plain-language readiness briefing (verdict stays rule-based)."""

from __future__ import annotations

import logging
import re

from langchain_core.messages import HumanMessage, SystemMessage
from pydantic import BaseModel, Field, field_validator

from llm_resilience import call_with_llm_retry
from validation.llm import build_assist_model
from validation.llm.prompts import render_validation_prompt, wrap_worksheet_context
from validation.schemas import IdeaWorksheet, ReadinessBriefingResponse, ReadinessResponse

logger = logging.getLogger(__name__)

_BRIEFING_MAX = 400
_MD_HEADER_RE = re.compile(r"^#+\s*", re.MULTILINE)
_MD_BOLD_RE = re.compile(r"\*\*([^*]+)\*\*")
_MD_BULLET_RE = re.compile(r"^\s*[-*•]\s+", re.MULTILINE)


def _sanitize_briefing(text: str) -> str:
    cleaned = _MD_HEADER_RE.sub("", text)
    cleaned = _MD_BOLD_RE.sub(r"\1", cleaned)
    cleaned = _MD_BULLET_RE.sub("", cleaned)
    cleaned = " ".join(cleaned.split()).strip()
    if len(cleaned) <= _BRIEFING_MAX:
        return cleaned
    cut = cleaned[: _BRIEFING_MAX - 1].rsplit(" ", 1)[0]
    return f"{cut}…"


class _BriefingResult(BaseModel):
    briefing: str = Field(min_length=20, max_length=_BRIEFING_MAX)

    @field_validator("briefing", mode="before")
    @classmethod
    def _coerce_briefing(cls, value: object) -> object:
        if isinstance(value, str):
            return _sanitize_briefing(value)
        return value


def _deterministic_briefing(readiness: ReadinessResponse) -> str:
    """Explain the gate from its own checks — no LLM required."""
    failed = [c.name.replace("_", " ") for c in readiness.checks if not c.passed]
    failed_txt = ", ".join(failed) if failed else "none"

    if readiness.level == "ready":
        text = (
            "Checks passed and you have human evidence on file, so this idea is ready to review. "
            "Expect judges to pressure-test demand, competition, and your riskiest assumption."
        )
    elif readiness.level == "too_vague":
        text = (
            f"This worksheet is still too vague for a useful review. Failed checks: {failed_txt}. "
            "Clarify audience, problem vs solution, and fill assumption, pricing, and evidence fields."
        )
    else:
        text = (
            "Worksheet structure is good enough to review, but demand is still speculative without "
            "interview quotes or other human evidence. Review now knowing traction is unproven, "
            "or add buyer signal first to reach ready."
        )
        if failed:
            text += f" Outstanding blockers: {failed_txt}."

    if not readiness.can_run_judges:
        text += " Judging is blocked until those gaps are fixed."
    return _sanitize_briefing(text)


def readiness_briefing(
    worksheet: IdeaWorksheet,
    readiness: ReadinessResponse,
) -> ReadinessBriefingResponse:
    model = build_assist_model()
    structured = model.with_structured_output(_BriefingResult)
    check_lines = "\n".join(
        f"- [{'pass' if c.passed else 'fail'}] {c.name}: {c.detail or ''}" for c in readiness.checks
    )
    messages = [
        SystemMessage(content=render_validation_prompt("readiness_briefing_system.jinja2")),
        HumanMessage(
            content=render_validation_prompt(
                "readiness_briefing_user.jinja2",
                worksheet_json=wrap_worksheet_context(worksheet.model_dump_json(indent=2)),
                readiness_level=readiness.level,
                can_run_judges=readiness.can_run_judges,
                checks=check_lines,
            )
        ),
    ]

    def _invoke() -> _BriefingResult:
        result = structured.invoke(messages)
        if result is None:
            raise ValueError("LLM returned no readiness briefing")
        return _BriefingResult.model_validate(result)

    try:
        out = call_with_llm_retry(_invoke, label="readiness-briefing")
        return ReadinessBriefingResponse(briefing=out.briefing)
    except Exception:
        # ponytail: DeepSeek structured output sometimes returns None; gate is already
        # deterministic so explain from checks instead of 503. Upgrade: retry empty
        # structured results in call_with_llm_retry if assists keep flaking.
        logger.warning(
            "readiness-briefing LLM unavailable; using deterministic copy", exc_info=True
        )
        return ReadinessBriefingResponse(briefing=_deterministic_briefing(readiness))
