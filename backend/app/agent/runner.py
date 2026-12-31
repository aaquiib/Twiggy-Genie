"""Run one chat turn and stream what happens."""

import asyncio
import logging
import time
import uuid
from collections import Counter
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import httpx
from langchain.chat_models import init_chat_model
from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AIMessage, HumanMessage
from langchain_mcp_adapters.tools import load_mcp_tools
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool

from app.agent.consent import NORMAL_DIGITS
from app.agent.events import Event
from app.agent.graph import TurnContext, build_graph
from app.agent.intent import intent_reader
from app.agent.prompt import build_prompt, language_reminder
from app.agent.records import save_order, save_reply
from app.config import Settings, get_settings
from app.db import SessionLocal
from app.errors import ServiceError
from app.models import User
from app.schemas import CallLanguage

log = logging.getLogger(__name__)
MAX_STEPS = 30  # model and tool steps in one turn
STOP_WAIT_SECONDS = 4


class Agent:
    def __init__(self, graph):
        self.graph = graph
        self.busy: dict[str, asyncio.Task] = {}  # running turns by conversation
        self.day, self.messages = "", Counter()

    def _config(self, user: User, conversation_id: uuid.UUID) -> dict:
        # The user id is part of the key, so nobody can open another user's conversation.
        thread_id = f"{user.id}:{conversation_id}"
        return {"configurable": {"thread_id": thread_id}, "recursion_limit": MAX_STEPS}

    async def history(self, user: User, conversation_id: uuid.UUID) -> list[dict[str, str | bool]]:
        state = await self.graph.aget_state(self._config(user, conversation_id))
        roles = {HumanMessage: "user", AIMessage: "assistant"}
        return [
            {
                "role": roles[type(message)],
                "text": message.text.translate(NORMAL_DIGITS),
                "on_call": "call" in message.additional_kwargs,
            }
            for message in state.values.get("messages", [])
            if type(message) in roles and message.text
        ]

    async def chat(
        self,
        user: User,
        token: str,
        text: str,
        conversation_id: uuid.UUID,
        call: CallLanguage | None = None,
        button: dict[str, str] | None = None,
    ) -> AsyncIterator[Event]:
        """Yield events for one turn. Closing the iterator stops the turn."""
        config = self._config(user, conversation_id)
        thread_id = config["configurable"]["thread_id"]
        for _ in range(STOP_WAIT_SECONDS * 10):  # the last turn may still be stopping
            if thread_id not in self.busy:
                break
            await asyncio.sleep(0.1)
        else:
            raise ServiceError("BUSY", "Genie is still answering your last message.")
        self._count_message(user)
        # The turn runs in its own task, so the MCP connection opens and closes in one place.
        events: asyncio.Queue[Event | None] = asyncio.Queue()
        turn = asyncio.create_task(
            self._turn(user, token, text, conversation_id, call, button, config, events)
        )
        # The task itself frees the conversation. Cleanup code here could be cut short by Stop.
        self.busy[thread_id] = turn
        turn.add_done_callback(lambda _: self.busy.pop(thread_id))
        try:
            yield "conversation", {"conversation_id": str(conversation_id)}
            while (event := await events.get()) is not None:
                yield event
        finally:
            turn.cancel()

    async def _turn(
        self, user: User, token: str, text: str, conversation_id, call, button, config, events
    ) -> None:
        reply_id = None
        usage = {"llm_calls": 0, "input_tokens": 0, "cached_tokens": 0, "output_tokens": 0}
        try:
            async with SessionLocal() as session:
                prompt = await build_prompt(session, user, call)
            async with connect_mcp(token) as mcp:
                kwargs = {"call": call, "button": button}
                message = HumanMessage(
                    text, additional_kwargs={key: value for key, value in kwargs.items() if value}
                )
                context = TurnContext(
                    mcp=mcp,
                    # Only code places orders, so the model is not given that tool.
                    tools=[t for t in await load_mcp_tools(mcp) if t.name != "place_order"],
                    prompt=prompt,
                    reminder=language_reminder(call, text),
                )
                async for mode, chunk in self.graph.astream(
                    {"messages": [message]},
                    config,
                    context=context,
                    stream_mode=["custom", "updates"],
                    durability="exit",  # save once per turn, not after every step
                ):
                    if mode == "custom":
                        events.put_nowait(chunk)
                    elif chunk.get("think"):
                        count(usage, chunk["think"]["messages"][-1].usage_metadata)
                    elif chunk.get("read"):
                        reading = chunk["read"]["messages"][-1].additional_kwargs["reading"]
                        count(usage, reading.get("usage"))
                        reply_id = await save_reply(user, conversation_id, text, reading)
                    elif chunk.get("settle"):
                        await save_order(reply_id, chunk["settle"]["messages"][-1])
        except Exception:
            log.exception("Chat turn failed")
            message = "Something went wrong on our side. Please send that again."
            events.put_nowait(("error", {"message": message}))
        events.put_nowait(("done", {"usage": usage}))
        events.put_nowait(None)

    def _count_message(self, user: User) -> None:
        today, settings = time.strftime("%Y-%m-%d"), get_settings()
        if today != self.day:
            self.day, self.messages = today, Counter()
        if self.messages[user.id] >= settings.chat_messages_per_user:
            raise ServiceError("CHAT_LIMIT", "You have reached today's chat limit.", status=429)
        if self.messages.total() >= settings.chat_messages_per_day:
            raise ServiceError("CHAT_LIMIT", "Genie is resting for today.", status=429)
        self.messages[user.id] += 1


