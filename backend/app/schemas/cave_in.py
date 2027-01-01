"""One more rock: the extra throws after a level's clock has run out (app/data/cave_in.json)."""

from typing import Annotated, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator

Chance = Annotated[float, Field(ge=0, le=1)]


class CaveInRules(BaseModel):
    model_config = ConfigDict(extra="forbid")

    notes: str = ""
    #: The first extra throw pays this many times as much, and every next one this much more.
    pay_first: int = Field(ge=1)
    pay_step: int = Field(ge=0)
    #: The chance that the first extra throw brings the roof down, how much it goes up with every throw, and the most it can be.
    risk_first: Chance
    risk_step: Chance
    risk_most: Chance
    #: Every unit of weight over `heavy_from` on the hook adds this much risk, up to `heavy_most`.
    heavy_from: float = Field(ge=0)
    heavy_risk: Chance
    heavy_most: Chance
    #: How far up the hook is when the roof falls in: somewhere between these shares of its way home.
    falls: tuple[Chance, Chance]

    @model_validator(mode="after")
    def _in_order(self) -> Self:
        if self.falls[0] > self.falls[1]:
            raise ValueError("falls: the first share must not be past the second")
        return self


class RoofState(BaseModel):
    """The extra throws of a level that's being played. Saved with the run."""

    #: Extra throws so far.
    throws: int = 0
    #: What they brought back. It's only yours once you cash out.
    pot: int = 0
    #: Whatever arrives now pays this many times as much (the last throw's; 1 before the first).
    pay: int = 1
    #: What the next throw would pay, and the chance that it brings the roof down with nothing heavy on the hook.
    next_pay: int
    next_risk: float
    #: The roof fell in, and `lost` was in the pot.
    fallen: bool = False
    lost: int = 0


class RoofRequest(BaseModel):
    """The hook is on its way home with these."""

    item_ids: list[int] = Field(default_factory=list, max_length=50)


class RoofResponse(BaseModel):
    roof: RoofState
    #: The chance this throw had of bringing the roof down, its load included.
    risk: float
    #: It held. If it didn't: how far up the hook is when it falls in, as a share of its way home.
    holds: bool
    at: float = 1
