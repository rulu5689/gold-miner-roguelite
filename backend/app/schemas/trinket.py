"""Register 2 entry: trinkets (equipment found in golden chests)."""

from typing import Literal, get_args

from pydantic import BaseModel, ConfigDict, Field

from app.schemas.upgrade import Against, Effects, Status

Rarity = Literal["common", "rare", "epic", "legendary"]
#: From common to legendary.
RARITIES: tuple[Rarity, ...] = get_args(Rarity)


class Trinket(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    name: str
    description: str
    rarity: Rarity
    status: Status
    effects: Effects = Field(default_factory=Effects)
    #: Relative chance of dropping (higher = more common). Together these decide how often each rarity drops.
    drop_weight: float = Field(default=1, gt=0)
    #: Achievement that adds this trinket to the drop pool (None = always in it).
    unlocked_by: str | None = None
    #: The boss that drops this trinket when it's beaten (None = found in chests like the rest).
    dropped_by: str | None = None
    #: The boss it's a match for, and how.
    against: Against | None = None
    #: Free-text design notes (any language). Not shown in game.
    notes: str = ""
