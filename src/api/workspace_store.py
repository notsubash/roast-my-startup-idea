"""SQLite-backed workspace persistence."""

from __future__ import annotations

from datetime import UTC, datetime
import json
import sqlite3
import threading
from uuid import uuid4

from config import PROJECT_ROOT
from validation.belief import belief_drafts_from_links, merge_assumption_ids, require_cited_state
from validation.compose import compose_generated_document
from validation.lifecycle import compute_lifecycle
from validation.provenance import finalize_writeback_provenance
from validation.readiness import evaluate_readiness
from validation.schemas import (
    AiProvenance,
    Assumption,
    AssumptionLinkProposal,
    BeliefUpdate,
    CreateAssumptionRequest,
    CreateBeliefUpdateRequest,
    CreateEvidenceRequest,
    CreateExperimentRequest,
    CreateInterviewRequest,
    Evidence,
    Experiment,
    FounderConstraints,
    IdeaWorksheet,
    InterviewNote,
    InterviewQuestion,
    UpdateAssumptionRequest,
    UpdateEvidenceRequest,
    UpdateExperimentRequest,
    UpdateInterviewRequest,
    WorksheetVersion,
    Workspace,
    WorkspaceLifecycle,
    WorkspaceListItem,
)
from validation.versioning import (
    build_change_summary,
    compute_worksheet_diff,
    should_create_version,
    validate_minor_edit,
)

_SCHEMA = """
CREATE TABLE IF NOT EXISTS workspaces (
    id TEXT PRIMARY KEY,
    lifecycle TEXT NOT NULL DEFAULT 'draft',
    current_version_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS worksheet_versions (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id),
    version INTEGER NOT NULL,
    parent_version_id TEXT,
    worksheet_json TEXT NOT NULL,
    generated_document TEXT NOT NULL,
    change_summary TEXT,
    created_at TEXT NOT NULL,
    UNIQUE(workspace_id, version)
);

CREATE TABLE IF NOT EXISTS assumptions (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id),
    statement TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'demand',
    status TEXT NOT NULL DEFAULT 'untested',
    confidence REAL NOT NULL DEFAULT 0.0,
    disconfirming_criteria TEXT,
    worksheet_version_id TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TEXT
);

CREATE TABLE IF NOT EXISTS workspace_runs (
    run_id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    worksheet_version_id TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_worksheet_versions_workspace
    ON worksheet_versions (workspace_id, version DESC);
CREATE INDEX IF NOT EXISTS idx_assumptions_workspace
    ON assumptions (workspace_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_workspace_runs_workspace
    ON workspace_runs (workspace_id);

CREATE TABLE IF NOT EXISTS run_handoffs (
    run_id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    handoff_json TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS experiments (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id),
    title TEXT NOT NULL,
    hypothesis TEXT NOT NULL,
    assumption_id TEXT,
    method TEXT,
    target TEXT,
    pass_fail_threshold TEXT,
    start_date TEXT,
    due_date TEXT,
    result TEXT,
    decision TEXT NOT NULL DEFAULT 'pending',
    status TEXT NOT NULL DEFAULT 'planned',
    worksheet_version_id TEXT,
    created_at TEXT
);

CREATE TABLE IF NOT EXISTS evidence (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id),
    type TEXT NOT NULL,
    strength TEXT NOT NULL DEFAULT 'weak',
    source TEXT,
    content TEXT NOT NULL,
    occurred_at TEXT,
    assumption_ids_json TEXT NOT NULL DEFAULT '[]',
    experiment_id TEXT,
    interview_id TEXT,
    worksheet_version_id TEXT,
    created_at TEXT
);

CREATE TABLE IF NOT EXISTS interview_notes (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL REFERENCES workspaces(id),
    person_label TEXT NOT NULL,
    segment TEXT,
    occurred_at TEXT,
    context TEXT,
    notes TEXT NOT NULL,
    quotes_json TEXT NOT NULL DEFAULT '[]',
    workaround TEXT,
    pain_cost TEXT,
    objections TEXT,
    assumption_ids_json TEXT NOT NULL DEFAULT '[]',
    ai_summary TEXT,
    created_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_experiments_workspace
    ON experiments (workspace_id);
CREATE INDEX IF NOT EXISTS idx_evidence_workspace
    ON evidence (workspace_id);
CREATE INDEX IF NOT EXISTS idx_interview_notes_workspace
    ON interview_notes (workspace_id);

CREATE TABLE IF NOT EXISTS assist_events (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    assist_type TEXT NOT NULL,
    outcome TEXT NOT NULL,
    object_type TEXT,
    object_id TEXT,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_assist_events_workspace
    ON assist_events (workspace_id, assist_type);

CREATE TABLE IF NOT EXISTS belief_updates (
    id TEXT PRIMARY KEY,
    workspace_id TEXT NOT NULL,
    assumption_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    rationale TEXT NOT NULL,
    evidence_ids_json TEXT NOT NULL DEFAULT '[]',
    experiment_id TEXT,
    worksheet_version_id TEXT,
    run_id TEXT,
    ai_provenance_json TEXT,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_belief_updates_workspace
    ON belief_updates (workspace_id, created_at DESC);
"""


