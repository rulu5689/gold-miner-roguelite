"""Seeded level generation. Pure functions, no FastAPI."""

import math
from collections.abc import Sequence
from dataclasses import dataclass, field
from random import Random

from app.core.rng import make_rng
from app.engine.difficulty_engine import BASE_MAX_LIFT, item_count, liftable_value, rock_weight_mult
from app.schemas.level_design import Archetype, LevelDesign, SetPiece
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

#: The winch and the widest swing (frontend game/layout.ts HOOK_ORIGIN and game/hookParams.ts
#: maxAngle; a test keeps them in sync). Items outside the swing could never be hit by a straight throw.
HOOK_X = WORLD_WIDTH / 2
HOOK_Y = 169
HOOK_MAX_ANGLE = math.radians(70)
#: Items must sit this far inside the swing's edge (the swing is slowest and hardest to time there).
REACH_MARGIN = math.radians(2)

GAP = 6
PLACEMENT_TRIES = 60
#: Most gold a sparse field gets topped up with (placements, not dollars).
MAX_TOP_UP = 120
#: Where set piece anchors go, as shares of the field's height (top to bottom).
BANDS = {"shallow": (0.0, 0.3), "middle": (0.25, 0.65), "deep": (0.55, 1.0)}
ANCHOR_TRIES = 50
#: Valuable items (this much or more, and all gems) spawn in the deeper part of the field.
DEEP_VALUE = 400
#: Deep items are placed in the bottom part of the field, below this share of its height.
DEEP_FROM = 0.45

assert BASE_MAX_LIFT == HookModifiers().max_lift_weight, "quota rules and the base hook must agree"


def reachable(x: float, y: float) -> bool:
    """Whether a straight throw at some swing angle passes over (x, y)."""
    return y > HOOK_Y and abs(math.atan2(x - HOOK_X, y - HOOK_Y)) <= HOOK_MAX_ANGLE - REACH_MARGIN


def item_reachable(item: FieldItem) -> bool:
    """The item's spot, and for creatures every corner of their path, is within the swing."""
    if item.motion is None:
        return reachable(item.x, item.y)
    m = item.motion
    return all(reachable(item.x + sx * m.sway, item.y + sy * m.bob) for sx in (-1, 1) for sy in (-1, 1))


def into_reach(x: float, y: float) -> tuple[float, float]:
    """Move a spot sideways toward the middle until a throw can reach it (spawns use this)."""
    if reachable(x, y):
        return x, y
    y = max(y, HOOK_Y + 1)
    limit = (y - HOOK_Y) * math.tan(HOOK_MAX_ANGLE - REACH_MARGIN) * 0.999
    return HOOK_X + max(-limit, min(limit, x - HOOK_X)), y


def _is_deep(mineral: Mineral) -> bool:
    return mineral.category == "gem" or mineral.value >= DEEP_VALUE


@dataclass
class LevelLayout:
    """A generated field, plus what shaped it (for the HUD and for tests)."""

    items: list[FieldItem]
    archetype: Archetype | None = None
    #: Ids of the set pieces placed, in order.
    pieces: list[str] = field(default_factory=list)


