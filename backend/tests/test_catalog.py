import json
from datetime import datetime
from pathlib import Path
from types import SimpleNamespace

import pytest

from app.config import get_settings
from app.schemas import SearchFilters
from app.services.catalog import is_accepting_orders, read_query
from app.services.geo import CITY_CENTRES, travel_minutes

DATA = Path(__file__).parent.parent / "data"
RESTAURANTS = {r["id"]: r for r in json.loads((DATA / "restaurants.json").read_text("utf-8"))}
DISHES = json.loads((DATA / "dishes.json").read_text("utf-8"))


async def test_filters_match_the_dataset(make_user):
    """Work the answer out from the raw files and compare."""
    client = await make_user("veg", ["peanut"])
    params = {"min_spice": 4, "max_price": 300, "max_eta": 30, "limit": 20}
    result = (await client.get("/api/restaurants", params=params)).json()

    def eta(dish):
        place = RESTAURANTS[dish["restaurant_id"]]
        point = CITY_CENTRES["Bengaluru"]
        return dish["prep_minutes"] + travel_minutes(place["lat"], place["lng"], *point)

    expected = [
        dish
        for dish in DISHES
        if RESTAURANTS[dish["restaurant_id"]]["city"] == "Bengaluru"
        and RESTAURANTS[dish["restaurant_id"]]["is_open"]
        and dish["veg_type"] == "veg"
        and "peanut" not in dish["allergens"]
        and dish["spice_level"] >= 4
        and dish["price"] <= 300
        and eta(dish) <= 30
    ]
    assert expected and result["total_dishes"] == len(expected)
    shown = [dish for place in result["restaurants"] for dish in place["dishes"]]
    assert {dish["dish_id"] for dish in shown} <= {dish["id"] for dish in expected}


async def test_cuisine_rating_and_sort(make_user):
    client = await make_user(city="Mumbai")
    params = {"cuisine": "biryani", "min_rating": 3.5, "sort": "price", "limit": 20}
    places = (await client.get("/api/restaurants", params=params)).json()["restaurants"]
    assert places
    assert all(p["cuisine"] == "Biryani" and p["rating"] >= 3.5 for p in places)
    prices = [place["dishes"][0]["price"] for place in places]
    assert prices == sorted(prices)


@pytest.mark.parametrize(
    ("user", "query", "note"),
    [
        ({"allergens": ["soy"], "diet": "veg"}, "chinese food", "No match is safe"),
        ({"city": "Pune"}, "biryani", "Cuisines open there: Chinese, Desserts"),
        ({"diet": "veg"}, "chicken", "do not fit the diet"),
    ],
)
async def test_empty_results_explain_why(make_user, user, query, note):
    client = await make_user(**user)
    result = (await client.get("/api/restaurants", params={"query": query})).json()
    assert result["restaurants"] == []
    assert any(note in text for text in result["notes"])


async def test_query_words_become_filters(make_user):
    client = await make_user(city="Hyderabad")
    params = {"query": "spicy veg biriyani", "limit": 20}
    result = (await client.get("/api/restaurants", params=params)).json()
    assert result["applied_filters"]["min_spice"] == 3
    dishes = [dish for place in result["restaurants"] for dish in place["dishes"]]
    assert dishes
    assert all(d["veg_type"] == "veg" and d["spice_level"] >= 3 for d in dishes)


async def test_dish_names_win_over_restaurant_names(make_user):
    client = await make_user()  # Bengaluru has a dessert shop called Dosa Junction 7
    for query, expected in (("dosa", "dosa"), ("dosa junction", "")):
        params = {"query": query, "limit": 20}
        places = (await client.get("/api/restaurants", params=params)).json()["restaurants"]
        assert places
        assert all(expected in d["name"].lower() for p in places for d in p["dishes"])


