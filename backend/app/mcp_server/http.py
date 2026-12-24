"""Serve the MCP server at /mcp and require a user's bearer token on every request."""

from mcp.server.fastmcp import FastMCP
from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.routing import Route
from starlette.types import ASGIApp, Receive, Scope, Send

from app.services.accounts import read_token


class RequireUser:
    def __init__(self, app: ASGIApp):
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        scheme, _, token = Request(scope).headers.get("authorization", "").partition(" ")
        # The signature proves who this is. Each tool then loads the user from the database, so
        # checking there too would only make every request slower.
        user_id = read_token(token.strip()) if scheme.lower() == "bearer" else None
        if user_id is None:
            response = JSONResponse(
                {"error": "invalid_token", "message": "Send a valid Twiggy bearer token."},
                status_code=401,
                headers={"WWW-Authenticate": "Bearer"},
            )
            return await response(scope, receive, send)
        scope["user_id"] = user_id  # tools read the user from here, never from their arguments
        await self.app(scope, receive, send)


def mcp_routes(mcp: FastMCP) -> list[Route]:
    mcp.streamable_http_app()  # creates the session manager
    endpoint = RequireUser(mcp.session_manager.handle_request)
    # Both spellings are served directly, because some clients drop the token on a redirect.
    return [Route("/mcp", endpoint=endpoint), Route("/mcp/", endpoint=endpoint)]
