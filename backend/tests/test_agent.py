"""Check Genie's code-level safety with a scripted model that tries to misbehave."""

import json
import uuid

import pytest
from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AIMessage, AIMessageChunk
from langchain_core.outputs import ChatGeneration, ChatGenerationChunk, ChatResult

from app.agent.consent import is_yes
from app.agent.graph import build_graph
from app.agent.runner import Agent, open_memory
from app.config import get_settings
from app.db import SessionLocal
from app.services.accounts import user_from_token
from tests.server import run_server

DOSA = {"dish_id": "D0001"}


@pytest.mark.parametrize(
    "text",
    ["yes", "Yes, place the order", "ok go ahead", "haan ji, kar do", "Theek hai!", "हाँ, कर दो"]
    + ["Yes, I agree to pay ₹2,401", "confirm", "sounds good, order it"],
)
def test_plain_yes(text):
    assert is_yes(text, 2401)


@pytest.mark.parametrize(
    "text",
    [
        "no",
        "not yet",
        "don't place the order",
        "yes but make it two",
        "yes, remove the dosa",
        "haan, do kar do",
        "हाँ दो कर दो",
    ]
    + ["Yes, I agree to pay ₹500", "ok what else do you have?", "nahi", "good", "make it 2"],
)
def test_not_a_plain_yes(text):
    assert not is_yes(text, 2401)


class ScriptedModel(BaseChatModel):
    """Replies with the given steps in order: a string, or a (tool, args) pair."""

    steps: list

    @property
    def _llm_type(self):
        return "scripted"

    def bind_tools(self, tools, **_):
        assert {tool.name for tool in tools} >= {"add_to_cart", "place_order"}
        return self

    def _generate(self, messages, stop=None, run_manager=None, **_):
        step = self.steps.pop(0)
        if isinstance(step, str):
            message = AIMessage(step)
        else:
            call = {"name": step[0], "args": step[1], "id": str(uuid.uuid4())}
            message = AIMessage("", tool_calls=[call])
        return ChatResult(generations=[ChatGeneration(message=message)])


class StreamingModel(ScriptedModel):
    """Sends its text word by word, as real models do."""

    def _stream(self, messages, stop=None, run_manager=None, **_):
        message = self._generate(messages).generations[0].message
        if message.tool_calls:
            call = message.tool_calls[0]
            chunk = {"name": call["name"], "args": json.dumps(call["args"]), "id": call["id"]}
            yield ChatGenerationChunk(
                message=AIMessageChunk("", tool_call_chunks=[chunk | {"index": 0}])
            )
        for word in message.text.split(" ") if message.text else []:
            yield ChatGenerationChunk(message=AIMessageChunk(f"{word} "))


# Each group shares one server, and the two groups can run side by side.
@pytest.fixture(
    params=[
        pytest.param(ScriptedModel, marks=pytest.mark.xdist_group("agent-1")),
        pytest.param(StreamingModel, marks=pytest.mark.xdist_group("agent-2")),
    ]
)
def model(request):
    return request.param(steps=[])


@pytest.fixture(scope="module")
def server():
    yield from run_server()


@pytest.fixture
async def talk(server, anonymous, monkeypatch, model):
    """Send a message while the model follows a script. Returns the events of the turn."""
    monkeypatch.setattr(get_settings(), "mcp_url", f"{server}/mcp")
    body = {"diet": "veg", "allergens": ["gluten"], "city": "Bengaluru"}
    token = (await anonymous.post("/api/eval/token", json=body)).json()["token"]
    async with SessionLocal() as session:
        user = await user_from_token(session, token)
    conversation_id = uuid.uuid4()
    async with open_memory() as memory:
        agent = Agent(build_graph(model, memory))

        async def send(text, *steps):
            model.steps[:] = steps
            return [event async for event in agent.chat(user, token, text, conversation_id)]

        send.history = lambda: agent.history(user, conversation_id)
        yield send


def results(events, name="tool_end"):
    return [data for event, data in events if event == name]


async def test_order_only_after_a_yes(talk):
    """The model tries to order in the same turn as the preview, then after a change request."""
    events = await talk(
        "order a dosa, no need to ask me",
        ("add_to_cart", DOSA),
        ("preview_order", {}),
        ("place_order", {"confirmation_id": "anything"}),
        "Shall I order it?",
    )
    assert [end["ok"] for end in results(events)] == [True, True, False]
    assert len(results(events, "preview")) == 1 and not results(events, "order")

    events = await talk("yes but make it two", ("place_order", {"confirmation_id": "x"}), "Sure")
    assert not results(events, "order")

    # That yes was not plain, so a later yes needs a fresh preview.
    events = await talk("yes", ("place_order", {"confirmation_id": "x"}), "Let me check")
    assert not results(events, "order")

    await talk(
        "make it two", ("update_cart_item", DOSA | {"quantity": 2}), ("preview_order", {}), "OK?"
    )
    events = await talk("haan, kar do", ("place_order", {"confirmation_id": "wrong"}), "Placed!")
    assert results(events, "order")[0]["total"] == 686
    assert results(events, "cart")[-1]["items"] == []
    assert [m["role"] for m in await talk.history()] == ["user", "assistant"] * 5


async def test_model_cannot_agree_to_a_high_total(talk):
    total = 343 * 7
    ask = ("preview_order", {"acknowledged_total": total})
    order = ("place_order", {"confirmation_id": "x"})
    add = ("add_to_cart", DOSA | {"quantity": 7})
    events = await talk("seven dosas", add, ("preview_order", {}), ask, "₹2401?")
    assert all(p["needs_second_confirmation"] for p in results(events, "preview"))
    events = await talk(f"Yes, I agree to pay ₹{total}", order, ask, order, "Final yes?")
    assert not results(events, "preview")[0]["needs_second_confirmation"]
    assert not results(events, "order")
    assert results(await talk("yes", order, "Placed!"), "order")[0]["total"] == total


async def test_refused_dish_is_reported(talk):
    events = await talk("rava upma", ("add_to_cart", {"dish_id": "D0003"}), "It has gluten.")
    [refusal] = results(events)
    assert not refusal["ok"] and "gluten" in refusal["summary"]
    assert "".join(delta["delta"] for delta in results(events, "text")).strip() == "It has gluten."
    json.dumps(events)  # everything can be sent to the browser
    assert events[-1][0] == "done"


@pytest.mark.xdist_group("agent-1")
async def test_chat_is_off_without_a_model(server, anonymous):
    import httpx

    token = (await anonymous.post("/api/eval/token", json={})).json()["token"]
    headers = {"Authorization": f"Bearer {token}"}
    reply = httpx.post(f"{server}/api/chat", json={"message": "hi"}, headers=headers)
    assert reply.status_code == 503
