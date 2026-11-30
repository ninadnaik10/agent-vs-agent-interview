"""The interview loop. Only spoken A2A text crosses from one agent to the other."""

from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass, field
from typing import Any

from app.a2a_client import (
    A2ATransportError,
    AgentRemoteError,
    AgentReply,
    InterviewA2AClient,
)
from app.schemas import (
    CandidateLLMResponse,
    Evaluation,
    Rubric,
    RubricUpdate,
    ScoreRequirement,
    Scorecard,
    StretchReveal,
)
from app.sessions import (
    InterviewSession,
    clear_agent_configs,
    redact_text,
)


AGENT_NAMES = {"hiring": "Hiring Agent", "candidate": "Candidate Agent"}
STATUS_VALUES = {
    "strong": 1.0,
    "partial": 0.6,
    "weak": 0.25,
    "unknown": 0.0,
    "concern": 0.0,
}


@dataclass
class Progress:
    rubric: Rubric | None = None
    turn: int = 1
    last_hiring_text: str = ""
    last_bubble_at: float | None = None
    updates: list[RubricUpdate] = field(default_factory=list)
    stretched: dict[int, bool] = field(default_factory=dict)


class InterviewFailure(RuntimeError):
    def __init__(self, agent: str, message: str) -> None:
        super().__init__(message)
        self.agent = agent
        self.message = message


async def _call(
    client: InterviewA2AClient,
    session: InterviewSession,
    agent: str,
    kind: str,
    text: str = "",
    **data: Any,
) -> AgentReply:
    context_id = (
        session.hiring_context_id if agent == "hiring" else session.candidate_context_id
    )
    try:
        return await client.send(agent, context_id, kind, text, **data)
    except AgentRemoteError as exc:
        raise InterviewFailure(
            agent, f"{AGENT_NAMES[agent]} couldn't reach the model: {exc}"
        ) from None
    except A2ATransportError as exc:
        raise InterviewFailure(
            agent, f"{AGENT_NAMES[agent]} A2A request failed: {exc}"
        ) from None


async def _discover(client: InterviewA2AClient, agent: str) -> Any:
    try:
        return await client.discover(agent)
    except A2ATransportError as exc:
        raise InterviewFailure(
            agent, f"{AGENT_NAMES[agent]} card discovery failed: {exc}"
        ) from None


async def _pace(session: InterviewSession, progress: Progress) -> None:
    if progress.last_bubble_at is None:
        return
    remaining = session.pace_ms / 1000 - (time.monotonic() - progress.last_bubble_at)
    if remaining > 0:
        await asyncio.sleep(remaining)


def _bubble(session: InterviewSession, progress: Progress, name: str, data: dict) -> None:
    session.emit(name, data)
    progress.last_bubble_at = time.monotonic()


def _current_requirements(progress: Progress) -> dict[str, ScoreRequirement]:
    current: dict[str, ScoreRequirement] = {}
    if progress.rubric:
        current = {
            item.id: ScoreRequirement(
                id=item.id, status="unknown", evidence="No evidence gathered", turns=[]
            )
            for item in progress.rubric.requirements
        }
    for update in progress.updates:
        if update.id not in current:
            continue
        previous = current[update.id]
        turns = previous.turns
        if update.turn not in turns:
            turns = [*turns, update.turn]
        current[update.id] = ScoreRequirement(
            id=update.id,
            status=update.status,
            evidence=update.evidence,
            turns=turns,
        )
    return current


def _normalize_scorecard(scorecard: Scorecard, progress: Progress) -> Scorecard:
    current = _current_requirements(progress)
    returned = {item.id: item for item in scorecard.requirements}
    requirements: list[ScoreRequirement] = []
    if progress.rubric:
        for rubric_item in progress.rubric.requirements:
            base = current[rubric_item.id]
            item = returned.get(rubric_item.id)
            if item is None:
                requirements.append(base)
            else:
                requirements.append(
                    ScoreRequirement(
                        id=base.id,
                        status=item.status,
                        evidence=item.evidence or base.evidence,
                        turns=item.turns or base.turns,
                    )
                )
    valid_turns = set(progress.stretched)
    suspected = sorted(
        {turn for turn in scorecard.suspected_stretch_turns if turn in valid_turns}
    )
    return scorecard.model_copy(
        update={"requirements": requirements, "suspected_stretch_turns": suspected}
    )


def compute_score(rubric: Rubric | None, requirements: list[ScoreRequirement]) -> int:
    if rubric is None:
        return 0
    statuses = {item.id: item.status for item in requirements}
    total_weight = sum(item.weight for item in rubric.requirements)
    if not total_weight:
        return 0
    weighted = sum(
        item.weight * STATUS_VALUES[statuses.get(item.id, "unknown")]
        for item in rubric.requirements
    )
    score = round(weighted / total_weight * 100)
    if any(
        item.category == "must" and statuses.get(item.id) == "concern"
        for item in rubric.requirements
    ):
        score = min(score, 40)
    return score


