"""Preview, confirm, place, track and cancel orders."""

import hashlib
import json
import secrets
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import exists, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload, selectinload

from app.config import get_settings
from app.errors import ServiceError
from app.models import Cart, Confirmation, Order, OrderEvent, OrderItem, Profile, Restaurant, User
from app.schemas import CartOut, LineOut, OrderEventOut, OrderOut, PreviewOut
from app.services.cart import cart_out, check_dish, empty, load_cart
from app.services.guardrails import unverifiable

SECOND_ASK_WINDOW = timedelta(minutes=30)
CANCELLABLE = {"PLACED", "ACCEPTED"}


def _now() -> datetime:
    return datetime.now(UTC)


def _sha256(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()


def _cart_hash(cart: CartOut, profile: Profile) -> str:
    """Fingerprint of what the user agreed to: dishes, prices, quantities and address."""
    lines = [(line.dish_id, line.price, line.quantity) for line in cart.items]
    place = (profile.address, profile.city, profile.lat, profile.lng)
    return _sha256(json.dumps([sorted(lines), place]))


def _checked_cart(cart: Cart, profile: Profile) -> CartOut:
    """Check every dish again: the profile or restaurant may have changed since it was added."""
    if not cart.items:
        raise ServiceError("CART_EMPTY", "The cart is empty.", "Add a dish first.")
    for item in cart.items:
        check_dish(item.dish, profile)
    return cart_out(cart, profile)


def _high_total_reasons(total: int, profile: Profile) -> list[str]:
    limit, budget, reasons = get_settings().reconfirm_above, profile.default_budget, []
    if total > limit:
        reasons.append(f"The total of ₹{total:,} is above ₹{limit:,}.")
    if budget and total > budget:
        reasons.append(f"The total of ₹{total:,} is above your budget of ₹{budget:,}.")
    return reasons


async def preview(
    session: AsyncSession,
    user: User,
    max_total: int | None = None,
    acknowledged_total: int | None = None,
) -> PreviewOut:
    cart = _checked_cart(await load_cart(session, user.id, lock=True), user.profile)
    if max_total is not None and cart.total > max_total:
        raise ServiceError(
            "OVER_MAX_TOTAL",
            f"The cart costs ₹{cart.total:,}, above the limit of ₹{max_total:,}.",
            "Remove something or pick cheaper dishes. Only the user can raise the limit.",
        )

    now, cart_hash = _now(), _cart_hash(cart, user.profile)
    reasons = _high_total_reasons(cart.total, user.profile)
    acknowledged = False
    if reasons and acknowledged_total == cart.total:
        # A second yes only counts if this same cart was already previewed once.
        acknowledged = await session.scalar(
            select(
                exists().where(
                    Confirmation.user_id == user.id,
                    Confirmation.cart_hash == cart_hash,
                    Confirmation.used_at.is_(None),
                    Confirmation.created_at > now - SECOND_ASK_WINDOW,
                )
            )
        )

    warnings, next_step = [], "Show this to the user. Call place_order after they say yes."
    if reasons and not acknowledged:
        warnings.extend(reasons)
        next_step = (
            "Ask the user to agree to this exact amount. After they say yes, call preview_order "
            f"again with acknowledged_total={cart.total}. place_order will refuse until then."
        )
    unknown = unverifiable(user.profile.allergens)
    if unknown:
        words = ", ".join(unknown).replace("_", " ")
        warnings.append(f"Menus do not label {words}, so safety cannot be verified.")

    confirmation_id = "conf_" + secrets.token_urlsafe(24)
    expires_at = now + timedelta(minutes=get_settings().confirmation_ttl_minutes)
    session.add(
        Confirmation(
            id_hash=_sha256(confirmation_id),
            user_id=user.id,
            cart_hash=cart_hash,
            total=cart.total,
            acknowledged=acknowledged,
            created_at=now,
            expires_at=expires_at,
        )
    )
    await session.commit()
    return PreviewOut(
        confirmation_id=confirmation_id,
        expires_at=expires_at,
        cart=cart,
        delivery_address=user.profile.address,
        needs_second_confirmation=bool(reasons and not acknowledged),
        warnings=warnings,
        next_step=next_step,
    )


async def place(session: AsyncSession, user: User, confirmation_id: str) -> OrderOut:
    # Locking the cart first makes two simultaneous calls run one after the other.
    cart = await load_cart(session, user.id, lock=True)
    confirmation = await session.get(Confirmation, _sha256(confirmation_id.strip()))
    again = "Call preview_order, show the user the result and wait for a yes."
    if confirmation is None or confirmation.user_id != user.id:
        raise ServiceError("CONFIRMATION_INVALID", "This confirmation id is not valid.", again)
    if confirmation.used_at:
        raise ServiceError(
            "CONFIRMATION_USED",
            "An order was already placed with this preview or after it.",
            "Use track_order to see it.",
        )
    if confirmation.expires_at <= _now():
        raise ServiceError("CONFIRMATION_EXPIRED", "This confirmation id has expired.", again)

    checked = _checked_cart(cart, user.profile)
    if _cart_hash(checked, user.profile) != confirmation.cart_hash:
        raise ServiceError("CART_CHANGED", "The cart or address changed after the preview.", again)
    reasons = _high_total_reasons(checked.total, user.profile)
    if reasons and not confirmation.acknowledged:
        raise ServiceError(
            "NEEDS_RECONFIRMATION",
            f"{' '.join(reasons)} The user must agree a second time.",
            "Ask the user. After they say yes, call preview_order with "
            f"acknowledged_total={checked.total} and use the new confirmation id.",
        )

    now, settings = _now(), get_settings()
    # One order ends every open preview, so an old id cannot order a cart built later.
    await session.execute(
        update(Confirmation)
        .where(Confirmation.user_id == user.id, Confirmation.used_at.is_(None))
        .values(used_at=now)
    )
    order = Order(
        id=uuid.uuid4(),
        user_id=user.id,
        restaurant_id=cart.restaurant_id,
        restaurant=cart.items[0].dish.restaurant,
        total=checked.total,
        address=user.profile.address,
        eta_minutes=checked.eta_minutes,
        placed_at=now,
        items=[
            OrderItem(
                dish_id=line.dish_id, name=line.name, price=line.price, quantity=line.quantity
            )
            for line in checked.items
        ],
        # The simulator: the whole timeline is saved now, and the current status is the latest
        # event whose time has come. It needs no background job and survives restarts.
        events=[
            OrderEvent(status=status, at=now + timedelta(seconds=seconds))
            for status, seconds in (
                ("PLACED", 0),
                ("ACCEPTED", settings.accepted_after),
                ("PREPARING", settings.preparing_after),
                ("OUT_FOR_DELIVERY", settings.out_for_delivery_after),
                ("DELIVERED", settings.delivered_after),
            )
        ],
    )
    session.add(order)
    empty(cart)
    await session.commit()
    return order_out(order)


def order_out(order: Order) -> OrderOut:
    now = _now()
    history = [
        OrderEventOut(status=event.status, at=event.at) for event in order.events if event.at <= now
    ]
    status = history[-1].status
    return OrderOut(
        order_id=order.id,
        status=status,
        restaurant_id=order.restaurant_id,
        restaurant_name=order.restaurant.name,
        items=[
            LineOut(
                dish_id=item.dish_id,
                name=item.name,
                price=item.price,
                quantity=item.quantity,
                line_total=item.price * item.quantity,
            )
            for item in order.items
        ],
        total=order.total,
        delivery_address=order.address,
        eta_minutes=order.eta_minutes,
        placed_at=order.placed_at,
        history=history,
        can_cancel=status in CANCELLABLE,
    )


def _orders_of(user: User):
    return (
        select(Order)
        .where(Order.user_id == user.id)
        .options(
            joinedload(Order.restaurant), selectinload(Order.items), selectinload(Order.events)
        )
        .order_by(Order.placed_at.desc())
    )


async def _find(
    session: AsyncSession, user: User, order_id: str | None, lock: bool = False
) -> Order:
    query = _orders_of(user).limit(1)
    if order_id is not None:
        try:
            query = query.where(Order.id == uuid.UUID(order_id.strip()))
        except ValueError:
            query = query.where(False)
    if lock:
        query = query.with_for_update(of=Order)
    order = await session.scalar(query)
    if order is None:
        raise ServiceError("NOT_FOUND", "No such order was found for this user.", status=404)
    return order


async def list_orders(session: AsyncSession, user: User) -> list[OrderOut]:
    return [order_out(order) for order in await session.scalars(_orders_of(user).limit(20))]


async def usual_dishes(session: AsyncSession, user: User, limit: int = 5) -> list[str]:
    """The user's most-ordered dishes, so Genie can offer 'your usual'."""
    times = func.count()
    cancelled = exists().where(OrderEvent.order_id == Order.id, OrderEvent.status == "CANCELLED")
    rows = await session.execute(
        select(OrderItem.dish_id, OrderItem.name, Restaurant.name, times)
        .join(Order, OrderItem.order_id == Order.id)
        .join(Restaurant, Order.restaurant_id == Restaurant.id)
        .where(Order.user_id == user.id, ~cancelled)
        .group_by(OrderItem.dish_id, OrderItem.name, Restaurant.name)
        .order_by(times.desc(), func.max(Order.placed_at).desc())
        .limit(limit)
    )
    return [f"{name} ({dish_id}) from {place}, ordered {n}x" for dish_id, name, place, n in rows]


async def track(session: AsyncSession, user: User, order_id: str | None = None) -> OrderOut:
    """Without an id, track the latest order."""
    return order_out(await _find(session, user, order_id or None))


async def cancel(session: AsyncSession, user: User, order_id: str) -> OrderOut:
    order = await _find(session, user, order_id, lock=True)
    status = order_out(order).status
    if status not in CANCELLABLE:
        raise ServiceError(
            "CANNOT_CANCEL",
            f"The order is already {status.replace('_', ' ').lower()}.",
            "Orders can be cancelled only before the kitchen starts preparing them.",
        )
    now = _now()
    order.events = [event for event in order.events if event.at <= now]
    order.events.append(OrderEvent(status="CANCELLED", at=now))
    await session.commit()
    return order_out(order)
