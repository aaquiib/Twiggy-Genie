"""Keep how each reply to an order summary was read, so any order can be explained later."""

import hashlib
import json
import logging
import uuid

from langchain_core.messages import ToolMessage

from app.db import SessionLocal
from app.models import SummaryReply, User

log = logging.getLogger(__name__)


async def save_reply(
    user: User, conversation_id: uuid.UUID, text: str, reading: dict
) -> int | None:
    """A record that cannot be saved must not stop the chat."""
    confirmation_id = reading.get("confirmation_id")
    row = SummaryReply(
        user_id=user.id,
        conversation_id=conversation_id,
        confirmation_hash=confirmation_id
        and hashlib.sha256(confirmation_id.encode()).hexdigest(),  # as in confirmations
        total=reading.get("total"),
        reply=text,
        intent=reading["intent"],
        decided_by=reading["by"],
        model=reading.get("model"),
    )
    try:
        async with SessionLocal.begin() as session:
            session.add(row)
            await session.flush()
            return row.id
    except Exception:
        log.exception("Could not save how a reply was read")
        return None


async def save_order(reply_id: int | None, result: ToolMessage) -> None:
    if reply_id is None or result.name != "place_order" or result.status != "success":
        return
    try:
        async with SessionLocal.begin() as session:
            row = await session.get(SummaryReply, reply_id)
            row.order_id = uuid.UUID(json.loads(result.text)["order_id"])
    except Exception:
        log.exception("Could not link an order to its reply")
