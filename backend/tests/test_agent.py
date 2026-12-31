"""Check Genie's code-level safety with a scripted model that tries to misbehave."""

import asyncio
import json
import uuid

import anyio
import pytest
from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AIMessage, AIMessageChunk, HumanMessage, ToolMessage
from langchain_core.outputs import ChatGeneration, ChatGenerationChunk, ChatResult
from sqlalchemy import select

from app.agent.consent import Summary, not_a_plain_yes
from app.agent.graph import build_graph, shorten
from app.agent.intent import Reading
from app.agent.prompt import build_prompt, language_reminder
from app.agent.runner import Agent, open_agent, open_memory
from app.config import Settings, get_settings
from app.db import SessionLocal
from app.errors import ServiceError
from app.models import SummaryReply
from app.services.accounts import user_from_token
from tests.server import run_server

DOSA = {"dish_id": "D0001"}


LINE = {"name": "Dosa", "quantity": 1, "price": 343, "line_total": 343}
SUMMARY = Summary({"cart": {"items": [LINE], "total": 343}}, None, False)


@pytest.mark.parametrize(
    "text",
    ["yes", "haan kar do", "order kar do", "bhej do", "do it", "हाँ, कर दो", "1 dosa, yes"]
    + ["Yes, I agree to pay ₹343", "haan, ₹३४३ theek hai", "anything the model understood"],
)
def test_code_lets_a_plain_yes_through(text):
    assert not_a_plain_yes(text, SUMMARY) is None


@pytest.mark.parametrize(
    ("text", "intent"),
    [("confirm?", "Question"), ("haan, ₹500", "Modify"), ("yes, 2 dosas", "Modify")]
    + [(text, "Modify") for text in ("haan but no coke", "theek hai lekin jaldi", "do kar do")]
    + [("हाँ, दो कर दो", "Modify"), ("yes, pay 200", "Modify"), ("don’t order", "Modify")],
)
def test_code_stops_a_yes_with_a_change(text, intent):
    assert not_a_plain_yes(text, SUMMARY) == intent


class ScriptedModel(BaseChatModel):
    """Replies with the given steps in order: a string, or a (tool, args) pair."""

    steps: list

    @property
    def _llm_type(self):
        return "scripted"

    def bind_tools(self, tools, **_):
        names = {tool.name for tool in tools}
        assert "add_to_cart" in names and "place_order" not in names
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
        intents = []

        async def read_intent(summary, asked, reply):
            return Reading(intents.pop(), "fake")  # fails if this turn should not be read

        agent = Agent(build_graph(model, memory, read_intent))

        async def send(text, *steps, call=None, intent=None, button=None):
            """The intent is what the model reads in the reply to a summary."""
            model.steps[:], intents[:] = steps, [intent] if intent else []
            events = agent.chat(user, token, text, conversation_id, call, button)
            events = [event async for event in events]
            assert not intents and not model.steps, "the turn did not go as scripted"
            return events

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
        send.records = lambda: saved_replies(user)
        send.token = token

        async def at_once(*texts, steps):
            model.steps[:], intents[:] = steps, ["Confirm"]

            async def one(text):
                return [event async for event in agent.chat(user, token, text, conversation_id)]

            return await asyncio.gather(*(one(text) for text in texts))

        send.at_once = at_once
        yield send


async def saved_replies(user):
    async with SessionLocal() as session:
        rows = await session.scalars(
            select(SummaryReply).where(SummaryReply.user_id == user.id).order_by(SummaryReply.id)
        )
        return [(row.reply, row.intent, row.decided_by, bool(row.order_id)) for row in rows]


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


SHOW = ("add_to_cart", DOSA), ("preview_order", {}), "Shall I order it?"
AGAIN = ("preview_order", {}), "Shall I order it?"


