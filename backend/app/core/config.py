"""Application settings (read from environment variables)."""

import os
from dataclasses import dataclass, field
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[2]


def _split(value: str) -> list[str]:
    return [item.strip() for item in value.split(",") if item.strip()]


@dataclass(frozen=True)
class Settings:
    app_name: str = "One More Rock API"
    version: str = "0.1.0"
    cors_origins: list[str] = field(
        default_factory=lambda: _split(
            os.getenv("CORS_ORIGINS", "http://localhost:5180,http://127.0.0.1:5180")
        )
    )
    #: The built game (frontend/dist). When set, the backend serves it too, as the published game does.
    static_dir: str | None = field(default_factory=lambda: os.getenv("STATIC_DIR") or None)
    #: Saved runs and save codes: a file next to the code by default, a Postgres address when published.
    #: Empty: nothing survives a restart.
    database_url: str | None = field(default_factory=lambda: os.getenv("DATABASE_URL", f"sqlite:///{BACKEND_DIR / 'saves.db'}").strip() or None)


settings = Settings()
