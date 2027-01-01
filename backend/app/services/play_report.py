"""Makes sense of the play statistics: how long people play, where they stop, whether they want more."""

from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import UTC, datetime
from statistics import median

from app.schemas.visit import LevelPlayed, Visit


@dataclass
class PlayerSummary:
    id: str
    first_seen: float
    last_seen: float
    visits: int
    #: Different days (UTC) they played on.
    days: int
    seconds: int
    runs: int
    best_level: int
    last: LevelPlayed | None
    losses: int
    #: Lost a run and started another one right away.
    went_again: int
    asked: int
    risked: int
    device: str
    language: str

    @property
    def came_back(self) -> bool:
        return self.days > 1


@dataclass
class LevelSummary:
    level: int
    players: int = 0
    passed: int = 0
    lost: int = 0
    #: Players whose last game so far ended here.
    last_here: int = 0


@dataclass
class RockSummary:
    """One more rock: how the offer is taken."""

    asked: int = 0
    risked: int = 0
    throws: int = 0
    caved: int = 0


@dataclass
class PlayReport:
    players: list[PlayerSummary] = field(default_factory=list)
    levels: list[LevelSummary] = field(default_factory=list)
    rock: RockSummary = field(default_factory=RockSummary)

    @property
    def median_seconds(self) -> float:
        return median(p.seconds for p in self.players) if self.players else 0

    @property
    def came_back(self) -> int:
        return sum(p.came_back for p in self.players)

    @property
    def losses(self) -> int:
        return sum(p.losses for p in self.players)

    @property
    def went_again(self) -> int:
        return sum(p.went_again for p in self.players)


def _summary(player: str, visits: list[Visit]) -> PlayerSummary:
    played = [level for visit in visits for level in visit.levels]
    losses = went_again = 0
    for visit in visits:
        for now, after in zip(visit.levels, [*visit.levels[1:], None], strict=True):
            if now.result == "lost":
                losses += 1
                went_again += after is not None
    newest = visits[-1]
    return PlayerSummary(
        id=player,
        first_seen=visits[0].started_at,
        last_seen=newest.started_at + newest.seconds,
        visits=len(visits),
        days=len({datetime.fromtimestamp(v.started_at, UTC).date() for v in visits}),
        seconds=sum(v.seconds for v in visits),
        runs=sum(len({level.run for level in v.levels if level.run}) for v in visits),
        best_level=max((level.level for level in played), default=0),
        last=played[-1] if played else None,
        losses=losses,
        went_again=went_again,
        asked=sum(level.extra is not None for level in played),
        risked=sum(bool(level.extra) for level in played),
        device=newest.device,
        language=newest.language,
    )


def summarise(visits: dict[str, list[Visit]]) -> PlayReport:
    """`visits`: every player's, oldest first (visit_service.visits)."""
    players = sorted((_summary(player, theirs) for player, theirs in visits.items() if theirs), key=lambda p: -p.last_seen)
    reached: dict[int, set[str]] = defaultdict(set)
    results: Counter[tuple[int, str]] = Counter()
    rock = RockSummary()
    for player, theirs in visits.items():
        for level in (level for visit in theirs for level in visit.levels):
            reached[level.level].add(player)
            if level.result:
                results[level.level, level.result] += 1
            if level.extra is not None:
                rock.asked += 1
                rock.risked += level.extra > 0
                rock.throws += level.extra
                rock.caved += level.caved
    last = Counter(p.last.level for p in players if p.last)
    levels = [LevelSummary(n, len(reached[n]), results[n, "passed"], results[n, "lost"], last[n]) for n in sorted(reached)]
    return PlayReport(players, levels, rock)
