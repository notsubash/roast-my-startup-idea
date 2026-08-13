import asyncio
from datetime import UTC, datetime, timedelta
import json
from pathlib import Path
import sys
import tempfile
import time
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from api.app import create_app
from api.routes.runs import SSE_HEADERS
from api.run_manager import RunManager
from api.schemas import CreateRunRequest
from api.workspace_store import WorkspaceStore
from config import get_settings
from events import (
    DebateCompleted,
    DebateMessagePublished,
    DebateTokenDelta,
    JudgesDispatched,
    JudgeVerdictCompleted,
    PhaseStarted,
    PipelineCompleted,
    RoastPanelCompleted,
    RunMetrics,
)
from judges.schemas import RoastPanel, Verdict
import tests  # noqa: F401
from validation.schemas import IdeaWorksheet

WORKSHEET_RUN = IdeaWorksheet(
    working_name="Founder Journal",
    audience="Startup founders who want structured daily reflection.",
    problem_statement="forget to capture lessons from customer conversations.",
    current_workaround="They use scattered notes apps and voice memos.",
    solution_statement=(
        "An AI-powered journal for startup founders with daily reflection prompts."
    ),
    secret_sauce="Prompts tied to validation milestones and prior roast feedback.",
    pricing_hypothesis="$9/month",
    existing_evidence="Ten founders asked for reflection templates.",
    competitors=["Day One", "Notion"],
    top_risky_assumption="Founders will open the journal at least three times weekly.",
    disconfirming_evidence="Beta users stop after one week without reminders.",
)


def _revised_verdict(judge: str, *, score: int = 5) -> Verdict:
    return Verdict(
        judge=judge,
        verdict="CONDITIONAL",
        roast="After hearing the appeal, there is still meaningful execution risk in this pitch.",
        score=score,
        key_concern="The founder needs more evidence before this becomes a clear pass.",
    )


def _revised_panel() -> RoastPanel:
    return RoastPanel(
        verdicts=[
            _revised_verdict("vc", score=5),
            _revised_verdict("engineer", score=4),
            _revised_verdict("pm", score=6),
            _revised_verdict("customer", score=5),
            _revised_verdict("competitor", score=4),
        ]
    )


IDEA = WORKSHEET_RUN.solution_statement


def _workspace_id(client: TestClient) -> str:
    response = client.post("/api/workspaces", json={"worksheet": WORKSHEET_RUN.model_dump()})
    assert response.status_code == 201
    return response.json()["workspace"]["id"]


def _workspace_request(ws_store: WorkspaceStore, **extra) -> CreateRunRequest:
    workspace, version, _ = ws_store.create_workspace(WORKSHEET_RUN)
    return CreateRunRequest(
        workspace_id=workspace.id,
        worksheet_version_id=version.id,
        **extra,
    )


def _post_run(
    client: TestClient,
    *,
    workspace_id: str | None = None,
    parent_run_id: str | None = None,
    readiness_override: bool = False,
    **extra,
):
    ws_id = workspace_id or _workspace_id(client)
    body: dict = {"workspace_id": ws_id, **extra}
    if parent_run_id:
        body["parent_run_id"] = parent_run_id
    if readiness_override:
        body["readiness_override"] = True
    return client.post("/api/runs", json=body), ws_id


def _verdict(judge: str) -> Verdict:
    return Verdict(
        judge=judge,
        verdict="FAIL",
        roast="The go-to-market path is unclear and the wedge is too weak to win attention.",
        score=3,
        key_concern="Weak distribution.",
    )


def _panel() -> RoastPanel:
    return RoastPanel(
        verdicts=[
            _verdict("vc"),
            _verdict("engineer"),
            _verdict("pm"),
            _verdict("customer"),
            _verdict("competitor"),
        ]
    )


def _parse_sse_events(body: str) -> list[dict]:
    events: list[dict] = []
    for chunk in body.split("\n\n"):
        if not chunk.strip() or chunk.lstrip().startswith(":"):
            continue
        event_id = None
        data = None
        for line in chunk.splitlines():
            if line.startswith("id: "):
                event_id = int(line.removeprefix("id: "))
            elif line.startswith("data: "):
                data = json.loads(line.removeprefix("data: "))
        if data is not None:
            if event_id is not None:
                assert data["sequence"] == event_id, (
                    f"SSE id {event_id} != payload sequence {data['sequence']}"
                )
            events.append(data)
    return events


def _parse_last_event_id(headers: dict[str, str] | None) -> int:
    if not headers:
        return -1
    raw = headers.get("Last-Event-ID")
    if not raw:
        return -1
    try:
        value = int(raw.strip())
    except ValueError:
        return -1
    if value < 0:
        return -1
    return value


def _wait_for_run_terminal(manager: RunManager, run_id: str, *, timeout: float = 5.0) -> None:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        record = manager.get(run_id)
        if record is None:
            time.sleep(0.005)
            continue
        if record.status in ("completed", "failed", "cancelled"):
            state = manager._runs.get(run_id)
            if state is not None and state.task is not None and not state.task.done():
                time.sleep(0.005)
                continue
            return
        time.sleep(0.005)
    raise TimeoutError(f"Run {run_id} did not reach a terminal state within {timeout}s")


def _events_from_store(manager: RunManager, run_id: str, *, after_sequence: int = -1) -> list[dict]:
    return [
        envelope.model_dump(mode="json")
        for envelope in manager.list_events(run_id)
        if envelope.sequence > after_sequence
    ]


def _fetch_sse_events(
    client: TestClient,
    run_id: str,
    *,
    manager: RunManager | None = None,
    headers: dict[str, str] | None = None,
) -> tuple[int, dict[str, str], list[dict]]:
    with client.stream("GET", f"/api/runs/{run_id}/events", headers=headers or {}) as response:
        status_code = response.status_code
        response_headers = dict(response.headers)
        body = "".join(response.iter_text())
    events = _parse_sse_events(body)
    if manager is None:
        return status_code, response_headers, events

    # ponytail: Py 3.13 can close the SSE response before the engine task
    # finishes; keep the TestClient portal alive (setUp __enter__) and wait
    # on the durable SQLite log.
    _wait_for_run_terminal(manager, run_id)
    store_events = _events_from_store(manager, run_id, after_sequence=_parse_last_event_id(headers))
    if len(store_events) > len(events):
        events = store_events
    return status_code, response_headers, events


