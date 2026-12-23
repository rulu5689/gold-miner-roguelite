"""The database for saved runs and save codes: a file (SQLite) while developing, Postgres when published.

It only stores text under a key; what's in it is up to run_store.py and player_service.py. When the
database can't be reached, calls fail fast with StorageError for a while instead of making every
request wait for it, so the game can carry on without.
"""

import logging
import time
from collections.abc import Callable
from threading import Lock
from typing import TypeVar

from sqlalchemy import Column, Connection, Float, MetaData, String, Table, Text, create_engine, delete, make_url, select, text
from sqlalchemy.exc import SQLAlchemyError

log = logging.getLogger("uvicorn.error")
T = TypeVar("T")

DAY = 24 * 3600
#: Runs nobody continued for this long are dropped, and so are the oldest ones above this many (about 15 KB each).
KEEP_RUNS_SECONDS = 30 * DAY
MAX_RUNS = 20_000
#: Save codes nobody used for this long are dropped.
KEEP_SAVES_SECONDS = 365 * DAY
CLEAN_EVERY_SECONDS = 3600
#: After a failure, leave the database alone this long.
REST_SECONDS = 10

_metadata = MetaData()
_runs = Table("runs", _metadata, Column("id", String(64), primary_key=True), Column("data", Text, nullable=False), Column("updated_at", Float, nullable=False, index=True))
_saves = Table("saves", _metadata, Column("id", String(64), primary_key=True), Column("data", Text, nullable=False), Column("updated_at", Float, nullable=False, index=True))


class StorageError(Exception):
    """The database can't be reached right now."""


class Database:
    def __init__(self, url: str, clock: Callable[[], float] = time.time) -> None:
        parsed = make_url(url.replace("postgres://", "postgresql://", 1))
        options: dict = {}
        if parsed.get_backend_name() == "postgresql":
            parsed = parsed.set(drivername="postgresql+psycopg")
            # No server-side prepared statements: hosted databases often put a connection pooler in between.
            options = {"pool_size": 5, "max_overflow": 5, "pool_timeout": 5, "connect_args": {"connect_timeout": 5, "prepare_threshold": None}}
        # pre_ping: databases that fall asleep drop their connections. Every call is one statement, so autocommit.
        self._engine = create_engine(parsed, pool_pre_ping=True, isolation_level="AUTOCOMMIT", **options)
        self._clock = clock
        self._ready = False
        self._preparing = Lock()
        self._rest_until = 0.0
        self._clean_at = 0.0

    # --- Runs ---------------------------------------------------------------------------------------

    def save_run(self, run_id: str, data: str) -> None:
        self._do(lambda c: self._put(c, "runs", run_id, data))
        if self._clock() >= self._clean_at:
            self._clean_at = self._clock() + CLEAN_EVERY_SECONDS
            self._do(self._clean)

    def load_run(self, run_id: str) -> str | None:
        return self._do(lambda c: c.execute(select(_runs.c.data).where(_runs.c.id == run_id)).scalar())

    def delete_run(self, run_id: str) -> None:
        self._do(lambda c: c.execute(delete(_runs).where(_runs.c.id == run_id)))

    # --- Save codes ---------------------------------------------------------------------------------

    def save_player(self, code: str, data: str) -> None:
        self._do(lambda c: self._put(c, "saves", code, data))

    def load_player(self, code: str) -> str | None:
        return self._do(lambda c: c.execute(select(_saves.c.data).where(_saves.c.id == code)).scalar())

    # --- Plumbing -----------------------------------------------------------------------------------

    def _put(self, c: Connection, table: str, key: str, data: str) -> None:
        # SQLite and Postgres share this way of writing "insert or replace".
        c.execute(
            text(
                f"INSERT INTO {table} (id, data, updated_at) VALUES (:id, :data, :now) "
                "ON CONFLICT (id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at"
            ),
            {"id": key, "data": data, "now": self._clock()},
        )

    def _clean(self, c: Connection) -> None:
        now = self._clock()
        c.execute(delete(_saves).where(_saves.c.updated_at < now - KEEP_SAVES_SECONDS))
        c.execute(delete(_runs).where(_runs.c.updated_at < now - KEEP_RUNS_SECONDS))
        too_old = c.execute(select(_runs.c.updated_at).order_by(_runs.c.updated_at.desc()).offset(MAX_RUNS).limit(1)).scalar()
        if too_old is not None:
            c.execute(delete(_runs).where(_runs.c.updated_at <= too_old))

    def _prepare(self, connection: Connection) -> None:
        """Create the tables if they aren't there. One request does it, any others wait for that."""
        with self._preparing:
            if self._ready:
                return
            for tries_left in reversed(range(5)):
                try:
                    _metadata.create_all(connection)
                    break
                except SQLAlchemyError:  # another server may be creating them at this very moment
                    if not tries_left:
                        raise
                    time.sleep(0.2)
            self._ready = True

    def _do(self, work: Callable[[Connection], T]) -> T:
        if self._clock() < self._rest_until:
            raise StorageError("The database is resting after an error")
        try:
            with self._engine.connect() as connection:
                if not self._ready:
                    self._prepare(connection)
                return work(connection)
        except SQLAlchemyError as exc:
            self._rest_until = self._clock() + REST_SECONDS
            log.warning("Database problem, playing on without it: %s: %s", type(exc).__name__, getattr(exc, "orig", None) or "")
            raise StorageError("The database can't be reached") from exc
