"""In-memory interviews, SSE subscribers, and server-side agent credentials."""

from __future__ import annotations

import asyncio
import json
import re
from dataclasses import dataclass, field
from typing import Any
from uuid import uuid4

from app.schemas import LLMConfig, Persona, StartInterviewRequest


_SECRET_PATTERN = re.compile(r"\bsk[-_][A-Za-z0-9._-]{3,}")


def redact_text(text: str, secrets: tuple[str, ...] = ()) -> str:
    safe = str(text)
    for secret in secrets:
        if secret:
            safe = safe.replace(secret, "[redacted]")
    return _SECRET_PATTERN.sub("[redacted]", safe)


def redact_value(value: Any) -> Any:
    if isinstance(value, dict):
        redacted: dict[str, Any] = {}
        for key, item in value.items():
            if key.lower() in {"api_key", "apikey", "authorization", "token", "secret"}:
                redacted[key] = "[redacted]"
            else:
                redacted[key] = redact_value(item)
        return redacted
    if isinstance(value, list):
        return [redact_value(item) for item in value]
    if isinstance(value, str):
        return redact_text(value)
    return value


@dataclass(slots=True)
class SessionEvent:
    id: int
    name: str
    data: dict[str, Any]

    def as_sse(self) -> str:
        payload = json.dumps(self.data, ensure_ascii=False, separators=(",", ":"))
        return f"id: {self.id}\nevent: {self.name}\ndata: {payload}\n\n"


@dataclass(slots=True)
class InterviewSession:
    id: str
    hiring_context_id: str
    candidate_context_id: str
    resume_md: str
    jd_md: str
    persona: Persona
    max_questions: int
    pace_ms: int
    events: list[SessionEvent] = field(default_factory=list)
    subscribers: set[asyncio.Queue[SessionEvent]] = field(default_factory=set)
    task: asyncio.Task[None] | None = None
    stop_requested: bool = False
    finalizing: bool = False
    finished: bool = False
    progress: Any = None

    def emit(self, name: str, data: dict[str, Any]) -> None:
        event = SessionEvent(len(self.events) + 1, name, redact_value(data))
        self.events.append(event)
        for queue in tuple(self.subscribers):
            queue.put_nowait(event)

    def subscribe(self) -> tuple[list[SessionEvent], asyncio.Queue[SessionEvent]]:
        queue: asyncio.Queue[SessionEvent] = asyncio.Queue()
        history = list(self.events)
        self.subscribers.add(queue)
        return history, queue

    def unsubscribe(self, queue: asyncio.Queue[SessionEvent]) -> None:
        self.subscribers.discard(queue)


INTERVIEWS: dict[str, InterviewSession] = {}
CONTEXT_SESSIONS: dict[str, InterviewSession] = {}
AGENT_CONFIGS: dict[str, LLMConfig] = {}


def create_interview(
    body: StartInterviewRequest,
    hiring_config: LLMConfig,
    candidate_config: LLMConfig,
) -> InterviewSession:
    interview_id = uuid4().hex
    session = InterviewSession(
        id=interview_id,
        hiring_context_id=f"{interview_id}-hiring",
        candidate_context_id=f"{interview_id}-candidate",
        resume_md=body.resume_md,
        jd_md=body.jd_md,
        persona=body.persona,
        max_questions=body.max_questions,
        pace_ms=body.pace_ms,
    )
    INTERVIEWS[interview_id] = session
    CONTEXT_SESSIONS[session.hiring_context_id] = session
    CONTEXT_SESSIONS[session.candidate_context_id] = session
    AGENT_CONFIGS[session.hiring_context_id] = hiring_config.model_copy(
        update={"session_id": session.hiring_context_id}
    )
    AGENT_CONFIGS[session.candidate_context_id] = candidate_config.model_copy(
        update={"session_id": session.candidate_context_id}
    )
    return session


def get_interview(interview_id: str) -> InterviewSession | None:
    return INTERVIEWS.get(interview_id)


def get_agent_config(context_id: str) -> LLMConfig:
    try:
        return AGENT_CONFIGS[context_id]
    except KeyError:
        raise RuntimeError("Agent configuration is unavailable. Start a new interview.") from None


def emit_llm_delta(context_id: str, agent: str, text: str) -> None:
    session = CONTEXT_SESSIONS.get(context_id)
    if session is not None and not session.finished:
        session.emit("llm_delta", {"agent": agent, "text": text})


def clear_agent_configs(session: InterviewSession) -> None:
    AGENT_CONFIGS.pop(session.hiring_context_id, None)
    AGENT_CONFIGS.pop(session.candidate_context_id, None)
    CONTEXT_SESSIONS.pop(session.hiring_context_id, None)
    CONTEXT_SESSIONS.pop(session.candidate_context_id, None)
