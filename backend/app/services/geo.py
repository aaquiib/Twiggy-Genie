"""Cities, distances and delivery estimates."""

import math

from app.config import get_settings
from app.errors import ServiceError

# Centre of each city's restaurants in the dataset.
CITY_CENTRES = {
    "Bengaluru": (12.968, 77.5871),
    "Chennai": (13.0689, 80.2747),
    "Delhi": (28.6225, 77.2146),
    "Hyderabad": (17.3892, 78.4804),
    "Mumbai": (19.059, 72.8782),
    "Pune": (18.5116, 73.8745),
}
CITY_ALIASES = {"bangalore": "Bengaluru", "bombay": "Mumbai", "madras": "Chennai"}
CITY_ALIASES |= {"new delhi": "Delhi", "poona": "Pune"}
MAX_KM_FROM_CENTRE = 40


def normalize_city(city: str) -> str:
    key = city.strip().lower()
    for name in CITY_CENTRES:
        if name.lower() == key:
            return name
    if key in CITY_ALIASES:
        return CITY_ALIASES[key]
    raise ValueError(f"Twiggy delivers only in: {', '.join(CITY_CENTRES)}")


def distance_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Straight-line distance (haversine formula)."""
    lat1, lng1, lat2, lng2 = map(math.radians, (lat1, lng1, lat2, lng2))
    h = (
        math.sin((lat2 - lat1) / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin((lng2 - lng1) / 2) ** 2
    )
    return 12742 * math.asin(math.sqrt(h))


def travel_minutes(lat1: float, lng1: float, lat2: float, lng2: float) -> int:
    settings = get_settings()
    road_km = distance_km(lat1, lng1, lat2, lng2) * settings.road_factor
    return math.ceil(road_km / settings.travel_speed_kmph * 60)


def resolve_location(city: str, lat: float | None, lng: float | None) -> tuple[float, float]:
    """Use the given point if it is in the city, or the city centre if none is given."""
    centre = CITY_CENTRES[city]
    if lat is None or lng is None:
        return centre
    if distance_km(lat, lng, *centre) > MAX_KM_FROM_CENTRE:
        raise ServiceError("LOCATION_OUTSIDE_CITY", f"That location is not in {city}.", status=422)
    return lat, lng
