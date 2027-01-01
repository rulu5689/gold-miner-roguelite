"""Anonymous play statistics: what one visit to the game looked like."""

from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

#: Random numbers the browser makes up: one for itself, one for each visit. They say nothing about who it is.
PlayerId = Annotated[str, StringConstraints(pattern=r"^[0-9a-f]{16}$")]
VisitId = Annotated[str, StringConstraints(pattern=r"^[0-9a-f]{8}$")]

MAX_LEVELS = 300


class LevelPlayed(BaseModel):
    #: The visit's first, second... new run; 0: a run from an earlier visit goes on.
    run: int = Field(ge=0, le=10_000)
    level: int = Field(ge=1, le=10_000)
    #: None: not finished (yet).
    result: Literal["passed", "lost"] | None = None
    seconds: int = Field(default=0, ge=0, le=86_400)
    #: How much of the level's target was earned, percent (None on boss levels).
    reached: int | None = Field(default=None, ge=0, le=100_000)
    #: One more rock: throws risked after the clock stopped (0: took the money at once; None: wasn't asked).
    extra: int | None = Field(default=None, ge=0, le=1_000)
    #: The roof fell in.
    caved: bool = False


class VisitData(BaseModel):
    #: Time at the game with the page open and the player there, seconds.
    seconds: int = Field(ge=0, le=7 * 86_400)
    device: Literal["touch", "desktop"]
    language: Literal["en", "zh-Hant", "ja"]
    levels: list[LevelPlayed] = Field(max_length=MAX_LEVELS)


class VisitReport(VisitData):
    """What the browser sends, again and again while the visit lasts: the last one counts."""

    player: PlayerId
    visit: VisitId
    #: The visit began this many seconds ago (clocks of computers can be wrong).
    age: int = Field(ge=0, le=30 * 86_400)


class Forget(BaseModel):
    player: PlayerId


class Visit(VisitData):
    """A visit as it's kept."""

    started_at: float
    version: Literal[1] = 1
