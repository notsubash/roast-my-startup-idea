"""LLM: suggest experiment card draft + falsification ranking."""

from __future__ import annotations

from langchain_core.messages import HumanMessage, SystemMessage
from pydantic import BaseModel, Field

from llm_resilience import call_with_llm_retry
from validation.llm import build_assist_model
from validation.llm.prompts import render_validation_prompt, wrap_worksheet_context
from validation.provenance import build_assist_provenance
from validation.schemas import (
    Assumption,
    CreateExperimentRequest,
    FalsificationPlanResponse,
    FounderConstraints,
    IdeaWorksheet,
    RankedAssumption,
    ValidationStage,
)
from validation.stage_context import constraints_prompt_block


class _ExperimentDraft(BaseModel):
    title: str = Field(
        min_length=1,
        max_length=120,
        description="Short action label (3–8 words). Not the hypothesis.",
    )
    hypothesis: str = Field(
        min_length=10,
        max_length=2000,
        description="Detailed assumption + pass/fail threshold. Must not restate title.",
    )
    method: str = Field(min_length=10, max_length=1000)
    target: str = Field(min_length=5, max_length=1000)
    pass_fail_threshold: str = Field(min_length=10, max_length=1000)


class _RankedDraft(BaseModel):
    assumption_id: str
    consequence: str = Field(default="medium", pattern="^(high|medium|low)$")
    uncertainty: str = Field(default="medium", pattern="^(high|medium|low)$")
    testability: str = Field(default="medium", pattern="^(high|medium|low)$")
    rationale: str = Field(min_length=10, max_length=500)


class _FalsificationDraft(BaseModel):
    ranked: list[_RankedDraft] = Field(default_factory=list, max_length=10)
    experiment: _ExperimentDraft


def suggest_experiment(
    worksheet: IdeaWorksheet,
    assumptions: list[Assumption],
    *,
    focus_assumption: Assumption | None = None,
    checklist_stage: ValidationStage | None = None,
    constraints: FounderConstraints | None = None,
) -> CreateExperimentRequest:
    model = build_assist_model()
    structured = model.with_structured_output(_ExperimentDraft)
    focus = focus_assumption or (assumptions[0] if assumptions else None)
    messages = [
        SystemMessage(content=render_validation_prompt("validation_experiment_system.jinja2")),
        HumanMessage(
            content=render_validation_prompt(
                "validation_experiment_user.jinja2",
                worksheet=wrap_worksheet_context(worksheet.model_dump_json(indent=2)),
                focus_assumption=focus.statement if focus else worksheet.top_risky_assumption,
                checklist_stage=checklist_stage or "problem_evidence",
                constraints=constraints_prompt_block(constraints),
            )
        ),
    ]

    def _invoke() -> _ExperimentDraft:
        result = structured.invoke(messages)
        if result is None:
            raise ValueError("LLM returned no experiment")
        return _ExperimentDraft.model_validate(result)

    draft = call_with_llm_retry(_invoke, label="suggest-experiment")
    return CreateExperimentRequest(
        title=draft.title,
        hypothesis=draft.hypothesis,
        assumption_id=focus.id if focus else None,
        method=draft.method,
        target=draft.target,
        pass_fail_threshold=draft.pass_fail_threshold,
        status="planned",
        ai_provenance=build_assist_provenance("suggest_experiment", confirmed=False),
    )


def plan_falsification(
    worksheet: IdeaWorksheet,
    assumptions: list[Assumption],
    *,
    checklist_stage: ValidationStage | None = None,
    constraints: FounderConstraints | None = None,
) -> FalsificationPlanResponse:
    """Rank assumptions by consequence/uncertainty/testability, then one experiment."""
    if not assumptions:
        experiment = suggest_experiment(
            worksheet,
            assumptions,
            checklist_stage=checklist_stage,
            constraints=constraints,
        )
        return FalsificationPlanResponse(ranked=[], experiment=experiment)

    model = build_assist_model()
    structured = model.with_structured_output(_FalsificationDraft)
    catalog = "\n".join(f"{a.id}: [{a.type}/{a.status}] {a.statement}" for a in assumptions[:10])
    messages = [
        SystemMessage(content=render_validation_prompt("validation_falsification_system.jinja2")),
        HumanMessage(
            content=render_validation_prompt(
                "validation_falsification_user.jinja2",
                worksheet=wrap_worksheet_context(worksheet.model_dump_json(indent=2)),
                assumptions=catalog,
                checklist_stage=checklist_stage or "problem_evidence",
                constraints=constraints_prompt_block(constraints),
            )
        ),
    ]

    def _invoke() -> _FalsificationDraft:
        result = structured.invoke(messages)
        if result is None:
            raise ValueError("LLM returned no falsification plan")
        return _FalsificationDraft.model_validate(result)

    out = call_with_llm_retry(_invoke, label="falsification-plan")
    valid = {a.id: a for a in assumptions}
    ranked: list[RankedAssumption] = []
    for item in out.ranked:
        if item.assumption_id not in valid:
            continue
        ranked.append(
            RankedAssumption(
                assumption_id=item.assumption_id,
                consequence=item.consequence,  # type: ignore[arg-type]
                uncertainty=item.uncertainty,  # type: ignore[arg-type]
                testability=item.testability,  # type: ignore[arg-type]
                rationale=item.rationale,
            )
        )
    focus_id = ranked[0].assumption_id if ranked else assumptions[0].id
    draft = out.experiment
    experiment = CreateExperimentRequest(
        title=draft.title,
        hypothesis=draft.hypothesis,
        assumption_id=focus_id,
        method=draft.method,
        target=draft.target,
        pass_fail_threshold=draft.pass_fail_threshold,
        status="planned",
        ai_provenance=build_assist_provenance("falsification_plan", confirmed=False),
    )
    return FalsificationPlanResponse(ranked=ranked, experiment=experiment)
