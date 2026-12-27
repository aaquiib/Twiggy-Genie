"""Genie as a LangGraph loop: the model picks tools, code checks consent and runs them."""

import logging
import re
from contextlib import aclosing
from dataclasses import dataclass
from typing import Any

from langchain_core.language_models import BaseChatModel
from langchain_core.messages import (
    AIMessage,
    AnyMessage,
    HumanMessage,
    SystemMessage,
    ToolCall,
    ToolMessage,
    message_chunk_to_message,
)
from langchain_core.runnables import Runnable
from langchain_core.tools import BaseTool
from langgraph.config import get_stream_writer
from langgraph.graph import END, START, MessagesState, StateGraph
from langgraph.runtime import Runtime
from mcp import ClientSession

from app.agent.consent import agreed_preview, unasked_price
from app.agent.events import result_events, summarize

log = logging.getLogger(__name__)
MAX_MESSAGES = 60
# Now and then the model writes its private thoughts as the reply: "The user said okay, so...".
# The start of each reply is held back until it is long enough to tell.
THOUGHTS = re.compile(
    r"\bthe (user|assistant|developer|final answer|task is)\b"
    r"|\bspeech recognition\b|\btool calls?\b",
    re.I,
)
HELD_LETTERS = 80
NORMAL_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")  # as on the order cards
TRIES = 3
TURNS_WITH_FULL_RESULTS = 3


@dataclass
class TurnContext:
    """What one chat turn needs. It is not saved with the conversation."""

    mcp: ClientSession  # connected as the signed-in user
    tools: list[BaseTool]
    prompt: str
    reminder: str  # the language to answer in


def shorten(messages: list[AnyMessage]) -> list[AnyMessage]:
    """Keep recent messages, and drop large tool results from older turns to save tokens."""
    # A turn stopped during a tool call leaves the call without a result, which models reject.
    answered = {message.tool_call_id for message in messages if isinstance(message, ToolMessage)}
    messages = [
        message
        for message in messages
        if not (
            isinstance(message, AIMessage)
            and any(call["id"] not in answered for call in message.tool_calls)
        )
    ]
    messages = messages[-MAX_MESSAGES:]
    turns = [i for i, message in enumerate(messages) if isinstance(message, HumanMessage)]
    messages, turns = messages[turns[0] :], [i - turns[0] for i in turns]
    recent = turns[-TURNS_WITH_FULL_RESULTS:][0]
    return [
        message.model_copy(update={"content": "Old result removed. Call the tool again if needed."})
        if isinstance(message, ToolMessage) and i < recent
        else message
        for i, message in enumerate(messages)
    ]


def check_consent(call: ToolCall, messages: list[AnyMessage]) -> tuple[dict[str, Any], str | None]:
    """Return the arguments to use, and a refusal if the user has not agreed."""
    args = call["args"]
    if call["name"] == "place_order":
        preview = agreed_preview(messages)
        if preview is None:
            return args, (
                "NOT_CONFIRMED: An order needs a plain yes right after its summary. "
                "Preview the current cart, ask for a yes and stop."
            )
        return {"confirmation_id": preview["confirmation_id"]}, None
    if call["name"] == "preview_order" and args.get("acknowledged_total") is not None:
        if agreed_preview(messages) is None:
            args = {key: value for key, value in args.items() if key != "acknowledged_total"}
    if call["name"] == "add_to_cart" and (over := unasked_price(args.get("dish_id", ""), messages)):
        price, limit = over
        return args, (
            f"NOT_AGREED: ₹{price} is above the ₹{limit} limit and the user has not agreed to it. "
            "Nothing was added. Offer this dish with its price as a question, and stop."
        )
    return args, None


async def stream_reply(
    model: Runnable, messages: list[AnyMessage], check: bool
) -> AIMessage | None:
    """Send the reply to the user as it is written. None if it is the model's thoughts."""
    emit = get_stream_writer()
    reply, held, open_ = None, "", False
    async with aclosing(model.astream(messages)) as chunks:
        async for chunk in chunks:
            reply = chunk if reply is None else reply + chunk
            held += chunk.text.translate(NORMAL_DIGITS)
            if check and not open_ and THOUGHTS.search(held):
                return None
            open_ = open_ or len(held) >= HELD_LETTERS
            if open_ and held:
                emit(("text", {"delta": held}))
                held = ""
    if held:
        emit(("text", {"delta": held}))
    return message_chunk_to_message(reply)


def build_graph(model: BaseChatModel, checkpointer):
    async def think(state: MessagesState, runtime: Runtime[TurnContext]) -> dict:
        context = runtime.context
        messages = [
            SystemMessage(context.prompt),
            *shorten(state["messages"]),
            SystemMessage(context.reminder),
        ]
        with_tools = model.bind_tools(context.tools)
        for left in reversed(range(TRIES)):
            if reply := await stream_reply(with_tools, messages, check=left > 0):
                break
            log.warning("The model wrote its thoughts as a reply, so it is asked again")
        return {"messages": [reply]}

    async def act(state: MessagesState, runtime: Runtime[TurnContext]) -> dict:
        """Run tool calls one at a time, since a cart change must finish before a preview."""
        emit = get_stream_writer()
        results = []
        for call in state["messages"][-1].tool_calls:
            name = call["name"]
            args, refusal = check_consent(call, state["messages"])
            emit(("tool_start", {"id": call["id"], "name": name, "args": args}))
            if refusal:
                ok, text, data = False, refusal, {}
            else:
                try:
                    result = await runtime.context.mcp.call_tool(name, args)
                    ok, data = not result.isError, result.structuredContent or {}
                    text = "\n".join(part.text for part in result.content if part.type == "text")
                except Exception:
                    log.exception("Tool call failed")
                    ok, data = False, {}
                    text = "TOOL_FAILED: The tool did not answer. Check view_cart before retrying."
            summary = summarize(name, ok, text, data)
            if refusal and name == "place_order":
                summary = "An order needs your plain yes right after its summary."
            elif refusal:
                summary = "This is above your limit, so Genie asks you first."
            emit(("tool_end", {"id": call["id"], "name": name, "ok": ok, "summary": summary}))
            if ok:
                for event in result_events(name, data):
                    emit(event)
            status = "success" if ok else "error"
            results.append(ToolMessage(text, tool_call_id=call["id"], name=name, status=status))
        return {"messages": results}

    def next_step(state: MessagesState) -> str:
        return "act" if state["messages"][-1].tool_calls else END

    graph = StateGraph(MessagesState, context_schema=TurnContext)
    graph.add_node("think", think)
    graph.add_node("act", act)
    graph.add_edge(START, "think")
    graph.add_conditional_edges("think", next_step, ["act", END])
    graph.add_edge("act", "think")
    return graph.compile(checkpointer=checkpointer)
