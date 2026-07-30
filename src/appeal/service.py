import concurrent.futures
from dataclasses import dataclass
import logging
from typing import Any

from jinja2 import Environment, FileSystemLoader
from langchain_core.messages import HumanMessage, SystemMessage

from appeal.coaching import appeal_judge_outcomes, normalize_target_judges
from config import JUDGE_ORDER, PROMPTS_DIR
from idea_context import wrap_untrusted, wrap_user_idea
from judges.confidence import (
    AppealSynthesis,
    appeal_synthesis_to_prose,
    guard_confidence_dimensions,
)
from judges.schemas import RoastPanel, Verdict
from judges.service import invoke_structured_verdict, judge_system_prompt
from observability import build_run_config, idea_fingerprint, optional_config_kwargs, traceable

template_env = Environment(loader=FileSystemLoader(PROMPTS_DIR))
logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class AppealResult:
    revised_panel: RoastPanel
    revised_synthesis: str
    revised_structured_synthesis: dict | None = None
    target_judges: tuple[str, ...] = ()
    evidence_outcomes: tuple = ()  # tuple[AppealJudgeOutcome, ...] — ponytail: avoid circular import in type hint


def _response_text(response: Any) -> str:
    content = getattr(response, "content", response)
    if isinstance(content, str):
        return content.strip()
    return str(content).strip()


def _original_verdict(roast_panel: RoastPanel, judge: str) -> Verdict:
    for verdict in roast_panel.verdicts:
        if verdict.judge.value == judge:
            return verdict
    raise ValueError(f"Missing original verdict for judge: {judge}")


def _format_panel(panel: RoastPanel) -> str:
    return "\n".join(
        f"- {verdict.judge.value}: {verdict.verdict.value}, {verdict.score}/10, concern: {verdict.key_concern}"
        for verdict in panel.verdicts
    )


def format_experiment_context(experiment_context: dict | None) -> str | None:
    """Compact founder experiment metadata for appeal prompts."""
    if not experiment_context:
        return None
    lines: list[str] = []
    experiment_id = experiment_context.get("experiment_id")
    if experiment_id:
        lines.append(f"experiment_id: {experiment_id}")
    changed = experiment_context.get("changed_assumption")
    if changed:
        lines.append(f"changed_assumption: {changed}")
    links = experiment_context.get("artifact_links") or []
    if links:
        lines.append("artifact_links:")
        lines.extend(f"- {link}" for link in links if link)
    if not lines:
        return None
    return wrap_untrusted("\n".join(lines), "experiment")


def invoke_judge_on_appeal(
    model,
    judge: str,
    startup_idea: str,
    roast_panel: RoastPanel,
    debate_result: dict,
    appeal_text: str,
    memory_context: str | None = None,
    run_config: dict | None = None,
    target_judges: tuple[str, ...] = (),
    experiment_context: dict | None = None,
) -> Verdict:
    """Ask one judge to revise or defend their verdict after founder appeal."""
    original = _original_verdict(roast_panel, judge)
    structured_model = model.with_structured_output(Verdict)
    prompt = template_env.get_template("appeal_judge_prompt.jinja2").render(
        judge=judge,
        startup_idea=wrap_user_idea(startup_idea),
        original_verdict_json=original.model_dump_json(),
        original_synthesis=debate_result.get("final_synthesis") or "No synthesis was produced.",
        appeal_text=wrap_untrusted(appeal_text, "appeal"),
        experiment_context=format_experiment_context(experiment_context),
        memory_context=wrap_untrusted(memory_context, "memory") if memory_context else None,
        target_judges=target_judges,
        founder_targeted=judge in target_judges,
    )
    messages = [
        SystemMessage(content=judge_system_prompt(judge)),
        HumanMessage(content=prompt),
    ]
    resolved_config = run_config or build_run_config(
        f"appeal-judge-{judge}",
        tags=["phase:appeal", f"judge:{judge}"],
        metadata={
            "idea_fingerprint": idea_fingerprint(startup_idea),
            "appeal_fingerprint": idea_fingerprint(appeal_text),
        },
    )

    return invoke_structured_verdict(
        structured_model,
        messages,
        judge,
        run_config=resolved_config,
        label="appeal judge",
    )


