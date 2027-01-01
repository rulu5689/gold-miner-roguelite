"""The level plan (app/data/levels.json): a fixed quota for every level, and how rich its field is.

Every player faces the same target on the same level. The field is generated to fit that target:
its quota-counting value lands within `tolerance` of quota x abundance, so a level is never much
easier or harder than its neighbours just because of what the seed rolled. The most valuable items
(gems, crystals, chests, ...) are fixed too: every map of a level holds the same number of each, and
only where they are, and the gold and rocks around them, change.
"""

from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, model_validator


class LevelSpec(BaseModel):
    model_config = ConfigDict(extra="forbid")

    level: int = Field(ge=1)
    #: Money to earn on this level (targets are cumulative: surplus carries over).
    quota: int = Field(gt=0)
    #: Quota-counting value on the field per $1 of quota (4 = the field holds 4x the quota).
    abundance: float = Field(ge=1.5)
    #: How long a typical run should take to reach the quota (simulator, human mode). Tuning the
    #: abundance aims at this, and the seed pool keeps fields that come closest.
    target_seconds: float = Field(gt=0)
    #: Exactly how many of each valuable item every map of this level holds (mineral id -> count).
    valuables: dict[str, Annotated[int, Field(ge=0)]] = Field(default_factory=dict)


class LevelPlan(BaseModel):
    model_config = ConfigDict(extra="forbid")

    levels: list[LevelSpec] = Field(min_length=1)
    #: After the table, each level's quota is the previous one times this (rounded to $10).
    quota_growth: float = Field(gt=1, le=1.5)
    #: After the table, the field's value grows this much per level, slower than the quota, so you
    #: must clear more and more of it (fields are full by then, so they can't grow much anyway).
    field_growth: float = Field(ge=1, le=1.2)
    #: The field's value may land this share above or below quota x abundance.
    tolerance: float = Field(gt=0, lt=0.5)
    #: Beating the boss of this level wins the run (none: it goes on for as long as you last).
    ending_after: int | None = Field(default=None, ge=1)
    #: Pre-tested fields: for each level, field seeds the simulator played and kept because a typical
    #: run reached the quota close to target_seconds (built by `python -m app.level_pool`). Levels
    #: without a pool use the run's own seed.
    seed_pool: dict[int, list[int]] = Field(default_factory=dict)
    #: Free-text design notes. Not shown in game.
    notes: str = ""

    @model_validator(mode="after")
    def check_table(self) -> "LevelPlan":
        numbers = [s.level for s in self.levels]
        if numbers != list(range(1, len(numbers) + 1)):
            raise ValueError(f"levels must be listed 1, 2, 3, ... in order (got {numbers})")
        quotas = [s.quota for s in self.levels]
        if any(b <= a for a, b in zip(quotas, quotas[1:])):
            raise ValueError(f"quotas must rise every level (got {quotas})")
        return self

    def quota(self, level: int) -> int:
        if level <= len(self.levels):
            return self.levels[level - 1].quota
        extra = level - len(self.levels)
        return int(round(self.levels[-1].quota * self.quota_growth**extra / 10) * 10)

    def field_value(self, level: int) -> float:
        """The quota-counting value the field is generated to hold."""
        if level <= len(self.levels):
            spec = self.levels[level - 1]
            return spec.quota * spec.abundance
        last = self.levels[-1]
        return last.quota * last.abundance * self.field_growth ** (level - len(self.levels))

    def valuables(self, level: int) -> dict[str, int]:
        """How many of each valuable item the level's field holds, 0 included, so nothing listed on
        any level spawns at random. Levels after the table keep the last row's counts."""
        spec = self.levels[min(level, len(self.levels)) - 1]
        return {m: spec.valuables.get(m, 0) for s in self.levels for m in s.valuables}

    def abundance(self, level: int) -> float:
        """Field value per $1 of quota."""
        return self.field_value(level) / self.quota(level)

    def target(self, level: int) -> int:
        """Cumulative money needed by the end of `level`."""
        return sum(self.quota(n) for n in range(1, level + 1))
