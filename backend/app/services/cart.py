"""Cart changes. Every change and every checkout runs the same safety checks."""

import uuid

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload, selectinload

from app.errors import ServiceError
from app.models import Cart, CartItem, Dish, Profile, Restaurant, User
from app.schemas import CartOut, LineOut
from app.services.catalog import is_accepting_orders, travel_to
from app.services.guardrails import dish_problem

MAX_QUANTITY = 50


async def load_cart(session: AsyncSession, user_id: uuid.UUID, lock: bool = False) -> Cart:
    """Get the user's cart, creating it if needed. Lock it before changing or ordering."""
    query = (
        select(Cart)
        .where(Cart.user_id == user_id)
        .options(selectinload(Cart.items).joinedload(CartItem.dish).joinedload(Dish.restaurant))
    )
    if lock:
        query = query.with_for_update(of=Cart)
    cart = await session.scalar(query)
    if cart is None:
        # Two first requests may arrive together, so let the database keep only one cart.
        new_cart = insert(Cart).values(id=uuid.uuid4(), user_id=user_id)
        await session.execute(new_cart.on_conflict_do_nothing(index_elements=["user_id"]))
        cart = (await session.scalars(query)).one()
    return cart


def check_restaurant(restaurant: Restaurant, profile: Profile) -> None:
    if restaurant.city != profile.city:
        raise ServiceError(
            "OUTSIDE_DELIVERY_CITY",
            f"{restaurant.name} is in {restaurant.city} and cannot deliver to {profile.city}.",
            "Search again: results are always from the user's city.",
        )
    if not is_accepting_orders(restaurant):
        raise ServiceError(
            "RESTAURANT_CLOSED",
            f"{restaurant.name} is closed and cannot take orders.",
            "Pick a dish from an open restaurant.",
        )


def check_dish(dish: Dish, profile: Profile) -> None:
    check_restaurant(dish.restaurant, profile)
    problem = dish_problem(dish, profile.diet, profile.allergens)
    if problem:
        raise ServiceError(
            problem.code, problem.message, "Offer a different dish. This rule has no override."
        )


def cart_out(cart: Cart, profile: Profile) -> CartOut:
    lines = [
        LineOut(
            dish_id=item.dish.id,
            name=item.dish.name,
            price=item.dish.price,
            quantity=item.quantity,
            line_total=item.dish.price * item.quantity,
        )
        for item in sorted(cart.items, key=lambda item: item.dish_id)
    ]
    restaurant = cart.items[0].dish.restaurant if cart.items else None
    eta = None
    if restaurant:
        slowest = max(item.dish.prep_minutes for item in cart.items)
        eta = slowest + travel_to(profile, restaurant)
    return CartOut(
        restaurant_id=restaurant.id if restaurant else None,
        restaurant_name=restaurant.name if restaurant else None,
        items=lines,
        total=sum(line.line_total for line in lines),
        eta_minutes=eta,
    )


async def view(session: AsyncSession, user: User) -> CartOut:
    cart = await load_cart(session, user.id)
    await session.commit()
    return cart_out(cart, user.profile)


async def add(session: AsyncSession, user: User, dish_id: str, quantity: int) -> CartOut:
    cart = await load_cart(session, user.id, lock=True)
    dish = await session.get(Dish, dish_id.strip().upper(), options=[joinedload(Dish.restaurant)])
    if dish is None:
        raise ServiceError(
            "NOT_FOUND",
            f"There is no dish with id {dish_id}.",
            "Use a dish id from search_restaurants or get_menu.",
            404,
        )
    check_dish(dish, user.profile)
    if cart.items and cart.restaurant_id != dish.restaurant_id:
        raise ServiceError(
            "DIFFERENT_RESTAURANT",
            f"The cart already has dishes from {cart.items[0].dish.restaurant.name}.",
            "Ask the user before removing those dishes with update_cart_item (quantity 0).",
        )
    item = next((item for item in cart.items if item.dish_id == dish.id), None)
    _check_quantity(quantity + (item.quantity if item else 0))
    if item:
        item.quantity += quantity
    else:
        cart.items.append(CartItem(dish_id=dish.id, dish=dish, quantity=quantity))
    cart.restaurant_id = dish.restaurant_id
    await session.commit()
    return cart_out(cart, user.profile)


async def set_quantity(session: AsyncSession, user: User, dish_id: str, quantity: int) -> CartOut:
    """Set how many of a dish are in the cart. Zero removes it."""
    cart = await load_cart(session, user.id, lock=True)
    item = next((i for i in cart.items if i.dish_id == dish_id.strip().upper()), None)
    if item is None:
        raise ServiceError(
            "NOT_IN_CART", f"Dish {dish_id} is not in the cart.", "Check view_cart first.", 404
        )
    if quantity == 0:
        cart.items.remove(item)
        if not cart.items:
            cart.restaurant_id = None
    else:
        check_dish(item.dish, user.profile)
        _check_quantity(quantity)
        item.quantity = quantity
    await session.commit()
    return cart_out(cart, user.profile)


async def clear(session: AsyncSession, user: User) -> CartOut:
    cart = await load_cart(session, user.id, lock=True)
    empty(cart)
    await session.commit()
    return cart_out(cart, user.profile)


def empty(cart: Cart) -> None:
    cart.items.clear()
    cart.restaurant_id = None


def _check_quantity(quantity: int) -> None:
    if not 1 <= quantity <= MAX_QUANTITY:
        raise ServiceError(
            "INVALID_QUANTITY", f"Quantity must be between 1 and {MAX_QUANTITY}.", status=422
        )
