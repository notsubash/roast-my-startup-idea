from __future__ import annotations

from datetime import UTC, datetime
from typing import TYPE_CHECKING

from idea_context import unwrap_user_idea
from judges.synthesis import synthesis_compact_summary
from memory.models import IdeaRecord

if TYPE_CHECKING:
    from validation.schemas import Evidence


def _truncate(text: str, limit: int) -> str:
    text = " ".join(text.split())
    if len(text) <= limit:
        return text
    return text[: limit - 3].rstrip() + "..."


def _as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def build_iteration_context(
    *,
    prior_concerns: list[tuple[str, str]],
    evidence: list[Evidence],
    since: datetime | None = None,
    max_chars: int = 1200,
) -> str:
    """Compact prior-criticism + Case delta for parent-linked re-reviews."""
    if not prior_concerns and not evidence and since is None:
        return ""

    lines = [
        "This pitch is a revision after a prior review. "
        "Call out whether the founder addressed prior criticism.",
    ]
    if prior_concerns:
        joined = "; ".join(
            f"{judge}: {_truncate(concern, 160)}" for judge, concern in prior_concerns[:5]
        )
        lines.append(f"Prior key concerns: {joined}")

    # When `since` is set, only count dated evidence after that instant — do not
    # fall back to the full ledger (that mislabels pre-parent rows as "since").
    if since is not None:
        since_utc = _as_utc(since)
        new_evidence = [
            item
            for item in evidence
            if item.occurred_at is not None and _as_utc(item.occurred_at) > since_utc
        ]
    else:
        new_evidence = evidence
    if new_evidence:
        lines.append(f"Case evidence since last review ({len(new_evidence)} items):")
        for item in new_evidence[:5]:
            lines.append(f"- {item.type}: {_truncate(item.content, 180)}")
    else:
        lines.append("Case evidence since last review: none logged yet.")

    return _truncate("\n".join(lines), max_chars)


def build_memory_context(records: list[IdeaRecord], *, max_chars: int = 1800) -> str:
    """Build compact prior-idea context for judge prompts.

    Full debate transcripts intentionally stay out of prompts; local models need
    concise signals like prior ideas, score trends, and recurring concerns.
    """
    if not records:
        return ""

    lines = [
        "The user has submitted prior startup ideas. Use this only to judge progress, repeated risks, and whether this pitch addresses earlier criticism.",
    ]

    for idx, record in enumerate(records, start=1):
        scores = [verdict.score for verdict in record.roast_panel.verdicts]
        average = sum(scores) / len(scores)
        concerns = "; ".join(
            f"{verdict.judge.value}: {verdict.key_concern}"
            for verdict in record.roast_panel.verdicts[:3]
        )
        synthesis = synthesis_compact_summary(record.debate_result)

        lines.extend(
            [
                f"{idx}. {record.created_at.date()} | avg {average:.1f}/10 | {_truncate(unwrap_user_idea(record.idea_text), 220)}",
                f"   Key concerns: {_truncate(concerns, 420)}",
                f"   Prior synthesis: {_truncate(synthesis, 300)}",
            ]
        )

        if record.appeal_text:
            lines.append(f"   Prior appeal: {_truncate(record.appeal_text, 220)}")
        if record.revised_synthesis:
            lines.append(f"   Revised synthesis: {_truncate(record.revised_synthesis, 260)}")

    context = "\n".join(lines)
    return _truncate(context, max_chars)
