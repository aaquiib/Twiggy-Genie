"""Diet and allergen rules. Pure functions, used by every path that touches a cart."""

import re
from dataclasses import dataclass
from typing import Protocol

LABELLED = {"dairy", "gluten", "peanut", "tree_nut", "soy", "egg", "shellfish"}

ALLERGEN_WORDS = {
    "milk": {"dairy"},
    "lactose": {"dairy"},
    "cheese": {"dairy"},
    "paneer": {"dairy"},
    "butter": {"dairy"},
    "ghee": {"dairy"},
    "curd": {"dairy"},
    "dahi": {"dairy"},
    "yogurt": {"dairy"},
    "yoghurt": {"dairy"},
    "cream": {"dairy"},
    "malai": {"dairy"},
    "khoya": {"dairy"},
    "wheat": {"gluten"},
    "maida": {"gluten"},
    "atta": {"gluten"},
    "sooji": {"gluten"},
    "rava": {"gluten"},
    "semolina": {"gluten"},
    "groundnut": {"peanut"},
    "moongphali": {"peanut"},
    "nut": {"peanut", "tree_nut"},
    "treenut": {"tree_nut"},
    "cashew": {"tree_nut"},
    "almond": {"tree_nut"},
    "walnut": {"tree_nut"},
    "pistachio": {"tree_nut"},
    "soya": {"soy"},
    "soybean": {"soy"},
    "tofu": {"soy"},
    "mayo": {"egg"},
    "mayonnaise": {"egg"},
    "prawn": {"shellfish"},
    "shrimp": {"shellfish"},
    "crab": {"shellfish"},
    "lobster": {"shellfish"},
    "crustacean": {"shellfish"},
    "seafood": {"shellfish", "fish"},
    "fish": {"fish"},  # not labelled in the menu data, so matched by dish name
}

DIET_WORDS = {
    "vegetarian": "veg",
    "nonvegetarian": "nonveg",
    "eggitarian": "eggetarian",
    "eggtarian": "eggetarian",
}
DIETS = {"veg", "eggetarian", "jain", "nonveg"}
ALLOWED_VEG_TYPES = {
    "veg": {"veg"},
    "jain": {"veg"},
    "eggetarian": {"veg", "egg"},
    "nonveg": {"veg", "egg", "nonveg"},
}


class DishFacts(Protocol):
    name: str
    veg_type: str
    jain_friendly: bool
    allergens: list[str]


@dataclass(frozen=True)
class Problem:
    code: str
    message: str


def normalize_diet(diet: str) -> str:
    key = re.sub(r"[^a-z]", "", str(diet).lower())
    key = DIET_WORDS.get(key, key)
    if key not in DIETS:
        raise ValueError(f"Diet must be one of: {', '.join(sorted(DIETS))}")
    return key


def normalize_allergens(words: list[str]) -> list[str]:
    """Map everyday words to dataset labels: 'milk' to dairy, 'nuts' to peanut and tree_nut."""
    found: set[str] = set()
    for word in words:
        key = re.sub(r"[^a-z]+", "_", word.lower()).strip("_")
        key = re.sub(r"_(allergy|allergies|free|products?)$", "", key)
        if key in ("", "none", "no", "nil"):
            continue
        whole = _lookup(key)
        # "cashew nuts" is not a known phrase, so fall back to its known words.
        parts = set().union(*(_lookup(part) for part in key.split("_")))
        found |= whole or parts or {key.removesuffix("s")}
    return sorted(found)


def _lookup(word: str) -> set[str]:
    word = word.replace("_", "").removesuffix("s")
    label = next((label for label in LABELLED if label.replace("_", "") == word), None)
    return {label} if label else ALLERGEN_WORDS.get(word, set())


def unverifiable(allergens: list[str]) -> list[str]:
    """Allergens the menu data has no label for, so safety cannot be promised."""
    return sorted(set(allergens) - LABELLED)


def dish_problem(dish: DishFacts, diet: str, allergens: list[str]) -> Problem | None:
    """Say why this person must not be served this dish, or None if the menu data allows it."""
    # Unlabelled allergens (such as fish) are matched against the dish name.
    name = dish.name.lower()
    hits = [
        allergen
        for allergen in sorted(set(allergens))
        if allergen in dish.allergens
        or (allergen not in LABELLED and allergen.replace("_", " ") in name)
    ]
    if hits:
        words = ", ".join(hits).replace("_", " ")
        return Problem("ALLERGEN_BLOCKED", f"{dish.name} contains {words}, which you avoid.")
    if dish.veg_type not in ALLOWED_VEG_TYPES[diet]:
        kind = {"egg": "contains egg", "nonveg": "is non-vegetarian"}[dish.veg_type]
        return Problem("DIET_BLOCKED", f"{dish.name} {kind}, which does not fit a {diet} diet.")
    if diet == "jain" and not dish.jain_friendly:
        return Problem("DIET_BLOCKED", f"{dish.name} is not Jain-friendly.")
    return None
