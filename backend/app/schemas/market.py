"""The market that opens after a boss: what's on sale, and how its prices are drawn (app/data/market.json)."""

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.upgrade import SavedEnhancement


class PriceCard(BaseModel):
    """One kind of price tag. Which goods it ends up on is pure chance."""

    model_config = ConfigDict(extra="forbid")

    id: str
    #: How many of these are in the deck.
    cards: int = Field(ge=1)
    low: float = Field(gt=0)
    high: float = Field(gt=0)
    #: low and high are shares of the next level's quota, not dollars.
    of_quota: bool = False

    @model_validator(mode="after")
    def check_range(self) -> "PriceCard":
        if self.high < self.low:
            raise ValueError("high must be >= low")
        return self


class MarketRules(BaseModel):
    model_config = ConfigDict(extra="forbid")

    #: How many enhancements are on sale.
    offers: int = Field(ge=1, le=3)
    prices: list[PriceCard] = Field(min_length=1)
    #: Free-text design notes. Not shown in game.
    notes: str = ""

    @model_validator(mode="after")
    def check_deck(self) -> "MarketRules":
        if sum(p.cards for p in self.prices) < self.offers:
            raise ValueError("the price deck needs at least one card per offer")
        return self


class MarketOffer(BaseModel):
    upgrade: SavedEnhancement
    price: int = Field(ge=0)
    sold: bool = False


class Market(BaseModel):
    offers: list[MarketOffer]
    #: How much of the run's money can be spent here (goes down with every purchase).
    purse: int = Field(ge=0)
    #: The next level's quota: the most it can ask for, whatever is spent here.
    quota: int = 0
