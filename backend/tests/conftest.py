import asyncio
import os

import httpx
import pytest

from app.config import Settings

# Tests must never run on real data, so switch databases before the app is imported.
# Parallel workers inherit the switched address, so only the main process compares them.
settings = Settings()
is_worker = "PYTEST_XDIST_WORKER" in os.environ
same_database = settings.test_database_url in (settings.database_url, os.getenv("DATABASE_URL"))
if not settings.test_database_url or (same_database and not is_worker):
    raise RuntimeError("Set TEST_DATABASE_URL to a separate test database")
os.environ["DATABASE_URL"] = settings.test_database_url


def pytest_asyncio_loop_factories(config, item):
    return {"selector": asyncio.SelectorEventLoop}  # psycopg needs this on Windows


@pytest.fixture
async def anonymous():
    from app.main import app

    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        yield client


@pytest.fixture
async def make_user(anonymous):
    """Create a fresh user through the eval endpoint and return a logged-in client."""
    clients = []

    async def make(diet="nonveg", allergens=(), city="Bengaluru", budget=None):
        from app.main import app

        body = {"diet": diet, "allergens": list(allergens), "city": city, "budget": budget}
        token = (await anonymous.post("/api/eval/token", json=body)).json()["token"]
        client = httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://test",
            headers={"Authorization": f"Bearer {token}"},
        )
        clients.append(client)
        return client

    yield make
    for client in clients:
        await client.aclose()
