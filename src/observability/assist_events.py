"""Assist funnel events for Phase 2/5 conversion metrics."""

from __future__ import annotations

from datetime import UTC, datetime
import json
import logging
from typing import Any
from uuid import uuid4

logger = logging.getLogger(__name__)


def log_assist_event(
    *,
    workspace_id: str,
    assist_type: str,
    outcome: str,
    object_type: str | None = None,
    object_id: str | None = None,
    source_run_id: str | None = None,
    estimated_cost_usd: float | None = None,
    total_seconds: float | None = None,
) -> dict[str, Any]:
    """Log assist funnel. On accepted outcomes, optional cost/latency supports cost-per-saved-action."""
    payload: dict[str, Any] = {
        "event": "assist_funnel",
        "workspace_id": workspace_id,
        "assist_type": assist_type,
        "outcome": outcome,
        "object_type": object_type,
        "object_id": object_id,
        "at": datetime.now(UTC).isoformat(),
    }
    if source_run_id:
        payload["source_run_id"] = source_run_id
    if estimated_cost_usd is not None:
        payload["estimated_cost_usd"] = estimated_cost_usd
    if total_seconds is not None:
        payload["total_seconds"] = total_seconds
    if outcome == "accepted" and (estimated_cost_usd is not None or total_seconds is not None):
        payload["cost_per_saved_action"] = {
            "estimated_cost_usd": estimated_cost_usd,
            "total_seconds": total_seconds,
        }
    logger.info("assist_event %s", json.dumps(payload, sort_keys=True))
    return payload


def new_event_id() -> str:
    return str(uuid4())
