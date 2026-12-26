"""Read-only game content endpoints."""

from typing import Literal

from fastapi import APIRouter

from app.schemas.achievement import Achievement
from app.schemas.boss import Boss
from app.schemas.level_design import Archetype
from app.schemas.level_plan import LevelPlan
from app.schemas.mineral import Mineral
from app.schemas.transformation import Transformation
from app.schemas.trinket import Trinket
from app.schemas.upgrade import Enhancement, Tag
from app.services.content import (
    load_bosses,
    load_achievements,
    load_enhancements,
    load_level_design,
    load_level_plan,
    load_minerals,
    load_transformations,
    load_trinkets,
    load_upgrades,
)

router = APIRouter(prefix="/config", tags=["config"])
#: Only for working on the game: the published version leaves these out.
dev_router = APIRouter(prefix="/config", tags=["development"])


@router.get("/minerals", response_model=list[Mineral])
def get_minerals() -> list[Mineral]:
    return list(load_minerals())


@router.get("/upgrades", response_model=list[Enhancement])
def get_upgrades() -> list[Enhancement]:
    """The upgrade pool used in game (live passive enhancements)."""
    return list(load_upgrades())


@dev_router.get("/enhancements", response_model=list[Enhancement])
def get_enhancements(
    kind: Literal["passive", "active"] | None = None,
    status: Literal["planned", "live"] | None = None,
    tag: Tag | None = None,
) -> list[Enhancement]:
    """Register 1, optionally filtered, e.g. /config/enhancements?kind=active&status=planned&tag=game_changer."""
    return [
        e
        for e in load_enhancements()
        if (kind is None or e.kind == kind) and (status is None or e.status == status) and (tag is None or tag in e.tags)
    ]


@router.get("/trinkets", response_model=list[Trinket])
def get_trinkets(status: Literal["planned", "live"] | None = None) -> list[Trinket]:
    """Register 2."""
    return [t for t in load_trinkets() if status is None or t.status == status]


@router.get("/transformations", response_model=list[Transformation])
def get_transformations() -> list[Transformation]:
    """Register 3: own enough items of one family and you transform."""
    return list(load_transformations())


@router.get("/achievements", response_model=list[Achievement])
def get_achievements(status: Literal["planned", "live"] | None = None) -> list[Achievement]:
    """Register 4: achievements (the game tracks the live ones)."""
    return [a for a in load_achievements() if status is None or a.status == status]


@router.get("/levels", response_model=LevelPlan)
def get_levels() -> LevelPlan:
    """The fixed quota and field richness of every level."""
    return load_level_plan()


@router.get("/bosses", response_model=list[Boss])
def get_bosses() -> list[Boss]:
    """Live bosses and the levels they appear on."""
    return list(load_bosses())


@dev_router.get("/themes", response_model=list[Archetype])
def get_themes() -> list[Archetype]:
    """Level themes (for the practice menu)."""
    return list(load_level_design().archetypes)
