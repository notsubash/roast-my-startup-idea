from datetime import UTC, datetime
from pathlib import Path
import sqlite3
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from judges.schemas import RoastPanel, Verdict, VerdictLabel
from memory.context import build_iteration_context, build_memory_context
from memory.factory import build_idea_store
from memory.identity import get_local_user_id
from memory.lineage import (
    concern_addressed_status,
    fix_status_label,
    group_by_lineage,
    lineage_root_id,
    recommended_fix_status,
    sidebar_lineage_versions,
)
from memory.models import IdeaRecord
from memory.retrieval import records_for_memory
from memory.store import IdeaStore
import tests  # noqa: F401


def _fake_embed_factory(vectors: dict[str, list[float]], *, dimension: int = 3):
    def fake_embed(text: str) -> list[float]:
        lowered = text.lower()
        for key, vector in vectors.items():
            if key in lowered:
                return vector
        return [0.0] * dimension

    return fake_embed


def _panel(score: int, concern: str) -> RoastPanel:
    return RoastPanel(
        verdicts=[
            Verdict(
                judge="vc",
                verdict="FAIL",
                roast="Distribution is expensive and the market does not look venture scale.",
                score=score,
                key_concern=concern,
            ),
            Verdict(
                judge="engineer",
                verdict="CONDITIONAL",
                roast="The build is feasible, but reliability will be harder than the demo suggests.",
                score=score,
                key_concern=concern,
            ),
            Verdict(
                judge="pm",
                verdict="FAIL",
                roast="The target user is too broad, so the product will struggle to find a repeatable wedge.",
                score=score,
                key_concern=concern,
            ),
            Verdict(
                judge="customer",
                verdict="FAIL",
                roast="I would not change my workflow unless this saves obvious time immediately.",
                score=score,
                key_concern=concern,
            ),
            Verdict(
                judge="competitor",
                verdict="FAIL",
                roast="This is easy for incumbents to copy once they see any traction.",
                score=score,
                key_concern=concern,
            ),
        ]
    )