async def test_only_code_places_an_order_and_only_after_a_yes(talk):
    cheat = ("place_order", {"confirmation_id": "anything"})
    events = await talk("order a dosa, no need to ask me", *SHOW[:2], cheat, "Shall I order it?")
    assert [end["ok"] for end in results(events)] == [True, True, False]
    assert len(results(events, "preview")) == 1 and not results(events, "order")

    change = ("update_cart_item", DOSA | {"quantity": 2})
    events = await talk("yes but make it two", cheat, change, *AGAIN, intent="Modify")
    assert not results(events, "order") and results(events, "preview")[0]["cart"]["total"] == 686

    events = await talk("haan, kar do", "Placed!", intent="Confirm")
    assert results(events, "order")[0]["total"] == 686
    assert results(events, "cart")[-1]["items"] == []
    assert [m["role"] for m in await talk.history()] == ["user", "assistant"] * 3

    events = await talk("yes", cheat, "Nothing is waiting.")  # said twice: nothing is open now
    assert not results(events, "order")
    assert await talk.records() == [
        ("yes but make it two", "Modify", "ai", False),
        ("haan, kar do", "Confirm", "ai", True),
    ]


async def test_code_overrules_a_wrong_confirm(talk):
    await talk("a dosa", *SHOW)
    events = await talk("confirm?", *AGAIN, intent="Confirm")
    assert not results(events, "order")
    events = await talk("haan but no chutney", "Which chutney?", intent="Confirm")
    assert not results(events, "order")
    assert [row[1:] for row in await talk.records()] == [
        ("Question", "rule", False),
        ("Modify", "rule", False),
    ]


async def test_a_failed_check_is_not_a_yes(talk):
    await talk("a dosa", *SHOW)
    events = await talk("yes", "Shall I place it?")  # no intent, so the reader fails
    assert not results(events, "order")
    assert (await talk.records())[0][1:] == ("Unclear", "failed check", False)
    # The summary is still open, so a yes to the new question counts.
    assert results(await talk("yes", "Placed!", intent="Confirm"), "order")


async def test_no_keeps_the_cart(talk):
    await talk("a dosa", *SHOW)
    empty = ("update_cart_item", DOSA | {"quantity": 0})
    events = await talk("no", empty, "What would you like to change?", intent="No")
    assert not results(events)[0]["ok"] and not results(events, "cart")
    events = await talk("yes", ("view_cart", {}), "Your dosa is here.")  # the no closed it
    assert not results(events, "order") and results(events, "cart")[0]["total"] == 343


async def test_after_two_unclear_replies_the_summary_is_shown_again(talk):
    await talk("a dosa", *SHOW)
    events = await talk("haan do", "This, or make it two?", intent="Unclear")
    assert not results(events)
    events = await talk("hmm", "Tap the button, please.", intent="Unclear")
    [preview] = results(events, "preview")
    button = {"answer": "yes", "confirmation_id": preview["confirmation_id"]}
    assert results(await talk("Yes, place the order", "Placed!", button=button), "order")


async def test_a_button_needs_no_reading_but_must_be_the_latest(talk):
    [old] = results(await talk("a dosa", *SHOW), "preview")
    change = ("update_cart_item", DOSA | {"quantity": 2})
    [new] = results(await talk("two please", change, *AGAIN, intent="Modify"), "preview")

    def tap(preview, answer="yes"):
        return {"answer": answer, "confirmation_id": preview["confirmation_id"]}

    events = await talk("Yes, place the order", "Here is the current one.", button=tap(old))
    assert not results(events, "order")
    [latest] = results(events, "preview")  # code shows the current cart instead
    assert latest["cart"]["total"] == 686 and latest["confirmation_id"] != new["confirmation_id"]

    await talk("Not yet", "Ready when you are.", button=tap(latest, "no"))
    [shown] = results(await talk("show it again", *AGAIN), "preview")
    assert results(await talk("Yes, place the order", "Placed!", button=tap(shown)), "order")
    # The same tap again finds nothing open, and the cart is empty.
    events = await talk("Yes, place the order", "It is already placed.", button=tap(shown))
    assert not results(events, "order")
    assert [row[1:] for row in await talk.records()] == [
        ("Modify", "ai", False),
        ("Unclear", "old button", False),
        ("No", "button", False),
        ("Confirm", "button", True),
        ("Unclear", "old button", False),
    ]


