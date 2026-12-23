"""What a save code keeps: a player's progress, and where they were in their run.

The frontend owns this data (frontend/src/game/profile.ts and savedRun.ts); the backend only checks its
shape and size. There's no name, email or anything else personal in it.
"""

from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints, model_validator

#: Characters. Real saves are around 5,000; more than this is somebody filling up the database.
MAX_SAVE_SIZE = 32_000

Id = Annotated[str, StringConstraints(min_length=1, max_length=64)]
Number = Annotated[float, Field(ge=0, le=1e15, allow_inf_nan=False)]
Numbers = Annotated[dict[Id, Number], Field(max_length=500)]
Ids = Annotated[list[Id], Field(max_length=500)]
IdSets = Annotated[dict[Id, Ids], Field(max_length=50)]


class SavedProfile(BaseModel):
    version: Literal[1]
    achievements: Numbers
    lifetime: Numbers
    seen: IdSets
    records: Numbers
    discovered: Ids


class Tally(BaseModel):
    values: Numbers
    sets: IdSets


class SavedRun(BaseModel):
    run_id: str = Field(pattern="^[0-9a-f]{32}$")
    #: The level the numbers below belong to.
    level: int = Field(ge=1, le=10_000)
    time_left: Number
    start_money: Number
    boss_clock: Number
    rain_clock: Number
    #: Achievement counts of this level and of the run so far.
    level_tally: Tally
    run_tally: Tally
    #: ms since epoch: the newest save of a run wins.
    saved_at: Number


class PlayerSave(BaseModel):
    profile: SavedProfile
    run: SavedRun | None = None

    @model_validator(mode="after")
    def _not_too_big(self) -> "PlayerSave":
        if len(self.model_dump_json()) > MAX_SAVE_SIZE:
            raise ValueError("This save is too big")
        return self


class SaveCode(BaseModel):
    code: str


class SavesInfo(BaseModel):
    #: False when the server has no database, so save codes wouldn't last.
    available: bool
