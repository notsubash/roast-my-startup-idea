"""Deterministic review-eligibility guards for Phase 4 triggers.

ponytail: boolean predicates only; thresholds (age, strength, count) calibrate against human labels later.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from validation.schemas import (
    Evidence,
    Experiment,
    ReviewEligibility,
    SuggestedAssist,
    WorksheetVersion,
)

_REASON_LABELS = {
    "meaningful_new_evidence": "New evidence landed since the last look.",
    "completed_experiment": "An experiment finished. Update beliefs before drifting.",
    "worksheet_version_changed": "The pitch changed since the last review run.",
    "weekly_due": "Weekly cadence is due. Open with what changed, not a pep talk.",
}


def _as_utc(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=UTC)
    return value.astimezone(UTC)


def _parse_iso(raw: str | None) -> datetime | None:
    if not raw:
        return None
    try:
        stamp = datetime.fromisoformat(raw)
    except ValueError:
        return None
    return _as_utc(stamp)


def evidence_stamp(item: Evidence) -> datetime | None:
    """Prefer occurred_at; fall back to created_at so undated logs still trigger."""
    return _as_utc(item.occurred_at) or _as_utc(item.created_at)


def experiment_completion_stamp(exp: Experiment) -> datetime | None:
    """Prefer completed_at, then due/start dates, then created_at."""
    return (
        _as_utc(exp.completed_at)
        or _parse_iso(exp.due_date)
        or _parse_iso(exp.start_date)
        or _as_utc(exp.created_at)
    )


def experiment_activity_stamp(exp: Experiment) -> datetime | None:
    if exp.status == "completed":
        return experiment_completion_stamp(exp)
    return _as_utc(exp.created_at) or _parse_iso(exp.start_date) or _parse_iso(exp.due_date)


def meaningful_new_evidence(
    evidence: list[Evidence],
    *,
    since: datetime | None = None,
    min_count: int = 1,
) -> bool:
    """True when at least min_count evidence items exist after `since` (or any if since is None)."""
    if since is None:
        return len(evidence) >= min_count
    count = 0
    for item in evidence:
        stamp = evidence_stamp(item)
        if stamp is None:
            continue
        if stamp >= since:
            count += 1
    return count >= min_count


def completed_experiment_since(
    experiments: list[Experiment],
    *,
    since: datetime | None = None,
) -> bool:
    for exp in experiments:
        if exp.status != "completed":
            continue
        if since is None:
            return True
        stamp = experiment_completion_stamp(exp)
        if stamp is None:
            continue
        if stamp >= since:
            return True
    return False


def worksheet_version_changed(
    current: WorksheetVersion | None,
    *,
    baseline_version_id: str | None,
) -> bool:
    if current is None or not baseline_version_id:
        return False
    return current.id != baseline_version_id


def weekly_cadence_due(
    *,
    enabled: bool,
    last_weekly_review_at: datetime | None,
    now: datetime | None = None,
    period_days: int = 7,
) -> bool:
    if not enabled:
        return False
    clock = now or datetime.now(UTC)
    if last_weekly_review_at is None:
        return True
    stamp = last_weekly_review_at
    if stamp.tzinfo is None:
        stamp = stamp.replace(tzinfo=UTC)
    return stamp <= clock - timedelta(days=period_days)


def build_eligibility_fingerprint(
    *,
    evidence: list[Evidence],
    experiments: list[Experiment],
    current_version: WorksheetVersion | None,
    baseline_version_id: str | None,
    weekly_due: bool,
    last_weekly_review_at: datetime | None,
    cutoff: datetime,
) -> str:
    """Concrete markers so dismissing one event set does not hide a later same-kind event."""
    parts: list[str] = []
    recent_evidence = sorted(
        e.id for e in evidence if (stamp := evidence_stamp(e)) is not None and stamp >= cutoff
    )
    if recent_evidence:
        parts.append(f"ev:{recent_evidence[-1]}:{len(recent_evidence)}")
    recent_completed = sorted(
        e.id
        for e in experiments
        if e.status == "completed"
        and (stamp := experiment_completion_stamp(e)) is not None
        and stamp >= cutoff
    )
    if recent_completed:
        parts.append(f"xp:{recent_completed[-1]}:{len(recent_completed)}")
    if (
        current_version is not None
        and baseline_version_id
        and current_version.id != baseline_version_id
    ):
        parts.append(f"ver:{current_version.id}")
    if weekly_due:
        weekly_marker = (
            last_weekly_review_at.isoformat() if last_weekly_review_at is not None else "never"
        )
        parts.append(f"weekly:{weekly_marker}")
    return "|".join(parts)


def evaluate_review_eligibility(
    *,
    evidence: list[Evidence],
    experiments: list[Experiment],
    current_version: WorksheetVersion | None,
    baseline_version_id: str | None = None,
    since: datetime | None = None,
    lookback_days: int = 7,
    weekly_cadence: bool = False,
    last_weekly_review_at: datetime | None = None,
) -> ReviewEligibility:
    cutoff = since or (datetime.now(UTC) - timedelta(days=lookback_days))
    has_evidence = meaningful_new_evidence(evidence, since=cutoff)
    has_experiment = completed_experiment_since(experiments, since=cutoff)
    version_changed = worksheet_version_changed(
        current_version, baseline_version_id=baseline_version_id
    )
    due = weekly_cadence_due(
        enabled=weekly_cadence,
        last_weekly_review_at=last_weekly_review_at,
    )
    reasons: list[str] = []
    if has_evidence:
        reasons.append("meaningful_new_evidence")
    if has_experiment:
        reasons.append("completed_experiment")
    if version_changed:
        reasons.append("worksheet_version_changed")
    if due:
        reasons.append("weekly_due")

    suggested: SuggestedAssist | None = None
    if reasons:
        suggested = "weekly_review"

    fingerprint = build_eligibility_fingerprint(
        evidence=evidence,
        experiments=experiments,
        current_version=current_version,
        baseline_version_id=baseline_version_id,
        weekly_due=due,
        last_weekly_review_at=last_weekly_review_at,
        cutoff=cutoff,
    )

    return ReviewEligibility(
        meaningful_new_evidence=has_evidence,
        completed_experiment=has_experiment,
        worksheet_version_changed=version_changed,
        weekly_due=due,
        eligible=bool(reasons),
        reasons=reasons,
        reason_labels=[_REASON_LABELS[r] for r in reasons if r in _REASON_LABELS],
        suggested_assist=suggested,
        fingerprint=fingerprint,
    )
