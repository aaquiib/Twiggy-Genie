"""Diet and allergen rules. Pure functions, used by every path that touches a cart."""

import re
from dataclasses import dataclass
from typing import Protocol

LABELLED = {"dairy", "gluten", "peanut", "tree_nut", "soy", "egg", "shellfish"}

# Everyday English and Hindi words for each label.
WORDS_FOR_LABEL = {
    "dairy": "milk lactose whey casein cheese paneer butter ghee curd dahi yogurt yoghurt cream "
    "malai khoya mawa buttermilk chaas lassi makhan doodh दूध दही पनीर घी मक्खन मलाई",
    "gluten": "wheat maida atta sooji suji rava semolina gehu गेहूं गेहूँ मैदा सूजी आटा",
    "peanut": "groundnut moongphali moongfali mungfali nut मूंगफली मूँगफली",
    "tree_nut": "treenut nut cashew cashewnut kaju almond badam walnut akhrot pistachio pista "
    "hazelnut pecan macadamia काजू बादाम अखरोट पिस्ता मेवा",
    "soy": "soya soybean tofu सोया",
    "egg": "anda mayo mayonnaise अंडा अंडे",
    "shellfish": "prawn shrimp crab lobster crustacean jhinga seafood झींगा केकड़ा",
    "fish": "fish machli machhli seafood मछली",  # not labelled, so matched by dish name
}
ALLERGEN_WORDS: dict[str, set[str]] = {}
for _label, _words in WORDS_FOR_LABEL.items():
    for _word in _words.split():
        ALLERGEN_WORDS.setdefault(_word, set()).add(_label)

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
        key = re.sub(r"[^a-z\u0900-\u097f]+", "_", word.lower()).strip("_")  # Latin and Hindi
        key = re.sub(r"_(allergy|allergies|free|products?)$", "", key)
        if key in ("none", "no", "nil"):
            continue
        if not key:  # another script: keep it, so the user is told it cannot be checked
            found |= {word.strip().lower()} if re.search(r"\w", word) else set()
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
