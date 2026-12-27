"""Decide in code, not by the model, whether the user really said yes to a preview."""

import json
import re
import unicodedata

from langchain_core.messages import AnyMessage, HumanMessage, ToolMessage


def _words(text: str) -> list[str]:
    """Lower-case words. NFC gives each Hindi letter one form, however it was typed or heard."""
    text = unicodedata.normalize("NFC", text.lower())
    return [word for word in re.split(r"[\s,.!?;:'\"।-]+", text) if word]


YES = set(
    _words(
        "yes yeah yep yup y ok okay sure confirm confirmed agree proceed ahead place order done "
        "haan haanji han haa ha ji bilkul theek thik sahi kardo हाँ हां हा जी ठीक सही बिल्कुल बिलकुल "
        "यस ओके ऑर्डर आर्डर ओडर ओरडर कन्फर्म कंफर्म"
    )
)
FILLER = set(
    _words(
        "the it this that my please pls go do to i pay and now for me total of good looks sounds "
        "great perfect thanks hai kar karo dijiye de lo है कर दो करो दीजिए दीजिये प्लीज प्लीज़ प्लेस"
    )
)


def is_yes(text: str, total: int) -> bool:
    """True only for a plain yes. 'Yes, but make it two' is a change, not a yes."""
    amounts = [
        int(n.replace(",", "")) for n in re.findall(r"(?:₹|rs\.?|pay)\s*([\d,]*\d)", text, re.I)
    ]
    if any(amount != total for amount in amounts):
        return False
    # "haan, do kar do" is "yes, make it two". In Hindi, दो is part of "do it" only after कर.
    if re.search(r"\bdo\s+kar|दो\s+कर|(?<!कर )दो", text, re.I):
        return False
    text = re.sub(r"(?:₹|\brs\.?)\s*[\d,]*\d|(?<=pay )[\d,]*\d", " ", text.lower())
    words = _words(text)
    return any(word in YES for word in words) and all(word in YES | FILLER for word in words)


def _last_human(messages: list[AnyMessage]) -> int:
    return next(
        (i for i in range(len(messages) - 1, -1, -1) if isinstance(messages[i], HumanMessage)), 0
    )


def agreed_preview(messages: list[AnyMessage]) -> dict | None:
    """The preview that the user's latest message says yes to, if any."""
    last_human = _last_human(messages)
    # A yes counts only for a preview shown in the turn just before it.
    for message in reversed(messages[:last_human]):
        if isinstance(message, HumanMessage):
            return None
        if (
            isinstance(message, ToolMessage)
            and message.name == "preview_order"
            and message.status == "success"
        ):
            preview = json.loads(message.text)
            said = messages[last_human].text
            return preview if is_yes(said, preview["cart"]["total"]) else None
    return None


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
