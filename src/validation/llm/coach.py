"""LLM: validation coach narrative (stage-, constraint-, and memory-aware)."""

from __future__ import annotations

from langchain_core.messages import HumanMessage, SystemMessage
from pydantic import BaseModel, Field

from llm_resilience import call_with_llm_retry
from validation.llm import build_assist_model
from validation.llm.prompts import render_validation_prompt, wrap_worksheet_context
from validation.provenance import proposals_from_action_strings, stamp_proposal_provenance
from validation.schemas import (
    ChecklistResponse,
    ConfidenceResponse,
    IdeaWorksheet,
    ReadinessResponse,
    StageSnapshot,
    ValidationCoachResponse,
    ValidationStage,
)


class _CoachResult(BaseModel):
    narrative: str = Field(min_length=20, max_length=2000)
    suggested_actions: list[str] = Field(default_factory=list, max_length=5)
    focus_stage: ValidationStage | None = None


def validation_coach(
    worksheet: IdeaWorksheet,
    checklist: ChecklistResponse,
    confidence: ConfidenceResponse,
    readiness: ReadinessResponse,
    *,
    stage: StageSnapshot | None = None,
) -> ValidationCoachResponse:
    model = build_assist_model()
    structured = model.with_structured_output(_CoachResult)
    checklist_lines = "\n".join(
        f"- [{'x' if i.completed else ' '}] {i.label}" for i in checklist.items
    )
    confidence_lines = "\n".join(f"- {c.dimension}: {c.label}" for c in confidence.chips)
    messages = [
        SystemMessage(content=render_validation_prompt("validation_coach_system.jinja2")),
        HumanMessage(
            content=render_validation_prompt(
                "validation_coach_user.jinja2",
                worksheet=wrap_worksheet_context(worksheet.model_dump_json(indent=2)),
                next_action=checklist.next_action,
                checklist=wrap_worksheet_context(checklist_lines),
                confidence=wrap_worksheet_context(confidence_lines),
                readiness_level=readiness.level,
                stage_context=wrap_worksheet_context(
                    stage.prompt_block if stage else "No stage memory yet."
                ),
            )
        ),
    ]

    def _invoke() -> _CoachResult:
        result = structured.invoke(messages)
        if result is None:
            raise ValueError("LLM returned no coach output")
        return _CoachResult.model_validate(result)

    out = call_with_llm_retry(_invoke, label="validation-coach")
    proposals = [
        stamp_proposal_provenance(p, "validation_coach")
        for p in proposals_from_action_strings(out.suggested_actions)
    ]
    return ValidationCoachResponse(
        narrative=out.narrative,
        suggested_actions=out.suggested_actions,
        focus_stage=out.focus_stage
        or (stage.focus_stage if stage else None)
        or checklist.next_stage,
        action_proposals=proposals,
        memory_influence=stage.memory if stage else None,
        stage=stage,
    )
