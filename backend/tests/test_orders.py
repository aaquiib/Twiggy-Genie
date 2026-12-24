import asyncio
import hashlib
from datetime import timedelta

import pytest
from sqlalchemy import update

from app.db import SessionLocal
from app.models import Confirmation, OrderEvent, Restaurant
from app.services.accounts import user_from_token
from app.services.orders import usual_dishes

DOSA = "D0001"  # veg, ₹343, restaurant R001 in Bengaluru


async def add(client, dish_id=DOSA, quantity=1):
    return await client.post("/api/cart/items", json={"dish_id": dish_id, "quantity": quantity})


async def preview(client, **body):
    return (await client.post("/api/orders/preview", json=body)).json()


async def place(client, confirmation_id):
    return await client.post("/api/orders", json={"confirmation_id": confirmation_id})


def code(response):
    return response.json()["error"]["code"]


async def test_full_order(make_user):
    client = await make_user("veg")
    cart = (await add(client, quantity=2)).json()
    assert cart["total"] == 686
    shown = await preview(client)
    assert shown["cart"] == cart and not shown["needs_second_confirmation"]
    order = (await place(client, shown["confirmation_id"])).json()
    assert (order["status"], order["total"]) == ("PLACED", 686)
    assert (await client.get("/api/cart")).json()["items"] == []
    assert [o["order_id"] for o in (await client.get("/api/orders")).json()] == [order["order_id"]]


@pytest.mark.parametrize(
    ("user", "dish_id", "expected"),
    [
        ({"allergens": ["gluten"]}, "D0003", "ALLERGEN_BLOCKED"),
        ({"diet": "veg"}, "D0002", "DIET_BLOCKED"),
        ({"diet": "jain"}, DOSA, "DIET_BLOCKED"),
        ({"city": "Mumbai"}, DOSA, "OUTSIDE_DELIVERY_CITY"),
        ({}, "D9999", "NOT_FOUND"),
        ({}, "D0301", "RESTAURANT_CLOSED"),  # R013
    ],
)
async def test_unsafe_dishes_are_refused(make_user, user, dish_id, expected):
    client = await make_user(**user)
    assert code(await add(client, dish_id)) == expected
    assert (await client.get("/api/cart")).json()["items"] == []


async def test_change_and_remove_items(make_user):
    client = await make_user()
    await add(client)
    changed = await client.put(f"/api/cart/items/{DOSA}", json={"quantity": 3})
    assert changed.json()["total"] == 1029
    other = await client.get("/api/restaurants", params={"query": "R007"})
    other_dish = other.json()["restaurants"][0]["dishes"][0]["dish_id"]
    assert code(await add(client, other_dish)) == "DIFFERENT_RESTAURANT"
    await client.put(f"/api/cart/items/{DOSA}", json={"quantity": 0})
    assert (await add(client, other_dish)).status_code == 200


async def test_place_needs_a_valid_confirmation(make_user):
    client, stranger = await make_user(), await make_user()
    await add(client)
    await add(stranger)
    assert code(await place(client, "conf_made_up")) == "CONFIRMATION_INVALID"

    shown = await preview(client)
    assert code(await place(stranger, shown["confirmation_id"])) == "CONFIRMATION_INVALID"

    await add(client)
    assert code(await place(client, shown["confirmation_id"])) == "CART_CHANGED"

    expired = (await preview(client))["confirmation_id"]
    async with SessionLocal.begin() as session:
        row = Confirmation.id_hash == hashlib.sha256(expired.encode()).hexdigest()
        earlier = Confirmation.expires_at - timedelta(minutes=11)
        await session.execute(update(Confirmation).where(row).values(expires_at=earlier))
    assert code(await place(client, expired)) == "CONFIRMATION_EXPIRED"
    assert (await client.get("/api/orders")).json() == []


async def test_double_click_places_one_order(make_user):
    client = await make_user()
    await add(client)
    confirmation_id = (await preview(client))["confirmation_id"]
    replies = await asyncio.gather(*(place(client, confirmation_id) for _ in range(3)))
    assert sorted(reply.status_code for reply in replies) == [201, 409, 409]
    assert len((await client.get("/api/orders")).json()) == 1


@pytest.mark.parametrize(("budget", "quantity"), [(None, 6), (500, 2)])
async def test_high_totals_need_a_second_yes(make_user, budget, quantity):
    client = await make_user(budget=budget)
    total = (await add(client, quantity=quantity)).json()["total"]

    # Claiming agreement up front does not count: the user has not seen a preview yet.
    first = await preview(client, acknowledged_total=total)
    assert first["needs_second_confirmation"]
    assert code(await place(client, first["confirmation_id"])) == "NEEDS_RECONFIRMATION"

    wrong = await preview(client, acknowledged_total=total - 1)
    assert code(await place(client, wrong["confirmation_id"])) == "NEEDS_RECONFIRMATION"

    second = await preview(client, acknowledged_total=total)
    assert (await place(client, second["confirmation_id"])).status_code == 201


