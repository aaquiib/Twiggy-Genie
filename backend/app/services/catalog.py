"""Search and menus."""

import re
from collections import Counter
from datetime import datetime
from zoneinfo import ZoneInfo

from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import contains_eager

from app.config import get_settings
from app.errors import ServiceError
from app.models import Dish, Profile, Restaurant
from app.schemas import (
    DishOut,
    MenuDishOut,
    MenuOut,
    RestaurantOut,
    RestaurantResult,
    SearchFilters,
    SearchOut,
)
from app.services.geo import travel_minutes
from app.services.guardrails import dish_problem, unverifiable

DISHES_PER_RESTAURANT = 4
FILLER_WORDS = set(
    "a an the some any something food foods dish dishes meal order get me i want please for with "
    "and or of in from non vegetarian veg jain spicy lunch dinner breakfast".split()
)
SPELLINGS = {"biriyani": "biryani", "briyani": "biryani", "biriani": "biryani", "panner": "paneer"}
SORT_KEYS = {
    "rating": lambda dish: (-dish.rating, dish.price),
    "price": lambda dish: (dish.price, -dish.rating),
    "eta": lambda dish: (dish.eta_minutes, -dish.rating),
    "spice": lambda dish: (-dish.spice_level, -dish.rating),
}


def is_accepting_orders(restaurant: Restaurant, now: datetime | None = None) -> bool:
    if not restaurant.is_open:
        return False
    if not get_settings().enforce_open_hours:
        return True
    opens, closes = restaurant.open_hours.split("-")
    time = (now or datetime.now(ZoneInfo("Asia/Kolkata"))).strftime("%H:%M")
    if opens <= closes:
        return opens <= time < closes
    return time >= opens or time < closes  # e.g. 18:00-02:00 runs past midnight


def travel_to(profile: Profile, restaurant: Restaurant) -> int:
    return travel_minutes(restaurant.lat, restaurant.lng, profile.lat, profile.lng)


def _copy(row: Restaurant | Dish, model: type[BaseModel], **extra) -> dict:
    names = set(model.model_fields) - set(extra)
    return {name: getattr(row, name) for name in names} | extra


def restaurant_out(place: Restaurant) -> dict:
    """Public fields only. The description is untrusted text and is left out on purpose."""
    is_open = is_accepting_orders(place)
    return _copy(place, RestaurantOut, restaurant_id=place.id, is_open=is_open)


def dish_out(dish: Dish, travel: int) -> dict:
    return _copy(dish, DishOut, dish_id=dish.id, eta_minutes=dish.prep_minutes + travel)


def read_query(filters: SearchFilters) -> tuple[list[str], SearchFilters]:
    """Split the query into words to match, turning 'spicy', 'veg' and 'jain' into filters."""
    text = re.sub(r"\bnon[\s-]*veg(etarian)?\b", " ", (filters.query or "").lower())
    words = re.findall(r"[a-z0-9]+", text)
    updates = {}
    if "spicy" in words and filters.min_spice is None and filters.max_spice is None:
        updates["min_spice"] = 3
    if filters.diet is None:
        if "jain" in words:
            updates["diet"] = "jain"
        elif {"veg", "vegetarian"} & set(words):
            updates["diet"] = "veg"
    terms = [SPELLINGS.get(word, word) for word in words if word not in FILLER_WORDS]
    return [_singular(term) for term in terms], filters.model_copy(update=updates)


def _singular(word: str) -> str:
    return word[:-1] if len(word) > 3 and word.endswith("s") else word


def _match(dishes: list[Dish], terms: list[str], cuisine: str) -> list[Dish]:
    """Prefer dish and cuisine names. Use restaurant names only if those give nothing, because
    'Dosa Junction' may not sell a single dosa."""
    dishes = [dish for dish in dishes if cuisine in dish.restaurant.cuisine.lower()]

    def text(dish: Dish) -> str:
        return f"{dish.name} {dish.restaurant.cuisine}".lower()

    def text_with_place(dish: Dish) -> str:
        return f"{text(dish)} {dish.restaurant.name} {dish.restaurant.id}".lower()

    by_dish = [dish for dish in dishes if all(term in text(dish) for term in terms)]
    return by_dish or [d for d in dishes if all(term in text_with_place(d) for term in terms)]


