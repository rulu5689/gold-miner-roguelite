"""Hand-designed level content (app/data/setpieces.json): set pieces and level themes.

A set piece is a small arrangement of items placed together, like a diamond walled in by rocks with
a TNT barrel to blow it open, or a vein of nuggets in a diagonal line. Positions are relative to an
anchor the generator picks in the piece's band of the field (with a little random jitter).

A theme (archetype) gives each level an identity: it changes how often each kind of item spawns and
which set pieces are favoured, and its name is shown in game ("Level 4 · Gem Cave").
"""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Band = Literal["shallow", "middle", "deep"]
Category = Literal["gold", "gem", "chest", "rock", "explosive", "creature", "hazard", "crystal", "pot"]


class Slot(BaseModel):
    model_config = ConfigDict(extra="forbid")

    mineral: str
    #: Offset from the anchor, px (y grows downward).
    dx: float = 0
    dy: float = 0
    #: Random shift of up to this many px in each direction.
    jitter: float = Field(default=0, ge=0, le=30)
    #: Chance this slot is filled (1 = always).
    chance: float = Field(default=1, gt=0, le=1)


class SetPiece(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    name: str
    #: Where in the field the anchor goes: top 30%, the middle, or the bottom part.
    band: Band
    weight: float = Field(default=1, gt=0)
    #: Themes favour pieces by tag (e.g. Gem Cave likes "gem"). "gate": the piece's heavy item is
    #: the point (Boulder Gate, Giant Dig), so what it hides doesn't count toward the blocking cap.
    tags: list[str] = Field(default_factory=list)
    slots: list[Slot] = Field(min_length=2)
    #: Free-text design notes. Not shown in game.
    notes: str = ""


class Archetype(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    name: str
    #: One line shown when the level starts.
    blurb: str
    weight: float = Field(default=1, gt=0)
    min_level: int = Field(default=1, ge=1)
    #: Spawn weight multipliers by item category (missing = 1).
    spawn_mult: dict[Category, float] = Field(default_factory=dict)
    #: Set piece weight multipliers by tag (missing = 1).
    piece_tags: dict[str, float] = Field(default_factory=dict)


class LevelDesign(BaseModel):
    model_config = ConfigDict(extra="forbid")

    set_pieces: list[SetPiece] = Field(min_length=1)
    archetypes: list[Archetype] = Field(min_length=1)
