"""Deterministic stage + Case memory blocks for Phase 4 assists.

ponytail: pure functions over already-loaded Case rows; no LLM, no writes.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from hashlib import sha256

from validation.eligibility import evidence_stamp, experiment_activity_stamp
from validation.schemas import (
    Assumption,
    BeliefUpdate,
    Evidence,
    Experiment,
    FounderConstraints,
    MemoryCitation,
    MemoryInfluence,
    StageSnapshot,
    ValidationStage,
)


def _truncate(text: str, limit: int) -> str:
    cleaned = " ".join(text.split())
    if len(cleaned) <= limit:
        return cleaned
    return cleaned[: limit - 1].rstrip() + "…"


def _as_utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def stable_cross_idea_id(line: str) -> str:
    digest = sha256(line.encode("utf-8")).hexdigest()[:12]
    return f"cross:{digest}"


def constraints_prompt_block(constraints: FounderConstraints | None) -> str:
    if constraints is None:
        return "Founder constraints: not set; prefer the cheapest decisive test."
    parts: list[str] = []
    if constraints.hours_per_week is not None:
        parts.append(f"{constraints.hours_per_week:g} h/week")
    if constraints.budget_dollars is not None:
        parts.append(f"${constraints.budget_dollars:g} budget")
    if constraints.access:
        parts.append(f"access={constraints.access}")
    if constraints.risk_tolerance:
        parts.append(f"risk={constraints.risk_tolerance}")
    if constraints.business_model:
        parts.append(f"model={_truncate(constraints.business_model, 80)}")
    if not parts:
        return "Founder constraints: not set; prefer the cheapest decisive test."
    return "Founder constraints (personalize effort/method; do not invent resources): " + "; ".join(
        parts
    )


def _assumption_has_evidence(assumption_id: str, evidence: list[Evidence]) -> bool:
    for item in evidence:
        for link in item.assumption_links:
            if link.assumption_id == assumption_id:
                return True
    return False


def build_stage_snapshot(
    *,
    assumptions: list[Assumption],
    evidence: list[Evidence],
    experiments: list[Experiment],
    belief_updates: list[BeliefUpdate],
    assist_events: list[dict],
    focus_stage: ValidationStage | None = None,
    constraints: FounderConstraints | None = None,
    cross_idea_lines: list[str] | None = None,
    stale_days: int = 14,
) -> StageSnapshot:
    """Assemble stage-aware context + inspectable memory from Case state."""
    excluded = set(constraints.excluded_memory_ids if constraints else [])
    now = datetime.now(UTC)
    stale_cutoff = now - timedelta(days=stale_days)

    active = next((e for e in experiments if e.status == "active"), None) or next(
        (e for e in experiments if e.status == "planned"), None
    )
    untested = [a for a in assumptions if a.status in ("untested", "testing")]
    gaps = [a for a in untested if not _assumption_has_evidence(a.id, evidence)]

    citations: list[MemoryCitation] = []
    unresolved: list[str] = []

    if active and active.id not in excluded:
        bar = active.pass_fail_threshold or active.hypothesis
        unresolved.append(_truncate(f"{active.title}: {bar}", 160))
        citations.append(
            MemoryCitation(
                kind="experiment",
                id=active.id,
                label=_truncate(active.title, 120),
                influence="Active/planned experiment shapes the next proof step.",
            )
        )

    for assumption in gaps[:5]:
        if assumption.id in excluded:
            continue
        citations.append(
            MemoryCitation(
                kind="assumption",
                id=assumption.id,
                label=_truncate(assumption.statement, 120),
                influence="Untested assumption with no linked evidence.",
            )
        )

    for item in evidence[:8]:
        if item.id in excluded:
            continue
        stamp = evidence_stamp(item)
        if stamp is not None and stamp < stale_cutoff and not item.assumption_links:
            continue
        citations.append(
            MemoryCitation(
                kind="evidence",
                id=item.id,
                label=_truncate(item.content, 120),
                influence=f"Logged {item.type} ({item.strength}) evidence.",
            )
        )

    for belief in belief_updates[:8]:
        if belief.id in excluded:
            continue
        citations.append(
            MemoryCitation(
                kind="belief",
                id=belief.id,
                label=_truncate(f"{belief.kind}: {belief.rationale}", 120),
                influence="Prior founder-confirmed belief update.",
            )
        )

    accepted: list[str] = []
    rejected: list[str] = []
    for event in assist_events[:30]:
        event_id = str(event.get("id") or "")
        if event_id and event_id in excluded:
            continue
        outcome = event.get("outcome")
        assist_type = event.get("assist_type") or "assist"
        label = f"{assist_type}:{outcome}"
        if outcome == "accepted":
            accepted.append(label)
            if event_id:
                citations.append(
                    MemoryCitation(
                        kind="assist_event",
                        id=event_id,
                        label=label,
                        influence="Founder previously accepted this assist proposal.",
                    )
                )
        elif outcome == "rejected":
            rejected.append(label)
            if event_id:
                citations.append(
                    MemoryCitation(
                        kind="assist_event",
                        id=event_id,
                        label=label,
                        influence="Founder previously rejected this assist; avoid repeating.",
                    )
                )

    for line in cross_idea_lines or []:
        cid = stable_cross_idea_id(line)
        if cid in excluded:
            continue
        citations.append(
            MemoryCitation(
                kind="cross_idea",
                id=cid,
                label=_truncate(line, 120),
                influence="Prior-idea pattern (explicit cross-idea consent).",
            )
        )

    citations = citations[:12]

    summary_parts: list[str] = []
    resolved = [b for b in belief_updates if b.kind in ("strengthened", "weakened", "reframed")]
    if resolved:
        summary_parts.append(
            f"{len(resolved)} belief update(s) on record; latest: "
            + _truncate(resolved[0].rationale, 100)
        )
    if unresolved:
        summary_parts.append("Open proof bars: " + "; ".join(unresolved[:3]))
    if gaps:
        summary_parts.append(f"{len(gaps)} untested assumption(s) lack linked evidence.")
    if rejected:
        summary_parts.append(
            "Recently rejected assists (do not re-propose): " + ", ".join(rejected[:3])
        )
    if accepted:
        summary_parts.append("Recently accepted assists: " + ", ".join(accepted[:3]))
    if not summary_parts:
        summary_parts.append("No prior Case memory yet; coach from checklist only.")

    memory = MemoryInfluence(
        summary=_truncate(" ".join(summary_parts), 1800),
        citations=citations,
        excluded_ids=sorted(excluded),
    )

    lines = [
        f"Focus stage: {focus_stage or 'unknown'}",
        f"Active experiment: {active.title if active else 'none'}",
        f"Untested assumptions: {len(untested)}; evidence gaps: {len(gaps)}",
        constraints_prompt_block(constraints),
        "Case memory summary:",
        memory.summary,
    ]
    if unresolved:
        lines.append("Unresolved proof bars:")
        lines.extend(f"- {bar}" for bar in unresolved[:5])
    if rejected:
        lines.append("Do not re-ask rejected proposals: " + ", ".join(rejected[:5]))
    if citations:
        lines.append("Influencing prior state (cite only these if you lean on memory):")
        for cite in citations[:8]:
            lines.append(f"- [{cite.kind}:{cite.id}] {cite.label} — {cite.influence}")

    return StageSnapshot(
        focus_stage=focus_stage,
        active_experiment_title=active.title if active else None,
        untested_assumption_count=len(untested),
        evidence_gap_count=len(gaps),
        recent_accepted=accepted[:5],
        recent_rejected=rejected[:5],
        unresolved_proof_bars=unresolved[:5],
        prompt_block=_truncate("\n".join(lines), 3800),
        memory=memory,
    )


def state_change_lines(
    *,
    evidence: list[Evidence],
    experiments: list[Experiment],
    belief_updates: list[BeliefUpdate],
    days: int = 7,
) -> list[str]:
    """What moved in the review window — weekly opens on this, not encouragement."""
    cutoff = datetime.now(UTC) - timedelta(days=days)
    changes: list[str] = []
    for item in evidence:
        stamp = evidence_stamp(item)
        if stamp is not None and stamp >= cutoff:
            changes.append(f"Evidence: {_truncate(item.content, 100)}")
    for exp in experiments:
        stamp = experiment_activity_stamp(exp)
        if stamp is None or stamp < cutoff:
            continue
        if exp.status == "completed":
            changes.append(f"Completed experiment: {_truncate(exp.title, 100)}")
        elif exp.status in ("active", "planned"):
            changes.append(f"Open experiment: {_truncate(exp.title, 100)}")
    for belief in belief_updates:
        stamp = _as_utc(belief.created_at)
        if stamp is not None and stamp >= cutoff:
            changes.append(f"Belief {belief.kind}: {_truncate(belief.rationale, 100)}")
    return changes[:8]


def cross_idea_insight_lines(records: list, *, max_lines: int = 3) -> list[str]:
    """Compact recurring-concern lines from prior ideas (requires founder consent)."""
    lines: list[str] = []
    for record in records[:max_lines]:
        try:
            concerns = "; ".join(
                f"{v.judge.value}: {_truncate(v.key_concern, 80)}"
                for v in record.roast_panel.verdicts[:2]
            )
            if concerns:
                lines.append(concerns)
        except Exception:
            continue
    return lines
