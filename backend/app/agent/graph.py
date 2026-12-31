"""Genie as a LangGraph loop: the model picks tools, code checks consent and runs them.

A reply to an order summary takes one step more. "read" finds out what the user means, and on a
yes "settle" places the order in code. The model that chats with the user cannot place orders.
"""

import json
import logging
import re
import uuid
from contextlib import aclosing
from dataclasses import asdict, dataclass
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

from app.agent.consent import (
    NORMAL_DIGITS,
    Summary,
    intent_of,
    not_a_plain_yes,
    only_warns,
    unasked_price,
    unclear_before,
    waiting_summary,
)
from app.agent.events import result_events, summarize
from app.agent.intent import IntentReader, Reading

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
TRIES = 3
TURNS_WITH_FULL_RESULTS = 3
HIGH_TOTAL_NOTE = (
    "This total is very high, so first ask only about the amount. In one or two sentences say the "
    "dishes with quantities, the exact total and every warning. Then ask, in the user's language, "
    "'Do you want to continue?' and nothing else. Do not give the summary, address or delivery "
    "time yet, and do not say the order will be placed."
)
CHANGES_CART = {"add_to_cart", "update_cart_item"}
REFUSALS = {  # what the user reads in the trace
    "NOT_CONFIRMED": "An order needs your yes to its summary.",
    "NOT_ASKED": "You did not ask for a change, so Genie asks first.",
    "NOT_AGREED": "This is above your limit, so Genie asks you first.",
}
NOTES = {
    "Modify": "Nothing is ordered yet. The user wants something different from the summary. Do "
    "what they ask now. If that changed the cart and dishes are left in it, call preview_order "
    "again and ask for a yes. If it is not clear what to change, ask.",
    "Question": "Nothing is ordered yet. Answer the user's question. Then call preview_order "
    "again and ask whether to place the order.",
    "No": "Nothing is ordered, and the cart stays as it is. Call no tools. If the user wants to "
    "wait, say you are ready when they are. If they said cancel, ask whether to empty the cart. "
    "Otherwise ask what they would like to change.",
    "Unclear": "Nothing is ordered yet, because the user's reply was not clear. Call no tools. "
    "Ask one short question that settles what they meant, such as whether to place this order or "
    "change it. If the reply may have meant a number, name it: 'Place this order, or make it "
    "two?'",
}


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
    """Return the arguments to use for a call by the model, and a refusal if it may not run."""
    name, args = call["name"], call["args"]
    if name == "place_order":
        return args, (
            "NOT_CONFIRMED: Only code places orders, after the user's yes to a summary. "
            "Preview the current cart, ask for a yes and stop."
        )
    if name == "preview_order":
        # Only the user can agree to a high total, so the model's own claim is dropped.
        args = {key: value for key, value in args.items() if key != "acknowledged_total"}
        summary = waiting_summary(messages)
        if summary and summary.final:
            args["acknowledged_total"] = summary.total
    if name in CHANGES_CART and _latest_intent(messages) in ("No", "Unclear"):
        return args, "NOT_ASKED: The user did not ask for a change. Ask them what they want."
    if name == "add_to_cart" and (over := unasked_price(args.get("dish_id", ""), messages)):
        price, limit = over
        return args, (
            f"NOT_AGREED: ₹{price} is above the ₹{limit} limit and the user has not agreed to it. "
            "Nothing was added. Offer this dish with its price as a question, and stop."
        )
    return args, None


def _latest_intent(messages: list[AnyMessage]) -> str | None:
    return next((intent_of(m) for m in reversed(messages) if isinstance(m, HumanMessage)), None)


def read_button(button: dict[str, str], summary: Summary | None) -> dict[str, Any]:
    """A tap needs no reading, but it counts only for the summary that is on the screen now."""
    if button["answer"] == "no":
        return {"intent": "No", "by": "button"}
    if summary and button["confirmation_id"] == summary.data["confirmation_id"]:
        return {"intent": "Confirm", "by": "button"}
    return {"intent": "Unclear", "by": "old button"}


def needs_new_summary(messages: list[AnyMessage]) -> bool:
    """After two unclear replies, or a tap on an old summary, code shows the summary again."""
    reading = messages[-1].additional_kwargs.get("reading", {})
    return reading.get("by") == "old button" or (
        reading.get("intent") == "Unclear" and unclear_before(messages) > 0
    )


def answer_note(messages: list[AnyMessage]) -> str | None:
    """Tell the model what the user's reply to a summary meant, and what code did about it."""
    start = max(i for i, message in enumerate(messages) if isinstance(message, HumanMessage))
    said, since = messages[start], messages[start + 1 :]
    intent = intent_of(said)
    done = {m.name for m in since if isinstance(m, ToolMessage) and m.status == "success"}
    if intent == "Unclear" and "preview_order" in done:
        how = (
            "ask the user to say 'yes, place the order', or to say what to change"
            if "call" in said.additional_kwargs
            else "ask the user to tap the yes button on the card, or to say what to change"
        )
        return f"Nothing is ordered yet. The card is shown again. In one sentence, {how}."
    previews = [m for m in since if isinstance(m, ToolMessage) and m.name == "preview_order"]
    if previews and previews[-1].status == "success" and only_warns(json.loads(previews[-1].text)):
        return HIGH_TOTAL_NOTE
    if intent == "Confirm":
        if "place_order" in done:
            return "The order is placed. Tell the user so. Do not ask for a yes again."
        if "preview_order" in done:
            return (
                "The user agreed to the high total, but nothing is ordered yet. Now give the full "
                "summary and ask for a yes to place the order."
            )
        return (
            "Nothing was ordered: the last tool result says why. Tell the user. If the cart can "
            "still be ordered, call preview_order again and ask for a yes."
        )
    return NOTES.get(intent)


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