class WorkspaceStore:
    class VersionConflictError(ValueError):
        """Raised when base_version_id does not match current worksheet version."""

        pass

    def __init__(self, db_path=None) -> None:
        self.db_path = db_path or PROJECT_ROOT / "data" / "workspaces.db"
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._conn = sqlite3.connect(self.db_path, check_same_thread=False)
        self._conn.execute("PRAGMA journal_mode=WAL")
        self._conn.executescript(_SCHEMA)
        self._migrate_experiments_version_column()
        self._migrate_created_at_columns()
        self._migrate_phase2_columns()
        self._migrate_phase3_columns()
        self._migrate_phase4_columns()
        self._migrate_phase5_columns()
        self._conn.commit()

    def _migrate_experiments_version_column(self) -> None:
        try:
            self._conn.execute("ALTER TABLE experiments ADD COLUMN worksheet_version_id TEXT")
        except sqlite3.OperationalError:
            pass

    def _migrate_created_at_columns(self) -> None:
        for table in ("assumptions", "experiments", "evidence", "interview_notes"):
            try:
                self._conn.execute(f"ALTER TABLE {table} ADD COLUMN created_at TEXT")
            except sqlite3.OperationalError:
                pass

    def _migrate_phase2_columns(self) -> None:
        for table in ("assumptions", "experiments", "evidence", "interview_notes"):
            try:
                self._conn.execute(f"ALTER TABLE {table} ADD COLUMN ai_provenance_json TEXT")
            except sqlite3.OperationalError:
                pass
        try:
            self._conn.execute("ALTER TABLE interview_notes ADD COLUMN planned_questions_json TEXT")
        except sqlite3.OperationalError:
            pass

    def _migrate_phase3_columns(self) -> None:
        try:
            self._conn.execute("ALTER TABLE evidence ADD COLUMN assumption_links_json TEXT")
        except sqlite3.OperationalError:
            pass

    def _migrate_phase4_columns(self) -> None:
        for col, decl in (
            ("founder_constraints_json", "TEXT"),
            ("last_weekly_review_at", "TEXT"),
        ):
            try:
                self._conn.execute(f"ALTER TABLE workspaces ADD COLUMN {col} {decl}")
            except sqlite3.OperationalError:
                pass
        try:
            self._conn.execute("ALTER TABLE experiments ADD COLUMN completed_at TEXT")
        except sqlite3.OperationalError:
            pass

    def _migrate_phase5_columns(self) -> None:
        try:
            self._conn.execute("ALTER TABLE evidence ADD COLUMN interview_id TEXT")
        except sqlite3.OperationalError:
            pass
        # ponytail: version-keyed extract cache only; upgrade if concurrent extract UIs appear.
        self._conn.execute(
            """
            CREATE TABLE IF NOT EXISTS extract_assumption_cache (
                workspace_id TEXT NOT NULL,
                worksheet_version_id TEXT NOT NULL,
                drafts_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                PRIMARY KEY (workspace_id, worksheet_version_id)
            )
            """
        )

    @staticmethod
    def _dump_provenance(value: AiProvenance | None) -> str | None:
        return value.model_dump_json() if value is not None else None

    @staticmethod
    def _load_provenance(raw: str | None) -> AiProvenance | None:
        if not raw:
            return None
        return AiProvenance.model_validate_json(raw)

    @staticmethod
    def _dump_assumption_links(links: list[AssumptionLinkProposal]) -> str:
        return json.dumps([link.model_dump(mode="json") for link in links])

    @staticmethod
    def _load_assumption_links(raw: str | None) -> list[AssumptionLinkProposal]:
        if not raw:
            return []
        data = json.loads(raw)
        if not isinstance(data, list):
            return []
        return [AssumptionLinkProposal.model_validate(item) for item in data]

    @staticmethod
    def _dump_planned_questions(questions: list[InterviewQuestion]) -> str:
        return json.dumps([q.model_dump() for q in questions])

    @staticmethod
    def _load_planned_questions(raw: str | None) -> list[InterviewQuestion]:
        if not raw:
            return []
        items = json.loads(raw)
        return [InterviewQuestion.model_validate(item) for item in items]

    def record_assist_event(
        self,
        workspace_id: str,
        *,
        assist_type: str,
        outcome: str,
        object_type: str | None = None,
        object_id: str | None = None,
    ) -> str:
        event_id = str(uuid4())
        now = datetime.now(UTC).isoformat()
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO assist_events
                    (id, workspace_id, assist_type, outcome, object_type, object_id, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (event_id, workspace_id, assist_type, outcome, object_type, object_id, now),
            )
            self._conn.commit()
        return event_id

    def get_extract_assumption_cache(
        self, workspace_id: str, worksheet_version_id: str
    ) -> list[Assumption] | None:
        with self._lock:
            row = self._conn.execute(
                """
                SELECT drafts_json FROM extract_assumption_cache
                WHERE workspace_id = ? AND worksheet_version_id = ?
                """,
                (workspace_id, worksheet_version_id),
            ).fetchone()
        if not row:
            return None
        data = json.loads(row[0] or "[]")
        if not isinstance(data, list):
            return None
        return [Assumption.model_validate(item) for item in data]

    def set_extract_assumption_cache(
        self,
        workspace_id: str,
        worksheet_version_id: str,
        drafts: list[Assumption],
    ) -> None:
        now = datetime.now(UTC).isoformat()
        payload = json.dumps([a.model_dump(mode="json") for a in drafts])
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO extract_assumption_cache
                    (workspace_id, worksheet_version_id, drafts_json, created_at)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(workspace_id, worksheet_version_id) DO UPDATE SET
                    drafts_json = excluded.drafts_json,
                    created_at = excluded.created_at
                """,
                (workspace_id, worksheet_version_id, payload, now),
            )
            self._conn.commit()

    def list_assist_events(
        self,
        workspace_id: str,
        *,
        limit: int = 40,
    ) -> list[dict]:
        with self._lock:
            rows = self._conn.execute(
                """
                SELECT id, assist_type, outcome, object_type, object_id, created_at
                FROM assist_events
                WHERE workspace_id = ?
                ORDER BY created_at DESC
                LIMIT ?
                """,
                (workspace_id, limit),
            ).fetchall()
        return [
            {
                "id": row[0],
                "assist_type": row[1],
                "outcome": row[2],
                "object_type": row[3],
                "object_id": row[4],
                "created_at": row[5],
            }
            for row in rows
        ]

    def get_founder_constraints(self, workspace_id: str) -> FounderConstraints:
        with self._lock:
            row = self._conn.execute(
                "SELECT founder_constraints_json FROM workspaces WHERE id = ?",
                (workspace_id,),
            ).fetchone()
        if row is None or not row[0]:
            return FounderConstraints()
        return FounderConstraints.model_validate_json(row[0])

    def set_founder_constraints(
        self, workspace_id: str, constraints: FounderConstraints
    ) -> FounderConstraints:
        now = datetime.now(UTC).isoformat()
        payload = constraints.model_dump_json()
        with self._lock:
            cur = self._conn.execute(
                """
                UPDATE workspaces
                SET founder_constraints_json = ?, updated_at = ?
                WHERE id = ?
                """,
                (payload, now, workspace_id),
            )
            if cur.rowcount == 0:
                raise ValueError("workspace not found")
            self._conn.commit()
        return constraints

    def get_last_weekly_review_at(self, workspace_id: str) -> datetime | None:
        with self._lock:
            row = self._conn.execute(
                "SELECT last_weekly_review_at FROM workspaces WHERE id = ?",
                (workspace_id,),
            ).fetchone()
        if row is None or not row[0]:
            return None
        return datetime.fromisoformat(row[0])

    def touch_weekly_review(self, workspace_id: str) -> datetime:
        now = datetime.now(UTC)
        with self._lock:
            self._conn.execute(
                """
                UPDATE workspaces
                SET last_weekly_review_at = ?, updated_at = ?
                WHERE id = ?
                """,
                (now.isoformat(), now.isoformat(), workspace_id),
            )
            self._conn.commit()
        return now

    def create_workspace(
        self, worksheet: IdeaWorksheet
    ) -> tuple[Workspace, WorksheetVersion, Assumption]:
        now = datetime.now(UTC)
        workspace_id = str(uuid4())
        version_id = str(uuid4())
        assumption_id = str(uuid4())
        generated = compose_generated_document(worksheet)

        with self._lock:
            self._conn.execute(
                """
                INSERT INTO workspaces (id, lifecycle, current_version_id, created_at, updated_at)
                VALUES (?, 'draft', ?, ?, ?)
                """,
                (workspace_id, version_id, now.isoformat(), now.isoformat()),
            )
            self._conn.execute(
                """
                INSERT INTO worksheet_versions
                    (id, workspace_id, version, parent_version_id, worksheet_json,
                     generated_document, change_summary, created_at)
                VALUES (?, ?, 1, NULL, ?, ?, NULL, ?)
                """,
                (
                    version_id,
                    workspace_id,
                    worksheet.model_dump_json(),
                    generated,
                    now.isoformat(),
                ),
            )
            self._conn.execute(
                """
                INSERT INTO assumptions
                    (id, workspace_id, statement, type, status, confidence,
                     disconfirming_criteria, worksheet_version_id, sort_order, created_at)
                VALUES (?, ?, ?, 'demand', 'untested', 0.0, ?, ?, 0, ?)
                """,
                (
                    assumption_id,
                    workspace_id,
                    worksheet.top_risky_assumption,
                    worksheet.disconfirming_evidence,
                    version_id,
                    now.isoformat(),
                ),
            )
            self._conn.commit()

        workspace = Workspace(
            id=workspace_id,
            lifecycle="draft",
            current_version_id=version_id,
            created_at=now,
            updated_at=now,
        )
        version = WorksheetVersion(
            id=version_id,
            workspace_id=workspace_id,
            version=1,
            worksheet=worksheet,
            generated_document=generated,
            created_at=now,
        )
        assumption = Assumption(
            id=assumption_id,
            workspace_id=workspace_id,
            statement=worksheet.top_risky_assumption,
            type="demand",
            disconfirming_criteria=worksheet.disconfirming_evidence,
            worksheet_version_id=version_id,
        )
        return workspace, version, assumption

    def list_workspaces(
        self, *, limit: int = 20, offset: int = 0
    ) -> tuple[list[WorkspaceListItem], int]:
        with self._lock:
            total = int(self._conn.execute("SELECT COUNT(*) FROM workspaces").fetchone()[0])
            rows = self._conn.execute(
                """
                SELECT w.id, w.lifecycle, w.created_at, w.updated_at, w.current_version_id,
                       (SELECT COUNT(*) FROM assumptions a WHERE a.workspace_id = w.id) AS assumption_count
                FROM workspaces w
                ORDER BY w.updated_at DESC
                LIMIT ? OFFSET ?
                """,
                (limit, offset),
            ).fetchall()

        items: list[WorkspaceListItem] = []
        for row in rows:
            ws_id, lifecycle, created_at, updated_at, version_id, assumption_count = row
            working_name = "Untitled"
            if version_id:
                with self._lock:
                    vrow = self._conn.execute(
                        "SELECT worksheet_json FROM worksheet_versions WHERE id = ?",
                        (version_id,),
                    ).fetchone()
                if vrow:
                    worksheet = IdeaWorksheet.model_validate_json(vrow[0])
                    working_name = worksheet.working_name
            items.append(
                WorkspaceListItem(
                    id=ws_id,
                    working_name=working_name,
                    lifecycle=lifecycle,
                    created_at=datetime.fromisoformat(created_at),
                    updated_at=datetime.fromisoformat(updated_at),
                    assumption_count=assumption_count,
                )
            )
        return items, total

    def get_workspace(self, workspace_id: str) -> Workspace | None:
        with self._lock:
            row = self._conn.execute(
                "SELECT id, lifecycle, current_version_id, created_at, updated_at FROM workspaces WHERE id = ?",
                (workspace_id,),
            ).fetchone()
        if row is None:
            return None
        return Workspace(
            id=row[0],
            lifecycle=row[1],
            current_version_id=row[2],
            created_at=datetime.fromisoformat(row[3]),
            updated_at=datetime.fromisoformat(row[4]),
        )

    def get_version(self, version_id: str) -> WorksheetVersion | None:
        with self._lock:
            row = self._conn.execute(
                """
                SELECT id, workspace_id, version, worksheet_json, generated_document,
                       change_summary, parent_version_id, created_at
                FROM worksheet_versions WHERE id = ?
                """,
                (version_id,),
            ).fetchone()
        if row is None:
            return None
        return self._row_to_version(row)

    def get_current_version(self, workspace_id: str) -> WorksheetVersion | None:
        workspace = self.get_workspace(workspace_id)
        if workspace is None or workspace.current_version_id is None:
            return None
        return self.get_version(workspace.current_version_id)

    def list_versions(self, workspace_id: str) -> list[WorksheetVersion]:
        with self._lock:
            rows = self._conn.execute(
                """
                SELECT id, workspace_id, version, worksheet_json, generated_document,
                       change_summary, parent_version_id, created_at
                FROM worksheet_versions
                WHERE workspace_id = ?
                ORDER BY version DESC
                """,
                (workspace_id,),
            ).fetchall()
        return [self._row_to_version(row) for row in rows]

    def save_worksheet(
        self,
        workspace_id: str,
        worksheet: IdeaWorksheet,
        *,
        minor_edit: bool = False,
        change_summary: str | None = None,
        base_version_id: str | None = None,
    ) -> tuple[WorksheetVersion, bool, list[dict]]:
        with self._lock:
            ws_row = self._conn.execute(
                "SELECT id FROM workspaces WHERE id = ?", (workspace_id,)
            ).fetchone()
            if ws_row is None:
                raise ValueError("workspace not found")

            current = self._get_current_version_locked(workspace_id)
            if current is None:
                raise ValueError("workspace not found")

            if base_version_id is not None and current.id != base_version_id:
                raise self.VersionConflictError(
                    "worksheet was updated elsewhere; refresh and retry"
                )

            diff = compute_worksheet_diff(current.worksheet, worksheet)
            if not diff:
                return current, False, []

            if minor_edit:
                validate_minor_edit(diff)

            create_new = should_create_version(diff, minor_edit=minor_edit)
            # ponytail: copy-on-write once roasted; in-place patch rewrites run history
            if not create_new and self._version_linked_to_run_locked(current.id):
                create_new = True
            summary = change_summary or build_change_summary(diff)
            generated = compose_generated_document(worksheet)
            now = datetime.now(UTC)

            if create_new:
                new_version_id = str(uuid4())
                next_num = current.version + 1
                try:
                    self._conn.execute(
                        """
                        INSERT INTO worksheet_versions
                            (id, workspace_id, version, parent_version_id, worksheet_json,
                             generated_document, change_summary, created_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            new_version_id,
                            workspace_id,
                            next_num,
                            current.id,
                            worksheet.model_dump_json(),
                            generated,
                            summary,
                            now.isoformat(),
                        ),
                    )
                    self._conn.execute(
                        """
                        UPDATE workspaces
                        SET current_version_id = ?, updated_at = ?
                        WHERE id = ?
                        """,
                        (new_version_id, now.isoformat(), workspace_id),
                    )
                    self._conn.commit()
                except sqlite3.IntegrityError as exc:
                    self._conn.rollback()
                    raise self.VersionConflictError("version conflict; refresh and retry") from exc
                version = WorksheetVersion(
                    id=new_version_id,
                    workspace_id=workspace_id,
                    version=next_num,
                    worksheet=worksheet,
                    generated_document=generated,
                    change_summary=summary,
                    parent_version_id=current.id,
                    created_at=now,
                )
            else:
                self._conn.execute(
                    """
                    UPDATE worksheet_versions
                    SET worksheet_json = ?, generated_document = ?
                    WHERE id = ?
                    """,
                    (worksheet.model_dump_json(), generated, current.id),
                )
                self._conn.execute(
                    "UPDATE workspaces SET updated_at = ? WHERE id = ?",
                    (now.isoformat(), workspace_id),
                )
                self._conn.commit()
                version = WorksheetVersion(
                    id=current.id,
                    workspace_id=workspace_id,
                    version=current.version,
                    worksheet=worksheet,
                    generated_document=generated,
                    change_summary=current.change_summary,
                    parent_version_id=current.parent_version_id,
                    created_at=current.created_at,
                )

        self.sync_lifecycle(workspace_id)
        return version, create_new, diff

    def _get_current_version_locked(self, workspace_id: str) -> WorksheetVersion | None:
        row = self._conn.execute(
            "SELECT current_version_id FROM workspaces WHERE id = ?", (workspace_id,)
        ).fetchone()
        if row is None or row[0] is None:
            return None
        vrow = self._conn.execute(
            """
            SELECT id, workspace_id, version, worksheet_json, generated_document,
                   change_summary, parent_version_id, created_at
            FROM worksheet_versions WHERE id = ?
            """,
            (row[0],),
        ).fetchone()
        return self._row_to_version(vrow) if vrow else None

    def _version_linked_to_run_locked(self, version_id: str) -> bool:
        row = self._conn.execute(
            "SELECT 1 FROM workspace_runs WHERE worksheet_version_id = ? LIMIT 1",
            (version_id,),
        ).fetchone()
        return row is not None

    def version_diff(
        self, workspace_id: str, from_version_id: str, to_version_id: str
    ) -> list[dict] | None:
        from_v = self.get_version(from_version_id)
        to_v = self.get_version(to_version_id)
        if (
            from_v is None
            or to_v is None
            or from_v.workspace_id != workspace_id
            or to_v.workspace_id != workspace_id
        ):
            return None
        return compute_worksheet_diff(from_v.worksheet, to_v.worksheet)

    def list_assumptions(self, workspace_id: str) -> list[Assumption]:
        with self._lock:
            rows = self._conn.execute(
                """
                SELECT id, workspace_id, statement, type, status, confidence,
                       disconfirming_criteria, worksheet_version_id, sort_order,
                       ai_provenance_json
                FROM assumptions WHERE workspace_id = ?
                ORDER BY sort_order
                """,
                (workspace_id,),
            ).fetchall()
        return [self._row_to_assumption(r) for r in rows]

    def update_lifecycle(
        self, workspace_id: str, lifecycle: WorkspaceLifecycle
    ) -> Workspace | None:
        now = datetime.now(UTC)
        with self._lock:
            cur = self._conn.execute(
                "UPDATE workspaces SET lifecycle = ?, updated_at = ? WHERE id = ?",
                (lifecycle, now.isoformat(), workspace_id),
            )
            self._conn.commit()
            if cur.rowcount == 0:
                return None
        return self.get_workspace(workspace_id)

    def touch_workspace(self, workspace_id: str) -> None:
        now = datetime.now(UTC)
        with self._lock:
            self._conn.execute(
                "UPDATE workspaces SET updated_at = ? WHERE id = ?",
                (now.isoformat(), workspace_id),
            )
            self._conn.commit()

    def list_activity_day_counts(self) -> dict[str, int]:
        """Day-bucketed validation actions for the contribution graph."""
        with self._lock:
            rows = self._conn.execute(
                """
                SELECT day, COUNT(*) AS n FROM (
                    SELECT substr(created_at, 1, 10) AS day FROM worksheet_versions
                    UNION ALL
                    SELECT substr(created_at, 1, 10) FROM run_handoffs
                    UNION ALL
                    SELECT substr(COALESCE(occurred_at, created_at), 1, 10)
                    FROM evidence
                    WHERE COALESCE(occurred_at, created_at) IS NOT NULL
                    UNION ALL
                    SELECT substr(COALESCE(occurred_at, created_at), 1, 10)
                    FROM interview_notes
                    WHERE COALESCE(occurred_at, created_at) IS NOT NULL
                    UNION ALL
                    SELECT substr(created_at, 1, 10) FROM assumptions
                    WHERE created_at IS NOT NULL
                    UNION ALL
                    SELECT substr(created_at, 1, 10) FROM experiments
                    WHERE created_at IS NOT NULL
                )
                WHERE day IS NOT NULL AND length(day) = 10
                GROUP BY day
                """
            ).fetchall()
        return {day: int(n) for day, n in rows}

    def insert_assumptions(
        self, workspace_id: str, assumptions: list[Assumption]
    ) -> list[Assumption]:
        with self._lock:
            existing = self._conn.execute(
                "SELECT COALESCE(MAX(sort_order), -1) FROM assumptions WHERE workspace_id = ?",
                (workspace_id,),
            ).fetchone()[0]
            next_order = int(existing) + 1
            saved: list[Assumption] = []
            now = datetime.now(UTC).isoformat()
            for item in assumptions:
                assumption_id = item.id or str(uuid4())
                provenance = finalize_writeback_provenance(item.ai_provenance)
                self._conn.execute(
                    """
                    INSERT INTO assumptions
                        (id, workspace_id, statement, type, status, confidence,
                         disconfirming_criteria, worksheet_version_id, sort_order, created_at,
                         ai_provenance_json)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        assumption_id,
                        workspace_id,
                        item.statement,
                        item.type,
                        item.status,
                        item.confidence,
                        item.disconfirming_criteria,
                        item.worksheet_version_id,
                        next_order,
                        now,
                        self._dump_provenance(provenance),
                    ),
                )
                saved.append(
                    item.model_copy(
                        update={
                            "id": assumption_id,
                            "sort_order": next_order,
                            "ai_provenance": provenance,
                        }
                    )
                )
                next_order += 1
            self._conn.commit()
        self.touch_workspace(workspace_id)
        self.sync_lifecycle(workspace_id)
        return saved

    def link_run(self, run_id: str, workspace_id: str, worksheet_version_id: str) -> None:
        with self._lock:
            self._conn.execute(
                """
                INSERT OR REPLACE INTO workspace_runs (run_id, workspace_id, worksheet_version_id)
                VALUES (?, ?, ?)
                """,
                (run_id, workspace_id, worksheet_version_id),
            )
            self._conn.commit()

    def get_run_link(self, run_id: str) -> tuple[str, str] | None:
        with self._lock:
            row = self._conn.execute(
                "SELECT workspace_id, worksheet_version_id FROM workspace_runs WHERE run_id = ?",
                (run_id,),
            ).fetchone()
        if row is None:
            return None
        return row[0], row[1]

    def count_runs(self, workspace_id: str) -> int:
        with self._lock:
            row = self._conn.execute(
                "SELECT COUNT(*) FROM workspace_runs WHERE workspace_id = ?",
                (workspace_id,),
            ).fetchone()
        return int(row[0]) if row else 0

    def list_run_ids(
        self, workspace_id: str, *, limit: int = 20, offset: int = 0
    ) -> tuple[list[str], int]:
        with self._lock:
            total = int(
                self._conn.execute(
                    "SELECT COUNT(*) FROM workspace_runs WHERE workspace_id = ?",
                    (workspace_id,),
                ).fetchone()[0]
            )
            rows = self._conn.execute(
                """
                SELECT run_id FROM workspace_runs
                WHERE workspace_id = ?
                ORDER BY rowid DESC
                LIMIT ? OFFSET ?
                """,
                (workspace_id, limit, offset),
            ).fetchall()
        return [row[0] for row in rows], total

    def save_run_handoff(self, run_id: str, workspace_id: str, items: list) -> None:
        from api.schemas import RunHandoffItem

        now = datetime.now(UTC).isoformat()
        payload = [RunHandoffItem.model_validate(item).model_dump() for item in items]
        with self._lock:
            self._conn.execute(
                """
                INSERT OR REPLACE INTO run_handoffs (run_id, workspace_id, handoff_json, created_at)
                VALUES (?, ?, ?, ?)
                """,
                (run_id, workspace_id, json.dumps(payload), now),
            )
            self._conn.commit()

    def get_run_handoff(self, run_id: str) -> tuple[str, list] | None:
        from api.schemas import RunHandoffItem

        with self._lock:
            row = self._conn.execute(
                "SELECT workspace_id, handoff_json FROM run_handoffs WHERE run_id = ?",
                (run_id,),
            ).fetchone()
        if row is None:
            return None
        workspace_id, handoff_json = row
        raw = json.loads(handoff_json)
        items = [RunHandoffItem.model_validate(item) for item in raw]
        return workspace_id, items

    def get_last_run_version_id(
        self, workspace_id: str, *, exclude_run_id: str | None = None
    ) -> str | None:
        with self._lock:
            if exclude_run_id:
                row = self._conn.execute(
                    """
                    SELECT worksheet_version_id FROM workspace_runs
                    WHERE workspace_id = ? AND run_id != ?
                    ORDER BY rowid DESC LIMIT 1
                    """,
                    (workspace_id, exclude_run_id),
                ).fetchone()
            else:
                row = self._conn.execute(
                    """
                    SELECT worksheet_version_id FROM workspace_runs
                    WHERE workspace_id = ?
                    ORDER BY rowid DESC LIMIT 1
                    """,
                    (workspace_id,),
                ).fetchone()
        return row[0] if row else None

    def worksheet_changed_since_last_run(self, workspace_id: str) -> bool:
        workspace = self.get_workspace(workspace_id)
        if workspace is None or workspace.current_version_id is None:
            return False
        last_version_id = self.get_last_run_version_id(workspace_id)
        if last_version_id is None:
            return False
        return last_version_id != workspace.current_version_id

    def _require_assumption_id(self, workspace_id: str, assumption_id: str | None) -> str | None:
        if assumption_id is None:
            return None
        if self.get_assumption(workspace_id, assumption_id) is None:
            raise ValueError(f"unknown assumption_id: {assumption_id}")
        return assumption_id

    def _require_assumption_ids(self, workspace_id: str, assumption_ids: list[str]) -> list[str]:
        if not assumption_ids:
            return []
        valid = {a.id for a in self.list_assumptions(workspace_id)}
        unknown = [aid for aid in assumption_ids if aid not in valid]
        if unknown:
            raise ValueError(f"unknown assumption_ids: {unknown}")
        return assumption_ids

    def get_assumption(self, workspace_id: str, assumption_id: str) -> Assumption | None:
        assumptions = self.list_assumptions(workspace_id)
        return next((a for a in assumptions if a.id == assumption_id), None)

    def create_assumption(self, workspace_id: str, body: CreateAssumptionRequest) -> Assumption:
        assumption_id = str(uuid4())
        version = self.get_current_version(workspace_id)
        version_id = body.worksheet_version_id or (version.id if version else None)
        provenance = finalize_writeback_provenance(body.ai_provenance)
        with self._lock:
            existing = self._conn.execute(
                "SELECT COALESCE(MAX(sort_order), -1) FROM assumptions WHERE workspace_id = ?",
                (workspace_id,),
            ).fetchone()[0]
            sort_order = int(existing) + 1
            now = datetime.now(UTC).isoformat()
            self._conn.execute(
                """
                INSERT INTO assumptions
                    (id, workspace_id, statement, type, status, confidence,
                     disconfirming_criteria, worksheet_version_id, sort_order, created_at,
                     ai_provenance_json)
                VALUES (?, ?, ?, ?, 'untested', 0.0, ?, ?, ?, ?, ?)
                """,
                (
                    assumption_id,
                    workspace_id,
                    body.statement,
                    body.type,
                    body.disconfirming_criteria,
                    version_id,
                    sort_order,
                    now,
                    self._dump_provenance(provenance),
                ),
            )
            self._conn.commit()
        self.touch_workspace(workspace_id)
        self.sync_lifecycle(workspace_id)
        if provenance is not None:
            self.record_assist_event(
                workspace_id,
                assist_type=provenance.assist_type,
                outcome="accepted",
                object_type="assumption",
                object_id=assumption_id,
            )
        return Assumption(
            id=assumption_id,
            workspace_id=workspace_id,
            statement=body.statement,
            type=body.type,
            disconfirming_criteria=body.disconfirming_criteria,
            worksheet_version_id=version_id,
            sort_order=sort_order,
            ai_provenance=provenance,
        )

    def update_assumption(
        self, workspace_id: str, assumption_id: str, body: UpdateAssumptionRequest
    ) -> Assumption | None:
        current = self.get_assumption(workspace_id, assumption_id)
        if current is None:
            return None
        patch = body.model_dump(exclude_unset=True)
        if "ai_provenance" in patch:
            patch["ai_provenance"] = finalize_writeback_provenance(body.ai_provenance)
        updated = current.model_copy(update={k: v for k, v in patch.items() if v is not None})
        with self._lock:
            self._conn.execute(
                """
                UPDATE assumptions
                SET statement = ?, type = ?, status = ?, confidence = ?,
                    disconfirming_criteria = ?, sort_order = ?, ai_provenance_json = ?
                WHERE id = ? AND workspace_id = ?
                """,
                (
                    updated.statement,
                    updated.type,
                    updated.status,
                    updated.confidence,
                    updated.disconfirming_criteria,
                    updated.sort_order,
                    self._dump_provenance(updated.ai_provenance),
                    assumption_id,
                    workspace_id,
                ),
            )
            self._conn.commit()
        self.touch_workspace(workspace_id)
        self.sync_lifecycle(workspace_id)
        return updated

    def delete_assumption(self, workspace_id: str, assumption_id: str) -> bool:
        with self._lock:
            cur = self._conn.execute(
                "DELETE FROM assumptions WHERE id = ? AND workspace_id = ?",
                (assumption_id, workspace_id),
            )
            self._conn.commit()
            deleted = cur.rowcount > 0
        if deleted:
            self.touch_workspace(workspace_id)
            self.sync_lifecycle(workspace_id)
        return deleted

    def list_experiments(self, workspace_id: str) -> list[Experiment]:
        with self._lock:
            rows = self._conn.execute(
                """
                SELECT id, workspace_id, title, hypothesis, assumption_id, method, target,
                       pass_fail_threshold, start_date, due_date, result, decision, status,
                       worksheet_version_id, ai_provenance_json, created_at, completed_at
                FROM experiments WHERE workspace_id = ?
                ORDER BY CASE status WHEN 'active' THEN 0 WHEN 'planned' THEN 1 ELSE 2 END,
                         title
                """,
                (workspace_id,),
            ).fetchall()
        return [self._row_to_experiment(r) for r in rows]

    def get_experiment(self, workspace_id: str, experiment_id: str) -> Experiment | None:
        with self._lock:
            row = self._conn.execute(
                """
                SELECT id, workspace_id, title, hypothesis, assumption_id, method, target,
                       pass_fail_threshold, start_date, due_date, result, decision, status,
                       worksheet_version_id, ai_provenance_json, created_at, completed_at
                FROM experiments WHERE id = ? AND workspace_id = ?
                """,
                (experiment_id, workspace_id),
            ).fetchone()
        return self._row_to_experiment(row) if row else None

    @staticmethod
    def _assumption_status_for_decision(decision: str) -> str | None:
        return {
            "continue": "supported",
            "revise": "testing",
            "pivot": "testing",
            "kill": "contradicted",
            "retest": "testing",
        }.get(decision)

    def _sync_assumption_from_experiment(self, workspace_id: str, experiment: Experiment) -> None:
        if experiment.assumption_id is None or experiment.status != "completed":
            return
        new_status = self._assumption_status_for_decision(experiment.decision)
        if new_status is None:
            return
        assumption = self.get_assumption(workspace_id, experiment.assumption_id)
        if assumption is None or assumption.status == new_status:
            return
        self.update_assumption(
            workspace_id,
            experiment.assumption_id,
            UpdateAssumptionRequest(status=new_status),  # type: ignore[arg-type]
        )

    def create_experiment(self, workspace_id: str, body: CreateExperimentRequest) -> Experiment:
        assumption_id = self._require_assumption_id(workspace_id, body.assumption_id)
        experiment_id = str(uuid4())
        version = self.get_current_version(workspace_id)
        version_id = version.id if version else None
        now = datetime.now(UTC).isoformat()
        provenance = finalize_writeback_provenance(body.ai_provenance)
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO experiments
                    (id, workspace_id, title, hypothesis, assumption_id, method, target,
                     pass_fail_threshold, start_date, due_date, result, decision, status,
                     worksheet_version_id, created_at, ai_provenance_json, completed_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'pending', ?, ?, ?, ?, ?)
                """,
                (
                    experiment_id,
                    workspace_id,
                    body.title,
                    body.hypothesis,
                    assumption_id,
                    body.method,
                    body.target,
                    body.pass_fail_threshold,
                    body.start_date,
                    body.due_date,
                    body.status,
                    version_id,
                    now,
                    self._dump_provenance(provenance),
                    now if body.status == "completed" else None,
                ),
            )
            self._conn.commit()
        self.touch_workspace(workspace_id)
        self.sync_lifecycle(workspace_id)
        if provenance is not None:
            self.record_assist_event(
                workspace_id,
                assist_type=provenance.assist_type,
                outcome="accepted",
                object_type="experiment",
                object_id=experiment_id,
            )
        return Experiment(
            id=experiment_id,
            workspace_id=workspace_id,
            title=body.title,
            hypothesis=body.hypothesis,
            assumption_id=assumption_id,
            method=body.method,
            target=body.target,
            pass_fail_threshold=body.pass_fail_threshold,
            start_date=body.start_date,
            due_date=body.due_date,
            status=body.status,
            worksheet_version_id=version_id,
            ai_provenance=provenance,
            created_at=datetime.fromisoformat(now),
            completed_at=datetime.fromisoformat(now) if body.status == "completed" else None,
        )

    def update_experiment(
        self, workspace_id: str, experiment_id: str, body: UpdateExperimentRequest
    ) -> Experiment | None:
        current = self.get_experiment(workspace_id, experiment_id)
        if current is None:
            return None
        patch = body.model_dump(exclude_unset=True)
        if "assumption_id" in patch:
            patch["assumption_id"] = self._require_assumption_id(
                workspace_id, patch["assumption_id"]
            )
        if "ai_provenance" in patch:
            patch["ai_provenance"] = finalize_writeback_provenance(body.ai_provenance)
        # Stamp completion time when status flips to completed; clear on reopen.
        if "status" in patch:
            if patch["status"] == "completed" and current.status != "completed":
                patch["completed_at"] = datetime.now(UTC)
            elif patch["status"] != "completed":
                patch["completed_at"] = None
        updated = current.model_copy(update=patch)
        with self._lock:
            self._conn.execute(
                """
                UPDATE experiments
                SET title = ?, hypothesis = ?, assumption_id = ?, method = ?, target = ?,
                    pass_fail_threshold = ?, start_date = ?, due_date = ?, result = ?,
                    decision = ?, status = ?, ai_provenance_json = ?, completed_at = ?
                WHERE id = ? AND workspace_id = ?
                """,
                (
                    updated.title,
                    updated.hypothesis,
                    updated.assumption_id,
                    updated.method,
                    updated.target,
                    updated.pass_fail_threshold,
                    updated.start_date,
                    updated.due_date,
                    updated.result,
                    updated.decision,
                    updated.status,
                    self._dump_provenance(updated.ai_provenance),
                    updated.completed_at.isoformat() if updated.completed_at else None,
                    experiment_id,
                    workspace_id,
                ),
            )
            self._conn.commit()
        self._sync_assumption_from_experiment(workspace_id, updated)
        self.touch_workspace(workspace_id)
        self.sync_lifecycle(workspace_id)
        return updated

    def delete_experiment(self, workspace_id: str, experiment_id: str) -> bool:
        with self._lock:
            cur = self._conn.execute(
                "DELETE FROM experiments WHERE id = ? AND workspace_id = ?",
                (experiment_id, workspace_id),
            )
            self._conn.commit()
            deleted = cur.rowcount > 0
        if deleted:
            self.touch_workspace(workspace_id)
            self.sync_lifecycle(workspace_id)
        return deleted

    def list_evidence(self, workspace_id: str) -> list[Evidence]:
        with self._lock:
            rows = self._conn.execute(
                """
                SELECT id, workspace_id, type, strength, source, content, occurred_at,
                       assumption_ids_json, experiment_id, worksheet_version_id,
                       ai_provenance_json, assumption_links_json, created_at, interview_id
                FROM evidence WHERE workspace_id = ?
                ORDER BY COALESCE(occurred_at, created_at) DESC, rowid DESC
                """,
                (workspace_id,),
            ).fetchall()
        return [self._row_to_evidence(r) for r in rows]

    def get_evidence(self, workspace_id: str, evidence_id: str) -> Evidence | None:
        with self._lock:
            row = self._conn.execute(
                """
                SELECT id, workspace_id, type, strength, source, content, occurred_at,
                       assumption_ids_json, experiment_id, worksheet_version_id,
                       ai_provenance_json, assumption_links_json, created_at, interview_id
                FROM evidence WHERE id = ? AND workspace_id = ?
                """,
                (evidence_id, workspace_id),
            ).fetchone()
        return self._row_to_evidence(row) if row else None

    def create_evidence(self, workspace_id: str, body: CreateEvidenceRequest) -> Evidence:
        links = list(body.assumption_links or [])
        assumption_ids = self._require_assumption_ids(
            workspace_id, merge_assumption_ids(body.assumption_ids, links)
        )
        # Drop links whose assumption was rejected by FK check.
        links = [link for link in links if link.assumption_id in assumption_ids]
        if body.interview_id and self.get_interview(workspace_id, body.interview_id) is None:
            raise ValueError(f"Unknown interview_id: {body.interview_id}")
        if body.type == "interview_quote" and not body.interview_id:
            raise ValueError("interview_quote evidence requires interview_id")
        if body.experiment_id and self.get_experiment(workspace_id, body.experiment_id) is None:
            raise ValueError(f"Unknown experiment_id: {body.experiment_id}")
        if body.type == "experiment_metric" and not body.experiment_id:
            raise ValueError("experiment_metric evidence requires experiment_id")
        evidence_id = str(uuid4())
        version = self.get_current_version(workspace_id)
        version_id = body.worksheet_version_id or (version.id if version else None)
        now_dt = datetime.now(UTC)
        now = now_dt.isoformat()
        occurred_at = body.occurred_at or now_dt
        occurred = occurred_at.isoformat()
        provenance = finalize_writeback_provenance(body.ai_provenance)
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO evidence
                    (id, workspace_id, type, strength, source, content, occurred_at,
                     assumption_ids_json, experiment_id, worksheet_version_id, created_at,
                     ai_provenance_json, assumption_links_json, interview_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    evidence_id,
                    workspace_id,
                    body.type,
                    body.strength,
                    body.source,
                    body.content,
                    occurred,
                    json.dumps(assumption_ids),
                    body.experiment_id,
                    version_id,
                    now,
                    self._dump_provenance(provenance),
                    self._dump_assumption_links(links),
                    body.interview_id,
                ),
            )
            self._conn.commit()
        self.touch_workspace(workspace_id)
        self.sync_lifecycle(workspace_id)
        if provenance is not None:
            self.record_assist_event(
                workspace_id,
                assist_type=provenance.assist_type,
                outcome="accepted",
                object_type="evidence",
                object_id=evidence_id,
            )
        evidence = Evidence(
            id=evidence_id,
            workspace_id=workspace_id,
            type=body.type,
            strength=body.strength,
            source=body.source,
            content=body.content,
            occurred_at=occurred_at,
            assumption_ids=assumption_ids,
            assumption_links=links,
            experiment_id=body.experiment_id,
            interview_id=body.interview_id,
            worksheet_version_id=version_id,
            ai_provenance=provenance,
            created_at=now_dt,
        )
        # Founder already confirmed links by saving evidence → emit belief events.
        for draft in belief_drafts_from_links(
            links,
            evidence_id=evidence_id,
            worksheet_version_id=version_id,
            experiment_id=body.experiment_id,
        ):
            if provenance is not None:
                draft = draft.model_copy(update={"ai_provenance": provenance})
            try:
                self.create_belief_update(workspace_id, draft)
            except ValueError as exc:
                raise ValueError(f"Could not record belief update: {exc}") from exc
        return evidence

    def update_evidence(
        self, workspace_id: str, evidence_id: str, body: UpdateEvidenceRequest
    ) -> Evidence | None:
        current = self.get_evidence(workspace_id, evidence_id)
        if current is None:
            return None
        patch = body.model_dump(exclude_unset=True)
        if "assumption_links" in patch:
            links = [
                AssumptionLinkProposal.model_validate(item) if isinstance(item, dict) else item
                for item in (patch["assumption_links"] or [])
            ]
            patch["assumption_links"] = links
            ids = patch.get("assumption_ids", current.assumption_ids)
            patch["assumption_ids"] = self._require_assumption_ids(
                workspace_id, merge_assumption_ids(ids or [], links)
            )
        elif "assumption_ids" in patch:
            patch["assumption_ids"] = self._require_assumption_ids(
                workspace_id, patch["assumption_ids"]
            )
        if "ai_provenance" in patch:
            patch["ai_provenance"] = finalize_writeback_provenance(body.ai_provenance)
        updated = current.model_copy(update=patch)
        occurred = updated.occurred_at.isoformat() if updated.occurred_at else None
        with self._lock:
            self._conn.execute(
                """
                UPDATE evidence
                SET type = ?, strength = ?, source = ?, content = ?, occurred_at = ?,
                    assumption_ids_json = ?, experiment_id = ?, ai_provenance_json = ?,
                    assumption_links_json = ?, interview_id = ?
                WHERE id = ? AND workspace_id = ?
                """,
                (
                    updated.type,
                    updated.strength,
                    updated.source,
                    updated.content,
                    occurred,
                    json.dumps(updated.assumption_ids),
                    updated.experiment_id,
                    self._dump_provenance(updated.ai_provenance),
                    self._dump_assumption_links(updated.assumption_links),
                    updated.interview_id,
                    evidence_id,
                    workspace_id,
                ),
            )
            self._conn.commit()
        self.touch_workspace(workspace_id)
        self.sync_lifecycle(workspace_id)
        if "assumption_links" in patch:
            prior_keys = {(link.assumption_id, link.direction) for link in current.assumption_links}
            new_links = [
                link
                for link in updated.assumption_links
                if (link.assumption_id, link.direction) not in prior_keys
            ]
            for draft in belief_drafts_from_links(
                new_links,
                evidence_id=evidence_id,
                worksheet_version_id=updated.worksheet_version_id,
                experiment_id=updated.experiment_id,
            ):
                if updated.ai_provenance is not None:
                    draft = draft.model_copy(update={"ai_provenance": updated.ai_provenance})
                try:
                    self.create_belief_update(workspace_id, draft)
                except ValueError as exc:
                    # ponytail: surface link→belief failures; do not silently drop founder intent.
                    raise ValueError(f"Could not record belief update: {exc}") from exc
        return updated

    def list_belief_updates(self, workspace_id: str) -> list[BeliefUpdate]:
        with self._lock:
            rows = self._conn.execute(
                """
                SELECT id, workspace_id, assumption_id, kind, rationale, evidence_ids_json,
                       experiment_id, worksheet_version_id, run_id, ai_provenance_json, created_at
                FROM belief_updates
                WHERE workspace_id = ?
                ORDER BY created_at DESC, rowid DESC
                """,
                (workspace_id,),
            ).fetchall()
        return [self._row_to_belief_update(r) for r in rows]

    def create_belief_update(
        self, workspace_id: str, body: CreateBeliefUpdateRequest
    ) -> BeliefUpdate:
        require_cited_state(body)
        if self.get_assumption(workspace_id, body.assumption_id) is None:
            raise ValueError(f"Unknown assumption_id: {body.assumption_id}")
        evidence_ids = self._require_evidence_ids(workspace_id, body.evidence_ids)
        if body.experiment_id and self.get_experiment(workspace_id, body.experiment_id) is None:
            raise ValueError(f"Unknown experiment_id: {body.experiment_id}")
        update_id = str(uuid4())
        now = datetime.now(UTC)
        provenance = finalize_writeback_provenance(body.ai_provenance)
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO belief_updates
                    (id, workspace_id, assumption_id, kind, rationale, evidence_ids_json,
                     experiment_id, worksheet_version_id, run_id, ai_provenance_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    update_id,
                    workspace_id,
                    body.assumption_id,
                    body.kind,
                    body.rationale,
                    json.dumps(evidence_ids),
                    body.experiment_id,
                    body.worksheet_version_id,
                    body.run_id,
                    self._dump_provenance(provenance),
                    now.isoformat(),
                ),
            )
            self._conn.commit()
        self.touch_workspace(workspace_id)
        if provenance is not None:
            self.record_assist_event(
                workspace_id,
                assist_type=provenance.assist_type,
                outcome="accepted",
                object_type="belief_update",
                object_id=update_id,
            )
        return BeliefUpdate(
            id=update_id,
            workspace_id=workspace_id,
            assumption_id=body.assumption_id,
            kind=body.kind,
            rationale=body.rationale,
            evidence_ids=evidence_ids,
            experiment_id=body.experiment_id,
            worksheet_version_id=body.worksheet_version_id,
            run_id=body.run_id,
            ai_provenance=provenance,
            created_at=now,
        )

    def _require_evidence_ids(self, workspace_id: str, evidence_ids: list[str]) -> list[str]:
        if not evidence_ids:
            return []
        known = {item.id for item in self.list_evidence(workspace_id)}
        missing = [eid for eid in evidence_ids if eid not in known]
        if missing:
            raise ValueError(f"Unknown evidence_ids: {missing}")
        return list(evidence_ids)

    def delete_evidence(self, workspace_id: str, evidence_id: str) -> bool:
        with self._lock:
            cur = self._conn.execute(
                "DELETE FROM evidence WHERE id = ? AND workspace_id = ?",
                (evidence_id, workspace_id),
            )
            self._conn.commit()
            deleted = cur.rowcount > 0
        if deleted:
            self.touch_workspace(workspace_id)
            self.sync_lifecycle(workspace_id)
        return deleted

    def list_interviews(self, workspace_id: str) -> list[InterviewNote]:
        with self._lock:
            rows = self._conn.execute(
                """
                SELECT id, workspace_id, person_label, segment, occurred_at, context, notes,
                       quotes_json, workaround, pain_cost, objections, assumption_ids_json,
                       ai_summary, planned_questions_json, ai_provenance_json
                FROM interview_notes WHERE workspace_id = ?
                ORDER BY occurred_at DESC, rowid DESC
                """,
                (workspace_id,),
            ).fetchall()
        return [self._row_to_interview(r) for r in rows]

    def get_interview(self, workspace_id: str, interview_id: str) -> InterviewNote | None:
        with self._lock:
            row = self._conn.execute(
                """
                SELECT id, workspace_id, person_label, segment, occurred_at, context, notes,
                       quotes_json, workaround, pain_cost, objections, assumption_ids_json,
                       ai_summary, planned_questions_json, ai_provenance_json
                FROM interview_notes WHERE id = ? AND workspace_id = ?
                """,
                (interview_id, workspace_id),
            ).fetchone()
        return self._row_to_interview(row) if row else None

    def create_interview(self, workspace_id: str, body: CreateInterviewRequest) -> InterviewNote:
        assumption_ids = self._require_assumption_ids(workspace_id, body.assumption_ids)
        interview_id = str(uuid4())
        occurred = body.occurred_at.isoformat() if body.occurred_at else None
        now = datetime.now(UTC).isoformat()
        provenance = finalize_writeback_provenance(body.ai_provenance)
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO interview_notes
                    (id, workspace_id, person_label, segment, occurred_at, context, notes,
                     quotes_json, workaround, pain_cost, objections, assumption_ids_json,
                     ai_summary, created_at, planned_questions_json, ai_provenance_json)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    interview_id,
                    workspace_id,
                    body.person_label,
                    body.segment,
                    occurred,
                    body.context,
                    body.notes,
                    json.dumps(body.quotes),
                    body.workaround,
                    body.pain_cost,
                    body.objections,
                    json.dumps(assumption_ids),
                    body.ai_summary,
                    now,
                    self._dump_planned_questions(body.planned_questions),
                    self._dump_provenance(provenance),
                ),
            )
            self._conn.commit()
        self.touch_workspace(workspace_id)
        self.sync_lifecycle(workspace_id)
        if provenance is not None:
            self.record_assist_event(
                workspace_id,
                assist_type=provenance.assist_type,
                outcome="accepted",
                object_type="interview",
                object_id=interview_id,
            )
        return InterviewNote(
            id=interview_id,
            workspace_id=workspace_id,
            person_label=body.person_label,
            segment=body.segment,
            occurred_at=body.occurred_at,
            context=body.context,
            notes=body.notes,
            quotes=body.quotes,
            workaround=body.workaround,
            pain_cost=body.pain_cost,
            objections=body.objections,
            assumption_ids=assumption_ids,
            ai_summary=body.ai_summary,
            planned_questions=body.planned_questions,
            ai_provenance=provenance,
        )

    def update_interview(
        self, workspace_id: str, interview_id: str, body: UpdateInterviewRequest
    ) -> InterviewNote | None:
        current = self.get_interview(workspace_id, interview_id)
        if current is None:
            return None
        patch = body.model_dump(exclude_unset=True)
        if "assumption_ids" in patch:
            patch["assumption_ids"] = self._require_assumption_ids(
                workspace_id, patch["assumption_ids"]
            )
        if "ai_provenance" in patch:
            patch["ai_provenance"] = finalize_writeback_provenance(body.ai_provenance)
        updated = current.model_copy(update=patch)
        occurred = updated.occurred_at.isoformat() if updated.occurred_at else None
        with self._lock:
            self._conn.execute(
                """
                UPDATE interview_notes
                SET person_label = ?, segment = ?, occurred_at = ?, context = ?, notes = ?,
                    quotes_json = ?, workaround = ?, pain_cost = ?, objections = ?,
                    assumption_ids_json = ?, ai_summary = ?, planned_questions_json = ?,
                    ai_provenance_json = ?
                WHERE id = ? AND workspace_id = ?
                """,
                (
                    updated.person_label,
                    updated.segment,
                    occurred,
                    updated.context,
                    updated.notes,
                    json.dumps(updated.quotes),
                    updated.workaround,
                    updated.pain_cost,
                    updated.objections,
                    json.dumps(updated.assumption_ids),
                    updated.ai_summary,
                    self._dump_planned_questions(updated.planned_questions),
                    self._dump_provenance(updated.ai_provenance),
                    interview_id,
                    workspace_id,
                ),
            )
            self._conn.commit()
        self.touch_workspace(workspace_id)
        self.sync_lifecycle(workspace_id)
        return updated

    def delete_interview(self, workspace_id: str, interview_id: str) -> bool:
        with self._lock:
            cur = self._conn.execute(
                "DELETE FROM interview_notes WHERE id = ? AND workspace_id = ?",
                (interview_id, workspace_id),
            )
            self._conn.commit()
            deleted = cur.rowcount > 0
        if deleted:
            self.touch_workspace(workspace_id)
            self.sync_lifecycle(workspace_id)
        return deleted

    def sync_lifecycle(
        self, workspace_id: str, *, judged_run_count: int | None = None
    ) -> Workspace | None:
        workspace = self.get_workspace(workspace_id)
        if workspace is None:
            return None
        version = self.get_current_version(workspace_id)
        if version is None:
            return workspace
        evidence = self.list_evidence(workspace_id)
        experiments = self.list_experiments(workspace_id)
        interviews = self.list_interviews(workspace_id)
        readiness = evaluate_readiness(version.worksheet, evidence)
        if judged_run_count is None:
            # Prefer completed roasts; orphan links (failed/cancelled) must not mark judged.
            from api.run_manager import get_run_manager

            judged_run_count = get_run_manager().count_completed_runs(workspace_id)
        lifecycle = compute_lifecycle(
            run_count=judged_run_count,
            readiness_level=readiness.level,
            experiments=experiments,
            interviews=interviews,
            evidence=evidence,
            worksheet_changed_since_run=self.worksheet_changed_since_last_run(workspace_id),
        )
        if lifecycle != workspace.lifecycle:
            return self.update_lifecycle(workspace_id, lifecycle)
        return workspace

    @staticmethod
    def _row_to_version(row: tuple) -> WorksheetVersion:
        return WorksheetVersion(
            id=row[0],
            workspace_id=row[1],
            version=row[2],
            worksheet=IdeaWorksheet.model_validate_json(row[3]),
            generated_document=row[4],
            change_summary=row[5],
            parent_version_id=row[6],
            created_at=datetime.fromisoformat(row[7]),
        )

    @staticmethod
    def _row_to_assumption(row: tuple) -> Assumption:
        return Assumption(
            id=row[0],
            workspace_id=row[1],
            statement=row[2],
            type=row[3],
            status=row[4],
            confidence=row[5],
            disconfirming_criteria=row[6],
            worksheet_version_id=row[7],
            sort_order=row[8],
            ai_provenance=WorkspaceStore._load_provenance(row[9] if len(row) > 9 else None),
        )

    @staticmethod
    def _row_to_experiment(row: tuple) -> Experiment:
        created = datetime.fromisoformat(row[15]) if len(row) > 15 and row[15] else None
        completed = datetime.fromisoformat(row[16]) if len(row) > 16 and row[16] else None
        return Experiment(
            id=row[0],
            workspace_id=row[1],
            title=row[2],
            hypothesis=row[3],
            assumption_id=row[4],
            method=row[5],
            target=row[6],
            pass_fail_threshold=row[7],
            start_date=row[8],
            due_date=row[9],
            result=row[10],
            decision=row[11],
            status=row[12],
            worksheet_version_id=row[13] if len(row) > 13 else None,
            ai_provenance=WorkspaceStore._load_provenance(row[14] if len(row) > 14 else None),
            created_at=created,
            completed_at=completed,
        )

    @staticmethod
    def _row_to_evidence(row: tuple) -> Evidence:
        occurred = datetime.fromisoformat(row[6]) if row[6] else None
        links = WorkspaceStore._load_assumption_links(row[11] if len(row) > 11 else None)
        assumption_ids = json.loads(row[7] or "[]")
        if not assumption_ids and links:
            assumption_ids = [link.assumption_id for link in links]
        created = datetime.fromisoformat(row[12]) if len(row) > 12 and row[12] else None
        interview_id = row[13] if len(row) > 13 else None
        return Evidence(
            id=row[0],
            workspace_id=row[1],
            type=row[2],
            strength=row[3],
            source=row[4],
            content=row[5],
            occurred_at=occurred,
            assumption_ids=assumption_ids,
            experiment_id=row[8],
            worksheet_version_id=row[9],
            ai_provenance=WorkspaceStore._load_provenance(row[10] if len(row) > 10 else None),
            assumption_links=links,
            created_at=created,
            interview_id=interview_id,
        )

    @staticmethod
    def _row_to_belief_update(row: tuple) -> BeliefUpdate:
        return BeliefUpdate(
            id=row[0],
            workspace_id=row[1],
            assumption_id=row[2],
            kind=row[3],
            rationale=row[4],
            evidence_ids=json.loads(row[5] or "[]"),
            experiment_id=row[6],
            worksheet_version_id=row[7],
            run_id=row[8],
            ai_provenance=WorkspaceStore._load_provenance(row[9]),
            created_at=datetime.fromisoformat(row[10]),
        )

    @staticmethod
    def _row_to_interview(row: tuple) -> InterviewNote:
        occurred = datetime.fromisoformat(row[4]) if row[4] else None
        return InterviewNote(
            id=row[0],
            workspace_id=row[1],
            person_label=row[2],
            segment=row[3],
            occurred_at=occurred,
            context=row[5],
            notes=row[6],
            quotes=json.loads(row[7] or "[]"),
            workaround=row[8],
            pain_cost=row[9],
            objections=row[10],
            assumption_ids=json.loads(row[11] or "[]"),
            ai_summary=row[12],
            planned_questions=WorkspaceStore._load_planned_questions(
                row[13] if len(row) > 13 else None
            ),
            ai_provenance=WorkspaceStore._load_provenance(row[14] if len(row) > 14 else None),
        )

    def close(self) -> None:
        self._conn.close()


_store: WorkspaceStore | None = None


def get_workspace_store() -> WorkspaceStore:
    global _store
    if _store is None:
        from config import get_settings

        _store = WorkspaceStore(db_path=get_settings().workspaces_db_path)
    return _store
