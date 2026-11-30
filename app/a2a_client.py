"""Real A2A SDK client calls plus raw HTTP traffic inspection."""

from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Any, Callable
from uuid import uuid4

import httpx
from a2a.client import A2ACardResolver, ClientConfig, create_client
from a2a.helpers.proto_helpers import (
    get_data_parts,
    get_message_text,
    new_data_part,
    new_text_part,
)
from a2a.types import Message, Role, SendMessageRequest, TaskState
from google.protobuf.json_format import MessageToDict

from app.sessions import redact_text, redact_value
from app.settings import BASE_URL


class A2ATransportError(RuntimeError):
    pass


class AgentRemoteError(RuntimeError):
    pass


@dataclass(slots=True)
class AgentReply:
    text: str
    data: dict[str, Any]


class InterviewA2AClient:
    def __init__(self, emit: Callable[[str, dict[str, Any]], None]) -> None:
        self.emit = emit
        self.http = httpx.AsyncClient(
            timeout=httpx.Timeout(140.0, connect=10.0),
            event_hooks={"request": [self._on_request], "response": [self._on_response]},
        )
        self.cards: dict[str, Any] = {}
        self.clients: dict[str, Any] = {}

    @staticmethod
    def _agent(url: str) -> str:
        if "/a2a/hiring" in url:
            return "hiring"
        if "/a2a/candidate" in url:
            return "candidate"
        return "unknown"

    @staticmethod
    def _decode(content: bytes) -> Any:
        if not content:
            return {}
        text = content.decode("utf-8", errors="replace")
        try:
            return json.loads(text)
        except json.JSONDecodeError:
            return text

    @staticmethod
    def _method(request: httpx.Request, payload: Any) -> str:
        if isinstance(payload, dict) and payload.get("method"):
            return str(payload["method"])
        return f"{request.method} {request.url.path}"

    def _traffic(
        self, direction: str, request: httpx.Request, payload: Any, method: str
    ) -> None:
        safe_payload = redact_value(payload)
        self.emit(
            "a2a",
            {
                "direction": direction,
                "agent": self._agent(str(request.url)),
                "method": method,
                "payload": safe_payload,
            },
        )

    async def _on_request(self, request: httpx.Request) -> None:
        payload = self._decode(request.content)
        self._traffic("request", request, payload, self._method(request, payload))

    async def _on_response(self, response: httpx.Response) -> None:
        await response.aread()
        payload = self._decode(response.content)
        request_payload = self._decode(response.request.content)
        self._traffic(
            "response",
            response.request,
            payload,
            self._method(response.request, request_payload),
        )

    async def discover(self, agent: str) -> Any:
        base_url = f"{BASE_URL}/a2a/{agent}"
        try:
            card = await A2ACardResolver(self.http, base_url).get_agent_card()
        except Exception as exc:
            raise A2ATransportError(redact_text(str(exc))[:500]) from None
        self.cards[agent] = card
        return MessageToDict(card)

    async def send(
        self, agent: str, context_id: str, kind: str, text: str = "", **data: Any
    ) -> AgentReply:
        if agent not in self.cards:
            await self.discover(agent)
        if agent not in self.clients:
            self.clients[agent] = await create_client(
                agent=self.cards[agent],
                client_config=ClientConfig(streaming=False, httpx_client=self.http),
            )
        parts = []
        if text:
            parts.append(new_text_part(text, media_type="text/plain"))
        parts.append(
            new_data_part(
                {"type": kind, **data}, media_type="application/json"
            )
        )
        message = Message(
            role=Role.ROLE_USER,
            message_id=uuid4().hex,
            context_id=context_id,
            parts=parts,
        )
        try:
            chunks = []
            async for chunk in self.clients[agent].send_message(
                SendMessageRequest(message=message)
            ):
                chunks.append(chunk)
        except Exception as exc:
            raise A2ATransportError(redact_text(str(exc))[:500]) from None
        if not chunks:
            raise A2ATransportError("The agent returned an empty response.")
        reply = self._extract(chunks[-1])
        if reply.data.get("type") == "error":
            raise AgentRemoteError(str(reply.data.get("message", reply.text)))
        return reply

    @staticmethod
    def _extract(chunk: Any) -> AgentReply:
        message = None
        failed = False
        if chunk.HasField("task"):
            task = chunk.task
            failed = task.status.state == TaskState.TASK_STATE_FAILED
            if task.status.HasField("message"):
                message = task.status.message
            elif task.history:
                message = task.history[-1]
        elif chunk.HasField("message"):
            message = chunk.message
        if message is None:
            raise A2ATransportError("The agent response did not contain a message.")
        data_parts = get_data_parts(message.parts)
        data = next((part for part in data_parts if isinstance(part, dict)), {})
        if failed and data.get("type") != "error":
            data = {"type": "error", "message": get_message_text(message) or "Agent task failed."}
        return AgentReply(get_message_text(message), data)

    async def close(self) -> None:
        for client in self.clients.values():
            try:
                await client.close()
            except Exception:
                pass
        await self.http.aclose()
