"""Small A2A 1.x server helpers shared by both executors."""

from __future__ import annotations

from collections.abc import Awaitable, Callable

from a2a.helpers.proto_helpers import (
    get_data_parts,
    get_message_text,
    new_data_part,
    new_task_from_user_message,
    new_text_part,
)
from a2a.server.agent_execution import RequestContext
from a2a.server.events import EventQueue
from a2a.server.tasks import TaskUpdater
from a2a.types import TaskState

from app.sessions import redact_text


Handler = Callable[[str, dict], Awaitable[tuple[str, dict]]]


def incoming(context: RequestContext) -> tuple[str, dict]:
    if context.message is None:
        raise ValueError("The A2A request did not include a message.")
    parts = get_data_parts(context.message.parts)
    data = next((part for part in parts if isinstance(part, dict)), {})
    return get_message_text(context.message), data


async def run_executor(
    context: RequestContext, event_queue: EventQueue, handler: Handler
) -> None:
    if not context.task_id or not context.context_id:
        return
    updater = TaskUpdater(event_queue, context.task_id, context.context_id)
    try:
        if context.message is None:
            raise ValueError("The A2A request did not include a message.")
        await event_queue.enqueue_event(new_task_from_user_message(context.message))
        await updater.start_work()
        text, data = incoming(context)
        reply_text, reply_data = await handler(text, data)
        parts = []
        if reply_text:
            parts.append(new_text_part(reply_text, media_type="text/plain"))
        if reply_data:
            parts.append(new_data_part(reply_data, media_type="application/json"))
        await updater.complete(message=updater.new_agent_message(parts=parts))
    except Exception as exc:
        message = redact_text(str(exc))[:500] or "The agent could not complete this step."
        parts = [
            new_text_part(message, media_type="text/plain"),
            new_data_part(
                {"type": "error", "message": message}, media_type="application/json"
            ),
        ]
        await updater.failed(message=updater.new_agent_message(parts=parts))


async def cancel_executor(context: RequestContext, event_queue: EventQueue) -> None:
    if context.task_id and context.context_id:
        updater = TaskUpdater(event_queue, context.task_id, context.context_id)
        await updater.update_status(TaskState.TASK_STATE_CANCELED)
