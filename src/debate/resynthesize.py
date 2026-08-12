"""Re-run moderator synthesis on a completed debate without re-debating."""

from __future__ import annotations

from typing import Any

from debate.nodes import make_moderator_node


def build_moderator_state_for_resynthesis(
    *,
    startup_idea: str,
    roast_panel: dict[str, Any],
    debate_result: dict[str, Any],
) -> dict[str, Any]:
    """Rebuild moderator node input from persisted run payload."""
    messages = debate_result.get("debate_messages") or []
    if not isinstance(messages, list):
        messages = []
    # Drop prior moderator turns so the new call isn't biased by prose fallback text.
    judge_messages = [
        msg
        for msg in messages
        if isinstance(msg, dict) and msg.get("speaker") != "moderator"
    ]

    panel_verdicts = roast_panel.get("verdicts") if isinstance(roast_panel, dict) else None
    if not isinstance(panel_verdicts, list):
        panel_verdicts = []

    initial = debate_result.get("initial_verdicts")
    if not isinstance(initial, list) or not initial:
        initial = panel_verdicts

    revised = debate_result.get("revised_verdicts")
    verdicts = revised if isinstance(revised, list) and revised else panel_verdicts

    round_num = 1
    for msg in judge_messages:
        try:
            round_num = max(round_num, int(msg.get("round") or 1))
        except (TypeError, ValueError):
            continue

    return {
        "startup_idea": startup_idea,
        "verdicts": verdicts,
        "initial_verdicts": initial,
        "debate_messages": judge_messages,
        "round": round_num,
    }


def resynthesize_moderator(model: Any, state: dict[str, Any]) -> dict[str, Any]:
    """Invoke moderator node; returns final_synthesis + structured_synthesis fields."""
    result = make_moderator_node(model)(state)
    return {
        "final_synthesis": result.get("final_synthesis"),
        "structured_synthesis": result.get("structured_synthesis"),
    }
