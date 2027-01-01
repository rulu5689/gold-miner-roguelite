"""Application settings (read from environment variables)."""

import os
import re
from dataclasses import dataclass, field
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[2]


def _split(value: str) -> list[str]:
    return [item.strip() for item in value.split(",") if item.strip()]


def _database_url(value: str) -> str | None:
    """The address in what was pasted: hosts also show it in quotes or as `psql 'postgresql://...'`."""
    if not value.strip():
        return None
    if postgres := re.search(r"postgres(ql)?(\+\w+)?://[^\s'\"]+", value):
        return postgres.group()
    if "://" not in value:  # don't repeat the value: it may hold a password, and this ends up in logs
        raise ValueError("DATABASE_URL isn't a database address. It should look like postgresql://user:password@host/name")
    return value.strip()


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
    database_url: str | None = field(default_factory=lambda: _database_url(os.getenv("DATABASE_URL", f"sqlite:///{BACKEND_DIR / 'saves.db'}")))

    #: Opens the page with the play statistics (/play/report) when published. Without it, the page isn't there.
    report_password: str | None = field(default_factory=lambda: os.getenv("REPORT_PASSWORD", "").strip() or None, repr=False)

    @property
    def published(self) -> bool:
        """The version for players, which serves the built game: no practice levels, API docs or work-in-progress lists."""
        return self.static_dir is not None


settings = Settings()
