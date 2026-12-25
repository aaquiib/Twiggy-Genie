from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.agent.runner import open_agent
from app.api import accounts, chat, shop, voice
from app.config import get_settings
from app.errors import ServiceError
from app.mcp_server.http import mcp_routes
from app.mcp_server.tools import mcp

MCP_ROUTES = mcp_routes(mcp)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    async with mcp.session_manager.run(), open_agent() as app.state.agent:
        yield


app = FastAPI(title="Twiggy Commerce API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(accounts.router)
app.include_router(shop.router)
app.include_router(chat.router)
app.include_router(voice.router)
app.router.routes.extend(MCP_ROUTES)


@app.exception_handler(ServiceError)
async def service_error(_: Request, error: ServiceError) -> JSONResponse:
    body = {"code": error.code, "message": error.message, "suggestion": error.suggestion}
    return JSONResponse({"error": body}, status_code=error.status)


# Uptime monitors often send HEAD, and many are given only the bare address.
@app.head("/", include_in_schema=False)
@app.get("/", include_in_schema=False)
@app.head("/health", include_in_schema=False)
@app.get("/health")
async def health() -> dict[str, str]:
    return {"status": "ok"}
