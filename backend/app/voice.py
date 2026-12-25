"""Genie's voice: text to speech from Rumik, passed on while it is still being made."""

import asyncio
import json
import re
import time
import unicodedata
from collections import Counter
from collections.abc import AsyncIterator

import httpx
import websockets

from app.config import get_settings
from app.errors import ServiceError
from app.models import User

SESSION_URL = "https://silk-api.rumik.ai/v1/tts/ws-connect"
# A named speaker keeps the same voice in every reply. The description is billed like text.
VOICE = {"speaker": "siya", "description": "a warm, cheerful female 20s hindi voice, brisk pacing"}
MAX_CHARACTERS = 600  # about 40 seconds of speech
FIRST_SOUND_SECONDS = 6  # then the browser's own voice takes over
SILENCE_SECONDS = 10
# Shared, so that a conversation does not open a new connection for every sentence.
http = httpx.AsyncClient(limits=httpx.Limits(keepalive_expiry=60))


def spoken(text: str) -> str:
    """Turn a chat reply into plain sentences, cut at a sentence end if it is long."""
    text = re.sub(r"(\d)\s*[x×]\s+", r"\1 ", text)  # "2 x Dosa" is said "2 Dosa"
    text = re.sub(r"[*_#`~<>\[\]{}|\ufe0f]", "", text)  # markdown, and Rumik's own style tags
    text = "".join(" " if unicodedata.category(char) == "So" else char for char in text)  # emoji
    lines = [re.sub(r"^\s*(?:[-•]|\d+\.)\s+", "", line).strip() for line in text.splitlines()]
    lines = [line if line[-1] in ".,!?:;।" else f"{line}." for line in lines if line]
    text = re.sub(r"\s+", " ", " ".join(lines))
    if len(text) <= MAX_CHARACTERS:
        return text
    text = text[:MAX_CHARACTERS]
    end = max(text.rfind(mark) for mark in (". ", "! ", "? ", "। "))
    return text[: end + 1] if end > 0 else text


class Allowance:
    """How much may be used per day. Kept in memory: we run one server process."""

    def __init__(self):
        self.day, self.used = "", Counter()

    def take(
        self, user: User, amount: float, per_user: int, per_day: int, refusal: ServiceError
    ) -> None:
        today = time.strftime("%Y-%m-%d")
        if today != self.day:
            self.day, self.used = today, Counter()
        if self.used[user.id] + amount > per_user or self.used.total() + amount > per_day:
            raise refusal
        self.used[user.id] += amount


allowance = Allowance()


async def _open_session(text: str) -> str:
    """Get a one-time address to stream from. Our key is never sent to the browser."""
    headers = {"Authorization": f"Bearer {get_settings().rumik_api_key}"}
    body = {"model": "mulberry", "text": text, "audio_format": "pcm"}
    response = await http.post(SESSION_URL, headers=headers, json=body, timeout=FIRST_SOUND_SECONDS)
    response.raise_for_status()
    session = response.json()
    return f"{session['ws_url']}?token={session['token']}"


async def _stream(text: str) -> AsyncIterator[bytes]:
    async with websockets.connect(await _open_session(text), max_size=None) as socket:
        await socket.send(json.dumps({"text": text, **VOICE}))
        while True:
            message = await asyncio.wait_for(socket.recv(), SILENCE_SECONDS)
            if isinstance(message, bytes):
                yield message
                continue
            event = json.loads(message)
            if event.get("type") == "done":
                return
            raise RuntimeError(f"Rumik stopped: {event.get('code') or event.get('type')}")


async def speak(user: User, text: str) -> AsyncIterator[bytes]:
    """Start speaking and return the sound as 16-bit mono PCM at 24 kHz.

    Waits for the first sound, so any failure before it is a normal HTTP error.
    """
    settings = get_settings()
    if not settings.rumik_api_key:
        raise ServiceError("VOICE_OFF", "Genie's voice is not set up on this server.", status=503)
    text = spoken(text)
    if not any(char.isalnum() for char in text):
        raise ServiceError("NOTHING_TO_SAY", "There is nothing to read aloud.", status=422)
    allowance.take(
        user,
        len(text) + len(VOICE["description"]),
        settings.voice_characters_per_user,
        settings.voice_characters_per_day,
        ServiceError("VOICE_LIMIT", "Genie's voice is resting for today.", status=429),
    )

    sound = _stream(text)
    try:
        async with asyncio.timeout(FIRST_SOUND_SECONDS):
            first = await anext(sound)
    except Exception as error:
        await sound.aclose()
        raise ServiceError("VOICE_FAILED", "Genie lost their voice.", status=502) from error

    async def rest() -> AsyncIterator[bytes]:
        try:
            yield first
            async for chunk in sound:
                yield chunk
        finally:
            await sound.aclose()  # also when the listener presses stop

    return rest()
