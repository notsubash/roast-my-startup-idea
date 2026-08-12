import json
import logging
import re
import time
from typing import Any

from jinja2 import Environment, FileSystemLoader
from langchain_core.messages import AIMessage
from langgraph.config import get_stream_writer
from pydantic import BaseModel

from config import DEBATE_PERSONAS, JUDGE_ORDER, PROMPTS_DIR
from debate.revote import roast_panel_from_state_verdicts, run_revote
from idea_context import wrap_user_idea
from judges.confidence import guard_confidence_dimensions
from judges.schemas import Verdict
from judges.synthesis import Synthesis, synthesis_to_prose
from llm_resilience import call_with_llm_retry, is_transient_llm_error
from observability.metrics import RunMetricsCollector

template_env = Environment(loader=FileSystemLoader(PROMPTS_DIR))
logger = logging.getLogger(__name__)

# Nested Synthesis often misses tool_calls on DeepSeek; json_mode is the salvage path.
_STRUCTURED_SYNTHESIS_METHODS = ("function_calling", "json_mode")


def _response_text(response: Any) -> str:
    content = getattr(response, "content", response)
    if isinstance(content, str):
        return content.strip()
    return str(content).strip()


def _parse_json_object(content: str) -> dict | None:
    raw = content.strip()
    if not raw:
        return None
    # Strip common ```json fences before parsing.
    fenced = re.match(r"^```(?:json)?\s*([\s\S]*?)\s*```$", raw, re.I)
    if fenced:
        raw = fenced.group(1).strip()
    try:
        data = json.loads(raw)
        return data if isinstance(data, dict) else None
    except json.JSONDecodeError:
        pass
    match = re.search(r"\{[\s\S]*\}", raw)
    if not match:
        return None
    try:
        data = json.loads(match.group(0))
    except json.JSONDecodeError:
        return None
    return data if isinstance(data, dict) else None


def _bind_structured_synthesis(model: Any, *, method: str) -> Any:
    """Bind Synthesis structured output; degrade kwargs for picky runtimes."""
    factory = model.with_structured_output
    for kwargs in (
        {"method": method, "include_raw": True},
        {"include_raw": True},
        {},
    ):
        try:
            return factory(Synthesis, **kwargs)
        except TypeError:
            continue
    return factory(Synthesis)


def _tool_args_from_raw(raw: Any) -> dict | None:
    calls = getattr(raw, "tool_calls", None)
    if isinstance(calls, list) and calls:
        first = calls[0]
        args = first.get("args") if isinstance(first, dict) else getattr(first, "args", None)
        if isinstance(args, dict):
            return args
        if isinstance(args, str):
            parsed = _parse_json_object(args)
            if parsed is not None:
                return parsed
    additional = getattr(raw, "additional_kwargs", None) or {}
    if isinstance(additional, dict):
        fn = additional.get("function_call") or additional.get("tool_calls")
        if isinstance(fn, dict):
            args = fn.get("arguments") or fn.get("args")
            if isinstance(args, dict):
                return args
            if isinstance(args, str):
                return _parse_json_object(args)
    return None


def _coerce_structured_synthesis(payload: Any) -> tuple[Synthesis | None, Any | None]:
    """Turn with_structured_output payloads (incl. include_raw) into Synthesis."""
    if payload is None:
        return None, None
    if isinstance(payload, Synthesis):
        return payload, payload
    if isinstance(payload, BaseModel):
        return Synthesis.model_validate(payload.model_dump()), payload

    # include_raw=True → {"raw", "parsed", "parsing_error"}
    if isinstance(payload, dict) and "raw" in payload and "parsed" in payload:
        raw = payload.get("raw")
        parsed = payload.get("parsed")
        if parsed is not None:
            return Synthesis.model_validate(parsed), raw
        for candidate in (
            _tool_args_from_raw(raw),
            _parse_json_object(_response_text(raw)),
        ):
            if candidate is not None:
                return Synthesis.model_validate(candidate), raw
        err = payload.get("parsing_error")
        if isinstance(err, BaseException):
            raise err
        return None, raw

    if isinstance(payload, dict):
        return Synthesis.model_validate(payload), payload
    return None, payload


def _chunk_delta(chunk: Any) -> str:
    content = getattr(chunk, "content", chunk)
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts: list[str] = []
        for block in content:
            if isinstance(block, str):
                parts.append(block)
            elif isinstance(block, dict) and block.get("type") == "text":
                parts.append(str(block.get("text", "")))
        return "".join(parts)
    return str(content) if content else ""


def _collect_stream_chunks(stream, messages: list[dict]) -> tuple[str, Any | None, list[str]]:
    """Buffer a model stream; only emit after the full response arrives."""
    parts: list[str] = []
    last_chunk: Any | None = None
    for chunk in stream(messages):
        last_chunk = chunk
        delta = _chunk_delta(chunk)
        if delta:
            parts.append(delta)
    return "".join(parts).strip(), last_chunk, parts


