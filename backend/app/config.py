import json
import os
from functools import lru_cache
from typing import Annotated

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str
    test_database_url: str | None = None
    jwt_secret: str = Field(min_length=32)
    login_token_days: int = 7
    eval_token_days: int = 60
    cors_origins: Annotated[list[str], NoDecode] = ["http://localhost:3000"]

    # Genie. The model is "provider:name", e.g. "google_genai:<model>" or "groq:<model>".
    llm_model: str | None = None
    llm_api_key: str | None = None
    llm_base_url: str | None = None  # for OpenAI-compatible services such as OpenRouter
    llm_reasoning: str | None = None  # OpenAI reasoning effort, e.g. "low"
    mcp_url: str = f"http://127.0.0.1:{os.getenv('PORT', '8000')}/mcp"
    chat_messages_per_day: int = 500  # across all users, to cap spending
    chat_messages_per_user: int = 100  # per day, so one user cannot use up the total
    chat_messages_per_minute: int = 30  # per client address

    # Genie's voice, from rumik.ai. Without a key, the browser's own voice is used.
    rumik_api_key: str | None = None
    voice_characters_per_day: int = 20_000  # across all users, about ₹10
    voice_characters_per_user: int = 6_000

    # Listening on calls: Whisper on Groq, or OpenAI (about ₹0.30 a minute) if Groq is busy.
    groq_api_key: str | None = None
    hearing_seconds_per_day: int = 1_200  # across all users
    hearing_seconds_per_user: int = 300

    # Order safety
    confirmation_ttl_minutes: int = 10
    reconfirm_above: int = 2000
    enforce_open_hours: bool = False

    # Delivery estimate
    road_factor: float = 1.3
    travel_speed_kmph: float = 25

    # Order simulator: seconds after placing when each status starts
    accepted_after: int = 20
    preparing_after: int = 120
    out_for_delivery_after: int = 210
    delivered_after: int = 330

    @property
    def openai_api_key(self) -> str | None:
        """The model's key, if it is an OpenAI key."""
        uses_openai = (self.llm_model or "").startswith("openai:") and not self.llm_base_url
        return self.llm_api_key if uses_openai else None

    @field_validator("cors_origins", mode="before")
    @classmethod
    def split_origins(cls, value: str | list[str]) -> list[str]:
        """Accept a JSON list or plain addresses separated by commas."""
        if isinstance(value, str):
            value = json.loads(value) if value.startswith("[") else value.split(",")
        return [origin.strip().rstrip("/") for origin in value if origin.strip()]

    @field_validator("database_url", "test_database_url")
    @classmethod
    def use_psycopg_driver(cls, url: str | None) -> str | None:
        if url is None:
            return None
        for prefix in ("postgresql://", "postgres://"):
            if url.startswith(prefix):
                return "postgresql+psycopg://" + url.removeprefix(prefix)
        return url


@lru_cache
def get_settings() -> Settings:
    return Settings()
