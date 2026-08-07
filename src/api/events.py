"""Convert internal pipeline events into frontend-safe SSE envelopes."""

from datetime import UTC, datetime
from typing import Any

from api.schemas import ApiEventEnvelope
from events import (
    DebateCompleted,
    DebateMessagePublished,
    DebateRoundStarted,
    DebateSpeakerThinking,
    DebateSynthesisPublished,
    DebateTokenDelta,
    JudgesDispatched,
    JudgeVerdictCompleted,
    PhaseStarted,
    PipelineCompleted,
    PipelineEvent,
    RevoteJudgeCompleted,
    RevoteStarted,
    RoastPanelCompleted,
    RunMetrics,
)
from research.service import ResearchContext, research_context_payload
from verification import panel_quality_for_api


def _camel_to_snake(name: str) -> str:
    chars: list[str] = []
    for index, char in enumerate(name):
        if char.isupper() and index > 0:
            chars.append("_")
        chars.append(char.lower())
    return "".join(chars)


def pipeline_event_type(event: PipelineEvent) -> str:
    if isinstance(event, PipelineCompleted):
        return "run_completed"
    if isinstance(event, RunMetrics):
        return "run_metrics"
    return _camel_to_snake(type(event).__name__)


def pipeline_event_payload(event: PipelineEvent) -> dict[str, Any]:
    if isinstance(event, PhaseStarted):
        return {"phase": event.phase}
    if isinstance(event, JudgesDispatched):
        return {"total": event.total}
    if isinstance(event, JudgeVerdictCompleted):
        return {
            "judge": event.judge,
            "verdict": event.verdict.model_dump(mode="json"),
            "completed": event.completed,
            "total": event.total,
        }
    if isinstance(event, RoastPanelCompleted):
        return {
            "panel": event.panel.model_dump(mode="json"),
            "degenerate_panel": event.degenerate_panel,
        }
    if isinstance(event, DebateRoundStarted):
        return {"round": event.round}
    if isinstance(event, DebateSpeakerThinking):
        return {"judge": event.judge, "round": event.round}
    if isinstance(event, DebateTokenDelta):
        return {
            "speaker": event.speaker,
            "round": event.round,
            "delta": event.delta,
        }
    if isinstance(event, DebateMessagePublished):
        return {
            "speaker": event.speaker,
            "round": event.round,
            "content": event.content,
        }
    if isinstance(event, DebateSynthesisPublished):
        return {"content": event.content}
    if isinstance(event, RevoteStarted):
        return {"total": event.total}
    if isinstance(event, RevoteJudgeCompleted):
        payload: dict[str, Any] = {
            "judge": event.judge,
            "verdict": event.verdict.model_dump(mode="json"),
            "original_score": event.original_score,
            "completed": event.completed,
            "total": event.total,
        }
        if event.kept_original:
            payload["kept_original"] = True
            payload["change_reason"] = event.change_reason or "Re-vote failed; kept original score"
        elif event.change_reason:
            payload["change_reason"] = event.change_reason
        elif event.verdict.score != event.original_score:
            reason = (event.verdict.evidence_to_change_verdict or "").strip()
            if reason:
                payload["change_reason"] = reason
        return payload
    if isinstance(event, DebateCompleted):
        return {
            "debate_messages": event.debate_messages,
            "final_synthesis": event.final_synthesis,
            "structured_synthesis": event.structured_synthesis,
            "initial_verdicts": event.initial_verdicts,
            "revised_verdicts": event.revised_verdicts,
        }
    if isinstance(event, PipelineCompleted):
        debate_result = event.debate_result or {}
        roast_panel = event.roast_panel.model_dump(mode="json")
        revised = debate_result.get("revised_verdicts")
        verdicts = (
            revised if isinstance(revised, list) and revised else roast_panel.get("verdicts", [])
        )
        return {
            "roast_panel": roast_panel,
            "debate_result": event.debate_result,
            "panel_quality": panel_quality_for_api(verdicts),
        }
    if isinstance(event, RunMetrics):
        return event.as_dict()
    raise TypeError(f"Unsupported pipeline event: {type(event)!r}")


def to_api_envelope(
    event: PipelineEvent,
    *,
    run_id: str,
    sequence: int,
    created_at: datetime | None = None,
) -> ApiEventEnvelope:
    return ApiEventEnvelope(
        type=pipeline_event_type(event),
        run_id=run_id,
        sequence=sequence,
        payload=pipeline_event_payload(event),
        created_at=created_at or datetime.now(UTC),
    )


def run_failed_envelope(
    *,
    run_id: str,
    sequence: int,
    message: str,
    recoverable: bool = True,
    created_at: datetime | None = None,
) -> ApiEventEnvelope:
    return ApiEventEnvelope(
        type="run_failed",
        run_id=run_id,
        sequence=sequence,
        payload={"message": message, "recoverable": recoverable},
        created_at=created_at or datetime.now(UTC),
    )


def run_cancelled_envelope(
    *,
    run_id: str,
    sequence: int,
    message: str = "Run cancelled.",
    created_at: datetime | None = None,
) -> ApiEventEnvelope:
    return ApiEventEnvelope(
        type="run_cancelled",
        run_id=run_id,
        sequence=sequence,
        payload={"message": message},
        created_at=created_at or datetime.now(UTC),
    )


def research_findings_envelope(
    *,
    run_id: str,
    sequence: int,
    context: ResearchContext,
    created_at: datetime | None = None,
) -> ApiEventEnvelope:
    return ApiEventEnvelope(
        type="research_findings",
        run_id=run_id,
        sequence=sequence,
        payload=research_context_payload(context),
        created_at=created_at or datetime.now(UTC),
    )


def stream_connected_envelope(
    *,
    run_id: str,
    sequence: int = 0,
    created_at: datetime | None = None,
) -> ApiEventEnvelope:
    return ApiEventEnvelope(
        type="stream_connected",
        run_id=run_id,
        sequence=sequence,
        payload={"status": "connected"},
        created_at=created_at or datetime.now(UTC),
    )
