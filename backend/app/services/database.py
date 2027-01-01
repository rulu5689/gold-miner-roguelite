"""The database for saved runs, save codes and play statistics: a file (SQLite) while developing, Postgres when published.

It only stores text under a key; what's in it is up to run_store.py, player_service.py
and visit_service.py. When the
database can't be reached, calls fail fast with StorageError for a while instead of making every
request wait for it, so the game can carry on without.
"""

import logging
import time
from collections.abc import Callable
from contextlib import suppress
from threading import Lock
from typing import TypeVar

from sqlalchemy import Column, Connection, Float, MetaData, String, Table, Text, create_engine, delete, make_url, select, text
from sqlalchemy.exc import SQLAlchemyError

log = logging.getLogger("uvicorn.error")
T = TypeVar("T")

DAY = 24 * 3600
# Free databases are small (Neon: 1 GB, then nothing can be saved any more), so every table has a limit.
#: Runs nobody continued for this long are dropped, and so are the oldest ones above this many (about 7 KB each).
KEEP_RUNS_SECONDS = 30 * DAY
MAX_RUNS = 20_000
#: The same for save codes nobody used (a few KB each, at most MAX_SAVE_SIZE in schemas/player.py).
KEEP_SAVES_SECONDS = 365 * DAY
MAX_SAVES = 20_000
#: And for the play statistics (about 1 KB per visit).
KEEP_VISITS_SECONDS = 365 * DAY
MAX_VISITS = 50_000
CLEAN_EVERY_SECONDS = 600
#: After a failure, leave the database alone this long.
REST_SECONDS = 10

_metadata = MetaData()
_runs = Table("runs", _metadata, Column("id", String(64), primary_key=True), Column("data", Text, nullable=False), Column("updated_at", Float, nullable=False, index=True))
_saves = Table("saves", _metadata, Column("id", String(64), primary_key=True), Column("data", Text, nullable=False), Column("updated_at", Float, nullable=False, index=True))

_visits = Table("visits", _metadata, Column("id", String(64), primary_key=True), Column("data", Text, nullable=False), Column("updated_at", Float, nullable=False, index=True))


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
        self._clean_now_and_then()

    def load_run(self, run_id: str) -> str | None:
        return self._do(lambda c: c.execute(select(_runs.c.data).where(_runs.c.id == run_id)).scalar())

    def delete_run(self, run_id: str) -> None:
        self._do(lambda c: c.execute(delete(_runs).where(_runs.c.id == run_id)))

    # --- Save codes ---------------------------------------------------------------------------------

    def save_player(self, code: str, data: str) -> None:
        self._do(lambda c: self._put(c, "saves", code, data))
        self._clean_now_and_then()

    def load_player(self, code: str) -> str | None:
        return self._do(lambda c: c.execute(select(_saves.c.data).where(_saves.c.id == code)).scalar())

    # --- Play statistics: a row per visit, its id is "player.visit" ---------------------------------

    def save_visit(self, player: str, visit: str, data: str) -> None:
        self._do(lambda c: self._put(c, "visits", f"{player}.{visit}", data))
        self._clean_now_and_then()

    def load_visits(self, since: float = 0) -> list[tuple[str, str]]:
        """(player, data) of every visit that was going on after `since`."""
        rows = self._do(lambda c: c.execute(select(_visits.c.id, _visits.c.data).where(_visits.c.updated_at >= since)).all())
        return [(key.split(".")[0], data) for key, data in rows]

    def delete_visits(self, player: str) -> None:
        self._do(lambda c: c.execute(delete(_visits).where(_visits.c.id.startswith(f"{player}.", autoescape=True))))

    def wake(self) -> None:
        """Don't rest after an error: the next call is worth a try."""
        self._rest_until = 0.0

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

    def _clean_now_and_then(self) -> None:
        if self._clock() >= self._clean_at:
            self._clean_at = self._clock() + CLEAN_EVERY_SECONDS
            with suppress(StorageError):  # logged there; what was being saved is saved
                self._do(self._clean)

    def _clean(self, c: Connection) -> None:
        for table, keep_seconds, most in ((_runs, KEEP_RUNS_SECONDS, MAX_RUNS), (_saves, KEEP_SAVES_SECONDS, MAX_SAVES), (_visits, KEEP_VISITS_SECONDS, MAX_VISITS)):
            used = table.c.updated_at
            c.execute(delete(table).where(used < self._clock() - keep_seconds))
            too_old = c.execute(select(used).order_by(used.desc()).offset(most).limit(1)).scalar()
            if too_old is not None:
                c.execute(delete(table).where(used <= too_old))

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
