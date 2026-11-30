"""OpenAI-compatible structured output calls with bounded retries."""

from __future__ import annotations

import json
import re
from typing import Any, TypeVar

from openai import AsyncOpenAI
from pydantic import BaseModel, ValidationError

from app.schemas import LLMConfig
from app.sessions import emit_llm_delta, redact_text


SchemaT = TypeVar("SchemaT", bound=BaseModel)


class LLMError(RuntimeError):
    """A safe, user-readable model error."""


def extract_json_object(text: str) -> dict:
    """Return the first JSON object, tolerating prose and code fences."""
    decoder = json.JSONDecoder()
    for index, character in enumerate(text):
        if character != "{":
            continue
        try:
            value, _ = decoder.raw_decode(text[index:])
        except json.JSONDecodeError:
            continue
        if isinstance(value, dict):
            return value
    raise ValueError("The model response did not contain a JSON object.")


def extract_partial_json_string(raw: str, field: str) -> str | None:
    """Read a string field while the surrounding JSON is still being generated."""
    marker = re.search(rf'"{re.escape(field)}"\s*:\s*"', raw)
    if marker is None:
        return None
    fragment: list[str] = []
    escaped = False
    for character in raw[marker.end() :]:
        if character == '"' and not escaped:
            break
        fragment.append(character)
        if escaped:
            escaped = False
        elif character == "\\":
            escaped = True
    value = "".join(fragment)
    try:
        return json.loads(f'"{value}"')
    except json.JSONDecodeError:
        # A chunk can end halfway through an escape sequence. Wait for its remainder.
        incomplete_escape = re.search(r"\\(?:u[0-9a-fA-F]{0,3})?$", value)
        if incomplete_escape is None:
            return None
        try:
            return json.loads(f'"{value[: incomplete_escape.start()]}"')
        except json.JSONDecodeError:
            return None


def _friendly_error(exc: Exception, config: LLMConfig) -> LLMError:
    key = config.api_key.get_secret_value()
    status = getattr(exc, "status_code", None)
    detail = redact_text(str(exc), (key,)).strip()
    if status in {401, 403}:
        return LLMError(f"{status} invalid API key. Check the key in step 1.")
    if status == 404:
        return LLMError(
            f"model '{config.model}' was not found. Check the model name in step 1."
        )
    if isinstance(exc, TimeoutError) or "timeout" in type(exc).__name__.lower():
        return LLMError("The model timed out after 60 seconds. Check the endpoint and model.")
    if "connection" in type(exc).__name__.lower():
        return LLMError("Could not connect to the model endpoint. Check the base URL.")
    return LLMError(detail[:500] or f"{type(exc).__name__}. Check the agent configuration.")


async def call_json(
    config: LLMConfig,
    messages: list[dict[str, str]],
    schema: type[SchemaT],
    temperature: float,
    stream_agent: str = "",
    stream_field: str = "",
) -> SchemaT:
    """Stream a JSON call, validate it, and retry format or validation failures once."""
    key = config.api_key.get_secret_value()
    default_headers = {"User-Agent": "a2a-interview/1.0"}
    if config.session_id:
        default_headers["x-opencode-session"] = config.session_id
    client = AsyncOpenAI(
        api_key=key,
        base_url=config.base_url or None,
        timeout=60.0,
        max_retries=0,
        default_headers=default_headers,
    )

    async def request(use_json_mode: bool) -> str:
        kwargs: dict[str, Any] = {
            "model": config.model,
            "messages": attempt_messages,
            "temperature": temperature,
            "stream": True,
        }
        if use_json_mode:
            kwargs["response_format"] = {"type": "json_object"}
        completion = await client.chat.completions.create(**kwargs)
        raw_parts: list[str] = []
        async for chunk in completion:
            if not chunk.choices:
                continue
            delta = chunk.choices[0].delta.content
            if not delta:
                continue
            raw_parts.append(delta)
            if stream_agent and stream_field:
                partial = extract_partial_json_string("".join(raw_parts), stream_field)
                if partial is not None:
                    emit_llm_delta(config.session_id, stream_agent, partial)
        return "".join(raw_parts)

    json_mode = True
    attempt_messages = list(messages)
    try:
        for attempt in range(2):
            if stream_agent:
                emit_llm_delta(config.session_id, stream_agent, "")
            try:
                raw = await request(json_mode)
            except Exception as exc:
                status = getattr(exc, "status_code", None)
                detail = redact_text(str(exc), (key,)).lower()
                format_rejected = json_mode and status in {400, 422} and (
                    "response_format" in detail
                    or "json_object" in detail
                    or "unsupported" in detail
                    or "unknown parameter" in detail
                )
                if not format_rejected:
                    raise _friendly_error(exc, config) from None
                json_mode = False
                try:
                    raw = await request(False)
                except Exception as fallback_exc:
                    raise _friendly_error(fallback_exc, config) from None

            try:
                return schema.model_validate(extract_json_object(raw))
            except (ValidationError, ValueError, json.JSONDecodeError) as exc:
                if attempt == 1:
                    raise LLMError(
                        "The model returned JSON that did not match the required schema."
                    ) from None
                problem = redact_text(str(exc), (key,))[:1_500]
                attempt_messages = [
                    *messages,
                    {"role": "assistant", "content": raw},
                    {
                        "role": "user",
                        "content": (
                            "The previous response failed validation with this error: "
                            f"{problem}\nReturn a corrected JSON object only."
                        ),
                    },
                ]
        raise LLMError("The model did not return a valid response.")
    finally:
        await client.close()
