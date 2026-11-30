"""Hiring Agent card, conversation state, and A2A executor."""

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
from app.agents.prompts import (
    HIRING_FINALIZE,
    build_rubric_prompt,
    interviewer_prompt,
)
from app.llm import call_json
from app.schemas import (
    Evaluation,
    HiringSetupResponse,
    HiringTurnResponse,
    Rubric,
    ScoreRequirement,
    Scorecard,
)
from app.sessions import get_agent_config
from app.settings import BASE_URL, DOCUMENT_LIMIT, FAKE_LLM


@dataclass
class HiringState:
    jd: str
    max_questions: int
    rubric: Rubric | None = None
    history: list[dict[str, str]] = field(default_factory=list)
    updates: list = field(default_factory=list)


HISTORIES: dict[str, HiringState] = {}


def hiring_card() -> AgentCard:
    modes = ["text/plain", "application/json"]
    return AgentCard(
        name="Hiring Agent",
        description="Interviews a candidate agent against a job description and scores fit with evidence.",
        version="1.0.0",
        capabilities=AgentCapabilities(streaming=False, push_notifications=False),
        default_input_modes=modes,
        default_output_modes=modes,
        supported_interfaces=[
            AgentInterface(
                protocol_binding="JSONRPC",
                url=f"{BASE_URL}/a2a/hiring",
                protocol_version="1.0",
            )
        ],
        skills=[
            AgentSkill(
                id="build_rubric",
                name="Build rubric",
                description="Extract an evidence-based interview rubric from a job description.",
                tags=["interview", "rubric"],
                input_modes=modes,
                output_modes=modes,
            ),
            AgentSkill(
                id="interview",
                name="Interview",
                description="Ask follow-up questions and evaluate candidate answers.",
                tags=["interview", "evaluation"],
                input_modes=modes,
                output_modes=modes,
            ),
            AgentSkill(
                id="score_candidate",
                name="Score candidate",
                description="Produce a final evidence-based scorecard.",
                tags=["interview", "scorecard"],
                input_modes=modes,
                output_modes=modes,
            ),
        ],
    )


def hiring_request_handler() -> DefaultRequestHandler:
    return DefaultRequestHandler(
        agent_executor=HiringExecutor(),
        task_store=InMemoryTaskStore(),
        agent_card=hiring_card(),
    )


def current_requirements(state: HiringState) -> list[ScoreRequirement]:
    if state.rubric is None:
        return []
    values = {
        item.id: ScoreRequirement(
            id=item.id, status="unknown", evidence="No evidence gathered", turns=[]
        )
        for item in state.rubric.requirements
    }
    for update in state.updates:
        if update.id not in values:
            continue
        current = values[update.id]
        turns = [*current.turns, update.turn] if update.turn not in current.turns else current.turns
        values[update.id] = ScoreRequirement(
            id=update.id, status=update.status, evidence=update.evidence, turns=turns
        )
    return list(values.values())


class HiringExecutor(AgentExecutor):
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
            jd = str(data.get("jd", ""))[:DOCUMENT_LIMIT]
            max_questions = int(data.get("max_questions", 8))
            state = HiringState(jd=jd, max_questions=max_questions)
            HISTORIES[context_id] = state
            prompt = build_rubric_prompt(jd)
            if FAKE_LLM:
                result = await fake_llm.hiring_setup()
            else:
                result = await call_json(
                    config,
                    [{"role": "user", "content": prompt}],
                    HiringSetupResponse,
                    temperature=0.4,
                    stream_agent="hiring",
                    stream_field="opening_line",
                )
            if FAKE_LLM:
                await fake_llm.stream_text(context_id, "hiring", result.opening_line)
            state.rubric = Rubric.model_validate(
                result.model_dump(exclude={"opening_line"})
            )
            state.history = [
                {"role": "user", "content": prompt},
                {"role": "assistant", "content": json.dumps(result.model_dump())},
            ]
            return result.opening_line, {"type": "rubric", **state.rubric.model_dump()}

        state = HISTORIES.get(context_id)
        if state is None or state.rubric is None:
            raise ValueError("Hiring Agent has not been set up for this conversation.")

        if kind == "answer":
            turn = int(data.get("turn", 1))
            remaining = max(0, state.max_questions - turn)
            system = interviewer_prompt(state.jd, state.rubric, remaining)
            user = f"Turn {turn}. Candidate answer:\n{text}"
            if FAKE_LLM:
                result = await fake_llm.hiring_answer(turn, state.max_questions)
            else:
                result = await call_json(
                    config,
                    [
                        {"role": "system", "content": system},
                        *state.history,
                        {"role": "user", "content": user},
                    ],
                    HiringTurnResponse,
                    temperature=0.4,
                    stream_agent="hiring",
                    stream_field="say",
                )
            if FAKE_LLM:
                await fake_llm.stream_text(context_id, "hiring", result.say)
            known_ids = {item.id for item in state.rubric.requirements}
            updates = [
                update.model_copy(update={"turn": turn})
                for update in result.rubric_updates
                if update.id in known_ids
            ]
            evaluation = Evaluation(
                rubric_updates=updates,
                suspicion=result.suspicion,
                suspicion_reason=result.suspicion_reason,
                done=result.done,
            )
            state.updates.extend(updates)
            state.history.extend(
                [
                    {"role": "user", "content": user},
                    {"role": "assistant", "content": json.dumps(result.model_dump())},
                ]
            )
            return result.say, {"type": "evaluation", **evaluation.model_dump()}

        if kind == "finalize":
            current = current_requirements(state)
            prompt = (
                f"{HIRING_FINALIZE}\n\nCurrent rubric evidence:\n"
                f"{json.dumps([item.model_dump() for item in current])}"
            )
            if FAKE_LLM:
                scorecard = await fake_llm.hiring_scorecard(current, [3, 4])
            else:
                scorecard = await call_json(
                    config,
                    [
                        {
                            "role": "system",
                            "content": "You are the Hiring Agent. Return JSON only.",
                        },
                        *state.history,
                        {"role": "user", "content": prompt},
                    ],
                    Scorecard,
                    temperature=0.4,
                    stream_agent="hiring",
                    stream_field="headline",
                )
            if FAKE_LLM:
                await fake_llm.stream_text(context_id, "hiring", scorecard.headline)
            return "", {"type": "scorecard", **scorecard.model_dump()}

        raise ValueError(f"Unsupported Hiring Agent message type: {kind}")
