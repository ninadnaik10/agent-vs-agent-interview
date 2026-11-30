"""Environment configuration with a small, dependency-free .env loader."""

from __future__ import annotations

import os
from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parent.parent
DOCUMENT_LIMIT = 20_000


def _load_dotenv() -> None:
    path = PROJECT_ROOT / ".env"
    if not path.is_file():
        return
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip().removeprefix("export ").strip()
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        elif " #" in value:
            value = value.split(" #", 1)[0].rstrip()
        if key:
            os.environ.setdefault(key, value)


_load_dotenv()

BASE_URL = os.getenv("BASE_URL", "http://127.0.0.1:8001").rstrip("/")
FAKE_LLM = os.getenv("FAKE_LLM", "0").strip().lower() in {"1", "true", "yes", "on"}
FRONTEND_URL = os.getenv("FRONTEND_URL", "").strip().rstrip("/")
CORS_ORIGINS = ["http://localhost:5173", "http://127.0.0.1:5173"]
if FRONTEND_URL:
    CORS_ORIGINS.append(FRONTEND_URL)


def env_agent_config(agent: str) -> dict[str, str]:
    prefix = agent.upper()
    return {
        "api_key": os.getenv(f"{prefix}_OPENAI_API_KEY", "").strip(),
        "base_url": os.getenv(f"{prefix}_OPENAI_BASE_URL", "").strip(),
        "model": os.getenv(f"{prefix}_MODEL", "").strip(),
    }


def has_env_fallback(agent: str) -> bool:
    config = env_agent_config(agent)
    return bool(config["api_key"] and config["model"])
