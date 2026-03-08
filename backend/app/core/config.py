"""Application settings."""

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime configuration loaded from environment variables."""

    cors_origins: list[str] = ["http://localhost:5173"]
    csharp_tracer_base_url: str = "http://localhost:8080"
    csharp_tracer_timeout_seconds: float = 15.0
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
