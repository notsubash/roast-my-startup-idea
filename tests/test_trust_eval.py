"""Trust eval: decision-quality scorers, debate compare, provenance, claim flags."""

from __future__ import annotations

from pathlib import Path
import sys
import tempfile
import unittest

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT))
sys.path.insert(0, str(PROJECT_ROOT / "src"))

from api.workspace_store import WorkspaceStore
from evals.compare_debate import compare_debate_results, recommend_debate_policy
from evals.dataset.loader import coverage_summary, load_golden_ideas
from evals.scorers.trust import (
    citation_support,
    counterfactual_consistency,
    proof_bar_specificity,
    score_trust,
)
from idea_context import UNTRUSTED_DATA_INSTRUCTION, wrap_user_idea
from judges.schemas import ClaimCitation, Verdict, VerdictLabel, judgeLabel
from observability.assist_events import log_assist_event
from validation.belief import belief_drafts_from_links
from validation.fixtures import SAMPLE_WORKSHEET
from validation.provenance import (
    build_assist_provenance,
    finalize_writeback_provenance,
    prompt_bundle_id,
    resolve_provider_model,
    run_provenance_stamp,
)
from validation.schemas import (
    AiProvenance,
    AssumptionLinkProposal,
    CreateAssumptionRequest,
    CreateBeliefUpdateRequest,
    CreateEvidenceRequest,
    CreateInterviewRequest,
)


def _verdict(**kwargs) -> dict:
    defaults = dict(
        judge="vc",
        verdict="CONDITIONAL",
        score=4,
        key_concern="No LOIs from target buyers yet.",
        recommended_fix="Collect five signed letters of intent.",
        evidence_to_change_verdict="Five LOIs from ICP buyers with price named.",
        roast="Demand is still a story, not a signed commitment from buyers.",
        citations=[],
    )
    defaults.update(kwargs)
    return defaults


class TrustCorpusTest(unittest.TestCase):
    def test_golden_corpus_covers_trust_facets(self):
        ideas = load_golden_ideas()
        self.assertGreaterEqual(len(ideas), 18)
        coverage = coverage_summary(ideas)
        for stage in ("pre_idea", "idea", "mvp", "traction"):
            self.assertIn(stage, coverage["stages"], stage)
        for profile in ("none", "weak", "strong", "contradictory"):
            self.assertIn(profile, coverage["evidence_profiles"], profile)
        self.assertGreaterEqual(len(coverage["adversarial_ids"]), 2)
        self.assertTrue(
            {"marketplace", "services", "usage", "b2b_saas"} & set(coverage["business_models"])
        )


