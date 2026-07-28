from enum import StrEnum
from typing import Literal

from pydantic import AliasChoices, BaseModel, ConfigDict, Field, field_validator

# ponytail: critique stays short; wire key remains "roast" for API/SSE compat
ROAST_MAX_LENGTH = 400
KEY_CONCERN_MAX_LENGTH = 400
RECOMMENDED_FIX_MAX_LENGTH = 400
EVIDENCE_MAX_LENGTH = 400
ACTIONABLE_SENTENCE_MIN_LENGTH = 10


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

    @field_validator("roast", mode="before")
    @classmethod
    def coerce_roast_length(cls, value):
        if isinstance(value, str) and len(value) > ROAST_MAX_LENGTH:
            return value[: ROAST_MAX_LENGTH - 3].rstrip() + "..."
        return value

    @field_validator("key_concern", mode="before")
    @classmethod
    def coerce_key_concern_length(cls, value):
        if isinstance(value, str) and len(value) > KEY_CONCERN_MAX_LENGTH:
            return value[: KEY_CONCERN_MAX_LENGTH - 3].rstrip() + "..."
        return value

    @field_validator("recommended_fix", mode="before")
    @classmethod
    def coerce_recommended_fix_length(cls, value):
        if isinstance(value, str) and len(value) > RECOMMENDED_FIX_MAX_LENGTH:
            return value[: RECOMMENDED_FIX_MAX_LENGTH - 3].rstrip() + "..."
        return value

    @field_validator("evidence_to_change_verdict", mode="before")
    @classmethod
    def coerce_evidence_length(cls, value):
        if isinstance(value, str) and len(value) > EVIDENCE_MAX_LENGTH:
            return value[: EVIDENCE_MAX_LENGTH - 3].rstrip() + "..."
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
