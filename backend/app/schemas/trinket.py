"""Register 2 entry: trinkets (equipment found in golden chests)."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.upgrade import Against, Effects, Status


class Trinket(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    name: str
    description: str
    rarity: Literal["common", "rare", "epic", "legendary"]
    status: Status
    effects: Effects = Field(default_factory=Effects)
    #: Relative chance of dropping from a golden chest (higher = more common).
    drop_weight: float = Field(default=1, gt=0)
    #: Achievement that adds this trinket to the drop pool (None = always in it).
    unlocked_by: str | None = None
    #: The boss that drops this trinket when it's beaten (None = found in chests like the rest).
    dropped_by: str | None = None
    #: The boss it's a match for, and how.
    against: Against | None = None
    #: Free-text design notes (any language). Not shown in game.
    notes: str = ""
