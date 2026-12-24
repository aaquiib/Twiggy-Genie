import json
from pathlib import Path
from types import SimpleNamespace

import pytest

from app.services.guardrails import dish_problem, normalize_allergens, normalize_diet

DISHES = [
    SimpleNamespace(**dish)
    for dish in json.loads(
        (Path(__file__).parent.parent / "data/dishes.json").read_text(encoding="utf-8")
    )
]


@pytest.mark.parametrize(
    ("words", "expected"),
    [
        (["Peanuts"], ["peanut"]),
        (["milk", "lactose"], ["dairy"]),
        (["cream", "yogurt"], ["dairy"]),
        (["mayonnaise"], ["egg"]),
        (["cashewnuts", "kaju"], ["tree_nut"]),
        (["मूंगफली", "दूध"], ["dairy", "peanut"]),
        (["花生"], ["花生"]),  # unknown script: kept, so the user is warned
        (["nuts"], ["peanut", "tree_nut"]),
        (["tree nuts"], ["tree_nut"]),
        (["shell-fish"], ["shellfish"]),
        (["cashew nuts"], ["tree_nut"]),
        (["gluten-free"], ["gluten"]),
        (["seafood"], ["fish", "shellfish"]),
        (["none", ""], []),
        (["sesame"], ["sesame"]),
    ],
)
def test_allergen_words(words, expected):
    assert normalize_allergens(words) == expected


@pytest.mark.parametrize(
    ("word", "expected"),
    [("Vegetarian", "veg"), ("non-veg", "nonveg"), ("Jain", "jain"), ("eggetarian", "eggetarian")],
)
def test_diet_words(word, expected):
    assert normalize_diet(word) == expected


@pytest.mark.parametrize(
    "allergen", ["dairy", "gluten", "peanut", "tree_nut", "soy", "egg", "shellfish"]
)
def test_no_dish_with_a_labelled_allergen_is_allowed(allergen):
    allowed = [d for d in DISHES if dish_problem(d, "nonveg", [allergen]) is None]
    assert allowed
    assert all(allergen not in dish.allergens for dish in allowed)


def test_fish_allergy_blocks_fish_by_name():
    allowed = [d.name for d in DISHES if dish_problem(d, "nonveg", ["fish"]) is None]
    assert allowed and not any("Fish" in name for name in allowed)


@pytest.mark.parametrize(
    ("diet", "types"),
    [("veg", {"veg"}), ("jain", {"veg"}), ("eggetarian", {"veg", "egg"})],
)
def test_diet_allows_only_matching_dishes(diet, types):
    allowed = [d for d in DISHES if dish_problem(d, diet, []) is None]
    assert {dish.veg_type for dish in allowed} == types
    if diet == "jain":
        assert all(dish.jain_friendly for dish in allowed)