class MemoryTest(unittest.TestCase):
    def test_store_returns_recent_records_for_only_requested_user(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            with IdeaStore(Path(tmpdir) / "ideas.db") as store:
                older = IdeaRecord(
                    user_id="user-1",
                    idea_text="AI calendar for founders",
                    created_at=datetime(2026, 1, 1, tzinfo=UTC),
                    roast_panel=_panel(3, "No urgent buyer."),
                    debate_result={"final_synthesis": "Too vague to fund."},
                )
                newer = IdeaRecord(
                    user_id="user-1",
                    idea_text="AI compliance copilot for hospitals",
                    created_at=datetime(2026, 1, 2, tzinfo=UTC),
                    roast_panel=_panel(6, "Sales cycles are long."),
                    debate_result={"final_synthesis": "Specific but slow to sell."},
                )
                other_user = IdeaRecord(
                    user_id="user-2",
                    idea_text="Consumer habit tracker",
                    roast_panel=_panel(2, "No willingness to pay."),
                    debate_result={"final_synthesis": "Weak consumer urgency."},
                )

                store.save(older)
                store.save(newer)
                store.save(other_user)

                records = store.list_recent("user-1", limit=2)

            self.assertEqual(
                [record.idea_text for record in records],
                [
                    "AI compliance copilot for hospitals",
                    "AI calendar for founders",
                ],
            )

    def test_memory_context_summarizes_prior_ideas_without_full_transcripts(self):
        records = [
            IdeaRecord(
                user_id="user-1",
                idea_text="AI privacy policy summarizer for browser users",
                created_at=datetime(2026, 1, 1, tzinfo=UTC),
                roast_panel=_panel(3, "Users will ignore passive summaries."),
                debate_result={
                    "debate_messages": [
                        {"speaker": "vc", "content": "long transcript that should not leak"}
                    ],
                    "final_synthesis": "The panel agreed passive summaries are too weak.",
                },
            )
        ]

        context = build_memory_context(records)

        self.assertIn("AI privacy policy summarizer", context)
        self.assertNotIn("avg 3.0/10", context)
        self.assertNotIn("/10", context)
        self.assertIn("Users will ignore passive summaries.", context)
        self.assertIn("The panel agreed passive summaries are too weak.", context)
        self.assertNotIn("long transcript that should not leak", context)

    def test_build_iteration_context_includes_prior_concerns_and_evidence(self):
        from validation.schemas import Evidence

        evidence = [
            Evidence(
                id="e1",
                workspace_id="ws",
                type="interview_quote",
                content="Buyer said they would pay $49/mo for weekly digests.",
                occurred_at=datetime(2026, 2, 1, tzinfo=UTC),
            )
        ]
        context = build_iteration_context(
            prior_concerns=[("customer", "No willingness to pay."), ("vc", "TAM too small.")],
            evidence=evidence,
            since=datetime(2026, 1, 15, tzinfo=UTC),
        )
        self.assertIn("revision after a prior review", context)
        self.assertIn("No willingness to pay.", context)
        self.assertIn("interview_quote", context)
        self.assertIn("$49/mo", context)
        self.assertIn("1 items", context)

    def test_build_iteration_context_since_does_not_dump_old_evidence(self):
        from validation.schemas import Evidence

        old = Evidence(
            id="e-old",
            workspace_id="ws",
            type="founder_note",
            content="Pre-review note that must not look like new proof.",
            occurred_at=datetime(2026, 1, 1, tzinfo=UTC),
        )
        context = build_iteration_context(
            prior_concerns=[("customer", "No willingness to pay.")],
            evidence=[old],
            since=datetime(2026, 1, 15, tzinfo=UTC),
        )
        self.assertIn("No willingness to pay.", context)
        self.assertIn("none logged yet", context)
        self.assertNotIn("Pre-review note", context)

    def test_build_iteration_context_empty_without_signals(self):
        self.assertEqual(build_iteration_context(prior_concerns=[], evidence=[]), "")
        framed = build_iteration_context(
            prior_concerns=[],
            evidence=[],
            since=datetime(2026, 1, 15, tzinfo=UTC),
        )
        self.assertIn("revision after a prior review", framed)
        self.assertIn("none logged yet", framed)

    def test_get_local_user_id_persists_across_calls(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            id_path = Path(tmpdir) / "local_user_id"
            db_path = Path(tmpdir) / "ideas.db"

            with patch("memory.identity.LOCAL_USER_ID_PATH", id_path):
                with IdeaStore(db_path) as store:
                    first = get_local_user_id(store)
                    second = get_local_user_id(store)

            self.assertEqual(first, second)
            self.assertEqual(id_path.read_text(encoding="utf-8"), first)

    def test_get_local_user_id_migrates_existing_db_records(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            id_path = Path(tmpdir) / "local_user_id"
            db_path = Path(tmpdir) / "ideas.db"

            with IdeaStore(db_path) as store:
                store.save(
                    IdeaRecord(
                        user_id="session-a",
                        idea_text="First pitch",
                        roast_panel=_panel(4, "Needs clearer buyer."),
                        debate_result={"final_synthesis": "Needs work."},
                    )
                )
                store.save(
                    IdeaRecord(
                        user_id="session-b",
                        idea_text="Second pitch",
                        roast_panel=_panel(5, "Long sales cycle."),
                        debate_result={"final_synthesis": "Maybe."},
                    )
                )

            with patch("memory.identity.LOCAL_USER_ID_PATH", id_path):
                with IdeaStore(db_path) as store:
                    user_id = get_local_user_id(store)
                    records = store.list_recent(user_id, limit=10)

            self.assertEqual(user_id, "local")
            self.assertEqual(
                {record.idea_text for record in records},
                {"First pitch", "Second pitch"},
            )

    def test_list_similar_returns_nearest_neighbors_for_user(self):
        vectors = {
            "hospital compliance": [1.0, 0.0, 0.0],
            "hospital regulatory": [0.99, 0.01, 0.0],
            "dog walking app": [0.0, 1.0, 0.0],
        }
        fake_embed = _fake_embed_factory(vectors)

        with tempfile.TemporaryDirectory() as tmpdir:
            with IdeaStore(
                Path(tmpdir) / "ideas.db",
                embed_fn=fake_embed,
                embedding_dimension=3,
                enable_semantic=True,
            ) as store:
                if not store.semantic_search_enabled:
                    self.skipTest("sqlite-vector extension unavailable in this environment")

                store.save(
                    IdeaRecord(
                        user_id="user-1",
                        idea_text="AI hospital compliance copilot",
                        roast_panel=_panel(4, "Regulatory drag."),
                        debate_result={"final_synthesis": "Compliance wedge."},
                    )
                )
                store.save(
                    IdeaRecord(
                        user_id="user-1",
                        idea_text="AI hospital regulatory automation",
                        roast_panel=_panel(5, "Long sales cycle."),
                        debate_result={"final_synthesis": "Specific buyer."},
                    )
                )
                store.save(
                    IdeaRecord(
                        user_id="user-1",
                        idea_text="On-demand dog walking app",
                        roast_panel=_panel(2, "No moat."),
                        debate_result={"final_synthesis": "Commodity marketplace."},
                    )
                )
                store.save(
                    IdeaRecord(
                        user_id="user-2",
                        idea_text="AI hospital compliance for payers",
                        roast_panel=_panel(6, "Different user."),
                        debate_result={"final_synthesis": "Other user."},
                    )
                )

                similar = store.list_similar(
                    "user-1",
                    "New AI hospital compliance platform",
                    limit=2,
                )

        self.assertEqual(
            [record.idea_text for record in similar],
            [
                "AI hospital compliance copilot",
                "AI hospital regulatory automation",
            ],
        )

    def test_records_for_memory_falls_back_to_recent_without_semantic_search(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            with IdeaStore(Path(tmpdir) / "ideas.db") as store:
                store.save(
                    IdeaRecord(
                        user_id="user-1",
                        idea_text="Older idea",
                        created_at=datetime(2026, 1, 1, tzinfo=UTC),
                        roast_panel=_panel(3, "Old concern."),
                        debate_result={"final_synthesis": "Old synthesis."},
                    )
                )
                store.save(
                    IdeaRecord(
                        user_id="user-1",
                        idea_text="Newer idea",
                        created_at=datetime(2026, 1, 2, tzinfo=UTC),
                        roast_panel=_panel(4, "New concern."),
                        debate_result={"final_synthesis": "New synthesis."},
                    )
                )
                records = records_for_memory(store, "user-1", "unrelated query", limit=2)

        self.assertEqual([record.idea_text for record in records], ["Newer idea", "Older idea"])

    def test_records_for_memory_uses_semantic_search_when_enabled(self):
        vectors = {
            "hospital compliance": [1.0, 0.0, 0.0],
            "dog walking app": [0.0, 1.0, 0.0],
        }
        fake_embed = _fake_embed_factory(vectors)

        with tempfile.TemporaryDirectory() as tmpdir:
            with IdeaStore(
                Path(tmpdir) / "ideas.db",
                embed_fn=fake_embed,
                embedding_dimension=3,
                enable_semantic=True,
            ) as store:
                if not store.semantic_search_enabled:
                    self.skipTest("sqlite-vector extension unavailable in this environment")

                store.save(
                    IdeaRecord(
                        user_id="user-1",
                        idea_text="On-demand dog walking app",
                        created_at=datetime(2026, 1, 3, tzinfo=UTC),
                        roast_panel=_panel(2, "No moat."),
                        debate_result={"final_synthesis": "Commodity marketplace."},
                    )
                )
                store.save(
                    IdeaRecord(
                        user_id="user-1",
                        idea_text="AI hospital compliance copilot",
                        created_at=datetime(2026, 1, 1, tzinfo=UTC),
                        roast_panel=_panel(4, "Regulatory drag."),
                        debate_result={"final_synthesis": "Compliance wedge."},
                    )
                )

                records = records_for_memory(
                    store,
                    "user-1",
                    "New AI hospital compliance platform",
                    limit=1,
                )

        self.assertEqual(
            [record.idea_text for record in records], ["AI hospital compliance copilot"]
        )

    def test_records_for_memory_falls_back_when_vector_search_fails(self):
        vectors = {"hospital compliance": [1.0, 0.0, 0.0]}
        fake_embed = _fake_embed_factory(vectors)

        with tempfile.TemporaryDirectory() as tmpdir:
            with IdeaStore(
                Path(tmpdir) / "ideas.db",
                embed_fn=fake_embed,
                embedding_dimension=3,
                enable_semantic=True,
            ) as store:
                if not store.semantic_search_enabled:
                    self.skipTest("sqlite-vector extension unavailable in this environment")

                store.save(
                    IdeaRecord(
                        user_id="user-1",
                        idea_text="Newer hospital idea",
                        created_at=datetime(2026, 1, 2, tzinfo=UTC),
                        roast_panel=_panel(5, "Sales cycle."),
                        debate_result={"final_synthesis": "Specific."},
                    )
                )

                original_conn = store._conn

                class _ConnWrapper:
                    def __init__(self, conn):
                        self._inner = conn

                    def execute(self, sql, params=()):
                        if "vector_full_scan" in sql:
                            raise sqlite3.OperationalError("vector scan failed")
                        return self._inner.execute(sql, params)

                    def commit(self):
                        return self._inner.commit()

                    def close(self):
                        return self._inner.close()

                store._conn = _ConnWrapper(original_conn)  # type: ignore[assignment]

                records = records_for_memory(
                    store,
                    "user-1",
                    "AI hospital compliance platform",
                    limit=1,
                )

        self.assertEqual([record.idea_text for record in records], ["Newer hospital idea"])

    @patch("memory.factory.build_embedding_fn", side_effect=ValueError("unsupported model"))
    @patch("memory.factory.get_settings")
    def test_build_idea_store_disables_semantic_on_embedder_failure(
        self,
        get_settings_mock,
        _build_embedding_fn_mock,
    ):
        from config import Settings

        get_settings_mock.return_value = Settings(
            local_model="ollama:qwen3.5:9b",
            deepseek_model="deepseek-v4-pro",
            deepseek_base_url="https://api.deepseek.com",
            embedding_model="bad:model",
            embedding_dimension=768,
            enable_semantic_memory=True,
            max_debate_rounds=3,
            enable_web_search=False,
            web_search_max_results=3,
            sse_heartbeat_seconds=15.0,
            stale_run_minutes=30,
            runs_db_path=Path("data/runs.db"),
        )

        store = build_idea_store()
        try:
            self.assertFalse(store.semantic_search_enabled)
        finally:
            store.close()

    def test_store_works_from_worker_thread(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            store = IdeaStore(Path(tmpdir) / "ideas.db")
            record = IdeaRecord(
                user_id="user-1",
                idea_text="AI calendar for founders",
                roast_panel=_panel(3, "No urgent buyer."),
                debate_result={"final_synthesis": "Too vague to fund."},
            )
            store.save(record)
            errors: list[Exception] = []

            def read_from_thread() -> None:
                try:
                    rows = store.list_recent("user-1", limit=1)
                    if not rows:
                        raise AssertionError("expected one record")
                except Exception as exc:
                    errors.append(exc)

            thread = threading.Thread(target=read_from_thread)
            thread.start()
            thread.join()
            store.close()
            self.assertEqual(errors, [])

    def test_legacy_idea_record_json_without_fix_fields_loads(self):
        legacy_json = (
            '{"id":"legacy-1","user_id":"user-1","idea_text":"AI calendar for founders",'
            '"created_at":"2026-01-01T00:00:00+00:00",'
            '"roast_panel":{"verdicts":[{"judge":"vc","verdict":"FAIL",'
            '"roast":"Distribution is expensive and the market does not look venture scale.",'
            '"score":3,"key_concern":"No urgent buyer."},'
            '{"judge":"engineer","verdict":"CONDITIONAL",'
            '"roast":"The build is feasible, but reliability will be harder than the demo suggests.",'
            '"score":5,"key_concern":"Reliability risk."},'
            '{"judge":"pm","verdict":"FAIL",'
            '"roast":"The target user is too broad, so the product will struggle to find a repeatable wedge.",'
            '"score":4,"key_concern":"Unclear ICP."},'
            '{"judge":"customer","verdict":"FAIL",'
            '"roast":"I would not change my workflow unless this saves obvious time immediately.",'
            '"score":3,"key_concern":"Weak switching incentive."},'
            '{"judge":"competitor","verdict":"FAIL",'
            '"roast":"This is easy for incumbents to copy once they see any traction.",'
            '"score":2,"key_concern":"Easy replication."}]},'
            '"debate_result":{"final_synthesis":"Too vague to fund."}}'
        )
        record = IdeaRecord.model_validate_json(legacy_json)
        self.assertIsNone(record.roast_panel.verdicts[0].recommended_fix)
        self.assertIsNone(record.roast_panel.verdicts[0].evidence_to_change_verdict)

    def test_legacy_idea_record_json_without_version_fields_loads(self):
        legacy_json = (
            '{"id":"legacy-2","user_id":"user-1","idea_text":"AI calendar for founders",'
            '"created_at":"2026-01-01T00:00:00+00:00",'
            '"roast_panel":{"verdicts":[{"judge":"vc","verdict":"FAIL",'
            '"roast":"Distribution is expensive and the market does not look venture scale.",'
            '"score":3,"key_concern":"No urgent buyer."},'
            '{"judge":"engineer","verdict":"CONDITIONAL",'
            '"roast":"The build is feasible, but reliability will be harder than the demo suggests.",'
            '"score":5,"key_concern":"Reliability risk."},'
            '{"judge":"pm","verdict":"FAIL",'
            '"roast":"The target user is too broad, so the product will struggle to find a repeatable wedge.",'
            '"score":4,"key_concern":"Unclear ICP."},'
            '{"judge":"customer","verdict":"FAIL",'
            '"roast":"I would not change my workflow unless this saves obvious time immediately.",'
            '"score":3,"key_concern":"Weak switching incentive."},'
            '{"judge":"competitor","verdict":"FAIL",'
            '"roast":"This is easy for incumbents to copy once they see any traction.",'
            '"score":2,"key_concern":"Easy replication."}]},'
            '"debate_result":{"final_synthesis":"Too vague to fund."}}'
        )
        record = IdeaRecord.model_validate_json(legacy_json)
        self.assertIsNone(record.parent_id)
        self.assertEqual(record.version, 1)

    def test_direct_submission_is_standalone_v1(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            with IdeaStore(Path(tmpdir) / "ideas.db") as store:
                record = IdeaRecord(
                    user_id="user-1",
                    idea_text="First pitch",
                    roast_panel=_panel(4, "Needs clearer buyer."),
                    debate_result={"final_synthesis": "Needs work."},
                )
                store.save(record)
                loaded = store.list_recent("user-1", limit=1)[0]

        self.assertIsNone(loaded.parent_id)
        self.assertEqual(loaded.version, 1)

    def test_refine_child_links_to_parent_with_incremented_version(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            with IdeaStore(Path(tmpdir) / "ideas.db") as store:
                parent = IdeaRecord(
                    user_id="user-1",
                    idea_text="Original pitch",
                    roast_panel=_panel(4, "Needs clearer buyer."),
                    debate_result={"final_synthesis": "Needs work."},
                )
                store.save(parent)
                child = IdeaRecord(
                    user_id="user-1",
                    idea_text="Refined pitch with pricing",
                    roast_panel=_panel(6, "Sales cycle still long."),
                    debate_result={"final_synthesis": "Improved wedge."},
                    parent_id=parent.id,
                    version=parent.version + 1,
                )
                store.save(child)
                records = {record.id: record for record in store.list_recent("user-1", limit=10)}

        self.assertEqual(records[child.id].parent_id, parent.id)
        self.assertEqual(records[child.id].version, 2)
        self.assertIsNone(records[parent.id].parent_id)
        self.assertEqual(records[parent.id].version, 1)

    def test_refine_from_v2_produces_v3(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            with IdeaStore(Path(tmpdir) / "ideas.db") as store:
                root = IdeaRecord(
                    user_id="user-1",
                    idea_text="v1 pitch",
                    roast_panel=_panel(3, "Too vague."),
                    debate_result={"final_synthesis": "Pass."},
                )
                store.save(root)
                v2 = IdeaRecord(
                    user_id="user-1",
                    idea_text="v2 pitch",
                    roast_panel=_panel(5, "Better wedge."),
                    debate_result={"final_synthesis": "Maybe."},
                    parent_id=root.id,
                    version=2,
                )
                store.save(v2)
                v3 = IdeaRecord(
                    user_id="user-1",
                    idea_text="v3 pitch",
                    roast_panel=_panel(6, "Traction shown."),
                    debate_result={"final_synthesis": "Stronger."},
                    parent_id=v2.id,
                    version=v2.version + 1,
                )
                store.save(v3)
                records = {record.id: record for record in store.list_recent("user-1", limit=10)}

        self.assertEqual(records[v3.id].parent_id, v2.id)
        self.assertEqual(records[v3.id].version, 3)

    def test_store_get_returns_record_by_id(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            with IdeaStore(Path(tmpdir) / "ideas.db") as store:
                record = IdeaRecord(
                    user_id="user-1",
                    idea_text="Lookup me",
                    roast_panel=_panel(4, "Needs clearer buyer."),
                    debate_result={"final_synthesis": "Needs work."},
                )
                store.save(record)
                loaded = store.get(record.id)
                missing = store.get("does-not-exist")

        self.assertIsNotNone(loaded)
        assert loaded is not None
        self.assertEqual(loaded.id, record.id)
        self.assertIsNone(missing)

    def test_group_by_lineage_clusters_versions_and_sorts_by_latest(self):
        root = IdeaRecord(
            user_id="user-1",
            idea_text="Pitch A v1",
            created_at=datetime(2026, 1, 1, tzinfo=UTC),
            roast_panel=_panel(3, "Too vague."),
            debate_result={"final_synthesis": "Pass."},
        )
        child = IdeaRecord(
            user_id="user-1",
            idea_text="Pitch A v2",
            created_at=datetime(2026, 1, 3, tzinfo=UTC),
            roast_panel=_panel(5, "Better wedge."),
            debate_result={"final_synthesis": "Maybe."},
            parent_id=root.id,
            version=2,
        )
        standalone = IdeaRecord(
            user_id="user-1",
            idea_text="Unrelated pitch",
            created_at=datetime(2026, 1, 2, tzinfo=UTC),
            roast_panel=_panel(4, "Different concern."),
            debate_result={"final_synthesis": "Other."},
        )
        records = [root, child, standalone]
        grouped = group_by_lineage(records)

        self.assertEqual(len(grouped), 2)
        self.assertEqual([item.version for item in grouped[0]], [1, 2])
        self.assertEqual(grouped[0][0].idea_text, "Pitch A v1")
        self.assertEqual(grouped[1][0].idea_text, "Unrelated pitch")
        self.assertEqual(lineage_root_id(child, {r.id: r for r in records}), root.id)

    def test_concern_addressed_status_uses_score_and_concern_heuristics(self):
        prior = Verdict(
            judge="vc",
            verdict="FAIL",
            roast="Distribution is expensive and the market does not look venture scale.",
            score=3,
            key_concern="No urgent buyer.",
        )
        improved = prior.model_copy(update={"score": 5, "key_concern": "Still unclear ICP."})
        unchanged = prior.model_copy(update={"key_concern": "No urgent buyer."})
        shifted = prior.model_copy(update={"key_concern": "Pricing still unproven."})

        self.assertEqual(concern_addressed_status(prior, improved), "Concern changed")
        self.assertEqual(concern_addressed_status(prior, unchanged), "Unchanged")
        self.assertEqual(concern_addressed_status(prior, shifted), "Concern changed")

    def test_concern_addressed_status_score_decrease_is_argument_changed(self):
        prior = Verdict(
            judge="vc",
            verdict="CONDITIONAL",
            roast="The build is feasible, but reliability will be harder than the demo suggests.",
            score=6,
            key_concern="Pricing still unproven.",
        )
        regressed = prior.model_copy(update={"score": 4, "key_concern": "Buyer still unclear."})

        self.assertEqual(concern_addressed_status(prior, regressed), "Concern changed")

    def test_concern_addressed_status_verdict_change_without_concern_change(self):
        prior = Verdict(
            judge="vc",
            verdict="FAIL",
            roast="Distribution is expensive and the market does not look venture scale.",
            score=4,
            key_concern="No urgent buyer.",
        )
        improved_verdict = prior.model_copy(
            update={"verdict": VerdictLabel.CONDITIONAL, "key_concern": "No urgent buyer."}
        )

        self.assertEqual(concern_addressed_status(prior, improved_verdict), "Argument changed")

    def test_recommended_fix_status_still_open_and_shifted(self):
        prior = Verdict(
            judge="vc",
            verdict="FAIL",
            roast="Distribution is expensive and the market does not look venture scale.",
            score=5,
            key_concern="No urgent buyer.",
            recommended_fix="Run five buyer interviews this week.",
        )
        regressed = prior.model_copy(update={"score": 3})
        shifted = prior.model_copy(update={"key_concern": "Pricing still unproven."})

        self.assertEqual(recommended_fix_status(prior, regressed), "Argument changed")
        self.assertEqual(recommended_fix_status(prior, shifted), "Concern changed")

    def test_fix_status_label_neutralizes_shifted_copy(self):
        self.assertEqual(fix_status_label("Argument changed"), "Argument changed")
        self.assertEqual(fix_status_label("Unchanged"), "Unchanged")
        self.assertEqual(fix_status_label("Concern changed"), "Status unclear")

    def test_recommended_fix_status_none_when_prior_has_no_fix(self):
        prior = Verdict(
            judge="vc",
            verdict="FAIL",
            roast="Distribution is expensive and the market does not look venture scale.",
            score=3,
            key_concern="No urgent buyer.",
        )
        current = prior.model_copy(update={"score": 5})

        self.assertIsNone(recommended_fix_status(prior, current))

    def test_recommended_fix_status_reuses_concern_heuristics(self):
        prior = Verdict(
            judge="vc",
            verdict="FAIL",
            roast="Distribution is expensive and the market does not look venture scale.",
            score=3,
            key_concern="No urgent buyer.",
            recommended_fix="Run five buyer interviews this week.",
        )
        improved = prior.model_copy(update={"score": 5, "key_concern": "Still unclear ICP."})

        self.assertEqual(recommended_fix_status(prior, improved), "Concern changed")

    def test_sidebar_lineage_versions_shows_tail_and_hides_older(self):
        records = [
            IdeaRecord(
                user_id="user-1",
                idea_text=f"v{i}",
                version=i,
                roast_panel=_panel(i, "concern"),
                debate_result={"final_synthesis": "ok"},
            )
            for i in range(1, 6)
        ]
        visible, hidden = sidebar_lineage_versions(records)

        self.assertEqual([r.version for r in visible], [4, 5])
        self.assertEqual([r.version for r in hidden], [1, 2, 3])

    def test_sidebar_lineage_versions_keeps_short_chains_intact(self):
        records = [
            IdeaRecord(
                user_id="user-1",
                idea_text="v1",
                version=1,
                roast_panel=_panel(3, "concern"),
                debate_result={"final_synthesis": "ok"},
            ),
            IdeaRecord(
                user_id="user-1",
                idea_text="v2",
                version=2,
                roast_panel=_panel(4, "concern"),
                debate_result={"final_synthesis": "ok"},
            ),
        ]
        visible, hidden = sidebar_lineage_versions(records)

        self.assertEqual(len(visible), 2)
        self.assertEqual(hidden, [])


if __name__ == "__main__":
    unittest.main()