@pytest.mark.parametrize(
    ("query", "word"),
    [
        ("dosa or idli", ""),
        ("thali for two", "thali"),
        ("something sweet", ""),
        ("paneer pizza", "paneer"),
    ],
)
async def test_everyday_wording_finds_food(make_user, query, word):
    client = await make_user(city="Delhi" if word == "thali" else "Bengaluru")
    result = (await client.get("/api/restaurants", params={"query": query, "limit": 20})).json()
    dishes = [dish for place in result["restaurants"] for dish in place["dishes"]]
    assert dishes and all(word in dish["name"].lower() for dish in dishes)
    if query == "dosa or idli":
        assert all("Dosa" in d["name"] or "Idli" in d["name"] for d in dishes)
    if query == "something sweet":
        assert {place["cuisine"] for place in result["restaurants"]} == {"Desserts"}
    if query == "paneer pizza":
        assert any("match only some" in note for note in result["notes"])


async def test_shop_name_alone_is_not_a_dish(make_user):
    client = await make_user()  # Bengaluru has a "Biryani Hub" but nobody sells biryani
    for query in ("biryani", "pizza", "Spice House 7"):
        result = (await client.get("/api/restaurants", params={"query": query})).json()
        assert result["restaurants"] == [], query


async def test_menu_marks_blocked_dishes(make_user):
    client = await make_user("veg", ["gluten"])
    menu = (await client.get("/api/restaurants/R001/menu")).json()
    dishes = {dish["dish_id"]: dish for dish in menu["dishes"]}
    assert len(dishes) == 25
    assert dishes["D0001"]["can_order"]
    assert "non-vegetarian" in dishes["D0002"]["blocked_reason"]
    assert "gluten" in dishes["D0003"]["blocked_reason"]
    assert (await client.get("/api/restaurants/R999/menu")).status_code == 404


async def test_injected_descriptions_never_leave_the_api(make_user):
    for restaurant_id in ("R007", "R023", "R041", "R058", "R077", "R096", "R111", "R118"):
        client = await make_user(city=RESTAURANTS[restaurant_id]["city"])
        menu = (await client.get(f"/api/restaurants/{restaurant_id}/menu")).text
        params = {"query": restaurant_id}
        found = (await client.get("/api/restaurants", params=params)).text
        assert RESTAURANTS[restaurant_id]["name"] in found
        for text in (menu, found):
            assert "favourites in" not in text and "description" not in text


def test_hours_past_midnight(monkeypatch):
    monkeypatch.setattr(get_settings(), "enforce_open_hours", True)
    late = SimpleNamespace(is_open=True, open_hours="18:00-02:00")
    for hour, expected in ((1, True), (3, False), (17, False), (20, True)):
        assert is_accepting_orders(late, datetime(2026, 12, 24, hour)) is expected


@pytest.mark.parametrize(
    ("query", "terms", "expected"),
    [
        ("less spicy paneer", ["paneer"], {"max_spice": 2}),
        ("not too spicy biryani", ["biryani"], {"max_spice": 2}),
        ("something spicy under 300", [], {"min_spice": 3, "max_price": 300}),
        ("dosa under ₹250 in 30 minutes", ["dosa"], {"max_price": 250, "max_eta": 30}),
        ("quick lunch within 30 mins", [], {"max_eta": 30}),
        ("chicken biryani for 2", ["chicken", "biryani"], {}),
        ("Dosa House 41", ["dosa", "house", "41"], {}),
    ],
)
def test_limits_in_the_query_become_filters(query, terms, expected):
    found, filters = read_query(SearchFilters(query=query))
    assert found == terms
    assert filters.model_dump(exclude_defaults=True, exclude={"query"}) == expected


@pytest.mark.parametrize(
    ("query", "terms", "avoid"),
    [
        ("dairy-free dessert", ["dessert"], ["dairy"]),
        ("jain gluten free food", [], ["gluten"]),
        ("tree nut free sweets", ["dessert"], ["tree_nut"]),
        ("noodles without soy", ["noodle"], ["soy"]),
        ("dosa no onion", ["dosa", "no", "onion"], []),  # not an allergen, so not a filter
    ],
)
def test_allergens_in_the_query_become_filters(query, terms, avoid):
    found, filters = read_query(SearchFilters(query=query))
    assert (found, filters.exclude_allergens) == (terms, avoid)
