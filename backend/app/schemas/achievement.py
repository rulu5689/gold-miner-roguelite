"""Register 4 entry: achievements (goals that persist between runs).

An achievement watches one stat the game reports (snake bites, biggest haul, hook forms played...)
within a scope (one level, one run, or your whole lifetime) and unlocks when it reaches its goal.
The frontend counts the stats and remembers unlocks (browser storage for now, SQLite later); the
backend keeps the definitions and uses unlocks to widen the trinket pool.
"""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.upgrade import Status

StatKind = Literal["sum", "max", "distinct"]

#: Stats the game reports, and how each adds up within a scope: "sum" counts things, "max" keeps the
#: best value, "distinct" counts different ids seen. The frontend mirrors this list
#: (frontend/src/game/achievements.ts); a test keeps the two in sync.
STATS: dict[str, StatKind] = {
    "runs_started": "sum",
    "level_reached": "max",
    "money_earned": "sum",
    "treasure_collected": "sum",
    "rocks_collected": "sum",
    "diamonds": "sum",
    "creatures": "sum",
    "pots": "sum",
    "chests": "sum",
    "crits": "sum",
    "throws": "sum",
    "haul_value": "max",
    "haul_size": "max",
    "time_left": "max",
    "snake_bites": "sum",
    "barrels": "sum",
    "blast_rocks": "max",
    "crystals": "sum",
    "bounces_in_throw": "max",
    "lightning": "sum",
    "jackpots": "sum",
    "trinkets_held": "max",
    "transformations_active": "max",
    "transformations_seen": "distinct",
    "hook_forms": "distinct",
    "golem_beaten": "sum",
    "snake_beaten": "sum",
    "burglar_beaten": "sum",
    "rex_beaten": "sum",
    "gus_beaten": "sum",
    "burst_chain": "max",
    "bosses_beaten": "sum",
    "boss_time_left": "max",
    "matched_bosses": "sum",
    "snake_meals": "sum",
    "starved_snakes": "sum",
    "ss_items": "max",
    "companions": "max",
    "early_finish": "max",
    "lightning_pulls": "sum",
    "market_buys": "sum",
    "hauls_eaten": "sum",
    "photo_saves": "sum",
    "went_home": "sum",
    "levels_after_win": "max",
}


class Achievement(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    name: str
    description: str
    category: Literal["progress", "skill", "build", "boss", "fun"]
    status: Status
    #: Which stat to watch (a key of STATS) and over what span.
    stat: str
    scope: Literal["level", "run", "lifetime"]
    goal: float = Field(ge=0)
    #: "at_least": unlocks as soon as the stat reaches the goal. "at_most": the stat must stay at or
    #: under the goal for a whole level (checked when the level is passed).
    compare: Literal["at_least", "at_most"] = "at_least"
    #: When to check: "any" = as soon as the stat changes, "level_passed" = only when a level is passed.
    when: Literal["any", "level_passed"] = "any"
    #: Hidden achievements show as "???" until unlocked.
    hidden: bool = False
    #: Shown under the achievement, e.g. "Unlocks the Midas Crown trinket".
    reward: str = ""
    #: Free-text design notes (any language). Not shown in game.
    notes: str = ""

    @model_validator(mode="after")
    def check_rule(self) -> "Achievement":
        if self.stat not in STATS:
            raise ValueError(f"{self.id}: unknown stat {self.stat!r} (known: {sorted(STATS)})")
        if self.compare == "at_most" and (self.when != "level_passed" or self.scope != "level"):
            raise ValueError(f"{self.id}: 'at_most' only works per level, checked when the level is passed")
        if self.compare == "at_least" and self.goal <= 0:
            raise ValueError(f"{self.id}: an 'at_least' goal must be above 0")
        return self
