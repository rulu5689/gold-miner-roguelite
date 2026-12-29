"""What gems do for the rest of the run (app/data/gems.json)."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class GemBonus(BaseModel):
    model_config = ConfigDict(extra="forbid")

    #: The effect it adds to (schemas/upgrade.py Effects).
    stat: Literal["crit_chance", "reel_speed_mult", "grab_radius", "value_mult"]
    #: Minerals that count toward it.
    gems: list[str] = Field(min_length=1)
    #: This much for every `per` of them, up to `cap`.
    each: float = Field(gt=0)
    per: int = Field(default=1, ge=1)
    cap: float = Field(gt=0)

    def worth(self, count: int) -> float:
        return min(self.cap, count // self.per * self.each)


class GemFile(BaseModel):
    model_config = ConfigDict(extra="forbid")

    notes: str = ""
    bonuses: list[GemBonus]


class RunGems(GemBonus):
    """A gem bonus in a run: how many of its gems were brought home, and what that adds up to. Saved with the run
    (and worked out afresh when it's loaded), so what an older version saved must not get in the way."""

    model_config = ConfigDict(extra="ignore")

    stat: str
    count: int = 0
    now: float = 0
