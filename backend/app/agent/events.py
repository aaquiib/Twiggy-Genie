"""Turn tool results into the events the web app shows."""

from typing import Any

from app.agent.consent import only_warns

Event = tuple[str, dict[str, Any]]
PING: Event = ("ping", {})
EMPTY_CART = {
    "restaurant_id": None,
    "restaurant_name": None,
    "items": [],
    "total": 0,
    "eta_minutes": None,
}


def result_events(name: str, data: dict[str, Any]) -> list[Event]:
    data = {key: value for key, value in data.items() if key not in ("ok", "error")}
    if name in ("add_to_cart", "update_cart_item", "view_cart"):
        return [("cart", EMPTY_CART | data)]
    if name == "preview_order":
        return [("cart", data["cart"]), ("warning" if only_warns(data) else "preview", data)]
    if name == "place_order":
        return [("cart", EMPTY_CART), ("order", data)]
    if name in ("track_order", "cancel_order"):
        return [("order", data)]
    return []


def summarize(name: str, ok: bool, text: str, data: dict[str, Any]) -> str:
    """One readable line for the tool trace."""
    if not ok:
        error = data.get("error")
        return error["message"] if error else text.partition(": ")[2] or text
    match name:
        case "search_restaurants":
            dishes, places = data["total_dishes"], data["total_restaurants"]
            return f"{dishes} dishes at {places} restaurants" if dishes else "No matches"
        case "get_menu":
            return f"{len(data['dishes'])} dishes at {data['restaurant']['name']}"
        case "add_to_cart" | "update_cart_item" | "view_cart":
            count = sum(item["quantity"] for item in data["items"])
            return f"{count} items, ₹{data['total']}" if count else "Cart is empty"
        case "preview_order" if only_warns(data):
            return f"₹{data['cart']['total']:,} is a high total, so Genie asks first"
        case "preview_order":
            return f"Ready to confirm: ₹{data['cart']['total']}"
        case _:
            return f"Order {data['status'].replace('_', ' ').lower()}"
