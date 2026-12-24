import time
from collections import defaultdict, deque
from typing import Annotated

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.db import get_session
from app.errors import ServiceError
from app.models import User
from app.services.accounts import user_from_token

# "function" gives the connection back before the reply is sent. Otherwise every open chat or order
# stream would keep one, and a few dozen of them would block the whole server.
Session = Annotated[AsyncSession, Depends(get_session, scope="function")]
bearer = HTTPBearer(auto_error=False)


async def current_user(
    session: Session,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> User:
    user = await user_from_token(session, credentials.credentials) if credentials else None
    if user is None:
        raise ServiceError("UNAUTHORIZED", "Log in to continue.", status=401)
    return user


CurrentUser = Annotated[User, Depends(current_user)]


class RateLimit:
    """Limit calls per client address per minute. Kept in memory: we run one server process."""

    def __init__(self, per_minute: int):
        self.per_minute = per_minute
        self.calls: dict[str, deque[float]] = defaultdict(deque)

    def __call__(self, request: Request) -> None:
        now = time.monotonic()
        if len(self.calls) > 10_000:
            self.calls.clear()
        calls = self.calls[request.client.host if request.client else "unknown"]
        while calls and calls[0] < now - 60:
            calls.popleft()
        if len(calls) >= self.per_minute:
            raise ServiceError("RATE_LIMITED", "Too many requests. Try again soon.", status=429)
        calls.append(now)