def synthesize_appeal(
    model,
    startup_idea: str,
    original_panel: RoastPanel,
    revised_panel: RoastPanel,
    original_synthesis: str | None,
    appeal_text: str,
    run_config: dict | None = None,
    experiment_context: dict | None = None,
) -> tuple[str, dict | None]:
    experiment_block = format_experiment_context(experiment_context)
    structured_prompt = template_env.get_template(
        "appeal_synthesis_structured_prompt.jinja2"
    ).render(
        startup_idea=wrap_user_idea(startup_idea),
        original_synthesis=original_synthesis or "No original synthesis was produced.",
        appeal_text=wrap_untrusted(appeal_text, "appeal"),
        experiment_context=experiment_block,
        original_panel=_format_panel(original_panel),
        revised_panel=_format_panel(revised_panel),
    )
    structured_factory = getattr(model, "with_structured_output", None)
    if structured_factory is not None:
        try:
            structured_model = structured_factory(AppealSynthesis)
            result = structured_model.invoke(
                [{"role": "user", "content": structured_prompt}],
                **optional_config_kwargs(run_config),
            )
            if result is not None:
                structured = AppealSynthesis.model_validate(result)
                payload = structured.model_dump(mode="json")
                payload = guard_confidence_dimensions(payload, revised_panel.verdicts)
                return appeal_synthesis_to_prose(structured), payload
        except Exception:
            logger.warning(
                "Appeal structured synthesis failed; falling back to prose", exc_info=True
            )

    # ponytail: prose fallback when structured output fails.
    prompt = template_env.get_template("appeal_synthesis_prompt.jinja2").render(
        startup_idea=wrap_user_idea(startup_idea),
        original_synthesis=original_synthesis or "No original synthesis was produced.",
        appeal_text=wrap_untrusted(appeal_text, "appeal"),
        experiment_context=experiment_block,
        original_panel=_format_panel(original_panel),
        revised_panel=_format_panel(revised_panel),
    )
    response = model.invoke(
        [
            {
                "role": "user",
                "content": prompt,
            }
        ],
        **optional_config_kwargs(run_config),
    )
    return _response_text(response), None


@traceable(name="run_appeal", run_type="chain", tags=["phase:appeal"])
def run_appeal(
    model,
    startup_idea: str,
    roast_panel: RoastPanel,
    debate_result: dict,
    appeal_text: str,
    memory_context: str | None = None,
    target_judges: list[str] | None = None,
    experiment_context: dict | None = None,
) -> AppealResult:
    appeal_text = appeal_text.strip()
    if not appeal_text:
        raise ValueError("Appeal text is required")
    resolved_targets = normalize_target_judges(target_judges)

    run_config = build_run_config(
        "appeal-panel",
        tags=["phase:appeal"],
        metadata={
            "idea_fingerprint": idea_fingerprint(startup_idea),
            "appeal_fingerprint": idea_fingerprint(appeal_text),
        },
    )

    with concurrent.futures.ThreadPoolExecutor(max_workers=len(JUDGE_ORDER)) as pool:
        future_to_judge = {
            pool.submit(
                invoke_judge_on_appeal,
                model,
                judge,
                startup_idea,
                roast_panel,
                debate_result,
                appeal_text,
                memory_context,
                run_config,
                resolved_targets,
                experiment_context,
            ): judge
            for judge in JUDGE_ORDER
        }
        results: dict[str, Verdict] = {}
        for future in concurrent.futures.as_completed(future_to_judge):
            judge = future_to_judge[future]
            try:
                results[judge] = future.result()
            except Exception as exc:
                raise ValueError(f"{judge} judge failed during appeal: {exc}") from exc

    revised_verdicts = [results[judge] for judge in JUDGE_ORDER]
    revised_panel = RoastPanel(verdicts=revised_verdicts)
    revised_synthesis, revised_structured = synthesize_appeal(
        model=model,
        startup_idea=startup_idea,
        original_panel=roast_panel,
        revised_panel=revised_panel,
        original_synthesis=debate_result.get("final_synthesis"),
        appeal_text=appeal_text,
        experiment_context=experiment_context,
        run_config=build_run_config(
            "appeal-synthesis",
            tags=["phase:appeal", "step:synthesis"],
            metadata={
                "idea_fingerprint": idea_fingerprint(startup_idea),
                "appeal_fingerprint": idea_fingerprint(appeal_text),
            },
        ),
    )
    return AppealResult(
        revised_panel=revised_panel,
        revised_synthesis=revised_synthesis,
        revised_structured_synthesis=revised_structured,
        target_judges=resolved_targets,
        evidence_outcomes=tuple(
            appeal_judge_outcomes(
                roast_panel,
                revised_panel,
                resolved_targets,
                experiment_context=experiment_context,
            )
        ),
    )
