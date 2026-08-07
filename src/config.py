from dataclasses import dataclass
from functools import lru_cache
import os
from pathlib import Path

from dotenv import load_dotenv

from observability.langsmith import configure_observability

PROJECT_ROOT = Path(__file__).resolve().parents[1]
PROMPTS_DIR = PROJECT_ROOT / "src" / "prompts"

JUDGE_ORDER = ["vc", "engineer", "pm", "customer", "competitor"]

DEBATE_PERSONAS = {
    "vc": "A blunt VC. Focus on market size, moat, CAC, scalability, and fundability.",
    "engineer": "A senior staff engineer. Focus on feasibility, complexity, reliability, and technical differentiation.",
    "pm": "A principal product manager. Focus on ICP, pain, positioning, prioritization, and product-market fit.",
    "customer": "An impatient target customer. Focus on willingness to pay, friction, alternatives, and urgency.",
    "competitor": "An incumbent competitor. Focus on defensibility, replication risk, switching costs, and market position.",
}


@dataclass(frozen=True)
class Settings:
    local_model: str
    deepseek_model: str
    deepseek_base_url: str
    embedding_model: str
    embedding_dimension: int
    enable_semantic_memory: bool
    max_debate_rounds: int
    enable_web_search: bool
    web_search_max_results: int
    sse_heartbeat_seconds: float
    stale_run_minutes: int
    llm_temperature: float = 0.2
    llm_max_tokens: int = 4096
    runs_db_path: Path = PROJECT_ROOT / "data" / "runs.db"
    workspaces_db_path: Path = PROJECT_ROOT / "data" / "workspaces.db"
    ideas_db_path: Path = PROJECT_ROOT / "data" / "ideas.db"
    rate_limit_enabled: bool = True
    rate_limit_requests: int = 30
    rate_limit_burst: int = 10
    rate_limit_window_seconds: float = 60.0
    rate_limit_appeal_requests: int = 5
    rate_limit_appeal_burst: int = 2
    rate_limit_appeal_window_seconds: float = 60.0
    max_run_seconds: int = 600
    enable_revote: bool = True
    max_revote_score_delta: int = 3
    list_runs_default_limit: int = 20
    list_runs_max_limit: int = 100
    trust_proxy: bool = False
    e2e_test_mode: bool = False


def _read_bool(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


@lru_cache
def get_settings() -> Settings:
    load_dotenv(PROJECT_ROOT / ".env")
    configure_observability()
    return Settings(
        local_model=os.getenv("LOCAL_MODEL", "ollama:qwen3.5:9b"),
        deepseek_model=os.getenv("DEEPSEEK_MODEL", "deepseek-v4-flash"),
        deepseek_base_url=os.getenv("DEEPSEEK_BASE_URL", "https://api.deepseek.com"),
        embedding_model=os.getenv("EMBEDDING_MODEL", "ollama:nomic-embed-text"),
        embedding_dimension=int(os.getenv("EMBEDDING_DIMENSION", "768")),
        enable_semantic_memory=_read_bool("ENABLE_SEMANTIC_MEMORY", False),
        max_debate_rounds=int(os.getenv("MAX_DEBATE_ROUNDS", "1")),
        enable_web_search=_read_bool("ENABLE_WEB_SEARCH", False),
        web_search_max_results=int(os.getenv("WEB_SEARCH_MAX_RESULTS", "3")),
        sse_heartbeat_seconds=float(os.getenv("SSE_HEARTBEAT_SECONDS", "15")),
        stale_run_minutes=int(os.getenv("STALE_RUN_MINUTES", "30")),
        llm_temperature=float(os.getenv("LLM_TEMPERATURE", "0.2")),
        llm_max_tokens=int(os.getenv("LLM_MAX_TOKENS", "4096")),
        runs_db_path=Path(os.getenv("RUNS_DB_PATH", str(PROJECT_ROOT / "data" / "runs.db"))),
        workspaces_db_path=Path(
            os.getenv("WORKSPACES_DB_PATH", str(PROJECT_ROOT / "data" / "workspaces.db"))
        ),
        ideas_db_path=Path(os.getenv("IDEAS_DB_PATH", str(PROJECT_ROOT / "data" / "ideas.db"))),
        rate_limit_enabled=_read_bool("RATE_LIMIT_ENABLED", True),
        rate_limit_requests=int(os.getenv("RATE_LIMIT_REQUESTS", "30")),
        rate_limit_burst=int(os.getenv("RATE_LIMIT_BURST", "10")),
        rate_limit_window_seconds=float(os.getenv("RATE_LIMIT_WINDOW_SECONDS", "60")),
        rate_limit_appeal_requests=int(os.getenv("RATE_LIMIT_APPEAL_REQUESTS", "5")),
        rate_limit_appeal_burst=int(os.getenv("RATE_LIMIT_APPEAL_BURST", "2")),
        rate_limit_appeal_window_seconds=float(os.getenv("RATE_LIMIT_APPEAL_WINDOW_SECONDS", "60")),
        max_run_seconds=int(os.getenv("MAX_RUN_SECONDS", "600")),
        enable_revote=_read_bool("ENABLE_REVOTE", True),
        max_revote_score_delta=int(os.getenv("MAX_REVOTE_SCORE_DELTA", "3")),
        list_runs_default_limit=int(os.getenv("LIST_RUNS_DEFAULT_LIMIT", "20")),
        list_runs_max_limit=int(os.getenv("LIST_RUNS_MAX_LIMIT", "100")),
        trust_proxy=_read_bool("TRUST_PROXY", False),
        e2e_test_mode=_read_bool("E2E_TEST_MODE", False),
    )
