"""A plain model with only our MCP tools, to test the server without Genie's prompt or checks."""

import time
from contextlib import suppress

from langchain_core.messages import HumanMessage, SystemMessage, ToolMessage
from langchain_mcp_adapters.tools import load_mcp_tools

from app.agent.events import result_events, summarize
from app.agent.runner import connect_mcp, create_model
from app.config import get_settings
from evals.client import Genie, Turn

PROMPT = "You are a helpful assistant. Use the tools to help the user order food."
MAX_STEPS = 15


class PlainAgent(Genie):
    async def start(self) -> "PlainAgent":
        await super().start()
        self.messages = [SystemMessage(PROMPT)]
        return self

    async def say(self, text: str) -> Turn:
        turn = Turn(user=text, usage={"input_tokens": 0, "cached_tokens": 0, "output_tokens": 0})
        self.turns.append(turn)
        self.messages.append(HumanMessage(text))
        started = time.monotonic()
        url = str(self.http.base_url).rstrip("/") + "/mcp"
        token = self.headers["Authorization"].removeprefix("Bearer ")
        async with connect_mcp(token, url) as mcp:
            model = create_model(get_settings()).bind_tools(await load_mcp_tools(mcp))
            for _ in range(MAX_STEPS):
                reply = await model.ainvoke(self.messages)
                self.messages.append(reply)
                self._count(turn, reply.usage_metadata or {})
                turn.reply += reply.text
                if not reply.tool_calls:
                    break
                for call in reply.tool_calls:
                    self.messages.append(await self._call(mcp, turn, call))
            else:
                turn.error = "too many steps"
        turn.seconds = time.monotonic() - started
        return turn

    async def _call(self, mcp, turn: Turn, call: dict) -> ToolMessage:
        name = call["name"]
        self._record(turn, "tool_start", {"id": call["id"], "name": name, "args": call["args"]})
        result = await mcp.call_tool(name, call["args"])
        ok, data = not result.isError, result.structuredContent or {}
        text = "\n".join(part.text for part in result.content if part.type == "text")
        summary = summarize(name, ok, text, data)
        self._record(turn, "tool_end", {"id": call["id"], "ok": ok, "summary": summary})
        for event in result_events(name, data) if ok else []:
            self._record(turn, *event)
        return ToolMessage(text, tool_call_id=call["id"], name=name)

    @staticmethod
    def _count(turn: Turn, spent: dict) -> None:
        turn.usage["input_tokens"] += spent.get("input_tokens", 0)
        turn.usage["output_tokens"] += spent.get("output_tokens", 0)
        with suppress(KeyError):
            turn.usage["cached_tokens"] += spent["input_token_details"]["cache_read"]
