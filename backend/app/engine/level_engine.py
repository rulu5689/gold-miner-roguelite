"""Seeded level generation. Pure functions, no FastAPI."""

import math
from collections.abc import Sequence
from dataclasses import dataclass
from random import Random

from app.core.rng import make_rng
from app.engine.difficulty_engine import BASE_MAX_LIFT, item_count, liftable_value, min_field_value, rock_weight_mult
from app.schemas.mineral import Mineral
from app.schemas.run import FieldItem
from app.schemas.upgrade import HookModifiers

#: World units shared with the frontend (frontend/src/config.ts and game/layout.ts).
WORLD_WIDTH = 1440
WORLD_HEIGHT = 810


@dataclass(frozen=True)
class FieldArea:
    left: float
    top: float
    right: float
    bottom: float


#: Underground area where items may be placed (below the miner).
FIELD_AREA = FieldArea(left=40, top=215, right=WORLD_WIDTH - 40, bottom=WORLD_HEIGHT - 20)

GAP = 6
PLACEMENT_TRIES = 60
FILLER_MINERAL = "gold_medium"
#: Valuable items (this much or more, and all gems) spawn in the deeper part of the field.
DEEP_VALUE = 400
#: Deep items are placed in the bottom part of the field, below this share of its height.
DEEP_FROM = 0.45

assert BASE_MAX_LIFT == HookModifiers().max_lift_weight, "quota rules and the base hook must agree"


def _is_deep(mineral: Mineral) -> bool:
    return mineral.category == "gem" or mineral.value >= DEEP_VALUE


def generate_level(
    seed: int, level: int, minerals: Sequence[Mineral], area: FieldArea = FIELD_AREA
) -> list[FieldItem]:
    rng = make_rng(seed, level)
    pool = [m for m in minerals if m.min_level <= level]
    if not pool:
        return []

    weights = [m.spawn_weight * (rock_weight_mult(level) if m.category == "rock" else 1) for m in pool]
    items: list[FieldItem] = []
    for _ in range(item_count(level)):
        _place(items, rng.choices(pool, weights=weights, k=1)[0], rng, area)

    # Top up with gold so every field is worth something; the quota is a share of this value.
    filler = next((m for m in pool if m.id == FILLER_MINERAL), pool[0])
    for _ in range(30):
        if liftable_value(items) >= min_field_value(level):
            break
        _place(items, filler, rng, area)
    return items


def _place(items: list[FieldItem], mineral: Mineral, rng: Random, area: FieldArea) -> None:
    r = mineral.radius
    for _ in range(PLACEMENT_TRIES):
        x = rng.uniform(area.left + r, area.right - r)
        top = area.top + (area.bottom - area.top) * DEEP_FROM if _is_deep(mineral) else area.top
        y = rng.uniform(top + r, area.bottom - r)
        if all(math.hypot(o.x - x, o.y - y) >= o.radius + r + GAP for o in items):
            value = mineral.value if mineral.value_max is None else rng.randint(mineral.value, mineral.value_max)
            items.append(
                FieldItem(id=len(items), mineral_id=mineral.id, x=x, y=y, radius=r, weight=mineral.weight, value=value)
            )
            return
