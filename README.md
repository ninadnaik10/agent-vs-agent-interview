# Agent vs Agent: The Interview

A tiny interview game show where a Hiring Agent and a Candidate Agent talk over the real A2A protocol. Give them a resume and a job description, watch the hiring rubric fill in live, then reveal the verdict and any stretched answers.

![Screenshot placeholder](docs/screenshot.png)

## Run locally

Requires Python 3.11+ and Node.js 18+.

### Backend

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --port 8001
```

### Frontend, development mode

In another terminal:

```bash
cd frontend
npm install
npm run dev
```

Open http://127.0.0.1:5173. Vite proxies `/api`, `/a2a`, and SSE to the backend.

### Demo build, one process

```bash
cd frontend
npm install
npm run build
cd ..
uvicorn app.main:app --port 8001
```

Open http://127.0.0.1:8001.

## Try it without API keys

Set `FAKE_LLM=1` in `.env`, start the backend, and use the sample resume and job description in the setup wizard. Fake mode still makes real A2A HTTP calls, so the traffic inspector shows the complete protocol exchange.

For a real model run, enter an OpenAI-compatible API key, model, and optional base URL for each agent in step 1. You can instead set the per-agent fallback values in `.env`. Values entered in the UI take precedence.

## How it works

1. The orchestrator discovers both agents through their A2A Agent Cards.
2. Each agent gets one `contextId` per interview, which keys its private conversation history.
3. Spoken content travels in text parts, while rubrics, evaluations, and answer metadata travel in data parts.
4. The orchestrator forwards only text parts between agents, so private scoring and stretch flags never cross the table.
5. The orchestrator drives setup, question and answer turns, closing pitches, final scoring, and the stretch reveal.

## Demo notes

Setup inputs, including API keys, are stored in browser localStorage so a refresh can restore them. Keys also stay in server memory for the interview only. There is no auth, database, or backend persistence across restarts. Run a single uvicorn worker because sessions and event history are in memory.
