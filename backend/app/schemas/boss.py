"""Boss levels (app/data/bosses.json) and a boss's state during a run."""

from typing import Literal

from pydantic import BaseModel, Field, model_validator

BossAction = Literal["throw", "slam", "regrow"]


class Boss(BaseModel):
    """A boss built from field items: `plates` armour plates (rocks) in a ring around a heart."""

    id: str
    name: str
    #: One line shown when the level starts.
    blurb: str
    status: Literal["live", "planned"] = "live"
    #: Levels this boss replaces the normal field on.
    levels: list[int] = Field(min_length=1)
    #: Mineral ids of the armour plates and the heart.
    plate: str
    heart: str
    plates: int = Field(ge=1, le=16)
    #: Distance of the plates from the heart (world px).
    ring_radius: float = Field(gt=0)
    #: The heart can be lifted once this many plates or fewer are left.
    expose_at: int = Field(ge=0)
    #: Share of the level's normal field value that stays around the boss (0: the field is the boss's alone).
    field_share: float = Field(ge=0, le=1)
    #: Share of the field's rocks that stay (so rocky themes don't bury the boss).
    rock_share: float = Field(default=1, ge=0, le=1)
    #: Normal items within this distance of the boss are cleared away.
    keep_clear: float = Field(ge=0)
    #: TNT barrels placed beside the boss (a blast strips several plates).
    tnt_nearby: int = Field(default=0, ge=0, le=2)
    #: Seconds between attacks, and the attacks in order (repeating).
    action_every: float = Field(gt=0)
    actions: list[BossAction] = Field(min_length=1)
    #: "throw": rocks it hurls into the field (mineral ids, one of each).
    throw_rocks: list[str] = Field(default_factory=list)
    #: "slam": small gold nuggets it shakes loose.
    slam_nuggets: int = Field(default=0, ge=0)
    #: "regrow": plates it grows back while the heart is still covered.
    regrow_plates: int = Field(default=0, ge=0)
    notes: str = ""

    @model_validator(mode="after")
    def check(self) -> "Boss":
        if self.expose_at >= self.plates:
            raise ValueError("expose_at must be below the number of plates")
        return self


class BossFile(BaseModel):
    notes: str = ""
    bosses: list[Boss]


class BossState(BaseModel):
    """The boss on the current level."""

    id: str
    name: str
    #: Where the heart is (the plates ring it).
    x: float
    y: float
    plate: str
    heart: str
    plates_total: int
    expose_at: int
    ring_radius: float
    action_every: float
    #: Attacks so far this level.
    actions_done: int = 0
    defeated: bool = False
