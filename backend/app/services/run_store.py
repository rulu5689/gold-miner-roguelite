"""In-memory run storage. Replaced by SQLite/SQLAlchemy in a later milestone.

Runs are lost when the server restarts, and only one server process can be used.
"""

import time
from collections import OrderedDict
from collections.abc import Callable
from threading import Lock

from app.schemas.run import RunState

#: Runs nobody touched for this long are dropped...
IDLE_SECONDS = 24 * 3600
#: ...and so are the ones left alone longest when there are more than this (about 0.1 MB each).
MAX_RUNS = 2000


class RunNotFoundError(KeyError):
    pass


class InMemoryRunStore:
    def __init__(self, max_runs: int = MAX_RUNS, idle_seconds: float = IDLE_SECONDS, clock: Callable[[], float] = time.monotonic) -> None:
        self._runs: OrderedDict[str, tuple[RunState, float]] = OrderedDict()  # least recently used first
        self._max_runs = max_runs
        self._idle_seconds = idle_seconds
        self._clock = clock
        self._lock = Lock()  # requests run in several threads

    def get(self, run_id: str) -> RunState:
        with self._lock:
            if run_id not in self._runs:
                raise RunNotFoundError(run_id)
            run = self._runs[run_id][0]
            self._touch(run_id, run)
            return run

    def save(self, run: RunState) -> None:
        with self._lock:
            self._touch(run.run_id, run)
            while len(self._runs) > self._max_runs or self._oldest_is_idle():
                self._runs.popitem(last=False)

    def __len__(self) -> int:
        return len(self._runs)

    def _touch(self, run_id: str, run: RunState) -> None:
        self._runs[run_id] = (run, self._clock())
        self._runs.move_to_end(run_id)

    def _oldest_is_idle(self) -> bool:
        _, used = next(iter(self._runs.values()))
        return self._clock() - used > self._idle_seconds
