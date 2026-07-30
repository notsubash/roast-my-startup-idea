"""Deterministic review-eligibility guards for later Phase 4 triggers.

ponytail: boolean predicates only; Phase 5 calibrates thresholds (age, strength, count).
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from validation.schemas import Evidence, Experiment, ReviewEligibility, WorksheetVersion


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
        stamp = item.occurred_at
        if stamp is None:
            # Undated evidence does not count toward time-window eligibility.
            continue
        if stamp.tzinfo is None:
            stamp = stamp.replace(tzinfo=UTC)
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
        # Require a dated field so undated completed rows do not always fire Phase 4.
        stamped = False
        for raw in (exp.due_date, exp.start_date):
            if not raw:
                continue
            try:
                stamp = datetime.fromisoformat(raw)
            except ValueError:
                continue
            stamped = True
            if stamp.tzinfo is None:
                stamp = stamp.replace(tzinfo=UTC)
            if stamp >= since:
                return True
        if not stamped:
            continue
    return False


def worksheet_version_changed(
    current: WorksheetVersion | None,
    *,
    baseline_version_id: str | None,
) -> bool:
    if current is None or not baseline_version_id:
        return False
    return current.id != baseline_version_id


def evaluate_review_eligibility(
    *,
    evidence: list[Evidence],
    experiments: list[Experiment],
    current_version: WorksheetVersion | None,
    baseline_version_id: str | None = None,
    since: datetime | None = None,
    lookback_days: int = 7,
) -> ReviewEligibility:
    cutoff = since or (datetime.now(UTC) - timedelta(days=lookback_days))
    has_evidence = meaningful_new_evidence(evidence, since=cutoff)
    has_experiment = completed_experiment_since(experiments, since=cutoff)
    version_changed = worksheet_version_changed(
        current_version, baseline_version_id=baseline_version_id
    )
    reasons: list[str] = []
    if has_evidence:
        reasons.append("meaningful_new_evidence")
    if has_experiment:
        reasons.append("completed_experiment")
    if version_changed:
        reasons.append("worksheet_version_changed")
    return ReviewEligibility(
        meaningful_new_evidence=has_evidence,
        completed_experiment=has_experiment,
        worksheet_version_changed=version_changed,
        eligible=bool(reasons),
        reasons=reasons,
    )
