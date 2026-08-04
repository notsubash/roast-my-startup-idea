from judges.schemas import Verdict
from memory.models import IdeaRecord

# ponytail: show latest two in sidebar; full chain still available via expander.
SIDEBAR_VERSION_TAIL = 2


def lineage_root_id(record: IdeaRecord, by_id: dict[str, IdeaRecord]) -> str:
    current = record
    seen = {current.id}
    while current.parent_id and current.parent_id in by_id:
        parent = by_id[current.parent_id]
        if parent.id in seen:
            break
        seen.add(parent.id)
        current = parent
    return current.id


def group_by_lineage(records: list[IdeaRecord]) -> list[list[IdeaRecord]]:
    if not records:
        return []
    by_id = {record.id: record for record in records}
    groups: dict[str, list[IdeaRecord]] = {}
    for record in records:
        root = lineage_root_id(record, by_id)
        groups.setdefault(root, []).append(record)
    grouped = [sorted(group, key=lambda item: item.version) for group in groups.values()]
    grouped.sort(key=lambda group: max(item.created_at for item in group), reverse=True)
    return grouped


def _addressed_status(prior: Verdict, current: Verdict) -> str:
    # ponytail: Phase 1 — no "addressed/resolved" from score rise (needs Phase 3 evidence links).
    same_concern = prior.key_concern.strip().lower() == current.key_concern.strip().lower()
    score_or_verdict_moved = current.score != prior.score or current.verdict != prior.verdict
    if not same_concern:
        return "Concern changed"
    if score_or_verdict_moved:
        return "Argument changed"
    return "Unchanged"


def concern_addressed_status(prior: Verdict, current: Verdict) -> str:
    return _addressed_status(prior, current)


def recommended_fix_status(prior: Verdict, current: Verdict) -> str | None:
    if not (prior.recommended_fix or "").strip():
        return None
    return _addressed_status(prior, current)


def fix_status_label(status: str) -> str:
    if status == "Concern changed":
        return "Status unclear"
    return status


def sidebar_lineage_versions(
    lineage: list[IdeaRecord],
) -> tuple[list[IdeaRecord], list[IdeaRecord]]:
    """Return (visible tail, hidden older versions) for sidebar rendering."""
    if len(lineage) <= SIDEBAR_VERSION_TAIL:
        return lineage, []
    return lineage[-SIDEBAR_VERSION_TAIL:], lineage[:-SIDEBAR_VERSION_TAIL]
