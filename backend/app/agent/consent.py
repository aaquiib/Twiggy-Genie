"""Rules in code about what the user has agreed to. The model cannot talk its way past them."""

import json
import re
import unicodedata
from dataclasses import dataclass

from langchain_core.messages import AIMessage, AnyMessage, HumanMessage, ToolMessage

from app.config import get_settings

NORMAL_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")  # as on the order cards
# These tools leave an order summary open. After any other, the talk has moved on.
KEEP_SUMMARY = {"view_cart", "track_order"}

# Words that never belong to a plain yes. They can only stop an order, never place one.
CHANGE_WORDS = set(
    "but without except instead no not dont don't nahi nahin mat lekin magar bina "
    "लेकिन मगर बिना नहीं मत".split()
)
# In Hinglish "do" is "two", unless it ends a verb: "kar do" is "please do it".
TWO = {"do", "दो"}
VERBS = set(
    "kar karo kardo order bhej bhejo mangwa mangao laga lagao de dedo la chahiye "
    "कर करो ऑर्डर भेज भेजो मंगवा मंगाओ लगा दे चाहिए".split()
)


@dataclass
class Summary:
    """An order summary that waits for the user's answer."""

    data: dict  # the result of preview_order
    max_total: int | None  # the user's limit for this order
    final: bool  # the user already agreed once to this high total

    @property
    def total(self) -> int:
        return self.data["cart"]["total"]


def only_warns(preview: dict) -> bool:
    """Above the fixed limit, the user first agrees to the amount, and only then sees a summary."""
    high = preview["cart"]["total"] > get_settings().reconfirm_above
    return high and preview["needs_second_confirmation"]


def _last_human(messages: list[AnyMessage]) -> int:
    return next(
        (i for i in range(len(messages) - 1, -1, -1) if isinstance(messages[i], HumanMessage)), 0
    )


def intent_of(message: AnyMessage) -> str | None:
    """What a user message meant, if it answered a summary."""
    return message.additional_kwargs.get("reading", {}).get("intent")


def waiting_summary(messages: list[AnyMessage]) -> Summary | None:
    """The summary that the user's latest message answers, if any.

    It stays open while the user asks about it or is unclear. A change, a no or an order ends it.
    """
    calls = {
        call["id"]: call["args"]
        for message in messages
        if isinstance(message, AIMessage)
        for call in message.tool_calls
    }
    for message in reversed(messages[: _last_human(messages)]):
        if isinstance(message, HumanMessage) and intent_of(message) not in ("Question", "Unclear"):
            return None
        if not isinstance(message, ToolMessage) or message.status != "success":
            continue
        if message.name == "preview_order":
            data, args = json.loads(message.text), calls.get(message.tool_call_id, {})
            agreed = args.get("acknowledged_total") is not None
            final = agreed and not data["needs_second_confirmation"]
            return Summary(data, args.get("max_total"), final)
        if message.name not in KEEP_SUMMARY:
            return None
    return None


def unclear_before(messages: list[AnyMessage]) -> int:
    """How many replies in a row, before the latest one, were unclear."""
    count = 0
    for message in reversed(messages[: _last_human(messages)]):
        if isinstance(message, HumanMessage):
            if intent_of(message) != "Unclear":
                break
            count += 1
    return count


def not_a_plain_yes(reply: str, summary: Summary) -> str | None:
    """What a reply must be instead of a Confirm, whatever the model read in it."""
    text = unicodedata.normalize("NFC", reply.lower()).translate(NORMAL_DIGITS).replace("’", "'")
    if "?" in text:
        return "Question"
    amounts = [_number(n) for n in re.findall(r"(?:₹|\brs\.?|\bpay)\s*(\d[\d,]*)", text)]
    if any(amount != summary.total for amount in amounts):
        return "Modify"
    known = {summary.total}
    for item in summary.data["cart"]["items"]:
        known |= {item["quantity"], item["price"], item["line_total"]}
    if any(_number(n) not in known for n in re.findall(r"\d[\d,]*", text)):
        return "Modify"
    words = re.split(r"[\s,.!;:\"।-]+", text)
    for before, word, after in zip(["", *words], words, [*words[1:], ""], strict=False):
        if word in TWO and after in VERBS and before not in VERBS:  # "do kar do": make it two
            return "Modify"
    return "Modify" if CHANGE_WORDS & set(words) else None


def _number(text: str) -> int:
    return int(text.replace(",", ""))


def _searches(messages: list[AnyMessage]) -> list[dict]:
    return [
        json.loads(message.text)
        for message in messages
        if isinstance(message, ToolMessage)
        and message.name == "search_restaurants"
        and message.status == "success"
    ]


def _prices(searches: list[dict]) -> dict[str, int]:
    places = [place for search in searches for place in search["restaurants"]]
    return {dish["dish_id"]: dish["price"] for place in places for dish in place["dishes"]}


def unasked_price(dish_id: str, messages: list[AnyMessage]) -> tuple[int, int] | None:
    """The price and the limit, if this dish is over a limit and the user has not heard of it yet.

    When nothing fits the user's limit, the model looks for something dearer. That is an offer,
    so it may enter the cart only after the user has answered.
    """
    last_human = _last_human(messages)
    now = _searches(messages[last_human:])
    limits = [
        search["applied_filters"]["max_price"]
        for search in now
        if not search["total_dishes"] and "max_price" in search["applied_filters"]
    ]
    dish_id = dish_id.strip().upper()
    price = _prices(now).get(dish_id)
    if not limits or price is None or price <= min(limits):
        return None
    if dish_id in _prices(_searches(messages[:last_human])):
        return None  # found in an earlier turn, so the user is now answering that offer
    return price, min(limits)
