"""Enhancement register entries (active / passive) and the effects they can have."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

Status = Literal["planned", "live"]


class Effects(BaseModel):
    """Numeric effects, added once per stack. Unknown keys are rejected, so typos fail loudly."""

    model_config = ConfigDict(extra="forbid")

    # Hook effects (supported in game)
    reel_speed_mult: float = 0
    shoot_speed_mult: float = 0
    grab_radius: float = 0
    magnet_radius: float = 0
    capacity: int = 0
    max_lift_weight: float = 0
    strength: float = 0
    # Logged for future systems (not applied yet)
    crit_chance: float = 0
    time_bonus: float = 0
    value_mult: float = 0

    def used_fields(self) -> set[str]:
        return {name for name in type(self).model_fields if getattr(self, name) != 0}


class Enhancement(BaseModel):
    """Register 1 entry.

    passive: always-on once picked (e.g. Quick Reel). Uses `effects`.
    active:  the player triggers it during a level, `charges` times per level. Uses `action` + `params`.
    """

    model_config = ConfigDict(extra="forbid")

    id: str
    name: str
    description: str
    kind: Literal["passive", "active"]
    status: Status
    max_stacks: int = Field(default=1, ge=1)
    effects: Effects = Field(default_factory=Effects)
    #: Active only: what happens when triggered, e.g. "add_time", "destroy_carried".
    action: str | None = None
    #: Active only: numbers for the action, e.g. {"seconds": 10}.
    params: dict[str, float] = Field(default_factory=dict)
    #: Active only: uses per level.
    charges: int | None = Field(default=None, ge=1)
    #: Free-text design notes (any language). Not shown in game.
    notes: str = ""

    @model_validator(mode="after")
    def check_kind(self) -> "Enhancement":
        if self.kind == "active" and (self.action is None or self.charges is None):
            raise ValueError(f"{self.id}: active enhancements need `action` and `charges`")
        if self.kind == "passive" and (self.action is not None or self.charges is not None or self.params):
            raise ValueError(f"{self.id}: passive enhancements use `effects`, not `action`/`charges`/`params`")
        return self


class HookModifiers(BaseModel):
    """How the run's upgrades change the hook. The frontend applies these to its base hook numbers."""

    reel_speed_mult: float = 1.0
    shoot_speed_mult: float = 1.0
    #: Extra grab distance in px.
    grab_radius: float = 0
    #: Small gold within this distance of the hook tip is pulled in (0 = off).
    magnet_radius: float = 0
    #: How many small items one throw can carry.
    capacity: int = 1
    #: Items heavier than this cannot be lifted.
    max_lift_weight: float = 10
    #: Extra strength: heavy loads slow the reel less.
    strength: float = 0
