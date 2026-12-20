"""Register 3 entry: transformations (own enough items of one family and you transform)."""

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.schemas.upgrade import Effects, Status


class Transformation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    name: str
    #: Short family name shown in game ("magnet", "boom", ...).
    family: str
    #: Enhancement or trinket ids that count toward this transformation.
    members: list[str] = Field(min_length=2)
    #: How many different members you need to own.
    needs: int = Field(default=3, ge=2)
    description: str
    status: Status
    #: What the transformation does, as effects (added on top of everything else).
    effects: Effects = Field(default_factory=Effects)
    #: Free-text design notes (any language). Not shown in game.
    notes: str = ""

    @model_validator(mode="after")
    def check_needs(self) -> "Transformation":
        if self.needs > len(self.members):
            raise ValueError(f"{self.id}: needs {self.needs} but only has {len(self.members)} members")
        return self
