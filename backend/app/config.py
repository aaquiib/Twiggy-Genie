from functools import lru_cache

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str
    test_database_url: str | None = None
    jwt_secret: str = Field(min_length=32)
    login_token_days: int = 7
    eval_token_days: int = 60
    cors_origins: list[str] = ["http://localhost:3000"]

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
