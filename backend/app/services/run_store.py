"""Where runs live: in memory while they're played, and in the database so they survive a restart.

Every change is written to the database right away. If that fails the game goes on from memory, and the run
is saved again as soon as the database is back, or at the latest when the server shuts down: otherwise a
restart would undo the last changes (an enhancement you picked, and the transformation it completed). Practice runs and finished runs aren't kept in the database.
Only one server process can be used, because memory is what's read first.
"""

import logging
import time
from collections import OrderedDict
from collections.abc import Callable
from threading import Event, Lock, Thread

from pydantic import ValidationError

from app.schemas.run import RunState
from app.services.database import REST_SECONDS, Database, StorageError

#: Runs nobody touched for this long are dropped from memory...
IDLE_SECONDS = 24 * 3600
#: ...and so are the ones left alone longest when there are more than this (about 0.1 MB each).
MAX_RUNS = 2000
#: What couldn't be saved is tried again this often...
RETRY_SECONDS = REST_SECONDS + 0.5
#: ...and this many times, a second apart, when the server shuts down.
LAST_TRIES = 5
#: Writes of the same run wait for each other, so an old state never ends up on top of a new one.
WRITE_LOCKS = 64


log = logging.getLogger("uvicorn.error")


class RunNotFoundError(KeyError):
    pass


class RunStore:
    def __init__(
        self,
        database: Database | None = None,
        max_runs: int = MAX_RUNS,
        idle_seconds: float = IDLE_SECONDS,
        clock: Callable[[], float] = time.monotonic,
        retry_seconds: float = RETRY_SECONDS,
    ) -> None:
        self._database = database
        self._runs: OrderedDict[str, tuple[RunState, float]] = OrderedDict()  # least recently used first
        self._max_runs = max_runs
        self._idle_seconds = idle_seconds
        self._clock = clock
        self._lock = Lock()  # requests run in several threads
        self._writing = [Lock() for _ in range(WRITE_LOCKS)]
        #: Runs that couldn't be saved: how they were then (None: they are over, and should be deleted).
        self._unsaved: dict[str, str | None] = {}
        self._retry_seconds = retry_seconds
        self._retrying = False
        self._closing = Event()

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
        self._write(run.run_id, None if run.status == "game_over" else run.model_dump_json())

    def _write(self, run_id: str, data: str | None, again: bool = False) -> None:
        """Save (or delete) the run in the database, or note that it still has to be done. `again`: this is what
        couldn't be saved before; it doesn't matter any more if the run has changed since."""
        with self._writing[hash(run_id) % WRITE_LOCKS]:
            with self._lock:
                if again and (run_id not in self._unsaved or self._unsaved[run_id] != data):
                    return
            try:
                if data is None:
                    self._database.delete_run(run_id)
                else:
                    self._database.save_run(run_id, data)
            except StorageError:  # logged there; the run is still in memory
                with self._lock:
                    self._unsaved[run_id] = data
                    start, self._retrying = not self._retrying, True
                if start:
                    Thread(target=self._keep_trying, name="save-again", daemon=True).start()
            else:
                with self._lock:
                    self._unsaved.pop(run_id, None)

    def save_the_rest(self) -> bool:
        """Try once more to save what couldn't be saved. Whether everything is safe now."""
        with self._lock:
            waiting = list(self._unsaved.items())
        for run_id, data in waiting:
            self._write(run_id, data, again=True)
        with self._lock:
            return not self._unsaved

    def _keep_trying(self) -> None:
        while not self._closing.wait(self._retry_seconds):
            self.save_the_rest()
            with self._lock:
                if not self._unsaved:
                    self._retrying = False
                    return

    def close(self, pause: float = 1) -> None:
        """The server is shutting down: the last chance to save what couldn't be saved."""
        self._closing.set()
        for left in reversed(range(LAST_TRIES)):
            if self._database:
                self._database.wake()
            if self.save_the_rest():
                return
            if left:
                time.sleep(pause)
        log.warning("Shutting down with %d runs not saved", len(self._unsaved))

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
