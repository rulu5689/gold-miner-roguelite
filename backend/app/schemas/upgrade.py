"""Enhancement register entries (active / passive) and the effects they can have."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

Status = Literal["planned", "live"]

#: Tags for browsing the register. "game_changer" marks ideas that change how the game plays;
#: "ready" marks planned ideas that only use effects the game already supports (the balance
#: simulator can measure them). The rest are themes.
Tag = Literal[
    "game_changer",
    "ready",
    "hook",
    "economy",
    "time",
    "risk",
    "field",
    "crit",
    "control",
    "companion",
    "synergy",
    "structure",
    # Synergy grammar: which part of a throw an item changes
    "trajectory",  # how the hook travels
    "payload",  # what happens when it grabs something
    "trigger",  # what happens when loot reaches the miner
    "familiar",  # a companion that acts on its own
    "pact",  # a devil deal: real power for a real cost
    "charm",  # a one-shot consumable
]


class Synergy(BaseModel):
    """A named combo: owning this item together with `partner` does something extra."""

    model_config = ConfigDict(extra="forbid")

    #: Enhancement or trinket id.
    partner: str
    #: Short name for the combo, e.g. "Golden Shrapnel".
    name: str
    effect: str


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
    #: Turn rate (rad/s) toward treasure in front of the hook while shooting.
    homing: float = 0
    #: Every liftable item (rocks too) within this distance of the tip is pulled in; carries any size.
    vacuum_radius: float = 0
    #: 1 = the hook shreds rocks it touches and keeps going (Bore Drill).
    drill: float = 0
    #: 1 = the hook keeps going after grabbing items of any size, up to capacity (Kraken).
    grab_any_size: float = 0
    # Trajectories: how the hook travels (they stack)
    #: Boomerang Line: the path curls with this radius, px (0 = straight).
    curve_radius: float = 0
    #: Serpentine Line: wave amplitude in radians (0 = straight).
    wave: float = 0
    #: Ricochet: bounces off the side and bottom walls.
    wall_bounces: float = 0
    #: Pinball Claw: bounces off rocks, barrels and snakes.
    obstacle_bounces: float = 0
    #: Gravity Well: turn rate (rad/s) toward heavy treasure.
    gravity: float = 0
    #: Chain Hook: after a grab, leap to the nearest item this close, px.
    chain_radius: float = 0
    #: Orbiting Pebbles: how many pebbles circle the tip.
    orbiters: float = 0
    #: Phase Hook: pass through rocks, barrels and snakes.
    phase: float = 0
    # Run effects
    crit_chance: float = 0
    time_bonus: float = 0
    value_mult: float = 0
    #: Fraction of each haul's money that is lost (Sandworm eats it).
    loot_eaten: float = 0
    #: Rocks pay at least this much per unit of weight (Midas Claw: priced like gold).
    rock_value_per_weight: float = 0
    #: 1 = critical hits are disabled for the run.
    no_crit: float = 0

    def used_fields(self) -> set[str]:
        return {name for name in type(self).model_fields if getattr(self, name) != 0}


class Enhancement(BaseModel):
    """Register 1 entry.

    passive: always-on once picked (e.g. Quick Reel). Uses `effects`.
    active:  the player triggers it during a level, `charges` times per level. Uses `action` + `params`.
    charm:   a one-shot consumable found in chests and pots, used once whenever you like. Uses `action`.
    """

    model_config = ConfigDict(extra="forbid")

    id: str
    name: str
    description: str
    kind: Literal["passive", "active", "charm"]
    status: Status
    max_stacks: int = Field(default=1, ge=1)
    effects: Effects = Field(default_factory=Effects)
    #: Active only: what happens when triggered, e.g. "add_time", "destroy_carried".
    action: str | None = None
    #: Active only: numbers for the action, e.g. {"seconds": 10}.
    params: dict[str, float] = Field(default_factory=dict)
    #: Active only: uses per level.
    charges: int | None = Field(default=None, ge=1)
    #: Hook forms transform the hook (look + behavior). A run can only have one form.
    hook_form: str | None = None
    #: Not offered before this level.
    min_level: int = Field(default=1, ge=1)
    #: Relative chance of being offered (1 = normal; lower = rarer).
    offer_weight: float = Field(default=1, gt=0)
    tags: list[Tag] = Field(default_factory=list)
    #: Named combos with other items.
    synergies: list[Synergy] = Field(default_factory=list)
    #: Free-text design notes (any language). Not shown in game.
    notes: str = ""

    @model_validator(mode="after")
    def check_kind(self) -> "Enhancement":
        if self.kind == "charm" and self.action is None:
            raise ValueError(f"{self.id}: charms need an `action`")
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
    #: Turn rate (rad/s) toward treasure while shooting (0 = off).
    homing: float = 0
    #: Pull radius for every liftable item, any size (0 = off).
    vacuum_radius: float = 0
    #: > 0: rocks the hook touches are shredded and the hook keeps going.
    drill: float = 0
    #: > 0: carries items of any size up to capacity.
    grab_any_size: float = 0
    #: Boomerang Line: the path curls with this radius, px (0 = straight).
    curve_radius: float = 0
    #: Serpentine Line: wave amplitude in radians (0 = straight).
    wave: float = 0
    #: Ricochet: bounces off the side and bottom walls.
    wall_bounces: float = 0
    #: Pinball Claw: bounces off rocks, barrels and snakes.
    obstacle_bounces: float = 0
    #: Gravity Well: turn rate (rad/s) toward heavy treasure.
    gravity: float = 0
    #: Chain Hook: after a grab, leap to the nearest item this close, px.
    chain_radius: float = 0
    #: Orbiting Pebbles: how many pebbles circle the tip.
    orbiters: float = 0
    #: Phase Hook: pass through rocks, barrels and snakes.
    phase: float = 0
