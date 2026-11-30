"""FastAPI entry point for the API, both A2A agents, SSE, and the SPA."""

from __future__ import annotations

import asyncio
from pathlib import Path

from a2a.server.routes import (
    add_a2a_routes_to_fastapi,
    create_agent_card_routes,
    create_jsonrpc_routes,
)
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles

from app.agents.candidate import candidate_card, candidate_request_handler
from app.agents.hiring import hiring_card, hiring_request_handler
from app.orchestrator import run_interview
from app.schemas import LLMConfig, StartInterviewRequest
from app.sessions import create_interview, get_interview
from app.settings import (
    CORS_ORIGINS,
    DOCUMENT_LIMIT,
    FAKE_LLM,
    PROJECT_ROOT,
    env_agent_config,
    has_env_fallback,
)


app = FastAPI(title="Agent versus Agent: The Interview")
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)

for agent, card, handler in (
    ("hiring", hiring_card(), hiring_request_handler()),
    ("candidate", candidate_card(), candidate_request_handler()),
):
    add_a2a_routes_to_fastapi(
        app,
        agent_card_routes=create_agent_card_routes(
            agent_card=card,
            card_url=f"/a2a/{agent}/.well-known/agent-card.json",
        ),
        jsonrpc_routes=create_jsonrpc_routes(
            request_handler=handler, rpc_url=f"/a2a/{agent}"
        ),
    )


def _resolved_config(agent: str, supplied) -> LLMConfig:
    fallback = env_agent_config(agent)
    api_key = supplied.api_key.get_secret_value().strip() or fallback["api_key"]
    base_url = supplied.base_url.strip() or fallback["base_url"]
    model = supplied.model.strip() or fallback["model"]
    if not FAKE_LLM and (not api_key or not model):
        raise HTTPException(
            status_code=422,
            detail=(
                f"{agent.title()} Agent needs an API key and model, "
                "or both values in the server environment."
            ),
        )
    return LLMConfig(api_key=api_key, base_url=base_url, model=model)


@app.get("/api/samples")
def samples() -> dict:
    sample_dir = Path(__file__).resolve().parent / "samples"
    return {
        "resume": (sample_dir / "resume.md").read_text(encoding="utf-8"),
        "jd": (sample_dir / "jd.md").read_text(encoding="utf-8"),
        "fake_mode": FAKE_LLM,
        "hiring_env_fallback": has_env_fallback("hiring"),
        "candidate_env_fallback": has_env_fallback("candidate"),
        "hiring_env_configured": has_env_fallback("hiring"),
        "candidate_env_configured": has_env_fallback("candidate"),
    }


@app.post("/api/interviews")
async def start_interview(body: StartInterviewRequest) -> dict[str, str]:
    body.resume_md = body.resume_md[:DOCUMENT_LIMIT]
    body.jd_md = body.jd_md[:DOCUMENT_LIMIT]
    hiring_config = _resolved_config("hiring", body.hiring)
    candidate_config = _resolved_config("candidate", body.candidate)
    session = create_interview(body, hiring_config, candidate_config)
    session.task = asyncio.create_task(run_interview(session))
    return {"interview_id": session.id}


@app.get("/api/interviews/{interview_id}/events")
async def interview_events(interview_id: str, request: Request) -> StreamingResponse:
    session = get_interview(interview_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Interview not found.")

    async def stream():
        history, queue = session.subscribe()
        try:
            for event in history:
                yield event.as_sse()
            if session.finished:
                return
            while True:
                if await request.is_disconnected():
                    return
                try:
                    event = await asyncio.wait_for(queue.get(), timeout=15.0)
                except TimeoutError:
                    yield ": keep-alive\n\n"
                    continue
                yield event.as_sse()
                if event.name == "phase" and event.data.get("phase") == "done":
                    return
        finally:
            session.unsubscribe(queue)

    return StreamingResponse(
        stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@app.post("/api/interviews/{interview_id}/stop")
async def stop_interview(interview_id: str) -> dict[str, str]:
    session = get_interview(interview_id)
    if session is None:
        raise HTTPException(status_code=404, detail="Interview not found.")
    if session.finished:
        return {"status": "done"}
    if session.finalizing or session.stop_requested:
        return {"status": "stopping"}
    session.stop_requested = True
    if session.task and not session.task.done():
        session.task.cancel()
    return {"status": "stopping"}


DIST = PROJECT_ROOT / "frontend" / "dist"
if (DIST / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")


@app.get("/{full_path:path}", include_in_schema=False)
async def spa_fallback(full_path: str):
    if full_path.startswith(("api/", "a2a/")) or full_path in {"api", "a2a"}:
        raise HTTPException(status_code=404, detail="Not found.")
    index = DIST / "index.html"
    if not index.is_file():
        raise HTTPException(
            status_code=404,
            detail="Frontend build not found. Run npm run build in frontend first.",
        )
    requested = (DIST / full_path).resolve()
    if full_path and requested.is_file() and DIST.resolve() in requested.parents:
        return FileResponse(requested)
    return FileResponse(index)
