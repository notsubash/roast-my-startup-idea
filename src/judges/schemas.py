from enum import StrEnum
from typing import Literal

from pydantic import AliasChoices, BaseModel, ConfigDict, Field, field_validator, model_validator

# ponytail: critique stays short; wire key remains "roast" for API/SSE compat.
# 600 leaves room for one dense technical sentence without mid-word "...".
ROAST_MAX_LENGTH = 600
KEY_CONCERN_MAX_LENGTH = 600
RECOMMENDED_FIX_MAX_LENGTH = 600
EVIDENCE_MAX_LENGTH = 600
ACTIONABLE_SENTENCE_MIN_LENGTH = 10


def clip_field_text(value: str, max_length: int) -> str:
    """Trim over-long LLM text at a sentence or word boundary when possible."""
    if len(value) <= max_length:
        return value
    budget = max_length - 3
    cut = value[:budget].rstrip()
    for sep in (". ", "! ", "? ", "; "):
        idx = cut.rfind(sep)
        if idx >= budget // 2:
            return cut[: idx + 1].rstrip()
    idx = cut.rfind(" ")
    if idx >= budget // 2:
        return cut[:idx].rstrip() + "..."
    return cut + "..."


class VerdictLabel(StrEnum):
    PASS = "PASS"
    FAIL = "FAIL"
    CONDITIONAL = "CONDITIONAL"


class judgeLabel(StrEnum):
    VC = "vc"
    ENGINEER = "engineer"
    PM = "pm"
    CUSTOMER = "customer"
    COMPETITOR = "competitor"


class ClaimCitation(BaseModel):
    """Claim-level research citation for research-backed judge claims."""

    model_config = ConfigDict(extra="forbid")

    claim: str = Field(min_length=5, max_length=400)
    url: str | None = Field(default=None, max_length=2000)
    title: str | None = Field(default=None, max_length=300)
    support: Literal["supported", "unsupported", "stale", "unknown"] = Field(
        default="unknown",
        description=(
            "supported = URL backs the claim; unsupported = claim lacks backing; "
            "stale = source is outdated; unknown = not assessed."
        ),
    )

    @model_validator(mode="after")
    def url_matches_support(self) -> "ClaimCitation":
        if self.url is not None and len(self.url) < 8:
            raise ValueError("url must be at least 8 characters when provided")
        if self.support in {"supported", "stale"} and (not self.url or len(self.url) < 8):
            raise ValueError("url is required when support is supported or stale")
        return self


class Verdict(BaseModel):
    # Field order steers structured output: concern → fix → proof before critique.
    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    judge: judgeLabel
    verdict: VerdictLabel
    score: int = Field(
        ge=1, le=10, description="A score between 1 and 10 based on your lens rubric."
    )
    key_concern: str = Field(
        min_length=5,
        max_length=KEY_CONCERN_MAX_LENGTH,
        description="The single biggest issue with this idea from your lens, as one clear sentence.",
    )
    recommended_fix: str | None = Field(
        default=None,
        min_length=ACTIONABLE_SENTENCE_MIN_LENGTH,
        max_length=RECOMMENDED_FIX_MAX_LENGTH,
        description="One concrete action the founder should take next, as a single plain sentence.",
    )
    evidence_to_change_verdict: str | None = Field(
        default=None,
        min_length=ACTIONABLE_SENTENCE_MIN_LENGTH,
        max_length=EVIDENCE_MAX_LENGTH,
        description=(
            "One specific, verifiable proof artifact that would change this judge's score. "
            "Must be falsifiable and lens-specific — not generic research."
        ),
    )
    evidence_quality: Literal["weak", "moderate", "strong"] | None = Field(
        default=None,
        description="How strong the founder's submitted evidence is from this judge's lens.",
    )
    roast: str = Field(
        min_length=20,
        max_length=ROAST_MAX_LENGTH,
        validation_alias=AliasChoices("roast", "critique", "rationale"),
        serialization_alias="roast",
        description=(
            "Brief rationale (1-2 sentences) explaining the score. Optional color only — "
            "not the primary deliverable. Plain prose; no dunking without a testable claim."
        ),
    )
    citations: list[ClaimCitation] = Field(
        default_factory=list,
        max_length=5,
        description=(
            "Optional claim-level citations when research findings support a factual claim. "
            "Each entry pairs a short claim with a source URL."
        ),
    )

    @field_validator("roast", mode="before")
    @classmethod
    def coerce_roast_length(cls, value):
        if isinstance(value, str) and len(value) > ROAST_MAX_LENGTH:
            return clip_field_text(value, ROAST_MAX_LENGTH)
        return value

    @field_validator("key_concern", mode="before")
    @classmethod
    def coerce_key_concern_length(cls, value):
        if isinstance(value, str) and len(value) > KEY_CONCERN_MAX_LENGTH:
            return clip_field_text(value, KEY_CONCERN_MAX_LENGTH)
        return value

    @field_validator("recommended_fix", mode="before")
    @classmethod
    def coerce_recommended_fix_length(cls, value):
        if isinstance(value, str) and len(value) > RECOMMENDED_FIX_MAX_LENGTH:
            return clip_field_text(value, RECOMMENDED_FIX_MAX_LENGTH)
        return value

    @field_validator("evidence_to_change_verdict", mode="before")
    @classmethod
    def coerce_evidence_length(cls, value):
        if isinstance(value, str) and len(value) > EVIDENCE_MAX_LENGTH:
            return clip_field_text(value, EVIDENCE_MAX_LENGTH)
        return value


class RoastPanel(BaseModel):
    model_config = ConfigDict(extra="forbid")

    verdicts: list[Verdict]

    @field_validator("verdicts")
    @classmethod
    def must_include_all_judges(cls, verdicts: list[Verdict]) -> list[Verdict]:
        expected = {judge.value for judge in judgeLabel}
        actual = {verdict.judge.value for verdict in verdicts}

        missing = expected - actual
        extra = actual - expected

        if missing or extra or len(verdicts) != len(expected):
            raise ValueError(
                f"Expected exactly one verdict from each judge. "
                f"Missing={missing}, extra={extra}, count={len(verdicts)}, expected={expected}"
            )

        return verdicts


class RoastDebateResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    verdicts: list[Verdict]
    final_synthesis: str = Field(
        min_length=20,
        max_length=5000,
        description="The final moderator synthesis after the judge debate.",
    )

    @field_validator("verdicts")
    @classmethod
    def must_include_all_judges(cls, verdicts: list[Verdict]) -> list[Verdict]:
        return RoastPanel(verdicts=verdicts).verdicts