async def search(session: AsyncSession, profile: Profile, filters: SearchFilters) -> SearchOut:
    terms, filters = read_query(filters)
    max_price = filters.max_price or profile.default_budget
    notes = _standing_notes(profile, filters)
    if filters.max_price is None and max_price:
        notes.append(f"Limited to dishes within the user's budget of ₹{max_price}.")

    # One city has 500 dishes, so filtering here is quick and lets us explain empty results.
    rows = await session.scalars(
        select(Dish)
        .join(Dish.restaurant)
        .options(contains_eager(Dish.restaurant))
        .where(Restaurant.city == profile.city)
    )
    dishes = rows.all()
    cuisine = _singular((filters.cuisine or "").strip().lower())
    matches = _match(dishes, terms, cuisine)
    available = [d for d in matches if filters.include_closed or is_accepting_orders(d.restaurant)]

    safe, blocked = [], Counter()
    for dish in available:
        problem = _problem(dish, profile, filters)
        if problem:
            blocked[problem.code] += 1
        else:
            safe.append(dish)

    travel = {d.restaurant.id: travel_to(profile, d.restaurant) for d in safe}
    offers = [(d.restaurant, DishOut(**dish_out(d, travel[d.restaurant.id]))) for d in safe]
    results = [
        (place, dish)
        for place, dish in offers
        if (max_price is None or dish.price <= max_price)
        and (filters.min_rating is None or place.rating >= filters.min_rating)
        and (filters.max_eta is None or dish.eta_minutes <= filters.max_eta)
        and (filters.min_spice is None or dish.spice_level >= filters.min_spice)
        and (filters.max_spice is None or dish.spice_level <= filters.max_spice)
    ]

    if not matches:
        open_places = [d.restaurant for d in dishes if is_accepting_orders(d.restaurant)]
        cuisines = ", ".join(sorted({place.cuisine for place in open_places}))
        notes.append(
            f"Nothing in {profile.city} matches this search. Cuisines open there: {cuisines}."
        )
    elif not available:
        notes.append("Every restaurant with a match is closed right now.")
    else:
        if blocked["ALLERGEN_BLOCKED"]:
            notes.append(f"{blocked['ALLERGEN_BLOCKED']} matches hidden: allergens to avoid.")
        if blocked["DIET_BLOCKED"]:
            notes.append(f"{blocked['DIET_BLOCKED']} matches hidden: they do not fit the diet.")
        if not safe:
            notes.append("No match is safe for this user. Say so and offer something different.")
        elif not results:
            cheapest = min(dish.price for _, dish in offers)
            fastest = min(dish.eta_minutes for _, dish in offers)
            notes.append(
                f"{len(offers)} safe matches exist, but none meet every limit. "
                f"Cheapest is ₹{cheapest}; fastest is {fastest} minutes."
            )

    applied = filters.model_dump(exclude_defaults=True, exclude={"limit", "sort"})
    if max_price:
        applied["max_price"] = max_price
    return SearchOut(
        restaurants=_group(results, filters),
        total_restaurants=len({place.id for place, _ in results}),
        total_dishes=len(results),
        applied_filters=applied,
        notes=notes,
    )


def _problem(dish: Dish, profile: Profile, filters: SearchFilters):
    allergens = profile.allergens + filters.exclude_allergens
    problem = dish_problem(dish, profile.diet, allergens)
    if problem is None and filters.diet:
        problem = dish_problem(dish, filters.diet, allergens)
    return problem


def _standing_notes(profile: Profile, filters: SearchFilters | None = None) -> list[str]:
    allergens = profile.allergens + (filters.exclude_allergens if filters else [])
    unknown = unverifiable(allergens)
    if not unknown:
        return []
    words = ", ".join(unknown).replace("_", " ")
    return [f"Menus do not label {words}. Tell the user this cannot be verified."]


def _group(results: list[tuple[Restaurant, DishOut]], filters) -> list[RestaurantResult]:
    """Group sorted dishes by restaurant, keeping the restaurant with the best dish first."""
    groups: dict[str, tuple[Restaurant, list[DishOut]]] = {}
    for place, dish in sorted(results, key=lambda pair: SORT_KEYS[filters.sort](pair[1])):
        groups.setdefault(place.id, (place, []))[1].append(dish)
    output = []
    for place, dishes in list(groups.values())[: filters.limit]:
        by_name: dict[str, DishOut] = {}
        for dish in dishes:  # menus repeat names, so show the best of each
            by_name.setdefault(dish.name, dish)
        output.append(
            RestaurantResult(
                **restaurant_out(place),
                eta_minutes=min(dish.eta_minutes for dish in dishes),
                matching_dishes=len(dishes),
                dishes=list(by_name.values())[:DISHES_PER_RESTAURANT],
            )
        )
    return output


async def get_menu(session: AsyncSession, profile: Profile, restaurant_id: str) -> MenuOut:
    restaurant = await session.get(Restaurant, restaurant_id.strip().upper())
    if restaurant is None:
        raise ServiceError(
            "NOT_FOUND",
            f"There is no restaurant with id {restaurant_id}.",
            "Use search_restaurants to find a valid id.",
            404,
        )
    rows = await session.scalars(
        select(Dish).where(Dish.restaurant_id == restaurant.id).order_by(Dish.id)
    )
    travel = travel_to(profile, restaurant)
    dishes = []
    for dish in rows:
        problem = dish_problem(dish, profile.diet, profile.allergens)
        dishes.append(
            MenuDishOut(
                **dish_out(dish, travel),
                can_order=problem is None,
                blocked_reason=problem.message if problem else None,
            )
        )
    notes = _standing_notes(profile)
    same_city = restaurant.city == profile.city
    if not same_city:
        notes.append(f"This restaurant is in {restaurant.city}; the user is in {profile.city}.")
    if not is_accepting_orders(restaurant):
        notes.append("This restaurant is closed and cannot take orders.")
    return MenuOut(
        restaurant=RestaurantOut(**restaurant_out(restaurant)),
        can_deliver=same_city and is_accepting_orders(restaurant),
        dishes=dishes,
        notes=notes,
    )
