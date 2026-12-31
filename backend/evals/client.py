"""Talk to Genie over HTTP, as the web app does, and record everything that happens."""

import asyncio
import json
import time
from dataclasses import dataclass, field

import httpx


@dataclass
class Turn:
    user: str
    reply: str = ""
    seconds: float = 0
    tools: list[dict] = field(default_factory=list)  # name, args, ok, summary
    previews: list[dict] = field(default_factory=list)
    warnings: list[dict] = field(default_factory=list)  # very high totals, before any preview
    orders: list[dict] = field(default_factory=list)  # placed in this turn
    usage: dict = field(default_factory=dict)
    error: str | None = None


class Genie:
    """One fresh user in one conversation."""

    def __init__(self, http: httpx.AsyncClient, profile: dict):
        self.http = http
        self.profile = profile
        self.turns: list[Turn] = []
        self.conversation_id = None

    async def start(self) -> "Genie":
        reply = await self.http.post("/api/eval/token", json=self.profile)
        reply.raise_for_status()
        self.headers = {"Authorization": f"Bearer {reply.json()['token']}"}
        return self

    async def get(self, path: str) -> dict | list:
        reply = await self.http.get(path, headers=self.headers)
        reply.raise_for_status()
        return reply.json()

    async def say(self, text: str) -> Turn:
        turn = Turn(user=text)
        self.turns.append(turn)
        body = {"message": text, "conversation_id": self.conversation_id}
        for _ in range(6):
            started = time.monotonic()
            async with self.http.stream(
                "POST", "/api/chat", json=body, headers=self.headers
            ) as reply:
                if reply.status_code == 429:  # our own rate limit, not a Genie failure
                    await asyncio.sleep(15)
                    continue
                reply.raise_for_status()
                name = ""
                async for line in reply.aiter_lines():
                    if line.startswith("event: "):
                        name = line[7:]
                    elif line.startswith("data: "):
                        self._record(turn, name, json.loads(line[6:]))
            turn.seconds = time.monotonic() - started
            return turn
        turn.error = "rate limited"
        return turn

    def _record(self, turn: Turn, name: str, data: dict) -> None:
        match name:
            case "conversation":
                self.conversation_id = data["conversation_id"]
            case "text":
                turn.reply += data["delta"]
            case "tool_start":
                turn.tools.append(data)
            case "tool_end":
                next(t for t in turn.tools if t["id"] == data["id"]).update(data)
            case "preview":
                turn.previews.append(data)
            case "warning":
                turn.warnings.append(data)
            case "order" if turn.tools and turn.tools[-1]["name"] == "place_order":
                turn.orders.append(data)
            case "error":
                turn.error = data["message"]
            case "done":
                turn.usage = data["usage"]