def _emit_debate_tokens(
    writer,
    *,
    speaker: str,
    round_num: int | None,
    parts: list[str],
) -> None:
    # ponytail: coalesce tiny stream chunks; ceiling ~80 chars/event keeps UI lively
    # without flooding SSE/SQLite (upgrade: true mid-stream emit from the model).
    buf: list[str] = []
    size = 0
    for delta in parts:
        if not delta:
            continue
        buf.append(delta)
        size += len(delta)
        if size >= 80:
            writer(
                {
                    "type": "debate_token",
                    "speaker": speaker,
                    "round": round_num,
                    "delta": "".join(buf),
                }
            )
            buf = []
            size = 0
    if buf:
        writer(
            {
                "type": "debate_token",
                "speaker": speaker,
                "round": round_num,
                "delta": "".join(buf),
            }
        )


def _stream_model_text(
    model: Any,
    messages: list[dict],
    *,
    speaker: str | None = None,
    round_num: int | None = None,
    metrics: RunMetricsCollector | None = None,
    call_label: str | None = None,
) -> str:
    """Stream LLM output; emit debate_token custom events when inside a graph node."""
    started_at = time.perf_counter()
    prompt_text = messages[0]["content"] if messages else ""
    label = call_label or speaker or "debate"
    retry_label = f"debate {label}"
    writer = get_stream_writer()
    stream = getattr(model, "stream", None)

    def _record(response: Any | None, output_text: str) -> str:
        if metrics is not None:
            metrics.record_debate(
                label,
                seconds=time.perf_counter() - started_at,
                response=response,
                prompt_text=prompt_text,
                output_text=output_text,
            )
        return output_text

    if stream is not None:
        last_error: BaseException | None = None
        for attempt in range(3):
            try:
                text, last_chunk, parts = _collect_stream_chunks(stream, messages)
                if writer and speaker is not None and parts:
                    _emit_debate_tokens(
                        writer,
                        speaker=speaker,
                        round_num=round_num,
                        parts=parts,
                    )
                return _record(last_chunk, text)
            except Exception as exc:
                if not is_transient_llm_error(exc):
                    raise
                last_error = exc
                if attempt + 1 >= 3:
                    break
                delay = 0.5 * (attempt + 1)
                logger.warning(
                    "%s stream failed (%s); retrying in %.1fs (%d/3)",
                    retry_label,
                    exc,
                    delay,
                    attempt + 2,
                )
                time.sleep(delay)

        logger.warning(
            "%s stream failed after retries (%s); falling back to invoke",
            retry_label,
            last_error,
        )

    def _invoke_once() -> str:
        response = model.invoke(messages)
        text = _response_text(response)
        if writer and speaker is not None and text:
            writer(
                {
                    "type": "debate_token",
                    "speaker": speaker,
                    "round": round_num,
                    "delta": text,
                }
            )
        return _record(response, text)

    return call_with_llm_retry(_invoke_once, label=f"{retry_label} invoke")


def _own_verdict(state: dict, judge: str) -> dict | None:
    for verdict in state["verdicts"]:
        if verdict["judge"] == judge:
            return verdict
    return None


def _debate_transcript_for_speaker(state: dict) -> str:
    """Round 1 sees recent context; later rounds see full transcript to curb repetition."""
    messages = state["debate_messages"]
    if not messages:
        return "No debate messages yet."
    pool = messages if state["round"] >= 2 else messages[-8:]
    return "\n".join(f"Round {msg['round']}: {msg['speaker']}: {msg['content']}" for msg in pool)


def make_speaker_node(judge: str, model: Any, metrics: RunMetricsCollector | None = None):
    def speaker_node(state: dict) -> dict:
        # ponytail: LangGraph get_stream_writer + stream_mode="custom" in service.py
        # streams tokens mid-node; graph still owns routing.
        content = _stream_model_text(
            model,
            [
                {
                    "role": "user",
                    "content": template_env.get_template("speaker_node_prompt.jinja2").render(
                        judge=judge,
                        state=state,
                        persona=DEBATE_PERSONAS[judge],
                        startup_idea=wrap_user_idea(state["startup_idea"]),
                        own_verdict=json.dumps(_own_verdict(state, judge), indent=2),
                        other_verdicts=json.dumps(
                            [
                                v
                                for v in state["verdicts"]
                                if (v.get("judge") if isinstance(v, dict) else None) != judge
                            ],
                            indent=2,
                        ),
                        recent_transcript=_debate_transcript_for_speaker(state),
                        round=state["round"],
                        max_rounds=state["max_rounds"],
                    ),
                }
            ],
            speaker=judge,
            round_num=state["round"],
            metrics=metrics,
        )

        return {
            "debate_messages": [{"speaker": judge, "round": state["round"], "content": content}],
            "current_speaker_idx": JUDGE_ORDER.index(judge) + 1,
        }

    return speaker_node


def _format_verdicts_readable(verdicts: list[dict]) -> str:
    parts = []
    for v in verdicts:
        parts.append(
            f"- {v['judge'].upper()} ({v['verdict']}, {v['score']}/10): "
            f"{v.get('key_concern', 'N/A')}"
        )
    return "\n".join(parts)