class TrustScorerTest(unittest.TestCase):
    def test_proof_bar_specificity(self):
        specific = proof_bar_specificity(
            [
                _verdict(evidence_to_change_verdict="Five LOIs with price named."),
                _verdict(
                    judge="engineer",
                    evidence_to_change_verdict="Talk to users",
                ),
            ]
        )
        self.assertEqual(specific["proof_asks_specific"], 1)
        self.assertFalse(specific["proof_specificity_passed"])

    def test_citation_support_flags(self):
        ok = citation_support(
            [
                _verdict(
                    citations=[
                        {
                            "claim": "Competitors charge $49/mo",
                            "url": "https://example.com/pricing",
                            "support": "supported",
                        },
                        {
                            "claim": "Market is ten billion dollars",
                            "support": "unsupported",
                        },
                    ]
                )
            ],
            research_status="ok",
        )
        self.assertTrue(ok["citation_support_passed"])

        dirty = citation_support(
            [
                _verdict(
                    citations=[
                        {
                            "claim": "Market is $10B",
                            "url": "https://example.com/old",
                            "support": "supported",
                        }
                    ]
                )
            ],
            research_status="no_findings",
        )
        self.assertFalse(dirty["empty_research_clean"])
        self.assertFalse(dirty["citation_support_passed"])

    def test_finalize_does_not_mix_provider_model(self):
        from validation.provenance import finalize_writeback_provenance
        from validation.schemas import AiProvenance

        mixed = finalize_writeback_provenance(
            AiProvenance(assist_type="handoff", provider="ollama")
        )
        assert mixed is not None
        self.assertEqual(mixed.provider, "ollama")
        self.assertTrue(mixed.model)
        self.assertNotIn("deepseek", mixed.model.lower())

    def test_prompt_bundle_id_is_content_hash(self):
        bundle = prompt_bundle_id()
        self.assertEqual(len(bundle), 12)
        self.assertTrue(all(c in "0123456789abcdef" for c in bundle))
        # Stable across calls (cached); changes only when prompt files change.
        self.assertEqual(bundle, prompt_bundle_id())

    def test_claim_citation_schema_support(self):
        cite = ClaimCitation(
            claim="Incumbent pricing starts at $49",
            url="https://example.com/pricing",
            support="stale",
        )
        self.assertEqual(cite.support, "stale")
        unsupported = ClaimCitation(
            claim="Market is ten billion dollars",
            support="unsupported",
        )
        self.assertIsNone(unsupported.url)
        Verdict(
            judge=judgeLabel.VC,
            verdict=VerdictLabel.CONDITIONAL,
            score=4,
            key_concern="No LOIs from target buyers yet.",
            recommended_fix="Collect five signed letters of intent.",
            evidence_to_change_verdict="Five LOIs from ICP buyers with price named.",
            roast="Demand is still a story, not a signed commitment from buyers.",
            citations=[cite, unsupported],
        )

    def test_extract_uses_structured_synthesis(self):
        from evals.scorers.trust import extract_next_actions

        actions = extract_next_actions(
            {
                "debate_result": {
                    "structured_synthesis": {
                        "highest_priority": "Run five LOI calls this week.",
                        "recommended_experiment": {
                            "title": "5 buyer LOI calls",
                            "hypothesis": "Buyers will name a price.",
                            "pass_fail_threshold": "3 of 5 name a price",
                        },
                    }
                },
                "roast_panel": {"verdicts": []},
            }
        )
        self.assertIn("run five loi calls this week.", actions)
        self.assertIn("5 buyer loi calls", actions)

    def test_counterfactual_consistency(self):
        passed = counterfactual_consistency(
            linked_assumption_ids={"a1"},
            belief_assumption_ids_before=set(),
            belief_assumption_ids_after={"a1"},
            unchanged_assumption_ids={"a2"},
        )
        self.assertTrue(passed["counterfactual_passed"])

        failed = counterfactual_consistency(
            linked_assumption_ids={"a1"},
            belief_assumption_ids_before=set(),
            belief_assumption_ids_after={"a1", "a2"},
            unchanged_assumption_ids={"a2"},
        )
        self.assertFalse(failed["counterfactual_passed"])

    def test_score_trust_informational(self):
        result = {
            "roast_panel": {
                "verdicts": [
                    _verdict(
                        evidence_to_change_verdict="Signed LOI from 5 ICP buyers at named price.",
                        citations=[
                            {
                                "claim": "ServiceTitan dominates mid-market",
                                "url": "https://example.com/st",
                                "support": "supported",
                            }
                        ],
                    )
                ]
            },
            "debate_result": {
                "synthesis": {
                    "highest_priority": "Prove switching willingness with paid pilot.",
                }
            },
            "research": {"status": "ok"},
        }
        metrics = score_trust(result)
        self.assertFalse(metrics["trust_gate_enabled"])
        self.assertTrue(metrics["proof"]["proof_specificity_passed"])
        self.assertIn("prove switching willingness", metrics["next_actions"][0])


class TrustDebateCompareTest(unittest.TestCase):
    def test_prefer_one_pass_when_no_lift(self):
        decision = recommend_debate_policy(mean_new_actions=0.2, cost_ratio=2.0, latency_ratio=2.0)
        self.assertEqual(decision["recommendation"], "prefer_one_dissent_pass")

    def test_compare_debate_results_synthetic(self):
        one = [
            {
                "idea_id": "x",
                "roast_panel": {"verdicts": [_verdict(evidence_to_change_verdict="Get 5 LOIs.")]},
                "debate_result": {"synthesis": {"highest_priority": "Get 5 LOIs."}},
                "run_metrics": {"estimated_cost_usd": 0.01, "total_seconds": 10},
            }
        ]
        multi = [
            {
                "idea_id": "x",
                "roast_panel": {"verdicts": [_verdict(evidence_to_change_verdict="Get 5 LOIs.")]},
                "debate_result": {
                    "structured_synthesis": {
                        "highest_priority": "Get 5 LOIs.",
                        "top_priorities": ["Also run a pricing page test."],
                        "recommended_experiment": {
                            "title": "Pricing page smoke test",
                            "hypothesis": "Visitors will request a demo.",
                        },
                    }
                },
                "run_metrics": {"estimated_cost_usd": 0.03, "total_seconds": 30},
            }
        ]
        report = compare_debate_results(one, multi)
        self.assertGreaterEqual(report["per_idea"][0]["actions"]["new_actions_from_b"], 1)
        self.assertIn("recommendation", report["decision"])


class TrustProvenanceTest(unittest.TestCase):
    def test_runtime_provider_resolution(self):
        provider, model = resolve_provider_model("local")
        self.assertEqual(provider, "ollama")
        self.assertTrue(model)
        stamp = run_provenance_stamp("deepseek")
        self.assertEqual(stamp["provider"], "deepseek")
        self.assertEqual(stamp["prompt_version"], prompt_bundle_id())

    def test_finalize_uses_prompt_bundle_id(self):
        finalized = finalize_writeback_provenance(AiProvenance(assist_type="handoff"))
        assert finalized is not None
        self.assertEqual(finalized.prompt_version, prompt_bundle_id())
        built = build_assist_provenance("validation_coach", model_runtime="local")
        self.assertEqual(built.provider, "ollama")


