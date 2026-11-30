"""Deterministic, schema-valid demo responses with a little natural latency."""

from __future__ import annotations

import asyncio
import random

from app.sessions import emit_llm_delta
from app.schemas import (
    CandidateLLMResponse,
    Evaluation,
    HiringSetupResponse,
    HiringTurnResponse,
    RubricUpdate,
    Scorecard,
    ScoreRequirement,
)


async def fake_delay() -> None:
    await asyncio.sleep(random.uniform(0.5, 1.5))


async def stream_text(context_id: str, agent: str, text: str) -> None:
    emit_llm_delta(context_id, agent, "")
    current = ""
    for word in text.split():
        current = f"{current} {word}".strip()
        emit_llm_delta(context_id, agent, current)
        await asyncio.sleep(0.04)


async def hiring_setup() -> HiringSetupResponse:
    await fake_delay()
    return HiringSetupResponse(
        role_title="Senior Backend Engineer",
        company="Northstar Systems",
        requirements=[
            {"id": "r1", "label": "Has built production Python APIs", "category": "must", "weight": 3},
            {"id": "r2", "label": "Has optimized PostgreSQL in production", "category": "must", "weight": 3},
            {"id": "r3", "label": "Owns backend work from design to operation", "category": "must", "weight": 2},
            {"id": "r4", "label": "Has run services on Kubernetes", "category": "nice", "weight": 2},
            {"id": "r5", "label": "Has led technical work with other engineers", "category": "nice", "weight": 2},
            {"id": "r6", "label": "Shares clear tradeoffs across disciplines", "category": "values", "weight": 1},
        ],
        opening_line="Hi, great to meet you. To start, walk me through a backend project you shipped recently and the specific part you personally owned.",
    )


_FAKE_ANSWERS = {
    1: CandidateLLMResponse(
        say="At Parcelworks, I built a FastAPI order-status service used by support and customers. I owned the endpoint design, Postgres schema, tests, and rollout. It handled about 2 million requests a day, and I cut its p95 latency from 480ms to 210ms by removing N+1 queries and adding a focused index.",
        stretched=False,
        resume_evidence="FastAPI order-status service; 2M requests/day; p95 480ms to 210ms",
    ),
    2: CandidateLLMResponse(
        say="The biggest Postgres issue was an orders query joining shipment events before filtering. I reproduced it with production-like data, read the query plan, moved filtering into a subquery, and added a composite index on tenant and updated_at. I also added pagination and a regression test around the slow path.",
        stretched=False,
        resume_evidence="PostgreSQL query plans, composite indexes, pagination",
    ),
    3: CandidateLLMResponse(
        say="I led our Kubernetes migration end to end for six services, including resource limits, rolling deployments, and autoscaling. I designed the ingress setup and personally resolved a difficult readiness incident during peak traffic. That work reduced deployment time by 60 percent while keeping availability above 99.95 percent.",
        stretched=True,
        resume_evidence="none",
    ),
    4: CandidateLLMResponse(
        say="I acted as technical lead for four engineers on our internal platform. I set the architecture direction, ran design reviews, coached two junior engineers, and coordinated the roadmap with product. The team adopted my service template across three domains, which made our delivery noticeably more predictable.",
        stretched=True,
        resume_evidence="none",
    ),
    5: CandidateLLMResponse(
        say="During a queue backlog, I traced delayed webhooks to a retry policy that amplified traffic. I paused nonessential jobs, capped retries, and worked with support on customer updates. Afterwards I wrote the incident review and added lag alerts. I prefer making tradeoffs explicit so engineering, product, and support can act on the same facts.",
        stretched=False,
        resume_evidence="Webhook retries incident review; queue lag alerts; support coordination",
    ),
}


async def candidate_answer(turn: int, closing: bool = False) -> CandidateLLMResponse:
    await fake_delay()
    if closing:
        return CandidateLLMResponse(
            say="I bring strong API and PostgreSQL experience, honest ownership, and a practical approach to production problems. I would be excited to deepen my Kubernetes experience while helping your team ship reliable backend systems.",
            stretched=False,
            resume_evidence="FastAPI, PostgreSQL, production incident ownership",
        )
    return _FAKE_ANSWERS.get(turn, _FAKE_ANSWERS[5]).model_copy(deep=True)


async def hiring_answer(turn: int, max_questions: int) -> HiringTurnResponse:
    await fake_delay()
    updates: dict[int, list[RubricUpdate]] = {
        1: [
            RubricUpdate(id="r1", status="strong", evidence="Owned FastAPI service, 2M daily requests, measurable latency gain", turn=turn),
            RubricUpdate(id="r3", status="partial", evidence="Owned API design through rollout; operational breadth still open", turn=turn),
        ],
        2: [RubricUpdate(id="r2", status="strong", evidence="Used query plans, filtered joins, composite indexes, and pagination", turn=turn)],
        3: [RubricUpdate(id="r4", status="weak", evidence="Broad Kubernetes migration claims need independent production verification", turn=turn)],
        4: [RubricUpdate(id="r5", status="partial", evidence="Described leading four engineers; scope and outcomes remain polished", turn=turn)],
        5: [
            RubricUpdate(id="r3", status="strong", evidence="Managed webhook incident, customer communication, review, and alerts", turn=turn),
            RubricUpdate(id="r6", status="strong", evidence="Made incident tradeoffs clear across engineering product and support", turn=turn),
        ],
    }
    suspicion = {1: 5, 2: 15, 3: 45, 4: 70}.get(turn, 75)
    reasons = {
        1: "Specific opening answer with plausible numbers",
        2: "Technical details remain consistent",
        3: "The Kubernetes story needs a production check",
        4: "Leadership scope expanded quickly and sounds rehearsed",
    }
    done = turn >= 5 or turn >= max_questions
    say = (
        "Thanks, that gives me a useful picture. I have enough evidence for now, so we can wrap up here."
        if done
        else {
            1: "You mentioned the latency gain. What exactly was slow in PostgreSQL, and how did you prove your fix worked?",
            2: "Let us move to deployment. Tell me about your own Kubernetes experience and a production problem you personally solved.",
            3: "That is a broad migration. Where have you led other engineers through a technical decision, and what did you personally decide?",
            4: "Tell me about a production incident instead: what broke, what did you do, and how did you keep others aligned?",
        }.get(turn, "What would you do differently on that project if you started again?")
    )
    return HiringTurnResponse(
        say=say,
        rubric_updates=updates.get(turn, []),
        suspicion=suspicion,
        suspicion_reason=reasons.get(turn, "Claims are mostly consistent; verify the broadest ownership stories"),
        done=done,
    )


async def hiring_scorecard(
    requirements: list[ScoreRequirement], suspected_turns: list[int]
) -> Scorecard:
    await fake_delay()
    return Scorecard(
        verdict="hire",
        headline="Strong API and PostgreSQL evidence; Kubernetes and leadership claims need verification",
        requirements=requirements,
        strengths=[
            "Specific production FastAPI ownership with measurable results",
            "Clear PostgreSQL diagnosis and verification",
            "Calm incident communication across disciplines",
        ],
        red_flags=[
            "Kubernetes ownership story goes beyond the available evidence",
            "Technical leadership scope needs reference checks",
        ],
        next_round_questions=[
            "Walk through one Kubernetes deployment you personally operated.",
            "Ask a teammate to describe the candidate's technical leadership scope.",
        ],
        suspected_stretch_turns=suspected_turns,
    )
