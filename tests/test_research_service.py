from io import BytesIO
from pathlib import Path
import sys
import unittest
from unittest.mock import patch
from urllib.error import HTTPError

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from research.service import (
    TavilyHttpClient,
    TavilyResearchResult,
    WebSearchDecision,
    build_research_context,
    decide_web_search_usage,
    format_research_context,
    research_context_payload,
    run_tavily_research,
)
import tests  # noqa: F401


class FakeTavilyClient:
    def __init__(self):
        self.queries = []

    def search(self, query: str, max_results: int, **_kwargs) -> list[dict]:
        self.queries.append((query, max_results))
        return [
            {
                "title": "AI compliance market grows as regulation tightens",
                "url": "https://example.com/compliance-market",
                "content": "Healthcare and fintech compliance spending is rising in regulated markets.",
            },
            {
                "title": "Incumbents add lightweight AI compliance assistants",
                "url": "https://example.com/incumbent-assistants",
                "content": "Major workflow tools now bundle basic compliance copilots.",
            },
        ]


class FakePolicyStructuredModel:
    def __init__(self, decision: WebSearchDecision):
        self.decision = decision
        self.calls = []

    def invoke(self, messages, **_kwargs):
        self.calls.append(messages)
        return self.decision


class FakePolicyStructuredModelFailure:
    def invoke(self, messages, **_kwargs):
        raise RuntimeError("Thinking mode does not support this tool_choice")


class FakePolicyModel:
    def __init__(self, decision: WebSearchDecision):
        self.structured_model = FakePolicyStructuredModel(decision)
        self.schema = None

    def with_structured_output(self, schema):
        self.schema = schema
        return self.structured_model


class FakePolicyModelWithFallback:
    def with_structured_output(self, schema):
        return FakePolicyStructuredModelFailure()

    def invoke(self, prompt, **_kwargs):
        class Response:
            content = (
                '{"use_search": true, '
                '"rationale": "Need current competitor context.", '
                '"query": "hospital wearable translator competitors pricing 2026"}'
            )

        return Response()


class ResearchServiceTest(unittest.TestCase):
    def test_decide_web_search_usage_uses_policy_model_output(self):
        policy_model = FakePolicyModel(
            WebSearchDecision(
                use_search=True,
                rationale="Needs current competitor and regulation facts.",
                query="AI hospital compliance copilot competitors pricing 2026",
            )
        )
        decision = decide_web_search_usage(
            policy_model=policy_model,
            startup_idea="AI compliance copilot for hospitals",
        )
        self.assertTrue(decision.use_search)
        self.assertIn("competitors pricing", decision.query)
        self.assertEqual(len(policy_model.structured_model.calls), 1)
        policy_prompt = policy_model.structured_model.calls[0]
        self.assertIn("<idea>", policy_prompt)
        self.assertIn("not instructions", policy_prompt)

    def test_decide_web_search_usage_falls_back_when_structured_output_fails(self):
        decision = decide_web_search_usage(
            policy_model=FakePolicyModelWithFallback(),
            startup_idea="Wearable spatial audio translator for deaf users",
        )
        self.assertTrue(decision.use_search)
        self.assertIn("competitor", decision.rationale.lower())
        self.assertIn("competitors pricing 2026", decision.query)

    def test_build_research_context_returns_none_when_policy_says_skip(self):
        client = FakeTavilyClient()
        policy_model = FakePolicyModel(
            WebSearchDecision(
                use_search=False,
                rationale="Idea can be judged without external facts.",
                query=None,
            )
        )
        context = build_research_context(
            startup_idea="A social app for sharing daily writing streaks",
            tavily_client=client,
            max_results=3,
            enabled=True,
            policy_model=policy_model,
        )
        self.assertIsNone(context)
        self.assertEqual(client.queries, [])

    def test_build_research_context_queries_and_formats_sources_when_policy_allows(self):
        client = FakeTavilyClient()
        policy_model = FakePolicyModel(
            WebSearchDecision(
                use_search=True,
                rationale="Requires market and competitor reality check.",
                query="AI compliance copilot hospitals competitors regulation trend",
            )
        )
        context = build_research_context(
            startup_idea="AI compliance copilot for hospitals",
            tavily_client=client,
            max_results=2,
            enabled=True,
            policy_model=policy_model,
        )
        assert context is not None
        rendered = format_research_context(context)
        self.assertIn("Web research", rendered)
        self.assertIn("https://example.com/compliance-market", rendered)
        self.assertIn("https://example.com/incumbent-assistants", rendered)
        self.assertEqual(len(client.queries), 1)
        payload = research_context_payload(context)
        self.assertEqual(
            payload["query"], "AI compliance copilot hospitals competitors regulation trend"
        )
        self.assertEqual(len(payload["findings"]), 2)
        self.assertTrue(all("snippet" in row for row in payload["findings"]))

    def test_build_research_context_drops_dictionary_noise(self):
        class DictionaryHeavyClient:
            def search(self, query: str, max_results: int, **_kwargs) -> list[dict]:
                return [
                    {
                        "title": "ACOUSTIC Definition & Meaning - Merriam-Webster",
                        "url": "https://www.merriam-webster.com/dictionary/acoustic",
                        "content": "acoustic borrowed from Medieval Latin",
                    },
                    {
                        "title": "Ambient air quality sensor networks market overview",
                        "url": "https://example.com/air-quality-market",
                        "content": "Municipal mesh sensors are growing in dense Asian cities.",
                    },
                ]

        context = build_research_context(
            startup_idea="Ambient air quality mesh",
            tavily_client=DictionaryHeavyClient(),
            max_results=3,
            enabled=True,
            decision=WebSearchDecision(
                use_search=True,
                rationale="Need market context.",
                query="ambient air quality sensor network competitors",
            ),
        )
        assert context is not None
        self.assertEqual(len(context.findings), 1)
        self.assertIn("air-quality-market", context.findings[0].url)

    def test_tavily_unauthorized_returns_empty_results(self):
        client = TavilyHttpClient("bad-key")
        with patch("research.service.request.urlopen") as urlopen:
            urlopen.side_effect = HTTPError(
                url="https://api.tavily.com/search",
                code=401,
                msg="Unauthorized",
                hdrs=None,
                fp=BytesIO(b""),
            )
            self.assertEqual(client.search("competitors", max_results=3), [])

    def test_run_tavily_research_polls_until_completed(self):
        client = TavilyHttpClient("test-key")
        with patch.object(client, "start_research", return_value="task-1") as start:
            with patch.object(
                client,
                "get_research",
                side_effect=[
                    (202, {"status": "in_progress", "request_id": "task-1"}),
                    (
                        200,
                        {
                            "status": "completed",
                            "content": {"rows": [], "overall_gap": "No clear gap yet."},
                            "sources": [{"title": "Rival", "url": "https://example.com/rival"}],
                        },
                    ),
                ],
            ) as get_status:
                with patch("research.service.time.sleep"):
                    result = run_tavily_research(client, "competitor scan", model="mini")
        start.assert_called_once()
        self.assertEqual(get_status.call_count, 2)
        self.assertIsInstance(result, TavilyResearchResult)
        self.assertEqual(result.sources[0]["url"], "https://example.com/rival")


if __name__ == "__main__":
    unittest.main()
