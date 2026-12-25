"""How strong an item is, and how often each grade turns up (app/data/grades.json)."""

from typing import Literal, get_args

from pydantic import BaseModel, ConfigDict, model_validator

Grade = Literal["B", "A", "S", "SS"]
#: From useful to run-changing.
GRADES: tuple[Grade, ...] = get_args(Grade)

#: How often each grade comes up, relative to the others.
Odds = dict[Grade, float]


class GradeOdds(BaseModel):
    model_config = ConfigDict(extra="forbid")

    #: Every card after a level, and what the market sells.
    upgrades: Odds
    #: Trinkets, wherever they come from.
    trinkets: Odds
    #: Free-text design notes. Not shown in game.
    notes: str = ""

    @model_validator(mode="after")
    def check_odds(self) -> "GradeOdds":
        for name, odds in (("upgrades", self.upgrades), ("trinkets", self.trinkets)):
            if set(odds) != set(GRADES):
                raise ValueError(f"{name}: every grade needs its odds")
            chances = [odds[g] for g in GRADES]
            if min(chances) <= 0 or chances != sorted(chances, reverse=True):
                raise ValueError(f"{name}: a stronger grade can't be more common than a weaker one")
        return self
