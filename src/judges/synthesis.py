"""Structured moderator synthesis — parse, format, and compact summaries."""

from enum import StrEnum
import json
import re
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator

from judges.confidence import ConfidenceDimensionScore
from judges.schemas import RoastPanel, Verdict
from verification import assess_lens_uniqueness, is_degenerate_fixes, is_degenerate_panel

# List cardinality caps only — no per-field character clipping on founder-facing text.
EXPERIMENT_QUESTIONS_MAX = 5
_NUMBERED_PROSE_SYNTHESIS = re.compile(
    r"\*\*1\.\s*Overall (?:recommendation|verdict):\*\*",
    re.I,
)

_META_SUMMARY_PATTERNS = (
    re.compile(r"\bevery (single )?judge\b", re.I),
    re.compile(r"\bindependently concluded\b", re.I),
    re.compile(r"\bscoring it between\b", re.I),
    re.compile(r"\bacross all (five )?(perspectives|judges|lenses)\b", re.I),
    re.compile(r"\ball five judges\b", re.I),
)

# Measurable bars only — avoid lone "pass"/"completed"/"signed" false positives
_THRESHOLD_LANGUAGE = re.compile(
    r"(?:"
    r"\b(?:at least|at most|no more than|fewer than|threshold|pass\s*/\s*fail)\b|"
    r"[≥≤]|\b\d+\s*%|\b\d+\s*/\s*\d+|"
    r"\b(?:>=|<=|>|<)\s*\d+"
    r")",
    re.I,
)

_GENERIC_EXPERIMENT = re.compile(
    r"\b(?:talk to users|get feedback|validate the (?:market|idea)|do more research|"
    r"conduct customer discovery|show traction|gather more data)\b",
    re.I,
)


def is_meta_summary_text(text: str) -> bool:
    """Guardrail: panel aggregate commentary is not an idea problem."""
    normalized = text.lower()
    if any(pattern.search(normalized) for pattern in _META_SUMMARY_PATTERNS):
        return True
    return bool(
        re.search(r"\bunanimous(ly)?\b", normalized)
        and re.search(r"\b(judge|panel|verdict)\b", normalized)
    )


def is_numbered_prose_synthesis(text: str | None) -> bool:
    """True when moderator prose fallback matches the expected five-section shape."""
    return bool(text and _NUMBERED_PROSE_SYNTHESIS.search(text))


class OverallRecommendation(StrEnum):
    GO = "GO"
    ITERATE = "ITERATE"
    NO_GO = "NO-GO"


class ConfidenceLevel(StrEnum):
    LOW = "LOW"
    MEDIUM = "MEDIUM"
    HIGH = "HIGH"