async def run_tool(
    call: ToolCall, context: TurnContext, refusal: str | None = None
) -> tuple[ToolMessage, dict[str, Any]]:
    """Run one tool, show it in the trace, and return its result for the model and as data."""
    emit = get_stream_writer()
    name, args = call["name"], call["args"]
    emit(("tool_start", {"id": call["id"], "name": name, "args": args}))
    if refusal:
        ok, text, data = False, refusal, {}
    else:
        try:
            result = await context.mcp.call_tool(name, args)
            ok, data = not result.isError, result.structuredContent or {}
            text = "\n".join(part.text for part in result.content if part.type == "text")
        except Exception:
            log.exception("Tool call failed")
            ok, data = False, {}
            text = "TOOL_FAILED: The tool did not answer. Check view_cart before retrying."
    summary = summarize(name, ok, text, data)
    if refusal:
        summary = REFUSALS[refusal.partition(":")[0]]
    emit(("tool_end", {"id": call["id"], "name": name, "ok": ok, "summary": summary}))
    status = "success" if ok else "error"
    message = ToolMessage(text, tool_call_id=call["id"], name=name, status=status)
    return message, data if ok else {}


def show(name: str, data: dict[str, Any]) -> None:
    emit = get_stream_writer()
    for event in result_events(name, data) if data else []:
        emit(event)


def build_graph(model: BaseChatModel, checkpointer, read_intent: IntentReader):
    async def read(state: MessagesState) -> dict:
        """If the user answers an order summary, find out what they mean."""
        messages = state["messages"]
        said, summary = messages[-1], waiting_summary(messages)
        if button := said.additional_kwargs.get("button"):
            reading = read_button(button, summary)
        elif summary:
            asked = next((m.text for m in reversed(messages) if isinstance(m, AIMessage)), "")
            try:
                reading = asdict(await read_intent(summary, asked, said.text)) | {"by": "ai"}
            except Exception:  # no answer is never a yes
                log.exception("The intent check failed")
                reading = asdict(Reading("Unclear")) | {"by": "failed check"}
            if reading["intent"] == "Confirm" and (real := not_a_plain_yes(said.text, summary)):
                reading |= {"intent": real, "by": "rule"}
        else:
            return {}
        if summary:
            reading |= {
                "total": summary.total,
                "confirmation_id": summary.data["confirmation_id"],
            }
        kwargs = said.additional_kwargs | {"reading": reading}
        return {"messages": [said.model_copy(update={"additional_kwargs": kwargs})]}

    async def settle(state: MessagesState, runtime: Runtime[TurnContext]) -> dict:
        """Do what the user's answer allows, in code: place the order or show the summary again."""
        messages, results = state["messages"], []
        summary = waiting_summary(messages)

        async def run(name: str, **args) -> dict[str, Any]:
            call = ToolCall(name=name, args=args, id=f"call_{uuid.uuid4().hex}")
            message, data = await run_tool(call, runtime.context)
            results.extend([AIMessage("", tool_calls=[call]), message])
            return data

        async def preview(agreed: bool) -> dict[str, Any]:
            args = {"max_total": summary.max_total} if summary and summary.max_total else {}
            if agreed:
                args["acknowledged_total"] = summary.total
            return await run("preview_order", **args)

        if intent_of(messages[-1]) != "Confirm":
            show("preview_order", await preview(agreed=bool(summary and summary.final)))
            return {"messages": results}

        data = summary.data
        if data["needs_second_confirmation"]:
            data = await preview(agreed=True)
            # A yes to the warning about a very high total only opens the summary. Below that, the
            # user has already seen the summary with its budget warning, so this yes orders.
            if not data or only_warns(summary.data) or data["needs_second_confirmation"]:
                show("preview_order", data)
                return {"messages": results}
        placed = await run("place_order", confirmation_id=data["confirmation_id"])
        show("place_order", placed)
        return {"messages": results}

    async def think(state: MessagesState, runtime: Runtime[TurnContext]) -> dict:
        context = runtime.context
        messages = [
            SystemMessage(context.prompt),
            *shorten(state["messages"]),
            SystemMessage(context.reminder),
        ]
        if note := answer_note(state["messages"]):
            messages.append(SystemMessage(note))
        with_tools = model.bind_tools(context.tools)
        for left in reversed(range(TRIES)):
            if reply := await stream_reply(with_tools, messages, check=left > 0):
                break
            log.warning("The model wrote its thoughts as a reply, so it is asked again")
        return {"messages": [reply]}

    async def act(state: MessagesState, runtime: Runtime[TurnContext]) -> dict:
        """Run tool calls one at a time, since a cart change must finish before a preview."""
        results = []
        for call in state["messages"][-1].tool_calls:
            args, refusal = check_consent(call, state["messages"])
            message, data = await run_tool({**call, "args": args}, runtime.context, refusal)
            show(call["name"], data)
            results.append(message)
        return {"messages": results}

    def after_reading(state: MessagesState) -> str:
        messages = state["messages"]
        confirmed = intent_of(messages[-1]) == "Confirm"
        return "settle" if confirmed or needs_new_summary(messages) else "think"

    def next_step(state: MessagesState) -> str:
        return "act" if state["messages"][-1].tool_calls else END

    graph = StateGraph(MessagesState, context_schema=TurnContext)
    graph.add_node("read", read)
    graph.add_node("settle", settle)
    graph.add_node("think", think)
    graph.add_node("act", act)
    graph.add_edge(START, "read")
    graph.add_conditional_edges("read", after_reading, ["settle", "think"])
    graph.add_edge("settle", "think")
    graph.add_conditional_edges("think", next_step, ["act", END])
    graph.add_edge("act", "think")
    return graph.compile(checkpointer=checkpointer)