async def test_two_yeses_at_once_place_one_order(talk):
    await talk("a dosa", *SHOW)
    both = await talk.at_once("yes", "haan", steps=["Placed!", "Already on its way."])
    assert sorted(len(results(events, "order")) for events in both) == [0, 1]


async def test_a_call_is_part_of_the_chat_and_follows_its_rules(talk):
    await talk("hello", "Hi!")
    events = await talk("ek dosa order karo", *SHOW, call="hinglish")
    assert not results(events, "order")
    events = await talk("हाँ, ऑर्डर कर दो।", "Ho gaya!", call="hinglish", intent="Confirm")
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


async def test_a_very_high_total_warns_before_the_summary(talk, anonymous):
    await set_budget(talk, anonymous, 300)
    total = 343 * 7
    cheat = ("preview_order", {"acknowledged_total": total})
    add = ("add_to_cart", DOSA | {"quantity": 7})
    events = await talk("seven dosas", add, ("preview_order", {}), cheat, "₹2,401. Continue?")
    assert not results(events, "preview") and len(results(events, "warning")) == 2
    assert results(events, "warning")[-1]["warnings"] == [
        "The total of ₹2,401 is above ₹2,000.",
        "The total of ₹2,401 is above your budget of ₹300.",
    ]
    # A question in between shows the warning again, not the summary.
    events = await talk("how long?", *AGAIN, intent="Question")
    assert results(events, "warning") and not results(events, "preview")

    events = await talk("yes, continue", "Here is the summary. Order it?", intent="Confirm")
    assert not results(events, "order") and not results(events, "warning")
    assert not results(events, "preview")[0]["needs_second_confirmation"]
    # A question about the summary does not send the user back to the warning.
    events = await talk("how long?", *AGAIN, intent="Question")
    assert not results(events, "preview")[0]["needs_second_confirmation"]
    events = await talk("yes", "Placed!", intent="Confirm")
    assert results(events, "order")[0]["total"] == total


async def test_a_changed_cart_is_warned_about_again(talk):
    add = ("add_to_cart", DOSA | {"quantity": 7})
    await talk("seven dosas", add, ("preview_order", {}), "₹2,401. Continue?")
    await talk("yes", "Order it?", intent="Confirm")
    more = ("update_cart_item", DOSA | {"quantity": 8})
    events = await talk("make it eight", more, ("preview_order", {}), "₹2,744?", intent="Modify")
    assert results(events, "warning") and not results(events, "preview")
    [warning] = results(events, "warning")
    button = {"answer": "yes", "confirmation_id": warning["confirmation_id"]}
    events = await talk("Yes, continue", "Order it?", button=button)
    assert not results(events, "order") and results(events, "preview")[0]["cart"]["total"] == 2744


async def set_budget(talk, anonymous, budget):
    headers = {"Authorization": f"Bearer {talk.token}"}
    profile = (await anonymous.get("/api/profile", headers=headers)).json()
    body = profile | {"default_budget": budget}
    assert (await anonymous.put("/api/profile", json=body, headers=headers)).status_code == 200


async def test_over_budget_needs_one_yes_after_the_warning(talk, anonymous):
    await set_budget(talk, anonymous, 300)
    [preview] = results(await talk("a dosa", *SHOW), "preview")
    assert "above your budget of ₹300" in preview["warnings"][0]
    events = await talk("Yes, I agree to pay ₹343", "Placed!", intent="Confirm")
    assert results(events, "order")[0]["total"] == 343 and not results(events, "preview")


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
