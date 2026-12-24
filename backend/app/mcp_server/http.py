"""Serve the MCP server at /mcp and require a user's bearer token on every request."""

from mcp.server.fastmcp import FastMCP
from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.routing import Route
from starlette.types import ASGIApp, Receive, Scope, Send

from app.db import SessionLocal
from app.services.accounts import user_from_token


class RequireUser:
    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        scheme, _, token = Request(scope).headers.get("authorization", "").partition(" ")
        user = None
        if scheme.lower() == "bearer" and token:
            async with SessionLocal() as session:
                user = await user_from_token(session, token.strip())
        if user is None:
            response = JSONResponse(
                {"error": "invalid_token", "message": "Send a valid Twiggy bearer token."},
                status_code=401,
                headers={"WWW-Authenticate": "Bearer"},
            )
            return await response(scope, receive, send)
        scope["user_id"] = user.id  # tools read the user from here, never from their arguments
        await self.app(scope, receive, send)


def mcp_routes(mcp: FastMCP) -> list[Route]:
    mcp.streamable_http_app()  # creates the session manager
    endpoint = RequireUser(mcp.session_manager.handle_request)
    # Both spellings are served directly, because some clients drop the token on a redirect.
    return [Route("/mcp", endpoint=endpoint), Route("/mcp/", endpoint=endpoint)]
