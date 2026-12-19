"""Seeded level generation. Pure functions, no FastAPI."""

import math
from collections.abc import Sequence
from dataclasses import dataclass
from random import Random

from app.core.rng import make_rng
from app.engine.difficulty_engine import BASE_MAX_LIFT, item_count, liftable_value, min_field_value, rock_weight_mult
from app.schemas.mineral import Mineral
from app.schemas.run import FieldItem, Motion
from app.schemas.upgrade import HookModifiers

#: World units shared with the frontend (frontend/src/config.ts and game/layout.ts).
WORLD_WIDTH = 1872
WORLD_HEIGHT = 1053


@dataclass(frozen=True)
class FieldArea:
    left: float
    top: float
    right: float
    bottom: float


#: Underground area where items may be placed (below the miner).
FIELD_AREA = FieldArea(left=50, top=280, right=WORLD_WIDTH - 50, bottom=WORLD_HEIGHT - 24)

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
    pool = [m for m in minerals if m.min_level <= level and m.spawns]
    if not pool:
        return []

    by_id = {m.id: m for m in minerals}
    weights = [m.spawn_weight * (rock_weight_mult(level) if m.category == "rock" else 1) for m in pool]
    items: list[FieldItem] = []
    for _ in range(item_count(level)):
        _place(items, rng.choices(pool, weights=weights, k=1)[0], rng, area)

    # Top up with gold so every field is worth something; the quota is a share of this value.
    filler = next((m for m in pool if m.id == FILLER_MINERAL), pool[0])
    for _ in range(30):
        if liftable_value(items, by_id) >= min_field_value(level):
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
                FieldItem(
                    id=len(items),
                    mineral_id=mineral.id,
                    x=x,
                    y=y,
                    radius=r,
                    weight=mineral.weight,
                    value=value,
                    motion=_motion(mineral, x, y, rng, area),
                )
            )
            return


def _motion(mineral: Mineral, x: float, y: float, rng: Random, area: FieldArea) -> Motion | None:
    """Pick a creature's path, kept inside the field."""
    spec = mineral.motion
    if spec is None:
        return None
    r = mineral.radius
    room_x = min(x - area.left - r, area.right - r - x)
    room_y = min(y - area.top - r, area.bottom - r - y)
    return Motion(
        sway=max(0.0, min(rng.uniform(spec.sway_min, spec.sway_max), room_x)),
        bob=max(0.0, min(spec.bob, room_y)),
        speed=rng.uniform(spec.speed_min, spec.speed_max),
        phase=rng.uniform(0, 2 * math.pi),
    )


def shatter_positions(seed: int, level: int, crystal: FieldItem, count: int, area: FieldArea = FIELD_AREA):
    """Where a crystal's shards land: scattered 45-80 px around it, inside the field (seeded)."""
    rng = make_rng(seed, level, "shatter", crystal.id)
    out = []
    for i in range(count):
        a = (i / count) * 2 * math.pi + rng.uniform(-0.4, 0.4)
        d = rng.uniform(45, 80)
        x = min(max(crystal.x + math.cos(a) * d, area.left + 10), area.right - 10)
        y = min(max(crystal.y + math.sin(a) * d, area.top + 10), area.bottom - 10)
        out.append((x, y))
    return out
