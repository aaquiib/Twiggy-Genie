"""Genie's chat and live order tracking, both as Server-Sent Events."""

import asyncio
import json
import uuid
from collections.abc import AsyncIterator
from contextlib import aclosing
from typing import Annotated

from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse
from fastapi.security import HTTPAuthorizationCredentials

from app.agent.events import PING, Event
from app.agent.runner import Agent
from app.api.deps import CurrentUser, RateLimit, Session, bearer
from app.config import get_settings
from app.db import SessionLocal
from app.errors import ServiceError
from app.models import User
from app.schemas import ChatIn, ChatOut
from app.services import orders

router = APIRouter(prefix="/api")
ORDER_POLL_SECONDS = 3
PING_SECONDS = 15  # hosting proxies cut streams that stay silent


def get_agent(request: Request) -> Agent:
    if request.app.state.agent is None:
        raise ServiceError("CHAT_OFF", "Chat is not set up on this server.", status=503)
    return request.app.state.agent


GenieAgent = Annotated[Agent, Depends(get_agent)]


def event_stream(events: AsyncIterator[Event]) -> StreamingResponse:
    async def lines() -> AsyncIterator[str]:
        async with aclosing(events):
            async for name, data in events:
                if (name, data) == PING:
                    yield ": ping\n\n"  # an SSE comment, which browsers skip
                    continue
                yield f"event: {name}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"

    headers = {"Cache-Control": "no-cache", "X-Accel-Buffering": "no"}
    return StreamingResponse(lines(), media_type="text/event-stream", headers=headers)


async def with_first(events: AsyncIterator[Event]) -> AsyncIterator[Event]:
    """Start the iterator now, so an early refusal becomes a normal HTTP error."""
    first = await anext(events)

    async def rest() -> AsyncIterator[Event]:
        async with aclosing(events):
            yield first
            async for event in events:
                yield event

    return rest()


@router.post(
    "/chat",
    tags=["chat"],
    dependencies=[Depends(RateLimit(get_settings().chat_messages_per_minute))],
)
async def chat(
    data: ChatIn,
    user: CurrentUser,
    agent: GenieAgent,
    credentials: Annotated[HTTPAuthorizationCredentials, Depends(bearer)],
) -> StreamingResponse:
    conversation_id = data.conversation_id or uuid.uuid4()
    button = data.button.model_dump() if data.button else None
    events = agent.chat(
        user, credentials.credentials, data.message, conversation_id, data.call, button
    )
    return event_stream(await with_first(events))


@router.get("/chat/{conversation_id}", tags=["chat"])
async def chat_history(conversation_id: uuid.UUID, user: CurrentUser, agent: GenieAgent) -> ChatOut:
    messages = await agent.history(user, conversation_id)
    if not messages:
        raise ServiceError("NOT_FOUND", "No such conversation.", status=404)
    return ChatOut(messages=messages)


@router.get("/orders/{order_id}/stream", tags=["orders"])
async def stream_order(order_id: str, user: CurrentUser, session: Session) -> StreamingResponse:
    await orders.track(session, user, order_id)  # a 404 before the stream starts
    return event_stream(order_events(user, order_id))


async def order_events(user: User, order_id: str) -> AsyncIterator[Event]:
    status, silent = None, 0
    while status not in ("DELIVERED", "CANCELLED"):
        async with SessionLocal() as session:
            order = await orders.track(session, user, order_id)
        if order.status != status:
            status, silent = order.status, 0
            yield "order", order.model_dump(mode="json")
        elif silent >= PING_SECONDS:
            silent = 0
            yield PING
        else:
            await asyncio.sleep(ORDER_POLL_SECONDS)
            silent += ORDER_POLL_SECONDS
