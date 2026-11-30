# Agent vs Agent: The Interview

A tiny interview game show where a Hiring Agent and a Candidate Agent talk over the real A2A protocol. Give them a resume and a job description, watch the hiring rubric fill in live, then reveal the verdict and any stretched answers.

## Screenshots

### 1. Configure the agents

Choose an OpenAI-compatible model and endpoint for each agent, or share one configuration between them. Browser storage restores the setup after a refresh.

![Agent configuration screen](docs/screenshots/01-agent-setup.png)

### 2. Add the resume

Paste or upload a Markdown resume, then check the rendered preview before giving it to the Candidate Agent as its source of truth.

![Resume upload and preview](docs/screenshots/02-resume.png)

### 3. Add the job description and interview options

Add the job description, choose an Honest or Embellisher candidate, and set the maximum number of questions.

![Job description and interview options](docs/screenshots/03-job-description.png)

### 4. Watch the live interview

Messages stream into the arena while the Hiring Agent updates its rubric, suspicion, and fit score. The interview ends with closing statements from both agents.

![Live interview arena](docs/screenshots/04-live-arena.png)

### 5. Inspect real A2A traffic

Open the protocol drawer to inspect requests and responses, distinguish text parts from private data parts, and copy the raw JSON.

![A2A traffic inspector](docs/screenshots/05-a2a-traffic.png)

### 6. Review the final scorecard

The scorecard combines the evidence-weighted score with the Hiring Agent's verdict, requirement evidence, turn references, strengths, red flags, and stretch reveal.

![Final scorecard and stretch reveal](docs/screenshots/06-scorecard.png)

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

## Separate backend and frontend on Render

For the backend Web Service, use this start command:

```bash
uvicorn app.main:app --host 0.0.0.0 --port $PORT
```

Set these backend environment variables, replacing the example hosts with your Render hosts:

```text
BASE_URL=https://your-backend.onrender.com
FRONTEND_URL=https://your-frontend.onrender.com
```

`BASE_URL` advertises the public A2A endpoints and lets the orchestrator call them. `FRONTEND_URL` allows cross-origin API and SSE requests from the Static Site.

For the frontend Static Site, set the root directory to `frontend`, the build command to `npm install && npm run build`, and the publish directory to `dist`. Add this environment variable in Render:

```text
VITE_BACKEND_URL=https://your-backend.onrender.com
```

Vite embeds `VITE_BACKEND_URL` at build time, so redeploy the frontend after changing it. Leave it blank for local proxy development or a same-origin deployment.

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
