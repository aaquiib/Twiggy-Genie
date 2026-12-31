"""Shapes of data going in and out. REST and MCP share the output models."""

import uuid
from datetime import datetime
from typing import Annotated, Any, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    BeforeValidator,
    ConfigDict,
    EmailStr,
    Field,
    StringConstraints,
    model_validator,
)

from app.services.geo import normalize_city
from app.services.guardrails import normalize_allergens, normalize_diet

Diet = Annotated[Literal["veg", "eggetarian", "jain", "nonveg"], BeforeValidator(normalize_diet)]
Allergens = Annotated[
    list[Annotated[str, StringConstraints(max_length=40)]],
    Field(max_length=20),
    AfterValidator(normalize_allergens),
]
City = Annotated[str, AfterValidator(normalize_city)]
Budget = Annotated[int, Field(gt=0, le=100_000)]
Address = Annotated[str, StringConstraints(strip_whitespace=True, min_length=3, max_length=300)]
OrderStatus = Literal[
    "PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"
]


# --- Accounts ---


class ProfileIn(BaseModel):
    diet: Diet
    allergens: Allergens = []
    default_budget: Budget | None = None
    address: Address
    city: City
    lat: float | None = Field(None, ge=-90, le=90)
    lng: float | None = Field(None, ge=-180, le=180)


class ProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    diet: Diet
    allergens: list[str]
    default_budget: int | None
    address: str
    city: str
    lat: float
    lng: float


class SignupIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    profile: ProfileIn


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(max_length=128)


class EvalTokenIn(BaseModel):
    diet: Diet = "nonveg"
    allergens: Allergens = []
    city: City = "Bengaluru"
    budget: Budget | None = None

    @model_validator(mode="before")
    @classmethod
    def accept_loose_input(cls, data: Any) -> Any:
        """Test scripts may send null for "not set", one allergen as text, or a budget of 0."""
        if not isinstance(data, dict):
            return data
        data = {key: value for key, value in data.items() if value is not None}
        if isinstance(data.get("allergens"), str):
            data["allergens"] = data["allergens"].split(",")
        if isinstance(data.get("budget"), int | float):
            data["budget"] = int(data["budget"]) or None
        return data


class TokenOut(BaseModel):
    token: str


# --- Catalogue ---


class DishOut(BaseModel):
    dish_id: str
    name: str
    price: int = Field(description="Price in rupees")
    veg_type: str
    jain_friendly: bool
    spice_level: int = Field(description="0 (mild) to 5 (very hot)")
    allergens: list[str]
    rating: float
    prep_minutes: int
    eta_minutes: int = Field(description="Preparation plus travel time to the user's address")


class MenuDishOut(DishOut):
    can_order: bool = Field(description="False if the user's diet or allergens rule it out")
    blocked_reason: str | None = None


class RestaurantOut(BaseModel):
    restaurant_id: str
    name: str
    city: str
    cuisine: str
    rating: float
    price_band: int
    open_hours: str
    is_open: bool


class RestaurantResult(RestaurantOut):
    eta_minutes: int = Field(description="Fastest ETA among the matching dishes")
    matching_dishes: int
    dishes: list[DishOut] = Field(description="Best matches, not the full menu")


class SearchFilters(BaseModel):
    """The user's city, diet and allergens always apply on top of these."""

    query: str | None = Field(
        None, max_length=100, description="Dish, cuisine or restaurant words, e.g. 'paneer biryani'"
    )
    cuisine: str | None = Field(None, max_length=50, description="e.g. South Indian, Chinese")
    diet: Diet | None = Field(None, description="Stricter diet for this search only")
    exclude_allergens: Allergens = Field([], description="Extra allergens for this search only")
    max_price: int | None = Field(
        None, gt=0, description="Highest price per dish. Defaults to the user's budget."
    )
    min_rating: float | None = Field(None, ge=0, le=5, description="Lowest restaurant rating")
    max_eta: int | None = Field(None, gt=0, description="Longest delivery time in minutes")
    min_spice: int | None = Field(None, ge=0, le=5, description="Use 3 or more for spicy")
    max_spice: int | None = Field(None, ge=0, le=5, description="Use 1 or less for mild")
    sort: Literal["rating", "price", "eta", "spice"] = "rating"
    include_closed: bool = False
    limit: int = Field(5, ge=1, le=20, description="Number of restaurants to return")


class SearchOut(BaseModel):
    restaurants: list[RestaurantResult]
    total_restaurants: int
    total_dishes: int
    applied_filters: dict[str, str | int | float | list[str]]
    notes: list[str] = Field(description="Facts to tell the user, such as why nothing matched")


class MenuOut(BaseModel):
    restaurant: RestaurantOut
    can_deliver: bool = Field(description="False if closed or outside the user's city")
    dishes: list[MenuDishOut]
    notes: list[str]


# --- Cart and orders ---


class CartItemIn(BaseModel):
    dish_id: str
    quantity: int = Field(1, ge=1, le=50)


class QuantityIn(BaseModel):
    quantity: int = Field(ge=0, le=50)


class LineOut(BaseModel):
    dish_id: str
    name: str
    price: int
    quantity: int
    line_total: int


class CartOut(BaseModel):
    restaurant_id: str | None
    restaurant_name: str | None
    items: list[LineOut]
    total: int = Field(description="Cart total in rupees. There are no extra fees.")
    eta_minutes: int | None


class PreviewIn(BaseModel):
    max_total: Budget | None = None
    acknowledged_total: int | None = None


class PreviewOut(BaseModel):
    confirmation_id: str = Field(description="Pass to place_order only after the user says yes")
    expires_at: datetime
    cart: CartOut
    delivery_address: str
    needs_second_confirmation: bool
    warnings: list[str] = Field(description="Show these to the user")
    next_step: str = Field(description="What the assistant should do now")


class PlaceIn(BaseModel):
    confirmation_id: str


CallLanguage = Literal["english", "hindi", "hinglish"]


class ButtonIn(BaseModel):
    """A tap on an order summary. Unlike words, it needs no reading."""

    answer: Literal["yes", "no"]
    confirmation_id: Annotated[str, StringConstraints(max_length=100)]


class ChatIn(BaseModel):
    message: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]
    conversation_id: uuid.UUID | None = None
    call: CallLanguage | None = None  # set while the user is on a call with Genie
    button: ButtonIn | None = None  # set if the message comes from a summary's button


class SpeakIn(BaseModel):
    text: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=8000)]


class HeardOut(BaseModel):
    text: str  # empty if there were no words in the sound


class ChatMessageOut(BaseModel):
    role: Literal["user", "assistant"]
    text: str
    on_call: bool = False


class ChatOut(BaseModel):
    messages: list[ChatMessageOut]


class OrderEventOut(BaseModel):
    status: OrderStatus
    at: datetime


class OrderOut(BaseModel):
    order_id: uuid.UUID
    status: OrderStatus
    restaurant_id: str
    restaurant_name: str
    items: list[LineOut]
    total: int
    delivery_address: str
    eta_minutes: int
    placed_at: datetime
    history: list[OrderEventOut]
    can_cancel: bool
