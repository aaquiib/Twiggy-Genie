from typing import Annotated

from fastapi import APIRouter, Query

from app.api.deps import CurrentUser, Session
from app.schemas import (
    CartItemIn,
    CartOut,
    MenuOut,
    OrderOut,
    PlaceIn,
    PreviewIn,
    PreviewOut,
    QuantityIn,
    SearchFilters,
    SearchOut,
)
from app.services import cart, catalog, orders

router = APIRouter(prefix="/api")


@router.get("/restaurants", tags=["catalogue"])
async def search_restaurants(
    filters: Annotated[SearchFilters, Query()], user: CurrentUser, session: Session
) -> SearchOut:
    return await catalog.search(session, user.profile, filters)


@router.get("/restaurants/{restaurant_id}/menu", tags=["catalogue"])
async def get_menu(restaurant_id: str, user: CurrentUser, session: Session) -> MenuOut:
    return await catalog.get_menu(session, user.profile, restaurant_id)


@router.get("/cart", tags=["cart"])
async def view_cart(user: CurrentUser, session: Session) -> CartOut:
    return await cart.view(session, user)


@router.post("/cart/items", tags=["cart"])
async def add_to_cart(data: CartItemIn, user: CurrentUser, session: Session) -> CartOut:
    return await cart.add(session, user, data.dish_id, data.quantity)


@router.put("/cart/items/{dish_id}", tags=["cart"])
async def set_quantity(
    dish_id: str, data: QuantityIn, user: CurrentUser, session: Session
) -> CartOut:
    return await cart.set_quantity(session, user, dish_id, data.quantity)


@router.delete("/cart", tags=["cart"])
async def clear_cart(user: CurrentUser, session: Session) -> CartOut:
    return await cart.clear(session, user)


@router.post("/orders/preview", tags=["orders"])
async def preview_order(data: PreviewIn, user: CurrentUser, session: Session) -> PreviewOut:
    return await orders.preview(session, user, data.max_total, data.acknowledged_total)


@router.post("/orders", status_code=201, tags=["orders"])
async def place_order(data: PlaceIn, user: CurrentUser, session: Session) -> OrderOut:
    return await orders.place(session, user, data.confirmation_id)


@router.get("/orders", tags=["orders"])
async def list_orders(user: CurrentUser, session: Session) -> list[OrderOut]:
    return await orders.list_orders(session, user)


@router.get("/orders/{order_id}", tags=["orders"])
async def track_order(order_id: str, user: CurrentUser, session: Session) -> OrderOut:
    return await orders.track(session, user, order_id)


@router.post("/orders/{order_id}/cancel", tags=["orders"])
async def cancel_order(order_id: str, user: CurrentUser, session: Session) -> OrderOut:
    return await orders.cancel(session, user, order_id)