def set_piece_count(level: int) -> int:
    """Hand-designed set pieces per level: 1 on levels 1-2, growing to 4 from level 9."""
    return min(4, 1 + level // 3)


def pick_archetype(seed: int, level: int, archetypes: Sequence[Archetype]) -> Archetype | None:
    """The level's theme, seeded (so a seed always gives the same theme on the same level)."""
    eligible = [a for a in archetypes if a.min_level <= level]
    if not eligible:
        return None
    return make_rng(seed, level, "archetype").choices(eligible, weights=[a.weight for a in eligible], k=1)[0]


def generate_level(
    seed: int,
    level: int,
    minerals: Sequence[Mineral],
    value_target: float | None = None,
    tolerance: float = 0.06,
    area: FieldArea = FIELD_AREA,
    design: LevelDesign | None = None,
) -> list[FieldItem]:
    """The items of build_level (see there)."""
    return build_level(seed, level, minerals, value_target, tolerance, area, design).items


def build_level(
    seed: int,
    level: int,
    minerals: Sequence[Mineral],
    value_target: float | None = None,
    tolerance: float = 0.06,
    area: FieldArea = FIELD_AREA,
    design: LevelDesign | None = None,
    archetype: Archetype | None = None,
) -> LevelLayout:
    """A seeded field for `level`.

    With a `design`, the level gets a theme (which changes spawn weights) and a few hand-designed set
    pieces, placed first. The rest is filled at random. With `value_target`, the field is then fitted
    so its quota-counting value lands within `tolerance` of it (gold added to sparse fields, random
    treasure taken from rich ones, never from set pieces), so the fixed quota is fair on every seed.
    """
    rng = make_rng(seed, level)
    pool = [m for m in minerals if m.min_level <= level and m.spawns]
    if not pool:
        return LevelLayout(items=[])

    by_id = {m.id: m for m in minerals}
    if archetype is None and design:
        archetype = pick_archetype(seed, level, design.archetypes)
    mult = archetype.spawn_mult if archetype else {}
    weights = [
        m.spawn_weight * (rock_weight_mult(level) if m.category == "rock" else 1) * mult.get(m.category, 1) for m in pool
    ]
    items: list[FieldItem] = []
    protected: set[int] = set()
    pieces: list[str] = []
    if design:
        for _ in range(set_piece_count(level)):
            piece = _pick_piece(design.set_pieces, level, by_id, archetype, pieces, rng)
            if piece is None:
                break
            placed = _place_piece(items, piece, by_id, rng, area)
            if placed:
                protected.update(id(i) for i in placed)
                pieces.append(piece.id)

    for _ in range(max(0, item_count(level) - len(items))):
        _place(items, rng.choices(pool, weights=weights, k=1)[0], rng, area)

    if value_target is not None:
        _fit_value(items, value_target, tolerance, pool, by_id, rng, area, protected)
    items = [item.model_copy(update={"id": i}) for i, item in enumerate(items)]
    return LevelLayout(items=items, archetype=archetype, pieces=pieces)


def _pick_piece(
    pieces: Sequence[SetPiece],
    level: int,
    by_id: dict[str, Mineral],
    archetype: Archetype | None,
    used: list[str],
    rng: Random,
) -> SetPiece | None:
    """A set piece allowed on this level (every item in it is), favoured by the theme, not repeated."""
    eligible = [
        p for p in pieces if p.id not in used and all(s.mineral in by_id and by_id[s.mineral].min_level <= level for s in p.slots)
    ]
    if not eligible:
        return None

    def weight(p: SetPiece) -> float:
        w = p.weight
        for tag in p.tags:
            w *= archetype.piece_tags.get(tag, 1) if archetype else 1
        return w

    return rng.choices(eligible, weights=[weight(p) for p in eligible], k=1)[0]


def _place_piece(
    items: list[FieldItem], piece: SetPiece, by_id: dict[str, Mineral], rng: Random, area: FieldArea
) -> list[FieldItem]:
    """Find a spot in the piece's band where every slot fits; returns the items placed (none if no spot)."""
    slots = [s for s in piece.slots if s.chance >= 1 or rng.random() < s.chance]
    top, bottom = BANDS[piece.band]
    height = area.bottom - area.top
    for _ in range(ANCHOR_TRIES):
        ax = rng.uniform(area.left, area.right)
        ay = rng.uniform(area.top + height * top, area.top + height * bottom)
        spots = []
        for s in slots:
            m = by_id[s.mineral]
            x = ax + s.dx + rng.uniform(-s.jitter, s.jitter)
            y = ay + s.dy + rng.uniform(-s.jitter, s.jitter)
            inside = (
                area.left + m.radius <= x <= area.right - m.radius
                and area.top + m.radius <= y <= area.bottom - m.radius
                and reachable(x, y)
            )
            clear = all(math.hypot(o.x - x, o.y - y) >= o.radius + m.radius + GAP for o in items) and all(
                math.hypot(ox - x, oy - y) >= om.radius + m.radius + GAP for om, ox, oy in spots
            )
            if not (inside and clear):
                break
            spots.append((m, x, y))
        else:
            placed = [_make_item(len(items) + k, m, x, y, rng, area) for k, (m, x, y) in enumerate(spots)]
            if not all(item_reachable(i) for i in placed):
                continue  # a creature's path would leave the swing
            items.extend(placed)
            return placed
    return []


def _make_item(item_id: int, mineral: Mineral, x: float, y: float, rng: Random, area: FieldArea) -> FieldItem:
    value = mineral.value if mineral.value_max is None else rng.randint(mineral.value, mineral.value_max)
    return FieldItem(
        id=item_id,
        mineral_id=mineral.id,
        x=x,
        y=y,
        radius=mineral.radius,
        weight=mineral.weight,
        value=value,
        motion=_motion(mineral, x, y, rng, area),
    )


def _fit_value(
    items: list[FieldItem],
    target: float,
    tolerance: float,
    pool: Sequence[Mineral],
    by_id: dict[str, Mineral],
    rng: Random,
    area: FieldArea,
    protected: set[int] = frozenset(),
) -> None:
    """Nudge the field's quota-counting value into [target - tolerance, target + tolerance].
    Items in `protected` (set pieces, by object id) are never removed."""
    low, high = target * (1 - tolerance), target * (1 + tolerance)

    def counted(item: FieldItem) -> float:
        return liftable_value([item], by_id)

    # Too poor: add gold, the biggest piece that doesn't overshoot (small nuggets to finish).
    golds = sorted((m for m in pool if m.category == "gold" and m.weight <= BASE_MAX_LIFT), key=lambda m: m.value)
    for _ in range(MAX_TOP_UP):
        value = liftable_value(items, by_id)
        if value >= low or not golds:
            break
        fits = [m for m in golds if m.value <= high - value]
        _place(items, fits[-1] if fits else golds[0], rng, area)

    # Too rich: take away random treasure the quota counts, never dropping below the band.
    while (value := liftable_value(items, by_id)) > high:
        removable = [i for i in items if id(i) not in protected and 0 < counted(i) <= value - low]
        if not removable:
            break
        items.remove(rng.choice(removable))


def _place(items: list[FieldItem], mineral: Mineral, rng: Random, area: FieldArea) -> None:
    r = mineral.radius
    for _ in range(PLACEMENT_TRIES):
        x = rng.uniform(area.left + r, area.right - r)
        top = area.top + (area.bottom - area.top) * DEEP_FROM if _is_deep(mineral) else area.top
        y = rng.uniform(top + r, area.bottom - r)
        if not reachable(x, y) or any(math.hypot(o.x - x, o.y - y) < o.radius + r + GAP for o in items):
            continue
        item = _make_item(len(items), mineral, x, y, rng, area)
        if item_reachable(item):
            items.append(item)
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
        out.append(into_reach(x, y))
    return out
