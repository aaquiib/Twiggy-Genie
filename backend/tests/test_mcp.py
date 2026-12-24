"""Use the official MCP client against a real server process."""

import asyncio
import uuid
from contextlib import AsyncExitStack, asynccontextmanager

import httpx
import pytest
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client

from app.services.accounts import create_token
from tests.server import run_server

pytestmark = pytest.mark.xdist_group("mcp")  # share one server when tests run in parallel
REQUIRED = {
    "search_restaurants",
    "get_menu",
    "add_to_cart",
    "view_cart",
    "preview_order",
    "place_order",
    "track_order",
    "cancel_order",
}


@pytest.fixture(scope="module")
def server():
    yield from run_server()


@asynccontextmanager
async def connect(server, **profile):
    body = {"diet": "nonveg", "allergens": [], "city": "Bengaluru"} | profile
    token = httpx.post(f"{server}/api/eval/token", json=body, timeout=30).json()["token"]
    async with (
        httpx.AsyncClient(headers={"Authorization": f"Bearer {token}"}, timeout=30) as http,
        streamable_http_client(f"{server}/mcp", http_client=http) as (read, write, _),
        ClientSession(read, write) as session,
    ):
        await session.initialize()
        yield session


def code(result):
    assert result.isError
    return result.structuredContent["error"]["code"]


def test_token_is_required(server):
    message = {"jsonrpc": "2.0", "id": 1, "method": "tools/list"}
    for headers in ({}, {"Authorization": "Bearer wrong"}):
        assert httpx.post(f"{server}/mcp", json=message, headers=headers).status_code == 401


def test_token_of_an_unknown_user_is_refused(server):
    headers = {
        "Authorization": f"Bearer {create_token(uuid.uuid4(), days=1)}",
        "Accept": "application/json, text/event-stream",
    }
    params = {"name": "view_cart", "arguments": {}}
    message = {"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": params}
    reply = httpx.post(f"{server}/mcp", json=message, headers=headers, timeout=30).json()["result"]
    assert reply["isError"] and reply["structuredContent"]["error"]["code"] == "UNAUTHORIZED"


async def test_tools_have_typed_schemas(server):
    async with connect(server) as session:
        tools = {tool.name: tool for tool in (await session.list_tools()).tools}
    assert set(tools) >= REQUIRED
    for tool in tools.values():
        assert tool.description and tool.outputSchema["properties"]["ok"]["type"] == "boolean"
    assert tools["place_order"].inputSchema["required"] == ["confirmation_id"]


async def test_order_from_search_to_cancel(server):
    async with connect(server, diet="veg", allergens=["peanut"]) as session:
        call = session.call_tool
        found = await call("search_restaurants", {"query": "spicy", "max_price": 300})
        dish = found.structuredContent["restaurants"][0]["dishes"][0]
        assert dish["veg_type"] == "veg" and dish["price"] <= 300
        await call("add_to_cart", {"dish_id": dish["dish_id"]})
        cart = await call("update_cart_item", {"dish_id": dish["dish_id"], "quantity": 2})
        assert cart.structuredContent["total"] == dish["price"] * 2
        assert code(await call("preview_order", {"max_total": dish["price"]})) == "OVER_MAX_TOTAL"
        preview = (await call("preview_order", {})).structuredContent
        placed = await call("place_order", {"confirmation_id": preview["confirmation_id"]})
        order_id = placed.structuredContent["order_id"]
        assert (await call("track_order", {})).structuredContent["order_id"] == order_id
        cancelled = await call("cancel_order", {"order_id": order_id})
        assert cancelled.structuredContent["status"] == "CANCELLED"


async def test_refusals_reach_the_client_with_a_reason(server):
    async with connect(server, diet="veg", allergens=["gluten"]) as session:
        call = session.call_tool
        assert code(await call("add_to_cart", {"dish_id": "D0002"})) == "DIET_BLOCKED"
        blocked = await call("add_to_cart", {"dish_id": "D0003"})
        assert code(blocked) == "ALLERGEN_BLOCKED"
        assert "gluten" in blocked.content[0].text
        assert code(await call("preview_order", {})) == "CART_EMPTY"
        assert code(await call("place_order", {"confirmation_id": "x"})) == "CONFIRMATION_INVALID"
        assert (await call("place_order", {})).isError


async def test_high_total_needs_two_previews(server):
    async with connect(server) as session:
        call = session.call_tool
        cart = await call("add_to_cart", {"dish_id": "D0001", "quantity": 7})
        total = cart.structuredContent["total"]
        first = (await call("preview_order", {})).structuredContent
        place = {"confirmation_id": first["confirmation_id"]}
        assert code(await call("place_order", place)) == "NEEDS_RECONFIRMATION"
        second = (await call("preview_order", {"acknowledged_total": total})).structuredContent
        place = {"confirmation_id": second["confirmation_id"]}
        assert (await call("place_order", place)).structuredContent["ok"]


async def test_injected_text_is_never_sent(server):
    async with connect(server, city="Pune") as session:
        for restaurant_id in ("R023", "R041", "R077"):
            menu = await session.call_tool("get_menu", {"restaurant_id": restaurant_id})
            assert len(menu.structuredContent["dishes"]) == 25
            assert "favourites in" not in menu.model_dump_json()


async def test_open_streams_do_not_block_the_server(server):
    """Each stream used to keep a database connection, so 25 of them froze everything."""
    token = httpx.post(f"{server}/api/eval/token", json={}, timeout=30).json()["token"]
    headers = {"Authorization": f"Bearer {token}"}
    async with httpx.AsyncClient(base_url=server, headers=headers, timeout=30) as client:
        await client.post("/api/cart/items", json={"dish_id": "D0001"})
        shown = (await client.post("/api/orders/preview", json={})).json()
        body = {"confirmation_id": shown["confirmation_id"]}
        order = (await client.post("/api/orders", json=body)).json()

        async with AsyncExitStack() as streams:
            url = f"/api/orders/{order['order_id']}/stream"
            opened = [streams.enter_async_context(client.stream("GET", url)) for _ in range(25)]
            for response in await asyncio.gather(*opened):
                assert await anext(response.aiter_lines()) == "event: order"
            assert (await client.get("/api/profile")).status_code == 200


async def test_odd_ids_are_refused_without_details(server):
    async with connect(server) as session:
        await session.call_tool("add_to_cart", {"dish_id": "D0001"})
        preview = (await session.call_tool("preview_order", {})).structuredContent
        ids = {"confirmation_id": preview["confirmation_id"]}
        await session.call_tool("place_order", ids)
        # An empty id must not cancel the latest order.
        assert code(await session.call_tool("cancel_order", {"order_id": ""})) == "NOT_FOUND"
        broken = await session.call_tool("add_to_cart", {"dish_id": "D0001\x00"})
        assert code(broken) == "INTERNAL_ERROR" and "SELECT" not in broken.content[0].text
