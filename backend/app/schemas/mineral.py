from typing import Literal

from pydantic import BaseModel, Field, model_validator

#: creature = moving treasure; hazard = hooking it hurts (snake); crystal = shatters into shards; pot = coins;
#: boss = a boss's heart (app/data/bosses.json).
MineralCategory = Literal["gold", "gem", "chest", "rock", "explosive", "creature", "hazard", "crystal", "pot", "boss"]
#: "small" items can share a throw with Double Hook; small gold is magnetic. "huge" needs Heavy Duty (by weight).
MineralSize = Literal["small", "medium", "large", "huge"]


class MotionSpec(BaseModel):
    """How a creature moves: back and forth around its spawn point on a sine path.

    Each spawned creature picks its sway, bob and speed from these ranges (seeded).
    """

    sway_min: float = Field(ge=0)
    sway_max: float = Field(ge=0)
    #: Vertical bob (px); a snake's S-curve, a scarab's zig-zag.
    bob: float = Field(default=0, ge=0)
    #: Speed of the back-and-forth, in radians per second of the sine phase.
    speed_min: float = Field(gt=0)
    speed_max: float = Field(gt=0)


class Mineral(BaseModel):
    """A grabbable object type. `value_max` set means the value is random in [value, value_max]."""

    id: str
    name: str
    category: MineralCategory
    size: MineralSize
    shape: Literal["circle", "diamond", "ruby", "chest", "barrel", "keg", "mole", "mole_gem", "snake", "scarab", "crystal", "shard", "pot", "plate", "heart", "stone_scale", "snake_head", "goblin", "idol", "coins", "rex_tail", "rex_rib", "rex_leg", "rex_arm", "rex_jaw", "rex_skull", "rex_amber"]
    radius: float = Field(gt=0)
    weight: float = Field(gt=0)
    value: int = Field(ge=0)
    value_max: int | None = None
    color: str = Field(pattern=r"^#[0-9a-fA-F]{6}$")
    spawn_weight: float = Field(gt=0)
    min_level: int = Field(ge=1)
    #: Explosives only: rocks within this distance of the barrel are destroyed.
    explosion_radius: float | None = Field(default=None, gt=0)
    #: Collecting this item raises the run's critical-hit chance by this much.
    crit_bonus: float = Field(default=0, ge=0, le=1)
    #: It isn't a gem itself but carries one (Diamond Mole): Gem Pouch counts it.
    holds_gem: bool = False

    @property
    def is_gem(self) -> bool:
        """What every effect about gems means by one: a cut gem, or a mole with one in its paws."""
        return self.category == "gem" or self.holds_gem
    #: False for items that only appear from something else (crystal shards).
    spawns: bool = True
    #: How much of this item's value counts toward a level's quota (1 = all). Creatures are bonus money (0);
    #: crystals take extra throws to cash in (0.5).
    quota_weight: float = Field(default=1, ge=0, le=1)
    #: Creatures and hazards move.
    motion: MotionSpec | None = None
    #: Hazards: seconds lost when the hook touches it.
    bite_seconds: float | None = Field(default=None, gt=0)
    #: Crystals: what they shatter into, and how many.
    shatter_into: str | None = None
    shatter_count: int = Field(default=0, ge=0)
    #: Loose rocks: the gold a Phoenix melts them into, and a powder keg leaves behind. A boss's stones leave nothing.
    melts_into: str | None = None
    #: Golden Soil: the next size this nugget grows to.
    grows_into: str | None = None
    #: Explosives: every loose rock they blow up leaves gold behind, its `melts_into` (Special Delivery's kegs).
    rubble: bool = False
    #: Any hook goes straight through it and keeps going (a powder keg bursts).
    brittle: bool = False

    @model_validator(mode="after")
    def check_fields(self) -> "Mineral":
        if self.value_max is not None and self.value_max < self.value:
            raise ValueError("value_max must be >= value")
        if (self.category == "explosive") != (self.explosion_radius is not None):
            raise ValueError("explosion_radius is required for explosives and only for explosives")
        if (self.category == "hazard") != (self.bite_seconds is not None):
            raise ValueError("bite_seconds is required for hazards and only for hazards")
        if (self.category == "crystal") != (self.shatter_into is not None and self.shatter_count > 0):
            raise ValueError("crystals need shatter_into and shatter_count, and only crystals have them")
        return self
