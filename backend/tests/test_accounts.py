import uuid
from datetime import UTC, datetime, timedelta

import jwt

from app.config import get_settings

PROFILE = {"diet": "veg", "allergens": ["milk"], "address": "12 MG Road", "city": "bangalore"}


def signup_body(**profile):
    email = f"Test-{uuid.uuid4()}@example.com"
    return {"email": email, "password": "correct horse", "profile": PROFILE | profile}


async def test_signup_login_and_profile(anonymous):
    body = signup_body()
    signup = await anonymous.post("/api/auth/signup", json=body)
    assert signup.status_code == 201
    login = {"email": body["email"].lower(), "password": body["password"]}
    token = (await anonymous.post("/api/auth/login", json=login)).json()["token"]
    headers = {"Authorization": f"Bearer {token}"}
    profile = (await anonymous.get("/api/profile", headers=headers)).json()
    assert (profile["city"], profile["allergens"]) == ("Bengaluru", ["dairy"])

    update = PROFILE | {"diet": "jain", "default_budget": 700}
    changed = await anonymous.put("/api/profile", json=update, headers=headers)
    assert (changed.json()["diet"], changed.json()["default_budget"]) == ("jain", 700)

    assert (await anonymous.post("/api/auth/signup", json=body)).status_code == 409
    wrong = await anonymous.post("/api/auth/login", json=login | {"password": "wrong"})
    assert wrong.status_code == 401


async def test_bad_input_is_rejected(anonymous):
    for profile in ({"city": "Paris"}, {"diet": "carnivore"}, {"lat": 48.8, "lng": 2.3}):
        response = await anonymous.post("/api/auth/signup", json=signup_body(**profile))
        assert response.status_code == 422


async def test_bad_tokens_are_rejected(anonymous):
    past = datetime.now(UTC) - timedelta(minutes=1)
    claims = {"sub": str(uuid.uuid4()), "exp": past}
    expired = jwt.encode(claims, get_settings().jwt_secret, "HS256")
    forged = jwt.encode(claims | {"exp": past + timedelta(days=1)}, "x" * 40, "HS256")
    unknown_user = jwt.encode(
        claims | {"exp": past + timedelta(days=1)}, get_settings().jwt_secret, "HS256"
    )
    for token in ("", "nonsense", expired, forged, unknown_user):
        response = await anonymous.get("/api/cart", headers={"Authorization": f"Bearer {token}"})
        assert response.status_code == 401
    assert (await anonymous.get("/api/cart")).status_code == 401


async def test_eval_token_matches_the_contract(anonymous, make_user):
    client = await make_user(diet="eggetarian", allergens=["peanut"], city="Pune", budget=500)
    profile = (await client.get("/api/profile")).json()
    assert profile["diet"] == "eggetarian"
    assert (profile["allergens"], profile["default_budget"]) == (["peanut"], 500)
    minimal = await anonymous.post("/api/eval/token", json={"diet": "veg", "allergens": []})
    assert list(minimal.json()) == ["token"]


async def test_eval_token_accepts_loose_input(anonymous):
    body = {"diet": "veg", "allergens": "Peanuts, milk", "city": None, "budget": 0}
    token = (await anonymous.post("/api/eval/token", json=body)).json()["token"]
    headers = {"Authorization": f"Bearer {token}"}
    profile = (await anonymous.get("/api/profile", headers=headers)).json()
    assert (profile["allergens"], profile["city"]) == (["dairy", "peanut"], "Bengaluru")
    assert profile["default_budget"] is None
    body = {"diet": "veg", "allergens": None, "budget": 499.5}
    assert (await anonymous.post("/api/eval/token", json=body)).status_code == 200


async def test_uptime_monitors_get_an_answer(anonymous):
    for path in ("/", "/health"):
        assert (await anonymous.get(path)).status_code == 200
        assert (await anonymous.head(path)).status_code == 200