async def test_request_budget_covers_the_whole_cart(make_user):
    client = await make_user()
    await add(client, quantity=2)
    assert (await preview(client, max_total=400))["error"]["code"] == "OVER_MAX_TOTAL"


async def test_rules_are_checked_again_at_checkout(make_user):
    client = await make_user()
    await add(client, "D0003")
    confirmation_id = (await preview(client))["confirmation_id"]
    profile = (await client.get("/api/profile")).json()
    await client.put("/api/profile", json=profile | {"allergens": ["gluten"]})
    assert code(await place(client, confirmation_id)) == "ALLERGEN_BLOCKED"
    assert (await preview(client))["error"]["code"] == "ALLERGEN_BLOCKED"


async def test_restaurant_closing_blocks_checkout(make_user):
    client = await make_user(city="Mumbai")
    await add(client, "D0026")  # R002
    confirmation_id = (await preview(client))["confirmation_id"]

    async def set_open(value):
        async with SessionLocal.begin() as session:
            row = Restaurant.id == "R002"
            await session.execute(update(Restaurant).where(row).values(is_open=value))

    await set_open(False)
    try:
        assert code(await place(client, confirmation_id)) == "RESTAURANT_CLOSED"
    finally:
        await set_open(True)


async def order_aged(client, seconds):
    await add(client)
    order = (await place(client, (await preview(client))["confirmation_id"])).json()
    async with SessionLocal.begin() as session:
        row = OrderEvent.order_id == order["order_id"]
        earlier = OrderEvent.at - timedelta(seconds=seconds)
        await session.execute(update(OrderEvent).where(row).values(at=earlier))
    return f"/api/orders/{order['order_id']}"


@pytest.mark.parametrize(
    ("seconds", "status"),
    [(30, "ACCEPTED"), (130, "PREPARING"), (220, "OUT_FOR_DELIVERY"), (400, "DELIVERED")],
)
async def test_order_moves_through_its_statuses(make_user, seconds, status):
    client = await make_user()
    order = (await client.get(await order_aged(client, seconds))).json()
    assert order["status"] == order["history"][-1]["status"] == status
    assert order["can_cancel"] is (status == "ACCEPTED")


async def test_cancel_only_before_preparing(make_user):
    client = await make_user()
    early = await order_aged(client, 30)
    assert (await client.post(f"{early}/cancel")).json()["status"] == "CANCELLED"
    assert (await client.get(early)).json()["status"] == "CANCELLED"
    late = await order_aged(client, 130)
    assert code(await client.post(f"{late}/cancel")) == "CANNOT_CANCEL"


async def test_users_cannot_touch_each_others_orders(make_user):
    client, stranger = await make_user(), await make_user()
    url = await order_aged(client, 0)
    assert (await stranger.get(url)).status_code == 404
    assert (await stranger.post(f"{url}/cancel")).status_code == 404
    assert (await stranger.get("/api/orders")).json() == []


async def test_order_stream_sends_the_status_and_ends(make_user):
    client = await make_user()
    url = await order_aged(client, 400)
    events = (await client.get(f"{url}/stream")).text
    assert events.count("event: order") == 1 and '"status": "DELIVERED"' in events
    stranger = await make_user()
    assert (await stranger.get(f"{url}/stream")).status_code == 404


async def test_usual_dishes_come_from_past_orders(make_user):
    client = await make_user()
    await order_aged(client, 0)
    await order_aged(client, 0)
    token = client.headers["Authorization"].removeprefix("Bearer ")
    async with SessionLocal() as session:
        user = await user_from_token(session, token)
        [usual] = await usual_dishes(session, user)
    assert usual == "Mysore Masala Dosa (D0001) from Chaat Hub 1, ordered 2x"


async def test_moving_city_empties_the_cart(make_user):
    client = await make_user()
    await add(client)
    profile = (await client.get("/api/profile")).json() | {"city": "Pune", "lat": None, "lng": None}
    assert (await client.put("/api/profile", json=profile)).status_code == 200
    assert (await client.get("/api/cart")).json()["items"] == []


async def test_an_order_ends_every_older_preview(make_user):
    client = await make_user()
    await add(client, quantity=7)  # ₹2,401
    older = await preview(client)
    agreed = await preview(client, acknowledged_total=2401)
    assert (await place(client, agreed["confirmation_id"])).status_code == 201
    await add(client, quantity=7)
    assert code(await place(client, older["confirmation_id"])) == "CONFIRMATION_USED"
    # The new cart was never shown, so it cannot be agreed to yet.
    assert (await preview(client, acknowledged_total=2401))["needs_second_confirmation"]


async def test_cancelled_orders_are_not_usual(make_user):
    client = await make_user()
    await add(client)
    order = (await place(client, (await preview(client))["confirmation_id"])).json()
    await client.post(f"/api/orders/{order['order_id']}/cancel")
    token = client.headers["Authorization"].removeprefix("Bearer ")
    async with SessionLocal() as session:
        assert await usual_dishes(session, await user_from_token(session, token)) == []
