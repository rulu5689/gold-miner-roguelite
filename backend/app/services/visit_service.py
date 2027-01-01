"""Keeps the anonymous play statistics: one short note per visit, under the random number of the browser. No IP addresses."""

import time

from pydantic import ValidationError

from app.schemas.visit import Visit, VisitReport
from app.services.database import StorageError
from app.services.storage import database


def _database():
    if database is None:
        raise StorageError("This server has no database")
    return database


def record(report: VisitReport) -> None:
    visit = Visit(started_at=time.time() - report.age, **report.model_dump(include={"seconds", "device", "language", "levels"}))
    _database().save_visit(report.player, report.visit, visit.model_dump_json(exclude_defaults=True))


def forget(player: str) -> None:
    """A player who doesn't want to be counted: what's there goes too."""
    _database().delete_visits(player)


def visits(since: float = 0) -> dict[str, list[Visit]]:
    """Every player's visits that were going on after `since`, oldest first."""
    found: dict[str, list[Visit]] = {}
    for player, data in _database().load_visits(since):
        try:
            visit = Visit.model_validate_json(data)
        except ValidationError:  # from another version of the game
            continue
        found.setdefault(player, []).append(visit)
    return {player: sorted(theirs, key=lambda v: v.started_at) for player, theirs in found.items()}