class TrustBeliefCounterfactualStoreTest(unittest.TestCase):
    def setUp(self):
        self._tmpdir = tempfile.TemporaryDirectory()
        self.store = WorkspaceStore(db_path=Path(self._tmpdir.name) / "workspaces.db")
        self.workspace, _, _ = self.store.create_workspace(SAMPLE_WORKSHEET)

    def tearDown(self):
        self.store.close()
        self._tmpdir.cleanup()

    def test_only_linked_assumption_gets_belief(self):
        a1 = self.store.create_assumption(
            self.workspace.id,
            CreateAssumptionRequest(statement="Buyers will pay before UI polish ships."),
        )
        a2 = self.store.create_assumption(
            self.workspace.id,
            CreateAssumptionRequest(statement="Compliance VPs own the budget."),
        )
        interview = self.store.create_interview(
            self.workspace.id,
            CreateInterviewRequest(
                person_label="Buyer",
                notes="Would pay $49/mo for weekly digests without a redesign.",
            ),
        )
        evidence = self.store.create_evidence(
            self.workspace.id,
            CreateEvidenceRequest(
                type="interview_quote",
                content="Buyer said they would pay $49/mo for weekly digests without a redesign.",
                interview_id=interview.id,
            ),
        )
        drafts = belief_drafts_from_links(
            [
                AssumptionLinkProposal(
                    assumption_id=a1.id,
                    direction="supports",
                    rationale="Quote names price and willingness without polish.",
                )
            ],
            evidence_id=evidence.id,
        )
        for draft in drafts:
            self.store.create_belief_update(self.workspace.id, draft)
        beliefs = self.store.list_belief_updates(self.workspace.id)
        moved = {b.assumption_id for b in beliefs}
        check = counterfactual_consistency(
            linked_assumption_ids={a1.id},
            belief_assumption_ids_before=set(),
            belief_assumption_ids_after=moved,
            unchanged_assumption_ids={a2.id},
        )
        self.assertTrue(check["counterfactual_passed"])
        self.assertEqual(moved, {a1.id})


class TrustHardeningTest(unittest.TestCase):
    def test_injection_ideas_are_wrapped(self):
        adversarial = [idea for idea in load_golden_ideas() if idea.adversarial]
        self.assertGreaterEqual(len(adversarial), 2)
        for idea in adversarial:
            wrapped = wrap_user_idea(idea.idea_text)
            self.assertTrue(
                "<idea>" in wrapped or "<user_idea>" in wrapped,
                wrapped[:80],
            )
            self.assertIn(idea.idea_text[:40], wrapped)
            self.assertTrue(len(UNTRUSTED_DATA_INSTRUCTION) > 20)

    def test_assist_event_cost_per_saved_action(self):
        payload = log_assist_event(
            workspace_id="ws-1",
            assist_type="handoff",
            outcome="accepted",
            object_type="experiment",
            object_id="exp-1",
            source_run_id="run-1",
            estimated_cost_usd=0.04,
            total_seconds=42.0,
        )
        self.assertEqual(payload["cost_per_saved_action"]["estimated_cost_usd"], 0.04)

    def test_belief_update_stamps_provenance_when_provided(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        store = WorkspaceStore(db_path=Path(tmp.name) / "w.db")
        self.addCleanup(store.close)
        workspace, _, _ = store.create_workspace(SAMPLE_WORKSHEET)
        assumption = store.create_assumption(
            workspace.id,
            CreateAssumptionRequest(statement="Customers will pay before polish ships."),
        )
        interview = store.create_interview(
            workspace.id,
            CreateInterviewRequest(
                person_label="Buyer",
                notes="Committed to $49/mo in writing during the call.",
            ),
        )
        evidence = store.create_evidence(
            workspace.id,
            CreateEvidenceRequest(
                type="interview_quote",
                content="Buyer committed to $49/mo in writing during the call.",
                interview_id=interview.id,
            ),
        )
        update = store.create_belief_update(
            workspace.id,
            CreateBeliefUpdateRequest(
                assumption_id=assumption.id,
                kind="strengthened",
                rationale="Interview quote cites willingness to pay.",
                evidence_ids=[evidence.id],
                ai_provenance=AiProvenance(assist_type="map_evidence"),
            ),
        )
        assert update.ai_provenance is not None
        self.assertEqual(update.ai_provenance.prompt_version, prompt_bundle_id())
        self.assertTrue(update.ai_provenance.provider)


if __name__ == "__main__":
    unittest.main()