class RecommendedExperiment(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(
        min_length=3,
        description=(
            "Short experiment label (about 3–8 words), e.g. '5 buyer LOI calls'. "
            "Not the full hypothesis."
        ),
    )
    audience: str = Field(min_length=5)
    hypothesis: str = Field(
        min_length=10,
        description=(
            "Detailed assumption under test, including pass/fail threshold language "
            "(counts, %, signed artifacts, measurable bars). Must not restate title."
        ),
    )
    questions: list[str] = Field(min_length=3, max_length=EXPERIMENT_QUESTIONS_MAX)
    effort_minutes: int = Field(ge=15, le=2880)

    @field_validator("title", "audience", "hypothesis", mode="before")
    @classmethod
    def normalize_experiment_text(cls, value, info):
        if not isinstance(value, str):
            return value
        return " ".join(value.split())

    @field_validator("questions", mode="before")
    @classmethod
    def trim_questions(cls, value):
        if not isinstance(value, list):
            return value
        return [item for item in value if isinstance(item, str) and item.strip()][
            :EXPERIMENT_QUESTIONS_MAX
        ]

    @field_validator("questions")
    @classmethod
    def validate_questions(cls, items: list[str]) -> list[str]:
        return [" ".join(item.split()) for item in items if item.strip()]

    @field_validator("effort_minutes", mode="before")
    @classmethod
    def coerce_effort(cls, value):
        if isinstance(value, bool):
            return value
        if isinstance(value, int | float):
            return max(15, min(2880, int(round(value))))
        if isinstance(value, str) and value.strip().isdigit():
            return max(15, min(2880, int(value.strip())))
        return value


def experiment_has_threshold_language(experiment: RecommendedExperiment) -> bool:
    """True when hypothesis or questions name a measurable pass/fail bar."""
    blob = " ".join([experiment.hypothesis, experiment.title, *experiment.questions])
    return bool(_THRESHOLD_LANGUAGE.search(blob))


def experiment_is_generic(experiment: RecommendedExperiment) -> bool:
    """True when the ask is generic filler *and* lacks a measurable bar (or is meta)."""
    blob = " ".join([experiment.title, experiment.hypothesis, *experiment.questions])
    if is_meta_summary_text(blob):
        return True
    if not _GENERIC_EXPERIMENT.search(blob):
        return False
    # Strong threshold rescues a weakly titled experiment
    return not experiment_has_threshold_language(experiment)


def experiment_grounds_highest_priority(
    experiment: RecommendedExperiment,
    highest_priority: str | None,
) -> bool:
    """Soft check: experiment shares ≥2 content tokens (word-boundary) with highest_priority."""
    priority = (highest_priority or "").strip().lower()
    if len(priority) < 8:
        return True
    priority_tokens = {t for t in re.findall(r"[a-z0-9]{4,}", priority) if t not in _STOPWORDS}
    if len(priority_tokens) < 2:
        return True
    blob = " ".join([experiment.title, experiment.hypothesis, *experiment.questions]).lower()
    blob_tokens = set(re.findall(r"[a-z0-9]{4,}", blob))
    overlap = priority_tokens & blob_tokens
    return len(overlap) >= 2


_STOPWORDS = frozenset(
    {
        "that",
        "this",
        "with",
        "from",
        "have",
        "will",
        "must",
        "before",
        "after",
        "their",
        "there",
        "about",
        "would",
        "could",
        "should",
        "prove",
        "first",
        "next",
        "into",
        "over",
        "under",
        "when",
        "what",
        "which",
        "while",
        "where",
        "market",
        "idea",
        "ideas",
        "test",
        "tests",
        "user",
        "users",
        "buyer",
        "buyers",
        "product",
        "startup",
        "founders",
        "founder",
    }
)


def _normalize_text(value: Any) -> Any:
    if isinstance(value, str):
        return " ".join(value.split())
    return value


def _coerce_str_list(value: Any) -> Any:
    """DeepSeek often returns a single prose string instead of a JSON array."""
    if isinstance(value, list):
        return value
    if not isinstance(value, str):
        return value
    text = value.strip()
    if not text:
        return []
    if text.startswith("["):
        try:
            parsed = json.loads(text)
            if isinstance(parsed, list):
                return parsed
        except json.JSONDecodeError:
            pass
    lines = [
        re.sub(r"^[-•*\d.)\s]+", "", line).strip()
        for line in text.splitlines()
        if line.strip()
    ]
    lines = [line for line in lines if line]
    if len(lines) > 1:
        return lines[:3]
    return [text]


def _parse_jsonish(value: Any) -> Any:
    if not isinstance(value, str):
        return value
    text = value.strip()
    if not text:
        return value
    fenced = re.match(r"^```(?:json)?\s*([\s\S]*?)\s*```$", text, re.I)
    if fenced:
        text = fenced.group(1).strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        match = re.search(r"[\{\[][\s\S]*[\}\]]", text)
        if not match:
            return value
        try:
            return json.loads(match.group(0))
        except json.JSONDecodeError:
            return value


class Synthesis(BaseModel):
    model_config = ConfigDict(extra="forbid")

    overall_recommendation: OverallRecommendation
    confidence: ConfidenceLevel
    top_strengths: list[str] = Field(default_factory=list, max_length=3)
    top_risks: list[str] = Field(default_factory=list, max_length=3)
    top_problems: list[str] = Field(
        default_factory=list,
        max_length=3,
        description="Concrete flaws in the idea or business — never panel score summaries.",
    )
    highest_priority: str | None = Field(
        default=None,
        description="The single most urgent uncertainty or blocker the founder must resolve first.",
    )
    biggest_disagreement: str = Field(
        min_length=5,
        description="The single biggest point of disagreement among judges.",
    )
    recommended_experiment: RecommendedExperiment | None = None
    confidence_dimensions: list[ConfidenceDimensionScore] = Field(
        default_factory=list,
        max_length=4,
        description="Per-dimension confidence gauges grounded in judge debate.",
    )

    @field_validator("top_strengths", "top_risks", "top_problems", mode="before")
    @classmethod
    def trim_bounded_list(cls, value):
        value = _coerce_str_list(value)
        if not isinstance(value, list):
            return value
        trimmed = [item for item in value if isinstance(item, str) and item.strip()][:3]
        return trimmed

    @field_validator("top_strengths", "top_risks", "top_problems")
    @classmethod
    def validate_list_items(cls, items: list[str]) -> list[str]:
        return [" ".join(item.split()) for item in items if item.strip()]

    @field_validator("top_problems")
    @classmethod
    def reject_meta_problems(cls, items: list[str]) -> list[str]:
        return [item for item in items if not is_meta_summary_text(item)]

    @field_validator("biggest_disagreement", "highest_priority", mode="before")
    @classmethod
    def normalize_long_text(cls, value):
        text = _normalize_text(value)
        if text == "":
            return None
        return text

    @field_validator("recommended_experiment", mode="before")
    @classmethod
    def coerce_experiment(cls, value):
        parsed = _parse_jsonish(value)
        if parsed is value:
            return value
        return parsed if isinstance(parsed, dict) else value

    @field_validator("confidence_dimensions", mode="before")
    @classmethod
    def coerce_dimensions(cls, value):
        parsed = _parse_jsonish(value)
        if isinstance(parsed, list):
            return parsed[:4]
        if isinstance(parsed, dict):
            return [parsed]
        return value


def parse_structured_synthesis(debate_result: dict[str, Any] | None) -> Synthesis | None:
    if not debate_result:
        return None
    raw = debate_result.get("structured_synthesis")
    if raw is None:
        return None
    try:
        return Synthesis.model_validate(raw)
    except Exception:
        return None


def synthesis_to_prose(synthesis: Synthesis) -> str:
    lines = [
        f"**Recommendation:** {synthesis.overall_recommendation.value}",
        f"**Confidence:** {synthesis.confidence.value}",
    ]
    if synthesis.top_strengths:
        lines.append("**Strengths:**")
        lines.extend(f"- {item}" for item in synthesis.top_strengths)
    if synthesis.top_risks:
        lines.append("**Top risks:**")
        lines.extend(f"- {item}" for item in synthesis.top_risks)
    if synthesis.top_problems:
        lines.append("**Top problems:**")
        lines.extend(f"- {item}" for item in synthesis.top_problems)
    if synthesis.highest_priority:
        lines.append(f"**Highest priority:** {synthesis.highest_priority}")
    lines.append(f"**Biggest disagreement:** {synthesis.biggest_disagreement}")
    if synthesis.recommended_experiment is not None:
        exp = synthesis.recommended_experiment
        lines.append(f"**Recommended experiment:** {exp.title}")
    return "\n".join(lines)


def top_priorities(
    synthesis: Synthesis | None,
    roast_panel: RoastPanel | None = None,
    *,
    limit: int = 3,
) -> list[str]:
    if synthesis and synthesis.top_problems:
        return synthesis.top_problems[:limit]

    if synthesis and synthesis.top_risks:
        substantive = [item for item in synthesis.top_risks if not is_meta_summary_text(item)]
        if substantive:
            return substantive[:limit]

    if roast_panel is None:
        return []

    verdict_rank = {"FAIL": 0, "CONDITIONAL": 1, "PASS": 2}

    def sort_key(verdict: Verdict) -> tuple[int, int]:
        return (verdict_rank.get(verdict.verdict.value, 9), verdict.score)

    fixes: list[str] = []
    seen: set[str] = set()
    for verdict in sorted(roast_panel.verdicts, key=sort_key):
        fix = (verdict.recommended_fix or "").strip()
        if not fix or fix in seen:
            continue
        seen.add(fix)
        fixes.append(fix)
        if len(fixes) >= limit:
            break
    return fixes


def synthesis_compact_summary(debate_result: dict[str, Any] | None) -> str:
    structured = parse_structured_synthesis(debate_result)
    if structured is not None:
        parts = [
            f"{structured.overall_recommendation.value} ({structured.confidence.value})",
        ]
        if structured.top_risks:
            parts.append("Risks: " + "; ".join(structured.top_risks[:2]))
        elif structured.biggest_disagreement:
            parts.append(structured.biggest_disagreement)
        return " | ".join(parts)

    return str((debate_result or {}).get("final_synthesis") or "")


def assess_verdict_output_quality(
    roast_panel: RoastPanel | None,
    debate_result: dict[str, Any] | None,
) -> dict[str, Any]:
    """Surface degraded output for UI when local models return weak structured content."""
    verdicts = roast_panel.verdicts if roast_panel else []
    structured = parse_structured_synthesis(debate_result)
    reasons: list[str] = []

    if verdicts and is_degenerate_panel(verdicts):
        reasons.append("Initial panel scores are suspiciously uniform.")

    if verdicts and is_degenerate_fixes(verdicts):
        reasons.append("Judges returned near-identical recommended fixes.")

    if verdicts:
        lens = assess_lens_uniqueness(verdicts)
        if not lens.get("lens_legacy") and not lens.get("lens_uniqueness_passed", True):
            reasons.append("Evidence asks or concerns overlap across lenses.")

    final_synthesis = str((debate_result or {}).get("final_synthesis") or "")
    if (
        structured is None
        and final_synthesis.strip()
        and not is_numbered_prose_synthesis(final_synthesis)
    ):
        reasons.append("Moderator fell back to free-text synthesis.")

    if structured is not None and structured.confidence == ConfidenceLevel.LOW:
        reasons.append("Moderator reported low confidence in the recommendation.")

    experiment = structured.recommended_experiment if structured else None
    if experiment is not None:
        if not experiment_has_threshold_language(experiment):
            reasons.append("Recommended experiment lacks pass/fail threshold language.")
        if experiment_is_generic(experiment):
            reasons.append("Recommended experiment is too generic to seed Case work.")
        if structured and not experiment_grounds_highest_priority(
            experiment, structured.highest_priority
        ):
            reasons.append("Recommended experiment is not grounded in highest_priority.")

    return {
        "low_confidence": bool(reasons),
        "reasons": reasons,
        "structured_synthesis": structured is not None,
        "degenerate_fixes": is_degenerate_fixes(verdicts) if verdicts else False,
    }
