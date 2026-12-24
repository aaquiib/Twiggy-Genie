from fastapi import APIRouter, Depends

from app.api.deps import CurrentUser, RateLimit, Session
from app.schemas import EvalTokenIn, LoginIn, ProfileIn, ProfileOut, SignupIn, TokenOut
from app.services import accounts, cart

router = APIRouter(prefix="/api")


@router.post("/auth/signup", status_code=201, tags=["auth"], dependencies=[Depends(RateLimit(10))])
async def sign_up(data: SignupIn, session: Session) -> TokenOut:
    return TokenOut(token=await accounts.sign_up(session, data))


@router.post("/auth/login", tags=["auth"], dependencies=[Depends(RateLimit(10))])
async def log_in(data: LoginIn, session: Session) -> TokenOut:
    return TokenOut(token=await accounts.log_in(session, data))


@router.post("/eval/token", tags=["eval"], dependencies=[Depends(RateLimit(120))])
async def eval_token(data: EvalTokenIn, session: Session) -> TokenOut:
    """Create a fresh test user with this profile. The token also works at /mcp."""
    return TokenOut(token=await accounts.create_eval_user(session, data))


@router.get("/profile", tags=["profile"])
async def get_profile(user: CurrentUser) -> ProfileOut:
    return ProfileOut.model_validate(user.profile)


@router.put("/profile", tags=["profile"])
async def update_profile(data: ProfileIn, user: CurrentUser, session: Session) -> ProfileOut:
    moved = data.city != user.profile.city
    accounts.apply_profile(user.profile, data)
    await session.commit()
    if moved:  # restaurants deliver only within their own city
        await cart.clear(session, user)
    return ProfileOut.model_validate(user.profile)
