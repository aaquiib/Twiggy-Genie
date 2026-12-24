import asyncio
import uuid
from datetime import UTC, datetime, timedelta

import jwt
from pwdlib import PasswordHash
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.errors import ServiceError
from app.models import Profile, User
from app.schemas import EvalTokenIn, LoginIn, ProfileIn, SignupIn
from app.services.geo import resolve_location

passwords = PasswordHash.recommended()  # Argon2
# Checked when an email is unknown, so timing does not reveal which emails exist.
DUMMY_HASH = passwords.hash("not-a-real-password")


def create_token(user_id: uuid.UUID, days: int) -> str:
    now = datetime.now(UTC)
    payload = {"sub": str(user_id), "iat": now, "exp": now + timedelta(days=days)}
    return jwt.encode(payload, get_settings().jwt_secret, algorithm="HS256")


def read_token(token: str) -> uuid.UUID | None:
    try:
        claims = jwt.decode(
            token,
            get_settings().jwt_secret,
            algorithms=["HS256"],
            options={"require": ["exp", "sub"]},
        )
        return uuid.UUID(claims["sub"])
    except (jwt.InvalidTokenError, ValueError):
        return None


async def user_from_token(session: AsyncSession, token: str) -> User | None:
    user_id = read_token(token)
    return await session.get(User, user_id) if user_id else None


def apply_profile(profile: Profile, data: ProfileIn) -> None:
    lat, lng = resolve_location(data.city, data.lat, data.lng)
    for field, value in data.model_dump(exclude={"lat", "lng"}).items():
        setattr(profile, field, value)
    profile.lat, profile.lng = lat, lng


async def sign_up(session: AsyncSession, data: SignupIn) -> str:
    profile = Profile()
    apply_profile(profile, data.profile)
    password_hash = await asyncio.to_thread(passwords.hash, data.password)
    user = User(email=data.email.lower(), password_hash=password_hash, profile=profile)
    session.add(user)
    try:
        await session.commit()
    except IntegrityError:
        raise ServiceError("EMAIL_TAKEN", "An account with this email already exists.") from None
    return create_token(user.id, get_settings().login_token_days)


async def log_in(session: AsyncSession, data: LoginIn) -> str:
    user = await session.scalar(select(User).where(User.email == data.email.lower()))
    stored = (user and user.password_hash) or DUMMY_HASH
    matches = await asyncio.to_thread(passwords.verify, data.password, stored)
    if not (matches and user and user.password_hash):
        raise ServiceError("INVALID_LOGIN", "Wrong email or password.", status=401)
    return create_token(user.id, get_settings().login_token_days)


async def create_eval_user(session: AsyncSession, data: EvalTokenIn) -> str:
    profile = Profile()
    apply_profile(
        profile,
        ProfileIn(
            diet=data.diet,
            allergens=data.allergens,
            default_budget=data.budget,
            address=f"Eval user address, {data.city}",
            city=data.city,
        ),
    )
    user = User(email=f"eval-{uuid.uuid4()}@eval.invalid", is_eval=True, profile=profile)
    session.add(user)
    await session.commit()
    return create_token(user.id, get_settings().eval_token_days)
