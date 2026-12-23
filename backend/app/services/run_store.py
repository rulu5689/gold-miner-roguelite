"""Where runs live: in memory while they're played, and in the database so they survive a restart.

Every change is written to the database right away. If that fails the game goes on from memory, and the
next change saves the whole run again. Practice runs and finished runs aren't kept in the database.
Only one server process can be used, because memory is what's read first.
"""

import time
from collections import OrderedDict
from collections.abc import Callable
from threading import Lock

from pydantic import ValidationError

from app.schemas.run import RunState
from app.services.database import Database, StorageError

#: Runs nobody touched for this long are dropped from memory...
IDLE_SECONDS = 24 * 3600
#: ...and so are the ones left alone longest when there are more than this (about 0.1 MB each).
MAX_RUNS = 2000


class RunNotFoundError(KeyError):
    pass


class RunStore:
    def __init__(
        self,
        database: Database | None = None,
        max_runs: int = MAX_RUNS,
        idle_seconds: float = IDLE_SECONDS,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._database = database
        self._runs: OrderedDict[str, tuple[RunState, float]] = OrderedDict()  # least recently used first
        self._max_runs = max_runs
        self._idle_seconds = idle_seconds
        self._clock = clock
        self._lock = Lock()  # requests run in several threads

    def get(self, run_id: str) -> RunState:
        """The run. Raises StorageError when it isn't in memory and the database can't be asked."""
        with self._lock:
            if run_id in self._runs:
                run = self._runs[run_id][0]
                self._keep(run)
                return run
        run = self._load(run_id)
        with self._lock:
            if run_id in self._runs:  # another request was faster
                run = self._runs[run_id][0]
            self._keep(run)
            return run

    def save(self, run: RunState) -> None:
        with self._lock:
            self._keep(run)
        if self._database is None or run.practice:
            return
        try:
            if run.status == "game_over":
                self._database.delete_run(run.run_id)
            else:
                self._database.save_run(run.run_id, run.model_dump_json())
        except StorageError:
            pass  # logged there; the run is still in memory

    def __len__(self) -> int:
        return len(self._runs)

    def _load(self, run_id: str) -> RunState:
        data = self._database.load_run(run_id) if self._database else None
        if data is None:
            raise RunNotFoundError(run_id)
        try:
            return RunState.model_validate_json(data)
        except ValidationError:  # saved by a version of the game that's too different
            raise RunNotFoundError(run_id) from None

    def _keep(self, run: RunState) -> None:
        self._runs[run.run_id] = (run, self._clock())
        self._runs.move_to_end(run.run_id)
        while len(self._runs) > self._max_runs or self._oldest_is_idle():
            self._runs.popitem(last=False)

    def _oldest_is_idle(self) -> bool:
        _, used = next(iter(self._runs.values()))
        return self._clock() - used > self._idle_seconds
