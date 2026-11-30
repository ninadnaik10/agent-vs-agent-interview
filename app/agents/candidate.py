"""Candidate Agent card, resume-only history, and A2A executor."""

from __future__ import annotations

import json
from dataclasses import dataclass, field

from a2a.server.agent_execution import AgentExecutor, RequestContext
from a2a.server.events import EventQueue
from a2a.server.request_handlers import DefaultRequestHandler
from a2a.server.tasks import InMemoryTaskStore
from a2a.types import AgentCapabilities, AgentCard, AgentInterface, AgentSkill

from app import fake_llm
from app.agents.common import cancel_executor, run_executor
from app.agents.prompts import candidate_prompt
from app.llm import call_json
from app.schemas import CandidateLLMResponse
from app.sessions import get_agent_config
from app.settings import BASE_URL, DOCUMENT_LIMIT, FAKE_LLM


@dataclass
class CandidateState:
    resume: str
    persona: str
    history: list[dict[str, str]] = field(default_factory=list)


HISTORIES: dict[str, CandidateState] = {}


def candidate_card() -> AgentCard:
    modes = ["text/plain", "application/json"]
    return AgentCard(
        name="Candidate Agent",
        description="Represents a job candidate using only their resume and argues for their fit.",
        version="1.0.0",
        capabilities=AgentCapabilities(streaming=False, push_notifications=False),
        default_input_modes=modes,
        default_output_modes=modes,
        supported_interfaces=[
            AgentInterface(
                protocol_binding="JSONRPC",
                url=f"{BASE_URL}/a2a/candidate",
                protocol_version="1.0",
            )
        ],
        skills=[
            AgentSkill(
                id="answer_interview_question",
                name="Answer interview question",
                description="Answer with specific resume evidence and a private accuracy report.",
                tags=["interview", "candidate"],
                input_modes=modes,
                output_modes=modes,
            ),
            AgentSkill(
                id="closing_pitch",
                name="Closing pitch",
                description="Give a concise closing argument for the role.",
                tags=["interview", "closing"],
                input_modes=modes,
                output_modes=modes,
            ),
        ],
    )


def candidate_request_handler() -> DefaultRequestHandler:
    return DefaultRequestHandler(
        agent_executor=CandidateExecutor(),
        task_store=InMemoryTaskStore(),
        agent_card=candidate_card(),
    )


class CandidateExecutor(AgentExecutor):
    async def execute(self, context: RequestContext, event_queue: EventQueue) -> None:
        async def handle(text: str, data: dict) -> tuple[str, dict]:
            return await self._handle(context.context_id or "", text, data)

        await run_executor(context, event_queue, handle)

    async def cancel(self, context: RequestContext, event_queue: EventQueue) -> None:
        await cancel_executor(context, event_queue)

    async def _handle(self, context_id: str, text: str, data: dict) -> tuple[str, dict]:
        kind = data.get("type")
        config = get_agent_config(context_id)
        if kind == "setup":
            HISTORIES[context_id] = CandidateState(
                resume=str(data.get("resume", ""))[:DOCUMENT_LIMIT],
                persona=str(data.get("persona", "honest")),
            )
            if FAKE_LLM:
                await fake_llm.fake_delay()
            return "", {"type": "ready"}

        state = HISTORIES.get(context_id)
        if state is None:
            raise ValueError("Candidate Agent has not been set up for this conversation.")
        if kind not in {"question", "closing"}:
            raise ValueError(f"Unsupported Candidate Agent message type: {kind}")

        closing = kind == "closing"
        turn = int(data.get("turn", 1))
        user = text if closing else f"Turn {turn}. Interview question:\n{text}"
        if FAKE_LLM:
            result = await fake_llm.candidate_answer(turn, closing=closing)
        else:
            result = await call_json(
                config,
                [
                    {
                        "role": "system",
                        "content": candidate_prompt(
                            state.resume, state.persona, closing=closing
                        ),
                    },
                    *state.history,
                    {"role": "user", "content": user},
                ],
                CandidateLLMResponse,
                temperature=0.8,
                stream_agent="candidate",
                stream_field="say",
            )
        if FAKE_LLM:
            await fake_llm.stream_text(context_id, "candidate", result.say)
        state.history.extend(
            [
                {"role": "user", "content": user},
                {"role": "assistant", "content": json.dumps(result.model_dump())},
            ]
        )
        return result.say, {
            "type": "answer_meta",
            "stretched": result.stretched,
            "resume_evidence": result.resume_evidence,
        }
