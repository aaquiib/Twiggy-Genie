"""Search and menus."""

import re
from collections import Counter
from datetime import datetime
from typing import Any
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
from app.services.guardrails import LABELLED, dish_problem, normalize_allergens, unverifiable

DISHES_PER_RESTAURANT = 4
FILLER_WORDS = set(
    "a an the some any something anything food foods dish dishes meal meals order get me i want "
    "need please for with and or of in from under non vegetarian veg jain spicy hot lunch dinner "
    "breakfast snack light cheap best good nice tasty popular recommended options one two three "
    "four five people mild quick quickly fast deliver delivered delivery arrives that rs "
    "rupees".split()
)
SYNONYMS = {"biriyani": "biryani", "briyani": "biryani", "biriani": "biryani", "panner": "paneer"}
SYNONYMS |= dict.fromkeys(["sweet", "sweets", "mithai"], "dessert")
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
    """Split the query into words to match, turning 'spicy' or 'under 300' into filters."""
    text = re.sub(r"\bnon[\s-]*veg(etarian)?\b", " ", (filters.query or "").lower())
    avoid = set(filters.exclude_allergens)
    updates: dict[str, Any] = {}

    def take(pattern: str) -> re.Match | None:
        """Find a phrase and remove it, so its words are not searched for."""
        nonlocal text
        match = re.search(pattern, text)
        if match:
            text = text[: match.start()] + " " + text[match.end() :]
        return match

    if minutes := take(r"(?:\b(?:in|within|under)\s+)?\b(\d{1,3})\s*min(?:ute)?s?\b"):
        updates["max_eta"] = filters.max_eta or int(minutes[1]) or None
    if price := take(r"\b(?:under|below|within|less than|up ?to)\s*(?:₹|rs\.?)?\s*(\d{2,5})\b"):
        updates["max_price"] = filters.max_price or int(price[1]) or None
    take(r"\bfor\s+\d{1,2}\b")
    no_spice_limit = filters.min_spice is None and filters.max_spice is None
    less_spicy = take(r"\b(?:less|not|non|no|without)[\s-]+(?:too\s+|very\s+|so\s+)?spicy\b")
    if less_spicy and no_spice_limit:
        updates["max_spice"] = 2

    allergen = r"((?:tree\s*)?[a-z]+)"

    def read_allergen(match: re.Match) -> str:
        found = set(normalize_allergens([match[1] or match[2]]))
        if not found <= LABELLED:
            return match[0]
        avoid.update(found)
        return " "

    text = re.sub(rf"\b(?:{allergen}[\s-]free|(?:no|without)\s+{allergen})\b", read_allergen, text)
    words = re.findall(r"[a-z0-9]+", text)
    updates["exclude_allergens"] = sorted(avoid)
    if no_spice_limit and not less_spicy:
        if "mild" in words:
            updates["max_spice"] = 1
        elif "spicy" in words:
            updates["min_spice"] = 3
    if filters.diet is None:
        if "jain" in words:
            updates["diet"] = "jain"
        elif {"veg", "vegetarian"} & set(words):
            updates["diet"] = "veg"
    terms = [SYNONYMS.get(word, word) for word in words if word not in FILLER_WORDS]
    return [_singular(term) for term in terms], filters.model_copy(update=updates)


def _singular(word: str) -> str:
    return word[:-1] if len(word) > 3 and word.endswith("s") else word


def _match(dishes: list[Dish], terms: list[str]) -> tuple[list[Dish], str | None]:
    """Find dishes for the search words. The text says so when the match is only partial."""

    def dish_hits(dish: Dish) -> int:
        text = f"{dish.name} {dish.restaurant.cuisine}".lower()
        return sum(term in text for term in terms)

    def is_from_named_place(dish: Dish) -> bool:
        # Two words of the name (or the id) are needed, because one proves little: "Biryani Hub"
        # may sell no biryani.
        place = dish.restaurant
        name_words = [_singular(word) for word in place.name.lower().split()]
        in_name = [term for term in terms if term in name_words]
        text = f"{dish.name} {place.cuisine} {place.name} {place.id}".lower()
        named = len(in_name) >= 2 or place.id.lower() in terms
        return named and all(term in text for term in terms)

    exact = [dish for dish in dishes if dish_hits(dish) == len(terms)]
    if exact:
        return exact, None
    from_place = [dish for dish in dishes if is_from_named_place(dish)]
    if from_place:
        return from_place, None
    most = max(map(dish_hits, dishes), default=0)
    if most == 0:
        return [], None
    note = (
        "Nothing matches every search word. These match only some, so offer them as alternatives."
    )
    return [dish for dish in dishes if dish_hits(dish) == most], note


async def search(session: AsyncSession, profile: Profile, filters: SearchFilters) -> SearchOut:
    terms, filters = read_query(filters)
    max_price = filters.max_price or profile.default_budget
    notes = _standing_notes(profile, filters)
    if filters.max_price is None and max_price:
        notes.append(f"Limited to dishes within the user's budget of ₹{max_price}.")

    if filters.max_price:
        notes.append(
            f"If ₹{filters.max_price} is the user's limit, pass it to preview_order as max_total."
        )

    # One city has 500 dishes, so filtering here is quick and lets us explain empty results.
    rows = await session.scalars(
        select(Dish)
        .join(Dish.restaurant)
        .options(contains_eager(Dish.restaurant))
        .where(Restaurant.city == profile.city)
    )
    dishes = rows.all()
    cuisine = _singular((filters.cuisine or "").strip().lower())
    in_cuisine = [dish for dish in dishes if cuisine in dish.restaurant.cuisine.lower()]
    matches, partial_note = _match(in_cuisine, terms)
    if partial_note:
        notes.append(partial_note)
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
