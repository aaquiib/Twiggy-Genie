"""Speech to text for calls with Genie: Whisper on Groq, with OpenAI as the backup."""

import logging
import re
import unicodedata

import httpx

from app.config import get_settings
from app.errors import ServiceError
from app.models import User
from app.schemas import CallLanguage
from app.voice import Allowance, http

log = logging.getLogger(__name__)
GROQ_URL = "https://api.groq.com/openai/v1/audio/transcriptions"
GROQ_MODEL = "whisper-large-v3"  # the turbo version makes more mistakes
OPENAI_URL = "https://api.openai.com/v1/audio/transcriptions"
OPENAI_MODEL = "gpt-4o-mini-transcribe"
WAIT_SECONDS = 5
SAMPLE_RATE = 16_000
BYTES_PER_SECOND = SAMPLE_RATE * 2
MAX_SECONDS = 26  # the web app sends what it has after 24
MIN_SECONDS = 0.2
# Speech models invent whole sentences from noise. OpenAI's repeats its hint instead, so when
# the hint comes back, nobody spoke. A longer hint about food made it invent food orders.
# Hindi letters in the hint also stop it from writing Hindi in Urdu letters.
HINT = "नमस्ते।"
SILENCE = "झाल"  # not a word anyone orders with: Whisper writes it when nobody spoke
LETTERS = re.compile(r"[a-z0-9\u0900-\u097f]", re.I)

allowance = Allowance()


def _words(text: str) -> str:
    return re.sub(r"[\s.,!?।]+", " ", text).strip()


def clean(text: str) -> str:
    """What was said, or nothing if there are no words or only unexpected letters."""
    text = unicodedata.normalize("NFC", text).strip()
    letters = [char for char in text if char.isalnum()]
    return text if letters and all(LETTERS.match(char) for char in letters) else ""


def _wav(pcm: bytes) -> bytes:
    """Put the header of a WAV file in front of raw 16-bit mono sound."""
    size = len(pcm).to_bytes(4, "little")
    return b"".join(
        [
            b"RIFF" + (len(pcm) + 36).to_bytes(4, "little") + b"WAVEfmt ",
            (16).to_bytes(4, "little") + (1).to_bytes(2, "little") + (1).to_bytes(2, "little"),
            SAMPLE_RATE.to_bytes(4, "little") + BYTES_PER_SECOND.to_bytes(4, "little"),
            (2).to_bytes(2, "little") + (16).to_bytes(2, "little") + b"data" + size + pcm,
        ]
    )


async def _ask_groq(sound: bytes, language: CallLanguage) -> str:
    reply = await _post(
        GROQ_URL,
        get_settings().groq_api_key,
        sound,
        model=GROQ_MODEL,
        language="en" if language == "english" else "hi",
        response_format="verbose_json",
    )
    # Whisper also invents words from noise, but says how sure it is that somebody spoke.
    text = "".join(
        part["text"]
        for part in reply["segments"]
        if part["no_speech_prob"] < 0.6 and part["avg_logprob"] > -1
    )
    return "" if _words(text) == SILENCE else text


async def _ask_openai(sound: bytes, language: CallLanguage) -> str:
    key = get_settings().openai_api_key
    reply = await _post(OPENAI_URL, key, sound, model=OPENAI_MODEL, prompt=HINT)
    return "" if _words(reply["text"]) == _words(HINT) else reply["text"]


async def _post(url: str, key: str, sound: bytes, **options: str) -> dict:
    response = await http.post(
        url,
        headers={"Authorization": f"Bearer {key}"},
        data=options,
        files={"file": ("speech.wav", _wav(sound), "audio/wav")},
        timeout=WAIT_SECONDS,
    )
    response.raise_for_status()
    return response.json()


async def _transcribe(sound: bytes, language: CallLanguage) -> str:
    """Ask Groq, then OpenAI if Groq is busy: its free plan allows 10 requests a minute."""
    settings = get_settings()
    if settings.groq_api_key:
        try:
            return await _ask_groq(sound, language)
        except (httpx.HTTPError, KeyError, ValueError) as error:
            log.warning("Groq did not answer: %s", type(error).__name__)
            if not settings.openai_api_key:
                raise
    return await _ask_openai(sound, language)


async def hear(user: User, pcm: bytes, language: CallLanguage) -> str:
    """Turn raw 16-bit mono sound at 16 kHz into text. Empty if there were no words in it."""
    settings = get_settings()
    if not (settings.groq_api_key or settings.openai_api_key):
        raise ServiceError("HEARING_OFF", "Genie cannot listen on this server.", status=503)
    seconds = len(pcm) / BYTES_PER_SECOND
    if len(pcm) % 2 or not MIN_SECONDS <= seconds <= MAX_SECONDS:
        raise ServiceError("BAD_SOUND", "Send up to 26 seconds of 16-bit sound.", status=422)
    allowance.take(
        user,
        seconds,
        settings.hearing_seconds_per_user,
        settings.hearing_seconds_per_day,
        ServiceError("HEARING_LIMIT", "Genie has listened enough for today.", status=429),
    )
    try:
        return clean(await _transcribe(pcm, language))
    except (httpx.HTTPError, KeyError, ValueError) as error:
        raise ServiceError("HEARING_FAILED", "Genie did not catch that.", status=502) from error
