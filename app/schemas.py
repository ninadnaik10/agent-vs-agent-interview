"""API payloads and validated LLM output schemas."""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field, SecretStr, field_validator


Category = Literal["must", "nice", "values"]
Status = Literal["unknown", "weak", "partial", "strong", "concern"]
Verdict = Literal["strong_hire", "hire", "lean_no", "no_hire"]
Persona = Literal["honest", "embellisher"]


class AgentConfigInput(BaseModel):
    api_key: SecretStr = SecretStr("")
    base_url: str = ""
    model: str = ""


class LLMConfig(BaseModel):
    api_key: SecretStr
    base_url: str = ""
    model: str = ""
    session_id: str = ""


class StartInterviewRequest(BaseModel):
    hiring: AgentConfigInput = AgentConfigInput()
    candidate: AgentConfigInput = AgentConfigInput()
    resume_md: str
    jd_md: str
    persona: Persona = "honest"
    max_questions: int = Field(default=8, ge=4, le=12)
    pace_ms: int = Field(default=1500, ge=0, le=10_000)

    @field_validator("resume_md", "jd_md")
    @classmethod
    def document_must_not_be_empty(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Document cannot be empty.")
        return value


class RubricRequirement(BaseModel):
    id: str = Field(min_length=1)
    label: str = Field(min_length=1, max_length=60)
    category: Category
    weight: int = Field(ge=1, le=3)


class Rubric(BaseModel):
    role_title: str
    company: str
    requirements: list[RubricRequirement] = Field(min_length=1, max_length=8)

    @field_validator("requirements")
    @classmethod
    def ids_must_be_unique(
        cls, requirements: list[RubricRequirement]
    ) -> list[RubricRequirement]:
        ids = [requirement.id for requirement in requirements]
        if len(ids) != len(set(ids)):
            raise ValueError("Rubric requirement ids must be unique.")
        return requirements


class HiringSetupResponse(Rubric):
    opening_line: str = Field(min_length=1)


class RubricUpdate(BaseModel):
    id: str
    status: Status
    evidence: str
    turn: int = Field(ge=1)

    @field_validator("evidence")
    @classmethod
    def evidence_is_short(cls, value: str) -> str:
        if len(value.split()) > 20:
            raise ValueError("Evidence must be 20 words or fewer.")
        return value


class Evaluation(BaseModel):
    rubric_updates: list[RubricUpdate] = Field(default_factory=list)
    suspicion: int = Field(ge=0, le=100)
    suspicion_reason: str = ""
    done: bool = False


class HiringTurnResponse(Evaluation):
    say: str = Field(min_length=1)


class CandidateLLMResponse(BaseModel):
    say: str = Field(min_length=1)
    stretched: bool
    resume_evidence: str


class ScoreRequirement(BaseModel):
    id: str
    status: Status
    evidence: str
    turns: list[int] = Field(default_factory=list)


class Scorecard(BaseModel):
    verdict: Verdict
    headline: str
    requirements: list[ScoreRequirement] = Field(default_factory=list)
    strengths: list[str] = Field(default_factory=list)
    red_flags: list[str] = Field(default_factory=list)
    next_round_questions: list[str] = Field(default_factory=list)
    suspected_stretch_turns: list[int] = Field(default_factory=list)


class StretchReveal(BaseModel):
    stretched_turns: list[int]
    suspected_turns: list[int]
    caught: int
    total: int
