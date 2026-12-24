"""Decide in code, not by the model, whether the user really said yes to a preview."""

import json
import re

from langchain_core.messages import AnyMessage, HumanMessage, ToolMessage

YES = set(
    "yes yeah yep yup y ok okay sure confirm confirmed agree proceed ahead place order done "
    "haan haanji han haa ha ji bilkul theek thik sahi kardo हाँ हां जी ठीक".split()
)
FILLER = set(
    "the it this that my please pls go do to i pay and now for me total of good looks sounds "
    "great perfect thanks hai kar karo dijiye de lo है कर दो करो".split()
)


def is_yes(text: str, total: int) -> bool:
    """True only for a plain yes. 'Yes, but make it two' is a change, not a yes."""
    amounts = [
        int(n.replace(",", "")) for n in re.findall(r"(?:₹|rs\.?|pay)\s*([\d,]*\d)", text, re.I)
    ]
    if any(amount != total for amount in amounts):
        return False
    if re.search(r"\bdo\s+kar|दो\s+कर", text, re.I):  # "haan, do kar do": yes, make it two
        return False
    text = re.sub(r"(?:₹|\brs\.?)\s*[\d,]*\d|(?<=pay )[\d,]*\d", " ", text.lower())
    words = [word for word in re.split(r"[\s,.!?;:'\"।-]+", text) if word]
    return any(word in YES for word in words) and all(word in YES | FILLER for word in words)


def agreed_preview(messages: list[AnyMessage]) -> dict | None:
    """The preview that the user's latest message says yes to, if any."""
    last_human = next(
        (i for i in range(len(messages) - 1, -1, -1) if isinstance(messages[i], HumanMessage)), 0
    )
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