def count(usage: dict[str, int], spent: dict | None) -> None:
    if not spent:
        return
    usage["llm_calls"] += 1
    usage["input_tokens"] += spent.get("input_tokens", 0)
    usage["cached_tokens"] += spent.get("input_token_details", {}).get("cache_read") or 0
    usage["output_tokens"] += spent.get("output_tokens", 0)


@asynccontextmanager
async def connect_mcp(token: str, url: str | None = None) -> AsyncIterator[ClientSession]:
    """Connect to our own MCP server over HTTP, exactly as an outside client would."""
    headers = {"Authorization": f"Bearer {token}"}
    async with (
        httpx.AsyncClient(headers=headers, timeout=30) as http,
        streamable_http_client(url or get_settings().mcp_url, http_client=http) as (read, write, _),
        ClientSession(read, write) as session,
    ):
        await session.initialize()
        yield session


@asynccontextmanager
async def open_agent() -> AsyncIterator[Agent | None]:
    """Start Genie with its chat memory, or None if no model is configured."""
    settings = get_settings()
    if not settings.llm_model:
        log.warning("LLM_MODEL is not set, so chat is turned off")
        yield None
        return
    try:
        model = create_model(settings)
        read_intent = intent_reader(model)
    except Exception:  # a wrong chat setting must not take the shop and the MCP server down
        log.exception("The model settings do not work, so chat is turned off")
        yield None
        return
    async with open_memory() as memory:
        yield Agent(build_graph(model, memory, read_intent))


def create_model(settings: Settings) -> BaseChatModel:
    options = {"api_key": settings.llm_api_key, "max_retries": 5}
    if settings.llm_base_url:
        options["base_url"] = settings.llm_base_url
    if settings.llm_reasoning:
        # OpenAI's reasoning models call tools only through the Responses API and take no
        # temperature. Nothing is stored at OpenAI, so the encrypted reasoning travels with us.
        options |= {
            "use_responses_api": True,
            "store": False,
            "include": ["reasoning.encrypted_content"],
            "reasoning": {"effort": settings.llm_reasoning},
        }
    else:
        options["temperature"] = 0
    return init_chat_model(settings.llm_model, **options)


@asynccontextmanager
async def open_memory() -> AsyncIterator[AsyncPostgresSaver]:
    async with AsyncConnectionPool(
        get_settings().database_url.replace("+psycopg", ""),
        min_size=1,
        max_size=5,
        check=AsyncConnectionPool.check_connection,  # Neon closes idle connections
        kwargs={"autocommit": True, "row_factory": dict_row},
    ) as pool:
        memory = AsyncPostgresSaver(pool)
        await memory.setup()
        yield memory