async def _finalize(
    session: InterviewSession,
    client: InterviewA2AClient,
    progress: Progress,
    stopped: bool,
) -> None:
    if session.finished:
        return
    session.finalizing = True

    if not stopped and progress.rubric is not None:
        session.emit("phase", {"phase": "closing"})
        session.emit("typing", {"agent": "candidate"})
        await _pace(session, progress)
        closing = await _call(
            client,
            session,
            "candidate",
            "closing",
            progress.last_hiring_text,
        )
        candidate = CandidateLLMResponse(
            say=closing.text,
            stretched=bool(closing.data.get("stretched", False)),
            resume_evidence=str(closing.data.get("resume_evidence", "none")),
        )
        _bubble(
            session,
            progress,
            "candidate_message",
            {"turn": progress.turn, "text": candidate.say, "closing": True},
        )

    session.emit("phase", {"phase": "scoring"})
    if progress.rubric is None:
        scorecard = Scorecard(
            verdict="no_hire",
            headline="Interview ended before the rubric and evidence were available",
            requirements=[],
            strengths=[],
            red_flags=["Not enough evidence to assess fit"],
            next_round_questions=["Restart the interview to gather evidence."],
            suspected_stretch_turns=[],
        )
    else:
        response = await _call(client, session, "hiring", "finalize")
        scorecard = _normalize_scorecard(Scorecard.model_validate(response.data), progress)

    score = compute_score(progress.rubric, scorecard.requirements)
    session.emit("scorecard", {**scorecard.model_dump(), "score": score})
    stretched_turns = sorted(
        turn for turn, stretched in progress.stretched.items() if stretched
    )
    suspected_turns = sorted(set(scorecard.suspected_stretch_turns))
    reveal = StretchReveal(
        stretched_turns=stretched_turns,
        suspected_turns=suspected_turns,
        caught=len(set(stretched_turns) & set(suspected_turns)),
        total=len(stretched_turns),
    )
    session.emit("stretch_reveal", reveal.model_dump())
    session.emit("phase", {"phase": "done"})
    session.finished = True


async def _run(
    session: InterviewSession, client: InterviewA2AClient, progress: Progress
) -> None:
    session.emit("phase", {"phase": "setup"})
    hiring_card = await _discover(client, "hiring")
    candidate_card = await _discover(client, "candidate")
    session.emit("agent_cards", {"hiring": hiring_card, "candidate": candidate_card})

    ready = await _call(
        client,
        session,
        "candidate",
        "setup",
        resume=session.resume_md,
        persona=session.persona,
    )
    if ready.data.get("type") != "ready":
        raise InterviewFailure("candidate", "Candidate Agent did not complete setup.")

    setup = await _call(
        client,
        session,
        "hiring",
        "setup",
        jd=session.jd_md,
        max_questions=session.max_questions,
    )
    progress.rubric = Rubric.model_validate(setup.data)
    progress.last_hiring_text = setup.text
    session.emit("rubric_init", progress.rubric.model_dump())
    session.emit("phase", {"phase": "interview"})
    _bubble(
        session,
        progress,
        "hiring_message",
        {"turn": 1, "text": setup.text, "done": False},
    )

    while progress.turn <= session.max_questions:
        turn = progress.turn
        session.emit("typing", {"agent": "candidate"})
        await _pace(session, progress)
        answer = await _call(
            client,
            session,
            "candidate",
            "question",
            progress.last_hiring_text,
            turn=turn,
        )
        candidate = CandidateLLMResponse(
            say=answer.text,
            stretched=bool(answer.data.get("stretched", False)),
            resume_evidence=str(answer.data.get("resume_evidence", "none")),
        )
        progress.stretched[turn] = candidate.stretched
        _bubble(
            session,
            progress,
            "candidate_message",
            {"turn": turn, "text": candidate.say, "closing": False},
        )

        session.emit("typing", {"agent": "hiring"})
        await _pace(session, progress)
        evaluated = await _call(
            client,
            session,
            "hiring",
            "answer",
            candidate.say,
            turn=turn,
        )
        evaluation = Evaluation.model_validate(evaluated.data)
        for update in evaluation.rubric_updates:
            if progress.rubric and update.id in {
                item.id for item in progress.rubric.requirements
            }:
                progress.updates.append(update)
                session.emit("rubric_update", update.model_dump())
        session.emit(
            "suspicion",
            {"value": evaluation.suspicion, "reason": evaluation.suspicion_reason},
        )
        done = evaluation.done or turn == session.max_questions
        progress.last_hiring_text = evaluated.text
        _bubble(
            session,
            progress,
            "hiring_message",
            {"turn": turn, "text": evaluated.text, "done": done},
        )
        if done:
            break
        progress.turn += 1

    await _finalize(session, client, progress, stopped=False)


def _emit_error(session: InterviewSession, agent: str, message: str) -> None:
    if session.finished:
        return
    session.emit("error", {"agent": agent, "message": redact_text(message)[:700]})
    session.emit("phase", {"phase": "done"})
    session.finished = True


async def run_interview(session: InterviewSession) -> None:
    client = InterviewA2AClient(session.emit)
    progress = Progress()
    session.progress = progress
    try:
        try:
            await _run(session, client, progress)
        except asyncio.CancelledError:
            if not session.stop_requested:
                raise
            current = asyncio.current_task()
            if current:
                current.uncancel()
            await _finalize(session, client, progress, stopped=True)
    except InterviewFailure as exc:
        _emit_error(session, exc.agent, exc.message)
    except asyncio.CancelledError:
        raise
    except Exception as exc:
        _emit_error(
            session,
            "orchestrator",
            f"The interview stopped: {redact_text(str(exc)) or type(exc).__name__}",
        )
    finally:
        try:
            await client.close()
        except Exception:
            pass
        clear_agent_configs(session)
        session.finished = True