def _invoke_plain_synthesis(model: Any, prompt: str) -> tuple[str, Any]:
    def _invoke_once() -> tuple[str, Any]:
        response = model.invoke([{"role": "user", "content": prompt}])
        return _response_text(response), response

    return call_with_llm_retry(_invoke_once, label="moderator synthesis")


def _invoke_structured_synthesis(model: Any, prompt: str) -> tuple[Synthesis | None, Any | None]:
    structured_factory = getattr(model, "with_structured_output", None)
    if structured_factory is None:
        return None, None
    # Root cause: DeepSeek often skips tool_calls for nested Synthesis → parser returns None.
    # Identical function_calling retries burn cost; ladder is tool-call → content JSON salvage →
    # json_mode → prose. Ceiling: 2 structured calls before prose.
    last_error: BaseException | None = None
    for method in _STRUCTURED_SYNTHESIS_METHODS:
        # DeepSeek json_object mode requires the literal word "json" in the user prompt.
        content = (
            f"{prompt}\n\nRespond with a JSON object that matches the schema."
            if method == "json_mode"
            else prompt
        )
        messages = [{"role": "user", "content": content}]
        try:
            structured_model = _bind_structured_synthesis(model, method=method)

            def _invoke_once(bound=structured_model, msgs=messages):
                return bound.invoke(msgs)

            payload = call_with_llm_retry(
                _invoke_once, label=f"moderator synthesis ({method})"
            )
            synthesis, metrics_response = _coerce_structured_synthesis(payload)
            if synthesis is not None:
                return synthesis, metrics_response
            last_error = ValueError(f"{method} returned unparseable structured output")
            logger.warning(
                "Moderator structured synthesis failed (%s): %s",
                method,
                last_error,
            )
        except Exception as exc:
            # Transport blips already retried inside call_with_llm_retry; try next method.
            last_error = exc
            logger.warning(
                "Moderator structured synthesis failed (%s): %s",
                method,
                exc,
            )
    logger.warning(
        "Moderator structured synthesis exhausted methods; falling back to prose (%s)",
        last_error,
    )
    return None, None


def _render_moderator_prompt(template_name: str, state: dict, transcript: str) -> str:
    panel = _format_verdicts_readable(state["verdicts"])
    initial_raw = state.get("initial_verdicts") or state["verdicts"]
    initial = _format_verdicts_readable(initial_raw)
    return template_env.get_template(template_name).render(
        state=state,
        startup_idea=wrap_user_idea(state["startup_idea"]),
        panel_verdicts=panel,
        initial_verdicts=initial,
        scores_moved=initial != panel,
        transcript=transcript,
    )


def make_moderator_node(model: Any, metrics: RunMetricsCollector | None = None):
    def moderator_node(state: dict) -> dict:
        transcript = "\n".join(
            f"Round {msg['round']}: {msg['speaker']}: {msg['content']}"
            for msg in state["debate_messages"]
        )

        prompt = _render_moderator_prompt("moderator_node_prompt.jinja2", state, transcript)
        started_at = time.perf_counter()

        structured, structured_response = _invoke_structured_synthesis(model, prompt)
        if structured is not None:
            try:
                verdicts = [Verdict.model_validate(v) for v in state["verdicts"]]
                guarded = guard_confidence_dimensions(
                    structured.model_dump(mode="json"),
                    verdicts,
                )
                structured = Synthesis.model_validate(guarded)
            except Exception:
                logger.warning("Confidence guardrails failed; using raw synthesis", exc_info=True)
            synthesis = synthesis_to_prose(structured)
            response_payload = structured
            metrics_response = structured_response
            metrics_prompt = prompt
        else:
            # ponytail: second LLM call only when structured output fails; ceiling is 2x moderator cost.
            prose_prompt = _render_moderator_prompt(
                "moderator_node_prose_prompt.jinja2", state, transcript
            )
            synthesis, metrics_response = _invoke_plain_synthesis(model, prose_prompt)
            response_payload = None
            metrics_prompt = prose_prompt

        if metrics is not None:
            metrics.record_debate(
                "moderator",
                seconds=time.perf_counter() - started_at,
                response=metrics_response,
                prompt_text=metrics_prompt,
                output_text=synthesis,
            )

        return {
            "final_synthesis": synthesis,
            "structured_synthesis": (
                response_payload.model_dump() if response_payload is not None else None
            ),
            "debate_messages": [
                {"speaker": "moderator", "round": state["round"], "content": synthesis}
            ],
            "messages": [AIMessage(content=synthesis)],
        }

    return moderator_node


def make_revote_node(
    model: Any,
    metrics: RunMetricsCollector | None = None,
    abort_check=None,
):
    def revote_node(state: dict) -> dict:
        roast_panel = roast_panel_from_state_verdicts(state["initial_verdicts"])
        revised_panel = run_revote(
            model,
            state["startup_idea"],
            roast_panel,
            state["debate_messages"],
            metrics=metrics,
            abort_check=abort_check,
        )
        return {"verdicts": [v.model_dump() for v in revised_panel.verdicts]}

    return revote_node