class ApiRunsTest(unittest.TestCase):
    def setUp(self):
        self._tmpdir = tempfile.TemporaryDirectory()
        base = Path(self._tmpdir.name)
        self.db_path = base / "runs.db"
        self.ws_store = WorkspaceStore(db_path=base / "workspaces.db")
        self.manager = RunManager(db_path=self.db_path, recover_on_init=False)
        import api.deps as deps
        import api.workspace_store as ws_mod
        from memory.store import IdeaStore

        self._orig_store = ws_mod._store
        ws_mod._store = self.ws_store
        self.idea_store = IdeaStore(base / "ideas.db")
        self._orig_idea_store = deps._idea_store
        deps._idea_store = self.idea_store
        self.client = TestClient(create_app(manager=self.manager))
        self.client.__enter__()

    def tearDown(self):
        import api.deps as deps
        import api.workspace_store as ws_mod

        self.client.__exit__(None, None, None)
        ws_mod._store = self._orig_store
        deps._idea_store = self._orig_idea_store
        self.manager.close()
        self.ws_store.close()
        self.idea_store.close()
        self._tmpdir.cleanup()

    def test_health_endpoint(self):
        response = self.client.get("/health")
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["status"], "ok")
        self.assertIn(payload["memory_retrieval"], {"semantic", "recency"})

    def test_create_run_returns_run_id(self):
        response = _post_run(self.client)[0]
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["status"], "created")
        self.assertTrue(payload["run_id"])

    def test_create_refined_run_links_parent_and_increments_version(self):
        parent, ws_id = _post_run(self.client)
        parent_id = parent.json()["run_id"]
        child = self.client.post(
            "/api/runs",
            json={"workspace_id": ws_id, "parent_run_id": parent_id, "readiness_override": True},
        )
        self.assertEqual(child.status_code, 200)
        child_id = child.json()["run_id"]

        status = self.client.get(f"/api/runs/{child_id}").json()
        self.assertEqual(status["parent_run_id"], parent_id)
        self.assertEqual(status["version"], 2)

    def test_create_run_rejects_missing_parent(self):
        response = _post_run(self.client, parent_run_id="does-not-exist")[0]
        self.assertEqual(response.status_code, 422)

    def test_create_run_rejects_missing_workspace(self):
        response = self.client.post("/api/runs", json={})
        self.assertEqual(response.status_code, 422)

    def test_lazy_migrate_legacy_run_on_load(self):
        legacy = {
            "idea": "An AI journal for startup founders with daily reflection prompts.",
            "model_runtime": "deepseek",
            "execution_flow": "deterministic",
            "max_debate_rounds": 3,
            "enable_web_search": False,
            "version": 1,
        }
        run_id = "legacy-run-1"
        self.manager._store._conn.execute(
            """
            INSERT INTO runs (run_id, request_json, status, created_at, updated_at)
            VALUES (?, ?, 'completed', datetime('now'), datetime('now'))
            """,
            (run_id, json.dumps(legacy)),
        )
        self.manager._store._conn.commit()

        status = self.client.get(f"/api/runs/{run_id}")
        self.assertEqual(status.status_code, 200)
        self.assertIsNotNone(self.ws_store.get_run_link(run_id))
        self.assertIsNotNone(status.json().get("workspace_id"))

    def test_create_run_rejects_deepagents_execution_flow(self):
        response = self.client.post(
            "/api/runs",
            json={"workspace_id": _workspace_id(self.client), "execution_flow": "deepagents"},
        )
        self.assertEqual(response.status_code, 422)

    def test_get_run_status_returns_created_run(self):
        create_response = _post_run(self.client)[0]
        run_id = create_response.json()["run_id"]

        status_response = self.client.get(f"/api/runs/{run_id}")
        self.assertEqual(status_response.status_code, 200)
        payload = status_response.json()
        self.assertEqual(payload["run_id"], run_id)
        self.assertEqual(payload["status"], "created")
        self.assertIn("journal", payload["idea"].lower())
        self.assertIn("journal", payload["idea_preview"].lower())
        self.assertIsNotNone(payload.get("workspace_id"))
        self.assertIsNotNone(payload.get("worksheet_version_id"))
        self.assertEqual(payload["version"], 1)
        self.assertIsNone(payload.get("parent_run_id"))

    def test_get_unknown_run_returns_404(self):
        response = self.client.get("/api/runs/missing-run")
        self.assertEqual(response.status_code, 404)

    def test_stream_unknown_run_returns_404(self):
        response = self.client.get("/api/runs/missing-run/events")
        self.assertEqual(response.status_code, 404)

    def test_cors_allows_configured_frontend_origin(self):
        response = self.client.options(
            "/api/runs",
            headers={
                "Origin": "http://localhost:3000",
                "Access-Control-Request-Method": "POST",
            },
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.headers.get("access-control-allow-origin"), "http://localhost:3000"
        )

    @patch("api.run_manager.build_research_context_for_run", return_value=None)
    @patch("api.run_manager.build_model_for_run")
    @patch("api.run_manager.stream_pipeline")
    def test_stream_emits_ordered_events_and_run_completed(
        self,
        stream_pipeline_mock,
        build_model_mock,
        _research_mock,
    ):
        build_model_mock.return_value = object()
        stream_pipeline_mock.return_value = iter(
            [
                PhaseStarted(phase="roast"),
                JudgesDispatched(total=5),
                JudgeVerdictCompleted(
                    judge="vc",
                    verdict=_verdict("vc"),
                    completed=1,
                    total=5,
                ),
                RoastPanelCompleted(panel=_panel()),
                PhaseStarted(phase="debate"),
                DebateCompleted(debate_messages=[], final_synthesis="summary"),
                RunMetrics(
                    roast_seconds=4.2,
                    debate_seconds=11.8,
                    total_seconds=16.0,
                    input_tokens=2500,
                    output_tokens=600,
                    total_tokens=3100,
                    estimated_cost_usd=0.004,
                    model_runtime="deepseek",
                    judge_calls=[],
                    debate_calls=[],
                ),
                PipelineCompleted(
                    roast_panel=_panel(),
                    debate_result={"debate_messages": [], "final_synthesis": "summary"},
                ),
            ]
        )

        create_response = _post_run(self.client)[0]
        run_id = create_response.json()["run_id"]

        status_code, headers, events = _fetch_sse_events(self.client, run_id, manager=self.manager)
        self.assertEqual(status_code, 200)
        lower_headers = {name.lower(): value for name, value in headers.items()}
        for header, value in SSE_HEADERS.items():
            self.assertEqual(lower_headers.get(header.lower()), value)
        self.assertGreaterEqual(len(events), 3)
        self.assertEqual(events[0]["type"], "stream_connected")
        self.assertEqual(events[0]["sequence"], 0)
        self.assertEqual(events[1]["type"], "phase_started")
        self.assertEqual(events[1]["sequence"], 1)
        self.assertEqual(events[-2]["type"], "run_metrics")
        self.assertEqual(events[-2]["payload"]["total_tokens"], 3100)
        self.assertEqual(events[-1]["type"], "run_completed")
        self.assertTrue(all(event["run_id"] == run_id for event in events))

        record = self.manager.get(run_id)
        self.assertIsNotNone(record)
        assert record is not None
        self.assertEqual(record.status, "completed")

    @patch("api.run_manager.build_research_context_for_run", return_value=None)
    @patch("api.run_manager.build_model_for_run")
    @patch("api.run_manager.stream_pipeline")
    def test_stream_emits_debate_token_deltas_before_messages(
        self,
        stream_pipeline_mock,
        build_model_mock,
        _research_mock,
    ):
        build_model_mock.return_value = object()
        stream_pipeline_mock.return_value = iter(
            [
                PhaseStarted(phase="roast"),
                RoastPanelCompleted(panel=_panel()),
                PhaseStarted(phase="debate"),
                DebateTokenDelta(speaker="vc", round=1, delta="The "),
                DebateTokenDelta(speaker="vc", round=1, delta="moat."),
                DebateMessagePublished(speaker="vc", round=1, content="The moat."),
                DebateCompleted(debate_messages=[], final_synthesis="summary"),
                PipelineCompleted(
                    roast_panel=_panel(),
                    debate_result={"debate_messages": [], "final_synthesis": "summary"},
                ),
            ]
        )

        create_response = _post_run(self.client)[0]
        run_id = create_response.json()["run_id"]

        _status_code, _headers, events = _fetch_sse_events(
            self.client, run_id, manager=self.manager
        )
        event_types = [event["type"] for event in events]
        first_token_idx = event_types.index("debate_token_delta")
        message_idx = event_types.index("debate_message_published")
        self.assertLess(first_token_idx, message_idx)

        token_events = [event for event in events if event["type"] == "debate_token_delta"]
        self.assertEqual(len(token_events), 2)
        self.assertEqual(token_events[0]["payload"]["delta"], "The ")
        self.assertEqual(
            token_events[1]["payload"],
            {"speaker": "vc", "round": 1, "delta": "moat."},
        )

        message_event = next(
            event for event in events if event["type"] == "debate_message_published"
        )
        self.assertEqual(message_event["payload"]["content"], "The moat.")

    @patch("api.run_manager.build_research_context_for_run", return_value=None)
    @patch("api.run_manager.build_model_for_run")
    @patch("api.run_manager.stream_pipeline")
    def test_stream_emits_run_failed_on_pipeline_error(
        self,
        stream_pipeline_mock,
        build_model_mock,
        _research_mock,
    ):
        build_model_mock.return_value = object()
        stream_pipeline_mock.side_effect = RuntimeError("boom")

        create_response = _post_run(self.client)[0]
        run_id = create_response.json()["run_id"]

        status_code, _, events = _fetch_sse_events(self.client, run_id, manager=self.manager)
        self.assertEqual(status_code, 200)
        self.assertEqual(len(events), 2)
        self.assertEqual(events[0]["type"], "stream_connected")
        self.assertEqual(events[1]["type"], "run_failed")
        self.assertEqual(events[1]["payload"]["message"], "The roast run failed. Please try again.")
        self.assertTrue(events[1]["payload"]["recoverable"])

        record = self.manager.get(run_id)
        self.assertIsNotNone(record)
        assert record is not None
        self.assertEqual(record.status, "failed")

    @patch("api.run_manager.build_research_context_for_run", return_value=None)
    @patch("api.run_manager.build_model_for_run")
    @patch("api.run_manager.stream_pipeline")
    def test_two_subscribers_see_identical_sequences(
        self,
        stream_pipeline_mock,
        build_model_mock,
        _research_mock,
    ):
        build_model_mock.return_value = object()
        stream_pipeline_mock.return_value = iter(
            [
                PhaseStarted(phase="roast"),
                RoastPanelCompleted(panel=_panel()),
                PhaseStarted(phase="debate"),
                DebateCompleted(debate_messages=[], final_synthesis="summary"),
                PipelineCompleted(
                    roast_panel=_panel(),
                    debate_result={"debate_messages": [], "final_synthesis": "summary"},
                ),
            ]
        )

        create_response = _post_run(self.client)[0]
        run_id = create_response.json()["run_id"]

        # The engine runs once into the buffer; a second viewer (e.g. a reopened
        # tab) replays the same buffer with no 409 and no data loss.
        _, _, first_events = _fetch_sse_events(self.client, run_id, manager=self.manager)
        _, _, second_events = _fetch_sse_events(self.client, run_id, manager=self.manager)
        self.assertEqual(
            [e["sequence"] for e in first_events],
            [e["sequence"] for e in second_events],
        )
        self.assertEqual(
            [e["type"] for e in first_events],
            [e["type"] for e in second_events],
        )
        self.assertEqual(first_events[-1]["type"], "run_completed")

    @patch("api.run_manager.build_research_context_for_run", return_value=None)
    @patch("api.run_manager.build_model_for_run")
    @patch("api.run_manager.stream_pipeline")
    def test_reconnect_with_last_event_id_resumes_from_offset(
        self,
        stream_pipeline_mock,
        build_model_mock,
        _research_mock,
    ):
        build_model_mock.return_value = object()
        stream_pipeline_mock.return_value = iter(
            [
                PhaseStarted(phase="roast"),
                JudgesDispatched(total=5),
                JudgeVerdictCompleted(
                    judge="vc",
                    verdict=_verdict("vc"),
                    completed=1,
                    total=5,
                ),
                RoastPanelCompleted(panel=_panel()),
                PhaseStarted(phase="debate"),
                DebateCompleted(debate_messages=[], final_synthesis="summary"),
                PipelineCompleted(
                    roast_panel=_panel(),
                    debate_result={"debate_messages": [], "final_synthesis": "summary"},
                ),
            ]
        )

        create_response = _post_run(self.client)[0]
        run_id = create_response.json()["run_id"]

        _, _, all_events = _fetch_sse_events(self.client, run_id, manager=self.manager)
        self.assertGreater(len(all_events), 6)

        _, _, resumed = _fetch_sse_events(
            self.client,
            run_id,
            manager=self.manager,
            headers={"Last-Event-ID": "5"},
        )

        self.assertEqual(resumed[0]["sequence"], 6)
        self.assertEqual(
            [event["sequence"] for event in resumed],
            [event["sequence"] for event in all_events if event["sequence"] > 5],
        )
        self.assertEqual(
            [event["type"] for event in resumed],
            [event["type"] for event in all_events if event["sequence"] > 5],
        )

    @patch("api.run_manager.build_research_context_for_run", return_value=None)
    @patch("api.run_manager.build_model_for_run")
    @patch("api.run_manager.stream_pipeline")
    def test_invalid_last_event_id_replays_from_start(
        self,
        stream_pipeline_mock,
        build_model_mock,
        _research_mock,
    ):
        build_model_mock.return_value = object()
        stream_pipeline_mock.return_value = iter(
            [
                PhaseStarted(phase="roast"),
                PipelineCompleted(
                    roast_panel=_panel(),
                    debate_result={"debate_messages": [], "final_synthesis": "summary"},
                ),
            ]
        )

        create_response = _post_run(self.client)[0]
        run_id = create_response.json()["run_id"]

        _, _, all_events = _fetch_sse_events(self.client, run_id, manager=self.manager)

        for bad_header in ("not-a-number", "-1"):
            with self.subTest(Last_Event_ID=bad_header):
                _, _, replayed = _fetch_sse_events(
                    self.client,
                    run_id,
                    manager=self.manager,
                    headers={"Last-Event-ID": bad_header},
                )
                self.assertEqual(
                    [event["sequence"] for event in replayed],
                    [event["sequence"] for event in all_events],
                )

    @patch("api.run_manager.build_research_context_for_run", return_value=None)
    @patch("api.run_manager.build_model_for_run", return_value=object())
    @patch("api.run_manager.stream_pipeline")
    def test_run_completes_without_any_subscriber(
        self,
        stream_pipeline_mock,
        _build_model_mock,
        _research_mock,
    ):
        stream_pipeline_mock.return_value = iter(
            [
                PhaseStarted(phase="roast"),
                PipelineCompleted(
                    roast_panel=_panel(),
                    debate_result={"debate_messages": [], "final_synthesis": "summary"},
                ),
            ]
        )

        async def scenario():
            import api.workspace_store as ws_mod

            ws_mod._store = self.ws_store
            manager = RunManager(db_path=self.db_path, recover_on_init=False)
            record = manager.create(_workspace_request(self.ws_store, model_runtime="local"))
            manager.ensure_started(record.run_id, get_settings())
            await manager._runs[record.run_id].task
            return manager, record.run_id

        manager, run_id = asyncio.run(scenario())

        try:
            record = manager.get(run_id)
            assert record is not None
            self.assertEqual(record.status, "completed")
            types = [envelope.type for envelope in manager.list_events(run_id)]
            self.assertEqual(types[0], "stream_connected")
            self.assertIn("run_completed", types)
        finally:
            manager.close()

    @patch("api.run_manager.build_research_context_for_run", return_value=None)
    @patch("api.run_manager.build_model_for_run", return_value=object())
    @patch("api.run_manager.stream_pipeline")
    def test_drive_cancel_after_work_still_marks_completed(
        self,
        stream_pipeline_mock,
        _build_model_mock,
        _research_mock,
    ):
        stream_pipeline_mock.return_value = iter(
            [
                PhaseStarted(phase="roast"),
                RoastPanelCompleted(panel=_panel()),
                PipelineCompleted(
                    roast_panel=_panel(),
                    debate_result={"debate_messages": [], "final_synthesis": "summary"},
                ),
            ]
        )

        async def to_thread_then_cancel(fn, /, *_args, **_kwargs):
            fn()
            raise asyncio.CancelledError

        async def scenario():
            import api.workspace_store as ws_mod

            ws_mod._store = self.ws_store
            manager = RunManager(db_path=self.db_path, recover_on_init=False)
            record = manager.create(_workspace_request(self.ws_store, model_runtime="local"))
            with patch("api.run_manager.asyncio.to_thread", to_thread_then_cancel):
                manager.ensure_started(record.run_id, get_settings())
                task = manager._runs[record.run_id].task
                assert task is not None
                try:
                    await task
                except asyncio.CancelledError:
                    pass
            return manager, record.run_id

        manager, run_id = asyncio.run(scenario())
        try:
            record = manager.get(run_id)
            assert record is not None
            self.assertEqual(record.status, "completed")
            types = [envelope.type for envelope in manager.list_events(run_id)]
            self.assertIn("run_completed", types)
        finally:
            manager.close()

    @patch("api.run_manager.build_model_for_run")
    @patch("api.run_manager.stream_pipeline")
    def test_stream_emits_run_failed_when_model_setup_fails(
        self,
        stream_pipeline_mock,
        build_model_mock,
    ):
        build_model_mock.side_effect = ValueError(
            "DEEPSEEK_API_KEY is required for DeepSeek runtime."
        )

        create_response = _post_run(self.client)[0]
        run_id = create_response.json()["run_id"]

        status_code, _, events = _fetch_sse_events(self.client, run_id, manager=self.manager)
        self.assertEqual(status_code, 200)
        self.assertEqual(events[-1]["type"], "run_failed")
        stream_pipeline_mock.assert_not_called()

    @patch("api.run_manager.build_research_context_for_run", return_value=None)
    @patch("api.run_manager.build_model_for_run")
    @patch("api.run_manager.stream_pipeline")
    def test_get_run_status_survives_manager_restart(
        self,
        stream_pipeline_mock,
        build_model_mock,
        _research_mock,
    ):
        build_model_mock.return_value = object()
        stream_pipeline_mock.return_value = iter(
            [
                PhaseStarted(phase="roast"),
                PipelineCompleted(
                    roast_panel=_panel(),
                    debate_result={"debate_messages": [], "final_synthesis": "summary"},
                ),
            ]
        )

        create_response = _post_run(self.client)[0]
        run_id = create_response.json()["run_id"]
        _, _, events = _fetch_sse_events(self.client, run_id, manager=self.manager)
        self.assertEqual(events[-1]["type"], "run_completed")

        restarted = RunManager(db_path=self.db_path, recover_on_init=False)
        try:
            restarted_client = TestClient(create_app(manager=restarted))
            status_response = restarted_client.get(f"/api/runs/{run_id}")
            self.assertEqual(status_response.status_code, 200)
            self.assertEqual(status_response.json()["status"], "completed")
        finally:
            restarted.close()

    @patch("api.run_manager.build_research_context_for_run", return_value=None)
    @patch("api.run_manager.build_model_for_run")
    @patch("api.run_manager.stream_pipeline")
    def test_reconnect_after_restart_replays_persisted_events(
        self,
        stream_pipeline_mock,
        build_model_mock,
        _research_mock,
    ):
        build_model_mock.return_value = object()
        stream_pipeline_mock.return_value = iter(
            [
                PhaseStarted(phase="roast"),
                JudgesDispatched(total=5),
                RoastPanelCompleted(panel=_panel()),
                PipelineCompleted(
                    roast_panel=_panel(),
                    debate_result={"debate_messages": [], "final_synthesis": "summary"},
                ),
            ]
        )

        create_response = _post_run(self.client)[0]
        run_id = create_response.json()["run_id"]
        _, _, all_events = _fetch_sse_events(self.client, run_id, manager=self.manager)

        restarted = RunManager(db_path=self.db_path, recover_on_init=False)
        try:
            restarted_client = TestClient(create_app(manager=restarted))
            _, _, resumed = _fetch_sse_events(
                restarted_client,
                run_id,
                manager=restarted,
                headers={"Last-Event-ID": "2"},
            )
            self.assertEqual(resumed[0]["sequence"], 3)
            self.assertEqual(
                [event["sequence"] for event in resumed],
                [event["sequence"] for event in all_events if event["sequence"] > 2],
            )
        finally:
            restarted.close()

    @patch("api.run_manager.stream_pipeline")
    def test_restart_mid_run_replays_prefix_and_fails_cleanly(
        self,
        stream_pipeline_mock,
    ):
        request = _workspace_request(self.ws_store)
        run_id = "interrupted-run-id"
        recent = datetime.now(UTC) - timedelta(minutes=5)
        self.ws_store.link_run(run_id, request.workspace_id, request.worksheet_version_id or "")
        self.manager._store._conn.execute(
            """
            INSERT INTO runs (run_id, request_json, status, created_at, updated_at)
            VALUES (?, ?, 'running', ?, ?)
            """,
            (
                run_id,
                request.model_dump_json(),
                recent.isoformat(),
                recent.isoformat(),
            ),
        )
        for sequence, event_type, payload in (
            (0, "stream_connected", {"status": "connected"}),
            (1, "phase_started", {"phase": "roast"}),
            (2, "judges_dispatched", {"total": 5}),
        ):
            self.manager._store._conn.execute(
                """
                INSERT INTO run_events (run_id, sequence, type, payload_json, created_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (
                    run_id,
                    sequence,
                    event_type,
                    json.dumps(payload),
                    recent.isoformat(),
                ),
            )
        self.manager._store._conn.commit()

        restarted = RunManager(
            db_path=self.db_path,
            recover_on_init=False,
            stale_minutes=30,
        )
        import api.workspace_store as ws_mod

        ws_mod._store = self.ws_store
        try:
            client = TestClient(create_app(manager=restarted))
            status_code, _, events = _fetch_sse_events(client, run_id, manager=restarted)
            self.assertEqual(status_code, 200)
            types = [event["type"] for event in events]
            self.assertEqual(types[:3], ["stream_connected", "phase_started", "judges_dispatched"])
            self.assertEqual(types[-1], "run_failed")
            self.assertEqual(types.count("stream_connected"), 1)
            self.assertTrue(events[-1]["payload"]["recoverable"])

            status_response = client.get(f"/api/runs/{run_id}")
            self.assertEqual(status_response.json()["status"], "failed")
            stream_pipeline_mock.assert_not_called()
        finally:
            restarted.close()

    def test_stale_running_run_marked_failed_on_startup(self):
        request = _workspace_request(self.ws_store)
        run_id = "stale-run-id"
        stale_time = datetime.now(UTC) - timedelta(minutes=60)
        self.ws_store.link_run(run_id, request.workspace_id, request.worksheet_version_id or "")
        self.manager._store._conn.execute(
            """
            INSERT INTO runs (run_id, request_json, status, created_at, updated_at)
            VALUES (?, ?, 'running', ?, ?)
            """,
            (
                run_id,
                request.model_dump_json(),
                stale_time.isoformat(),
                stale_time.isoformat(),
            ),
        )
        self.manager._store._conn.execute(
            """
            INSERT INTO run_events (run_id, sequence, type, payload_json, created_at)
            VALUES (?, 0, 'stream_connected', ?, ?)
            """,
            (
                run_id,
                json.dumps({"status": "connected"}),
                stale_time.isoformat(),
            ),
        )
        self.manager._store._conn.commit()

        recovered_manager = RunManager(
            db_path=self.db_path,
            recover_on_init=True,
            stale_minutes=30,
        )
        try:
            record = recovered_manager.get(run_id)
            assert record is not None
            self.assertEqual(record.status, "failed")

            events = recovered_manager.list_events(run_id)
            self.assertEqual(events[0].type, "stream_connected")
            self.assertEqual(events[-1].type, "run_failed")
            self.assertTrue(events[-1].payload["recoverable"])

            client = TestClient(create_app(manager=recovered_manager))
            _, _, parsed = _fetch_sse_events(client, run_id, manager=recovered_manager)
            self.assertEqual(parsed[-1]["type"], "run_failed")
        finally:
            recovered_manager.close()

    def test_list_runs_empty(self):
        response = self.client.get("/api/runs")
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["runs"], [])
        self.assertEqual(payload["total"], 0)

    @patch("api.run_manager.build_research_context_for_run", return_value=None)
    @patch("api.run_manager.build_model_for_run")
    @patch("api.run_manager.stream_pipeline")
    def test_list_runs_returns_completed_run_with_verdict_summary(
        self,
        stream_pipeline_mock,
        build_model_mock,
        _research_mock,
    ):
        build_model_mock.return_value = object()
        stream_pipeline_mock.return_value = iter(
            [
                PhaseStarted(phase="roast"),
                RoastPanelCompleted(panel=_panel()),
                PipelineCompleted(
                    roast_panel=_panel(),
                    debate_result={"debate_messages": [], "final_synthesis": "summary"},
                ),
            ]
        )

        create_response = _post_run(self.client)[0]
        run_id = create_response.json()["run_id"]
        _fetch_sse_events(self.client, run_id, manager=self.manager)

        list_response = self.client.get("/api/runs")
        self.assertEqual(list_response.status_code, 200)
        payload = list_response.json()
        self.assertEqual(payload["total"], 1)
        item = payload["runs"][0]
        self.assertEqual(item["run_id"], run_id)
        self.assertEqual(item["status"], "completed")
        self.assertIn("Founder Journal", item["idea_preview"])
        summary = item["verdict_summary"]
        self.assertEqual(summary["fail"], 5)
        self.assertEqual(summary["pass"], 0)
        self.assertEqual(summary["avg_score"], 3.0)

    def test_list_runs_rejects_invalid_pagination(self):
        response = self.client.get("/api/runs?limit=0")
        self.assertEqual(response.status_code, 422)

    @patch("api.run_manager.build_research_context_for_run", return_value=None)
    @patch("api.run_manager.build_model_for_run")
    @patch("api.run_manager.stream_pipeline")
    @patch("api.run_manager.run_appeal")
    def test_appeal_completed_run_returns_revised_panel(
        self,
        run_appeal_mock,
        stream_pipeline_mock,
        build_model_mock,
        _research_mock,
    ):
        from appeal.service import AppealResult
        from memory.identity import LOCAL_USER
        from memory.models import IdeaRecord

        build_model_mock.return_value = object()
        stream_pipeline_mock.return_value = iter(
            [
                PhaseStarted(phase="roast"),
                RoastPanelCompleted(panel=_panel()),
                PipelineCompleted(
                    roast_panel=_panel(),
                    debate_result={"debate_messages": [], "final_synthesis": "summary"},
                ),
            ]
        )
        run_appeal_mock.return_value = AppealResult(
            revised_panel=_revised_panel(),
            revised_synthesis="Revised synthesis after appeal.",
            target_judges=("vc",),
        )

        create_response = _post_run(self.client)[0]
        run_id = create_response.json()["run_id"]
        _fetch_sse_events(self.client, run_id, manager=self.manager)

        self.idea_store.save(
            IdeaRecord(
                id=run_id,
                user_id=LOCAL_USER,
                idea_text="Founder Journal pitch under appeal.",
                roast_panel=_panel(),
                debate_result={"final_synthesis": "summary"},
            )
        )
        self.idea_store.save(
            IdeaRecord(
                id="prior-run",
                user_id=LOCAL_USER,
                idea_text="Earlier hospital AI pitch with weak traction.",
                roast_panel=_panel(),
                debate_result={"final_synthesis": "Prior NO-GO on demand."},
            )
        )

        appeal_text = (
            "We completed two university validation studies and signed LOIs with two NCAA programs."
        )
        appeal_response = self.client.post(
            f"/api/runs/{run_id}/appeal",
            json={"appeal_text": appeal_text, "target_judges": ["vc"]},
        )
        self.assertEqual(appeal_response.status_code, 200)
        payload = appeal_response.json()
        self.assertEqual(len(payload["original_panel"]["verdicts"]), 5)
        self.assertEqual(len(payload["revised_panel"]["verdicts"]), 5)
        self.assertEqual(payload["revised_synthesis"], "Revised synthesis after appeal.")

        events = self.manager.list_events(run_id)
        self.assertEqual(events[-1].type, "appeal_completed")

        run_appeal_mock.assert_called_once()
        call_kwargs = run_appeal_mock.call_args.kwargs
        self.assertIsNotNone(call_kwargs.get("memory_context"))
        self.assertIn("hospital AI", call_kwargs["memory_context"])
        self.assertEqual(call_kwargs.get("target_judges"), ["vc"])

        saved = self.idea_store.get(run_id)
        self.assertIsNotNone(saved)
        assert saved is not None
        self.assertEqual(saved.appeal_text, appeal_text)
        self.assertEqual(saved.appeal_target_judges, ["vc"])
        self.assertEqual(saved.revised_synthesis, "Revised synthesis after appeal.")
        self.assertEqual(
            saved.revised_panel.model_dump(mode="json"),
            _revised_panel().model_dump(mode="json"),
        )

    def test_appeal_unknown_run_returns_404(self):
        response = self.client.post(
            "/api/runs/missing-run/appeal",
            json={"appeal_text": "We have traction and signed LOIs with two pilots."},
        )
        self.assertEqual(response.status_code, 404)

    @patch("api.run_manager.build_research_context_for_run", return_value=None)
    @patch("api.run_manager.build_model_for_run")
    @patch("api.run_manager.stream_pipeline")
    def test_appeal_incomplete_run_returns_409(
        self,
        stream_pipeline_mock,
        build_model_mock,
        _research_mock,
    ):
        build_model_mock.return_value = object()
        stream_pipeline_mock.return_value = iter([PhaseStarted(phase="roast")])

        create_response = _post_run(self.client)[0]
        run_id = create_response.json()["run_id"]

        appeal_response = self.client.post(
            f"/api/runs/{run_id}/appeal",
            json={"appeal_text": "We have traction and signed LOIs with two pilots."},
        )
        self.assertEqual(appeal_response.status_code, 409)

    @patch("api.run_manager.build_research_context_for_run", return_value=None)
    @patch("api.run_manager.build_model_for_run")
    @patch("api.run_manager.stream_pipeline")
    @patch("api.run_manager.run_appeal")
    def test_list_runs_uses_revised_panel_after_appeal(
        self,
        run_appeal_mock,
        stream_pipeline_mock,
        build_model_mock,
        _research_mock,
    ):
        from appeal.service import AppealResult

        build_model_mock.return_value = object()
        stream_pipeline_mock.return_value = iter(
            [
                PhaseStarted(phase="roast"),
                RoastPanelCompleted(panel=_panel()),
                PipelineCompleted(
                    roast_panel=_panel(),
                    debate_result={"debate_messages": [], "final_synthesis": "summary"},
                ),
            ]
        )
        run_appeal_mock.return_value = AppealResult(
            revised_panel=_revised_panel(),
            revised_synthesis="Revised synthesis after appeal.",
        )

        create_response = _post_run(self.client)[0]
        run_id = create_response.json()["run_id"]
        _fetch_sse_events(self.client, run_id, manager=self.manager)

        appeal_response = self.client.post(
            f"/api/runs/{run_id}/appeal",
            json={
                "appeal_text": (
                    "We completed two university validation studies and signed LOIs "
                    "with two NCAA programs."
                ),
            },
        )
        self.assertEqual(appeal_response.status_code, 200)

        list_response = self.client.get("/api/runs")
        summary = list_response.json()["runs"][0]["verdict_summary"]
        self.assertEqual(summary["fail"], 0)
        self.assertEqual(summary["conditional"], 5)
        self.assertEqual(summary["avg_score"], 4.8)

    @patch("api.run_manager.build_research_context_for_run", return_value=None)
    @patch("api.run_manager.build_model_for_run")
    @patch("api.run_manager.stream_pipeline")
    @patch("api.run_manager.run_appeal")
    def test_duplicate_appeal_returns_409(
        self,
        run_appeal_mock,
        stream_pipeline_mock,
        build_model_mock,
        _research_mock,
    ):
        from appeal.service import AppealResult

        build_model_mock.return_value = object()
        stream_pipeline_mock.return_value = iter(
            [
                PhaseStarted(phase="roast"),
                RoastPanelCompleted(panel=_panel()),
                PipelineCompleted(
                    roast_panel=_panel(),
                    debate_result={"debate_messages": [], "final_synthesis": "summary"},
                ),
            ]
        )
        run_appeal_mock.return_value = AppealResult(
            revised_panel=_revised_panel(),
            revised_synthesis="Revised synthesis after appeal.",
        )

        create_response = _post_run(self.client)[0]
        run_id = create_response.json()["run_id"]
        _fetch_sse_events(self.client, run_id, manager=self.manager)

        body = {
            "appeal_text": (
                "We completed two university validation studies and signed LOIs "
                "with two NCAA programs."
            ),
        }
        first = self.client.post(f"/api/runs/{run_id}/appeal", json=body)
        second = self.client.post(f"/api/runs/{run_id}/appeal", json=body)
        self.assertEqual(first.status_code, 200)
        self.assertEqual(second.status_code, 409)

    @patch("api.run_manager.build_research_context_for_run", return_value=None)
    @patch("api.run_manager.build_model_for_run")
    @patch("api.run_manager.stream_pipeline")
    @patch("api.run_manager.resynthesize_moderator")
    def test_resynthesize_prose_fallback_run(
        self,
        resynthesize_mock,
        stream_pipeline_mock,
        build_model_mock,
        _research_mock,
    ):
        from api.e2e_test_support import _stub_structured_synthesis
        from judges.synthesis import Synthesis, synthesis_to_prose

        build_model_mock.return_value = object()
        structured = _stub_structured_synthesis()
        prose = synthesis_to_prose(Synthesis.model_validate(structured))
        resynthesize_mock.return_value = {
            "final_synthesis": prose,
            "structured_synthesis": structured,
        }
        stream_pipeline_mock.return_value = iter(
            [
                PhaseStarted(phase="roast"),
                RoastPanelCompleted(panel=_panel()),
                PipelineCompleted(
                    roast_panel=_panel(),
                    debate_result={
                        "debate_messages": [
                            {"speaker": "vc", "round": 1, "content": "No moat."},
                            {
                                "speaker": "moderator",
                                "round": 1,
                                "content": "**1. Overall recommendation:** ITERATE\n",
                            },
                        ],
                        "final_synthesis": "**1. Overall recommendation:** ITERATE\n",
                        "structured_synthesis": None,
                        "initial_verdicts": [v.model_dump(mode="json") for v in _panel().verdicts],
                        "revised_verdicts": None,
                    },
                ),
            ]
        )

        create_response = _post_run(self.client)[0]
        run_id = create_response.json()["run_id"]
        _fetch_sse_events(self.client, run_id, manager=self.manager)

        panel_before = self.client.get(f"/api/runs/{run_id}/panel")
        self.assertEqual(panel_before.status_code, 200)
        self.assertIsNone(panel_before.json().get("structured_synthesis"))

        response = self.client.post(f"/api/runs/{run_id}/resynthesize")
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["structured_synthesis"]["overall_recommendation"], "ITERATE")
        self.assertTrue(payload["final_synthesis"])

        panel_after = self.client.get(f"/api/runs/{run_id}/panel")
        self.assertEqual(panel_after.status_code, 200)
        self.assertEqual(
            panel_after.json()["structured_synthesis"]["overall_recommendation"],
            "ITERATE",
        )

        second = self.client.post(f"/api/runs/{run_id}/resynthesize")
        self.assertEqual(second.status_code, 409)

        events = self.manager.list_events(run_id)
        self.assertEqual(events[-1].type, "synthesis_refreshed")
        resynthesize_mock.assert_called_once()

    @patch("api.run_manager.build_research_context_for_run", return_value=None)
    @patch("api.run_manager.build_model_for_run")
    @patch("api.run_manager.stream_pipeline")
    def test_resynthesize_rejects_when_structured_already_present(
        self,
        stream_pipeline_mock,
        build_model_mock,
        _research_mock,
    ):
        from api.e2e_test_support import _stub_structured_synthesis

        build_model_mock.return_value = object()
        structured = _stub_structured_synthesis()
        stream_pipeline_mock.return_value = iter(
            [
                PhaseStarted(phase="roast"),
                RoastPanelCompleted(panel=_panel()),
                PipelineCompleted(
                    roast_panel=_panel(),
                    debate_result={
                        "debate_messages": [],
                        "final_synthesis": "summary",
                        "structured_synthesis": structured,
                    },
                ),
            ]
        )
        create_response = _post_run(self.client)[0]
        run_id = create_response.json()["run_id"]
        _fetch_sse_events(self.client, run_id, manager=self.manager)

        response = self.client.post(f"/api/runs/{run_id}/resynthesize")
        self.assertEqual(response.status_code, 409)

    def test_appeal_rejects_short_text(self):
        create_response = _post_run(self.client)[0]
        run_id = create_response.json()["run_id"]

        response = self.client.post(
            f"/api/runs/{run_id}/appeal",
            json={"appeal_text": "too short"},
        )
        self.assertEqual(response.status_code, 422)

    @patch("api.run_manager.build_research_context_for_run", return_value=None)
    @patch("api.run_manager.build_model_for_run")
    @patch("api.run_manager.stream_pipeline")
    def test_panel_confidence_uses_revised_verdicts_for_guardrails(
        self,
        stream_pipeline_mock,
        build_model_mock,
        _research_mock,
    ):
        """Re-vote scores must drive confidence caps, not the original roast panel."""
        build_model_mock.return_value = object()
        structured = {
            "confidence_dimensions": [
                {
                    "dimension": "demand",
                    "value": 80,
                    "driver": "Buyers keep asking for a journal tied to validation.",
                    "next_action": "Run five paid pilot conversations this week.",
                },
                {
                    "dimension": "pricing",
                    "value": 85,
                    "driver": "Founders already pay for scattered note tools.",
                    "next_action": "Test a $9 monthly price in five sales calls.",
                },
                {
                    "dimension": "competition",
                    "value": 70,
                    "driver": "Notion is generic and not roast-linked.",
                    "next_action": "Map switching costs against Day One and Notion.",
                },
                {
                    "dimension": "moat",
                    "value": 65,
                    "driver": "Feedback loop from prior roasts is sticky.",
                    "next_action": "Ship one roast-to-journal retention experiment.",
                },
            ]
        }
        # Original roast: FAIL score=3 would cap pricing; revised customer score=8 should not.
        revised = [
            v.model_dump(mode="json")
            for v in [
                _revised_verdict("vc", score=7),
                _revised_verdict("engineer", score=6),
                _revised_verdict("pm", score=7),
                _revised_verdict("customer", score=8),
                _revised_verdict("competitor", score=6),
            ]
        ]
        for item in revised:
            item["verdict"] = "PASS"
        stream_pipeline_mock.return_value = iter(
            [
                PhaseStarted(phase="roast"),
                RoastPanelCompleted(panel=_panel()),
                PipelineCompleted(
                    roast_panel=_panel(),
                    debate_result={
                        "debate_messages": [],
                        "final_synthesis": "summary",
                        "structured_synthesis": structured,
                        "revised_verdicts": revised,
                    },
                ),
            ]
        )

        create_response = _post_run(self.client)[0]
        run_id = create_response.json()["run_id"]
        _fetch_sse_events(self.client, run_id, manager=self.manager)

        response = self.client.get(f"/api/runs/{run_id}/panel")
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertEqual(payload["verdicts"][3]["judge"], "customer")
        self.assertEqual(payload["verdicts"][3]["score"], 8)
        snapshot = payload["confidence_snapshot"]
        self.assertIsNotNone(snapshot)
        pricing = next(d for d in snapshot["dimensions"] if d["dimension"] == "pricing")
        self.assertEqual(pricing["value"], 85)

    @patch("api.run_manager.build_research_context_for_run", return_value=None)
    @patch("api.run_manager.build_model_for_run")
    @patch("api.run_manager.stream_pipeline")
    def test_pipeline_exit_without_completed_marks_failed(
        self,
        stream_pipeline_mock,
        build_model_mock,
        _research_mock,
    ):
        build_model_mock.return_value = object()
        stream_pipeline_mock.return_value = iter([PhaseStarted(phase="roast")])

        create_response = _post_run(self.client)[0]
        run_id = create_response.json()["run_id"]
        _fetch_sse_events(self.client, run_id, manager=self.manager)

        record = self.manager.get(run_id)
        assert record is not None
        self.assertEqual(record.status, "failed")
        events = self.manager.list_events(run_id)
        self.assertEqual(events[-1].type, "run_failed")
        self.assertIn("without a result", events[-1].payload["message"])

    @patch("api.run_manager.build_research_context_for_run")
    @patch("api.run_manager.build_model_for_run")
    @patch("api.run_manager.stream_pipeline")
    def test_research_findings_emitted_before_roast(
        self,
        stream_pipeline_mock,
        build_model_mock,
        research_mock,
    ):
        from research.service import ResearchContext, ResearchFinding

        build_model_mock.return_value = object()
        research_mock.return_value = ResearchContext(
            query="AI journal market competitors",
            findings=[
                ResearchFinding(
                    title="Competitor roundup",
                    url="https://example.com/competitors",
                    content="Several journaling apps target founders.",
                )
            ],
        )
        stream_pipeline_mock.return_value = iter(
            [
                PhaseStarted(phase="roast"),
                PipelineCompleted(
                    roast_panel=_panel(),
                    debate_result={"debate_messages": [], "final_synthesis": "Done."},
                ),
            ]
        )

        create_response = _post_run(self.client, enable_web_search=True)[0]
        run_id = create_response.json()["run_id"]
        _fetch_sse_events(self.client, run_id, manager=self.manager)

        events = _events_from_store(self.manager, run_id)
        types = [event["type"] for event in events]
        self.assertIn("research_findings", types)
        findings_event = next(event for event in events if event["type"] == "research_findings")
        self.assertEqual(findings_event["payload"]["query"], "AI journal market competitors")
        self.assertEqual(len(findings_event["payload"]["findings"]), 1)
        self.assertEqual(
            findings_event["payload"]["findings"][0]["url"],
            "https://example.com/competitors",
        )
        self.assertLess(types.index("research_findings"), types.index("phase_started"))

    def test_similar_runs_returns_other_saved_ideas(self):
        from memory.identity import LOCAL_USER
        from memory.models import IdeaRecord

        with patch("api.run_manager.get_idea_store") as store_mock:
            store = store_mock.return_value
            store.semantic_search_enabled = False
            older = IdeaRecord(
                id="older-run-id",
                user_id=LOCAL_USER,
                idea_text="A marketplace for vintage synthesizers with escrow payments.",
                roast_panel=_panel(),
                debate_result={"debate_messages": [], "final_synthesis": "Old synthesis."},
            )
            store.list_recent.side_effect = lambda _user_id, limit=3: [older]

            create_response = _post_run(self.client)[0]
            run_id = create_response.json()["run_id"]

            response = self.client.get(f"/api/runs/{run_id}/similar")
            self.assertEqual(response.status_code, 200)
            payload = response.json()
            self.assertEqual(len(payload["runs"]), 1)
            self.assertEqual(payload["runs"][0]["run_id"], "older-run-id")
            self.assertIn("synthesizers", payload["runs"][0]["idea_preview"])
            store.list_recent.assert_called()
            _args, kwargs = store.list_recent.call_args
            self.assertEqual(_args[0], LOCAL_USER)

    def test_similar_runs_excludes_current_run(self):
        from memory.identity import LOCAL_USER
        from memory.models import IdeaRecord

        with patch("api.run_manager.get_idea_store") as store_mock:
            store = store_mock.return_value
            store.semantic_search_enabled = False

            create_response = _post_run(self.client)[0]
            run_id = create_response.json()["run_id"]

            current = IdeaRecord(
                id=run_id,
                user_id=LOCAL_USER,
                idea_text=IDEA,
                roast_panel=_panel(),
                debate_result={"debate_messages": [], "final_synthesis": "Current synthesis."},
            )
            older = IdeaRecord(
                id="older-run-id",
                user_id=LOCAL_USER,
                idea_text="A marketplace for vintage synthesizers with escrow payments.",
                roast_panel=_panel(),
                debate_result={"debate_messages": [], "final_synthesis": "Old synthesis."},
            )
            store.list_recent.side_effect = lambda _user_id, limit=3: [current, older]

            response = self.client.get(f"/api/runs/{run_id}/similar")
            self.assertEqual(response.status_code, 200)
            run_ids = [row["run_id"] for row in response.json()["runs"]]
            self.assertNotIn(run_id, run_ids)
            self.assertIn("older-run-id", run_ids)

    @patch("api.run_manager.build_research_context_for_run", return_value=None)
    @patch("api.run_manager.build_model_for_run")
    @patch("api.run_manager.stream_pipeline")
    def test_drive_wires_idea_store_persistence(
        self,
        stream_pipeline_mock,
        build_model_mock,
        _research_mock,
    ):
        from memory.identity import LOCAL_USER

        build_model_mock.return_value = object()
        captured: dict = {}

        def capture_and_yield(*args, **kwargs):
            captured.update(kwargs)
            yield PhaseStarted(phase="roast")
            yield PipelineCompleted(
                roast_panel=_panel(),
                debate_result={"debate_messages": [], "final_synthesis": "Done."},
            )

        stream_pipeline_mock.side_effect = capture_and_yield

        create_response = _post_run(self.client)[0]
        run_id = create_response.json()["run_id"]
        _fetch_sse_events(self.client, run_id, manager=self.manager)

        self.assertEqual(captured.get("idea_id"), run_id)
        self.assertEqual(captured.get("user_id"), LOCAL_USER)
        self.assertIsNotNone(captured.get("idea_store"))

    def test_similar_runs_unknown_run_returns_404(self):
        response = self.client.get("/api/runs/missing-run/similar")
        self.assertEqual(response.status_code, 404)

    @patch("api.run_manager.build_research_context_for_run", return_value=None)
    @patch("api.run_manager.build_model_for_run")
    @patch("api.run_manager.stream_pipeline")
    def test_rerun_blocked_without_delta_unless_override_or_worksheet_change(
        self,
        stream_pipeline_mock,
        build_model_mock,
        _research_mock,
    ):
        build_model_mock.return_value = object()

        def _stub_pipeline(*_args, **_kwargs):
            yield PhaseStarted(phase="roast")
            yield PipelineCompleted(
                roast_panel=_panel(),
                debate_result={"debate_messages": [], "final_synthesis": "Done."},
            )

        stream_pipeline_mock.side_effect = _stub_pipeline

        first, ws_id = _post_run(self.client)
        self.assertEqual(first.status_code, 200)
        first_id = first.json()["run_id"]
        _fetch_sse_events(self.client, first_id, manager=self.manager)
        self.assertEqual(self.manager.get(first_id).status, "completed")

        blocked = self.client.post("/api/runs", json={"workspace_id": ws_id})
        self.assertEqual(blocked.status_code, 422)
        self.assertIn("Readiness gate blocked", blocked.json()["detail"])

        with_override = self.client.post(
            "/api/runs",
            json={"workspace_id": ws_id, "readiness_override": True},
        )
        self.assertEqual(with_override.status_code, 200)
        override_id = with_override.json()["run_id"]
        _fetch_sse_events(self.client, override_id, manager=self.manager)
        self.assertEqual(self.manager.get(override_id).status, "completed")

        still_blocked = self.client.post("/api/runs", json={"workspace_id": ws_id})
        self.assertEqual(still_blocked.status_code, 422)

        updated = WORKSHEET_RUN.model_copy(
            update={
                "problem_statement": (
                    "struggle to capture lessons from customer conversations "
                    "before the next build sprint."
                )
            }
        )
        save = self.client.post(
            f"/api/workspaces/{ws_id}/versions",
            json={"worksheet": updated.model_dump(), "minor_edit": False},
        )
        self.assertEqual(save.status_code, 200)
        self.assertTrue(save.json()["created"])

        after_change = self.client.post("/api/runs", json={"workspace_id": ws_id})
        self.assertEqual(after_change.status_code, 200)

    @patch("api.run_manager.build_research_context_for_run", return_value=None)
    @patch("api.run_manager.build_model_for_run")
    @patch("api.run_manager.stream_pipeline")
    def test_rerun_allowed_after_failed_or_cancelled_without_delta(
        self,
        stream_pipeline_mock,
        build_model_mock,
        _research_mock,
    ):
        build_model_mock.return_value = object()
        stream_pipeline_mock.side_effect = RuntimeError("boom")

        failed, ws_id = _post_run(self.client)
        self.assertEqual(failed.status_code, 200)
        failed_id = failed.json()["run_id"]
        _fetch_sse_events(self.client, failed_id, manager=self.manager)
        self.assertEqual(self.manager.get(failed_id).status, "failed")

        retry = self.client.post("/api/runs", json={"workspace_id": ws_id})
        self.assertEqual(retry.status_code, 200)

        cancel_create, _ = _post_run(self.client, workspace_id=ws_id)
        cancel_id = cancel_create.json()["run_id"]
        cancel_response = self.client.post(f"/api/runs/{cancel_id}/cancel")
        self.assertEqual(cancel_response.status_code, 200)
        self.assertEqual(self.manager.get(cancel_id).status, "cancelled")

        after_cancel = self.client.post("/api/runs", json={"workspace_id": ws_id})
        self.assertEqual(after_cancel.status_code, 200)


if __name__ == "__main__":
    unittest.main()
