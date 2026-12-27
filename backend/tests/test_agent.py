"""Check Genie's code-level safety with a scripted model that tries to misbehave."""

import json
import uuid

import anyio
import pytest
from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AIMessage, AIMessageChunk, HumanMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatGenerationChunk, ChatResult

from app.agent.consent import is_yes
from app.agent.graph import build_graph, shorten
from app.agent.prompt import build_prompt, language_reminder
from app.agent.runner import Agent, open_agent, open_memory
from app.config import Settings, get_settings
from app.db import SessionLocal
from app.errors import ServiceError
from app.services.accounts import user_from_token
from tests.server import run_server

DOSA = {"dish_id": "D0001"}


@pytest.mark.parametrize(
    "text",
    ["yes", "Yes, place the order", "ok go ahead", "haan ji, kar do", "Theek hai!", "हाँ, कर दो"]
    + ["Yes, I agree to pay ₹2,401", "confirm", "sounds good, order it"]
    + [
        "हाँ, ऑर्डर कर दो।",
        "हाँ, ओडर कर दो।",
        "हाँ, ओरडर कर दो",
        "हां.",
        "जी हाँ, प्लेस कर दीजिए।",
        "ठीक है",
    ],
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
        "हाँ, दो।",
        "ऑर्डर मत करो",
        "नहीं रहने दो।",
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

        async def send(text, *steps, call=None):
            model.steps[:] = steps
            events = agent.chat(user, token, text, conversation_id, call)
            return [event async for event in events]

        async def send_and_stop(text, *steps):
            """Drop the request at the first tool call, as the web server does on Stop."""
            model.steps[:] = steps
            async with anyio.create_task_group() as request:

                async def read():
                    async for event, _ in agent.chat(user, token, text, conversation_id):
                        if event == "tool_start":
                            request.cancel_scope.cancel()

                request.start_soon(read)

        send.and_stop = send_and_stop
        send.history = lambda: agent.history(user, conversation_id)
        yield send


def results(events, name="tool_end"):
    return [data for event, data in events if event == name]


async def test_the_models_thoughts_never_reach_the_user(talk):
    thoughts = "The user said okay after the order, so no tool call is needed. Reply briefly."
    events = await talk("theek hai", thoughts, thoughts, "Theek hai!", call="hinglish")
    said = "".join(data["delta"] for data in results(events, "text"))
    assert said.strip() == "Theek hai!"
    assert [message["text"].strip() for message in await talk.history()] == [
        "theek hai",
        "Theek hai!",
    ]


async def test_prices_use_the_same_digits_as_the_order_card(talk):
    events = await talk("एक दोसा", "कुल ₹२७२ है।", call="hindi")
    assert "".join(data["delta"] for data in results(events, "text")).strip() == "कुल ₹272 है।"
    assert (await talk.history())[-1]["text"].strip() == "कुल ₹272 है।"


async def test_long_replies_arrive_whole_and_in_order(talk):
    reply = " ".join(f"word{number}" for number in range(60))
    events = await talk("hello", reply)
    assert "".join(data["delta"] for data in results(events, "text")).strip() == reply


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


async def test_a_call_is_part_of_the_chat_and_follows_its_rules(talk):
    await talk("hello", "Hi!")
    order = ("add_to_cart", DOSA), ("preview_order", {}), ("place_order", {"confirmation_id": "x"})
    events = await talk("ek dosa order karo", *order, "Kar doon?", call="hinglish")
    assert not results(events, "order")
    events = await talk("हाँ, ऑर्डर कर दो।", order[-1], "Ho gaya!", call="hinglish")
    assert results(events, "order")
    said = [(m["text"], m["on_call"]) for m in await talk.history() if m["role"] == "user"]
    assert said == [("hello", False), ("ek dosa order karo", True), ("हाँ, ऑर्डर कर दो।", True)]


async def test_a_call_sets_the_language_and_a_spoken_style(make_user):
    token = (await make_user()).headers["Authorization"].removeprefix("Bearer ")
    async with SessionLocal() as session:
        user = await user_from_token(session, token)
        typed, spoken = (
            await build_prompt(session, user),
            await build_prompt(session, user, "hindi"),
        )
    assert "Reply in the language and script" in typed and "voice call" not in typed
    assert "Devanagari" in spoken and "Reply in the language and script" not in spoken


@pytest.mark.parametrize(
    "text, expected",
    [
        ("dosa hai kya?", "only in English letters"),
        ("Yes, place the order", "only in English letters"),
        ("ठीक है, डोसा जोड़ दो", "in Devanagari letters"),
        ("Paneer वाला दो", "in Devanagari letters"),
        ("2", "of the user's newest message"),
    ],
)
def test_typed_chats_are_answered_in_the_letters_of_the_message(text, expected):
    assert expected in language_reminder(None, text)
    assert language_reminder("english", text) == "Genie speaks only simple Indian English."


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


async def test_a_dish_over_the_limit_is_added_only_after_the_user_agrees(talk):
    nothing = ("search_restaurants", {"query": "dosa", "max_price": 100})
    dearer = ("search_restaurants", {"query": "dosa", "max_price": 400, "limit": 20})
    add = ("add_to_cart", DOSA)
    events = await talk("a dosa under 100", nothing, dearer, add, "₹343, is that okay?")
    assert [end["ok"] for end in results(events)] == [True, True, False]
    assert "above your limit" in results(events)[-1]["summary"] and not results(events, "cart")

    events = await talk("yes", nothing, dearer, add, "Added.")  # the user has heard the price
    assert results(events, "cart")[0]["total"] == 343


async def test_a_dish_within_the_limit_is_added_at_once(talk):
    search = ("search_restaurants", {"query": "dosa", "max_price": 400, "limit": 20})
    events = await talk("a dosa under 400", search, ("add_to_cart", DOSA), "Added.")
    assert results(events, "cart")[0]["total"] == 343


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


def test_an_unanswered_tool_call_is_left_out():
    """Pressing Stop during a tool call must not break the rest of the conversation."""
    call = {"id": "1", "name": "view_cart", "args": {}}
    stopped = [HumanMessage("dosa"), AIMessage("", tool_calls=[call]), HumanMessage("hello")]
    assert [message.type for message in shorten(stopped)] == ["human", "human"]
    answered = [*stopped[:2], ToolMessage("ok", tool_call_id="1"), stopped[2]]
    assert len(shorten(answered)) == 4


async def test_chat_goes_on_after_stop(talk):
    await talk.and_stop("order a dosa", ("add_to_cart", DOSA), "Added.")
    events = await talk("what is in my cart?", ("view_cart", {}), "Here it is.")
    assert not results(events, "error") and results(events)[0]["ok"]


async def test_daily_limits(talk, monkeypatch):
    monkeypatch.setattr(get_settings(), "chat_messages_per_user", 1)
    await talk("hi", "Hello!")
    with pytest.raises(ServiceError, match="today's chat limit"):
        await talk("hi again", "Hello!")


async def test_wrong_model_settings_only_turn_chat_off(monkeypatch):
    monkeypatch.setattr(get_settings(), "llm_model", "nonsense:model")
    async with open_agent() as agent:
        assert agent is None


@pytest.mark.parametrize("text", ["https://a.app/, http://b", '["https://a.app", "http://b"]'])
def test_origins_can_be_plain_or_json(monkeypatch, text):
    monkeypatch.setenv("CORS_ORIGINS", text)
    assert Settings().cors_origins == ["https://a.app", "http://b"]
