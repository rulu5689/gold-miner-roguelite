"""Seeded level generation. Pure functions, no FastAPI."""

import math
from collections import Counter
from collections.abc import Iterable, Iterator, Mapping, Sequence
from dataclasses import dataclass, field
from random import Random

from app.core.rng import make_rng
from app.engine.difficulty_engine import BASE_MAX_LIFT, item_count, liftable_value, rock_weight_mult
from app.schemas.level_design import Archetype, LevelDesign, SetPiece, Slot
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
#: The lowest third of the field starts here (Deep Diver; frontend game/layout.ts has it too).
DEEP_Y = 779

#: The winch and the widest swing (frontend game/layout.ts HOOK_ORIGIN and game/hookParams.ts
#: maxAngle; a test keeps them in sync). Items outside the swing could never be hit by a straight throw.
HOOK_X = WORLD_WIDTH / 2
HOOK_Y = 169
HOOK_MAX_ANGLE = math.radians(70)
#: Items must sit this far inside the swing's edge (the swing is slowest and hardest to time there).
REACH_MARGIN = math.radians(2)

GAP = 6
PLACEMENT_TRIES = 60
#: Valuables must all find a spot (they go in before the random fill, so there is plenty of room).
VALUABLE_TRIES = 5000
#: At most this share of a field's treasure value may hide behind items a basic hook can't lift
#: (boulders, giant gold): every throw that could reach it would stop dead on one. Set pieces built
#: around a block on purpose (Boulder Gate) don't count.
SHADOW_CAP = 0.10
#: The hook's grab reach, added to item radii when judging what a throw touches (frontend hookParams).
GRAB_RADIUS = 6
#: Categories a throw is after (what a blocker can hide).
TREASURE_CATEGORIES = frozenset({"gold", "gem", "chest", "pot", "creature"})
#: Moves tried per blocker, and blockers moved at most, when a field hides too much.
UNBLOCK_SPOTS = 60
#: Spots tried for a valuable that can't be taken out (giant gold), as a last resort.
UNBLOCK_VALUABLE_SPOTS = 600
#: The random fill places at most this many items a basic hook can't lift (set pieces add their own).
MAX_UNLIFTABLE = 6
UNBLOCK_ROUNDS = 24
#: Most tries land near the bottom, where little sits behind a blocker.
UNBLOCK_DEEP_SHARE = 0.75
UNBLOCK_DEEP_FROM = 0.7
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
    #: Item ids of heavy items that block on purpose (Boulder Gate).
    gate_ids: list[int] = field(default_factory=list)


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
    valuables: Mapping[str, int] | None = None,
) -> LevelLayout:
    """A seeded field for `level`.

    With a `design`, the level gets a theme (which changes spawn weights) and a few hand-designed set
    pieces, placed first. The rest is filled at random. With `value_target`, the field is then fitted
    so its quota-counting value lands within `tolerance` of it (gold added to sparse fields, random
    treasure taken from rich ones, never from set pieces), so the fixed quota is fair on every seed.

    `valuables` fixes how many of the items it names the field holds, exactly: set pieces use some of
    them, the rest are scattered, and the random fill and the fitting leave them alone.
    """
    rng = make_rng(seed, level)
    left = dict(valuables or {})  # valuables still to place
    pool = [m for m in minerals if m.min_level <= level and m.spawns and m.id not in left]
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
    gates: set[int] = set()  # heavy items of pieces that block on purpose
    pieces: list[str] = []
    if design:
        for _ in range(set_piece_count(level)):
            piece = _pick_piece(design.set_pieces, level, by_id, archetype, pieces, left, rng)
            if piece is None:
                break
            placed = _place_piece(items, piece, by_id, left, rng, area)
            if placed:
                for item in placed:
                    if item.mineral_id in left:
                        left[item.mineral_id] -= 1
                protected.update(id(i) for i in placed)
                if "gate" in piece.tags:
                    gates.update(id(i) for i in placed if i.weight > BASE_MAX_LIFT)
                pieces.append(piece.id)

    for mineral_id, count in left.items():
        for _ in range(count):
            if not _place(items, by_id[mineral_id], rng, area, VALUABLE_TRIES):
                raise ValueError(f"no room for {mineral_id} on level {level} (seed {seed})")
    fixed = frozenset(left)

    light = [m for m in pool if m.weight <= BASE_MAX_LIFT]
    light_weights = [w for m, w in zip(pool, weights) if m.weight <= BASE_MAX_LIFT]
    heavy = sum(i.weight > BASE_MAX_LIFT for i in items)
    for _ in range(max(0, item_count(level) - len(items))):
        m = rng.choices(pool, weights=weights, k=1)[0]
        if m.weight > BASE_MAX_LIFT:
            if heavy >= MAX_UNLIFTABLE:
                m = rng.choices(light, weights=light_weights, k=1)[0]
            else:
                heavy += 1
        _place(items, m, rng, area)

    if value_target is not None:
        _fit_value(items, value_target, tolerance, pool, by_id, rng, area, protected, fixed)
    _unblock(items, by_id, protected, gates, rng, area, fixed)
    exempt = {k for k, i in enumerate(items) if id(i) in gates}
    items = [item.model_copy(update={"id": i}) for i, item in enumerate(items)]
    return LevelLayout(items=items, archetype=archetype, pieces=pieces, gate_ids=sorted(exempt))


# --- Blockers: treasure hidden behind items too heavy to lift ----------------------------------------


def _angles(item: FieldItem) -> tuple[float, float, float]:
    """The swing angles at which a straight throw touches `item`: (low, high, distance)."""
    dx, dy = item.x - HOOK_X, item.y - HOOK_Y
    dist = math.hypot(dx, dy)
    centre = math.atan2(dx, dy)
    half = math.asin(min(1.0, (item.radius + GRAB_RADIUS) / max(dist, 1e-6)))
    return centre - half, centre + half, dist


def _covered(low: float, high: float, intervals: list[tuple[float, float]]) -> bool:
    """Whether the union of `intervals` covers [low, high]."""
    reach = low
    for a, b in sorted(intervals):
        if a > reach:
            return False
        reach = max(reach, b)
        if reach >= high:
            return True
    return reach >= high


def shadowed_share(items: Sequence[FieldItem], by_id: dict[str, Mineral], exempt: frozenset[int] | set[int] = frozenset()) -> float:
    """Share of the field's treasure value that every straight throw would reach only through an item
    a basic hook can't lift. Blockers in `exempt` (set piece blocks, by object id) don't count: what
    they hide is hidden on purpose."""
    blockers = [b for b in items if b.weight > BASE_MAX_LIFT]
    treasure = [t for t in items if by_id[t.mineral_id].category in TREASURE_CATEGORIES and t.weight <= BASE_MAX_LIFT]
    total = sum(t.value for t in treasure)
    if not blockers or total <= 0:
        return 0.0
    shadows = [_angles(b) for b in blockers]
    hidden = 0
    for t in treasure:
        low, high, dist = _angles(t)
        nearer = [(a, b) for (a, b, d), blk in zip(shadows, blockers) if d < dist]
        if not _covered(low, high, nearer):
            continue
        on_purpose = [(a, b) for (a, b, d), blk in zip(shadows, blockers) if d < dist and id(blk) in exempt]
        if not _covered(low, high, on_purpose):
            hidden += t.value
    return hidden / total


def _hiders(items: Sequence[FieldItem], by_id: dict[str, Mineral], exempt: set[int]) -> dict[int, float]:
    """For each blocker (by object id): the value of hidden treasure it helps hide."""
    blockers = [b for b in items if b.weight > BASE_MAX_LIFT]
    shadows = [(b, *_angles(b)) for b in blockers]
    score: dict[int, float] = {id(b): 0.0 for b in blockers}
    for t in items:
        if by_id[t.mineral_id].category not in TREASURE_CATEGORIES or t.weight > BASE_MAX_LIFT:
            continue
        low, high, dist = _angles(t)
        nearer = [(b, a, z) for b, a, z, d in shadows if d < dist]
        if not _covered(low, high, [(a, z) for _, a, z in nearer]):
            continue
        if _covered(low, high, [(a, z) for b, a, z in nearer if id(b) in exempt]):
            continue  # hidden on purpose
        for b, a, z in nearer:
            if a < high and z > low:
                score[id(b)] += t.value
    return score


def _unblock(
    items: list[FieldItem],
    by_id: dict[str, Mineral],
    protected: set[int],
    gates: set[int],
    rng: Random,
    area: FieldArea,
    fixed: frozenset[str] = frozenset(),
) -> None:
    """Move blockers (not set pieces) until the field hides at most SHADOW_CAP of its treasure.
    Each round moves the blocker involved in hiding the most to the best spot found (mostly near the
    bottom, where little sits behind it); a move may not help alone (two blockers side by side), as
    long as it doesn't make things worse."""
    exempt = gates
    for _ in range(UNBLOCK_ROUNDS):
        share = shadowed_share(items, by_id, exempt)
        if share <= SHADOW_CAP:
            return
        score = _hiders(items, by_id, exempt)
        movable = [b for b in items if b.weight > BASE_MAX_LIFT and id(b) not in protected and score.get(id(b), 0) > 0]
        if not movable:
            return
        worst = max(movable, key=lambda b: score[id(b)])
        moved = _better_spot(items, worst, share, by_id, exempt, rng, area, UNBLOCK_SPOTS)
        if moved is None:
            break  # nowhere to put it
        items[items.index(worst)] = moved
    # Still too much hidden (a crowded field): take the worst blockers out. They don't count toward
    # the field's value, so the quota is unaffected. Valuables stay, as their number is fixed: once
    # only those are in the way, they get a longer search for a better spot.
    while (share := shadowed_share(items, by_id, exempt)) > SHADOW_CAP:
        score = _hiders(items, by_id, exempt)
        movable = [b for b in items if b.weight > BASE_MAX_LIFT and id(b) not in protected and score.get(id(b), 0) > 0]
        if not movable:
            return
        spare = [b for b in movable if b.mineral_id not in fixed]
        worst = max(spare or movable, key=lambda b: score[id(b)])
        if spare:
            items.remove(worst)
            continue
        moved = _better_spot(items, worst, share, by_id, exempt, rng, area, UNBLOCK_VALUABLE_SPOTS)
        if moved is None or shadowed_share([moved if i is worst else i for i in items], by_id, exempt) >= share:
            return
        items[items.index(worst)] = moved


def _better_spot(
    items: list[FieldItem],
    blocker: FieldItem,
    share: float,
    by_id: dict[str, Mineral],
    exempt: set[int],
    rng: Random,
    area: FieldArea,
    tries: int,
) -> FieldItem | None:
    """`blocker` moved to the spot (of `tries` random ones) where the field hides the least treasure,
    or None if every spot hides more than `share`."""
    best = None
    r = blocker.radius
    for _ in range(tries):
        x = rng.uniform(area.left + r, area.right - r)
        deep = rng.random() < UNBLOCK_DEEP_SHARE
        top = area.top + (area.bottom - area.top) * UNBLOCK_DEEP_FROM if deep else area.top
        y = rng.uniform(top + r, area.bottom - r)
        if not reachable(x, y) or any(o is not blocker and math.hypot(o.x - x, o.y - y) < o.radius + r + GAP for o in items):
            continue
        moved = blocker.model_copy(update={"x": x, "y": y})
        s = shadowed_share([moved if i is blocker else i for i in items], by_id, exempt)
        if s <= share:
            best, share = moved, s
    return best


def _pick_piece(
    pieces: Sequence[SetPiece],
    level: int,
    by_id: dict[str, Mineral],
    archetype: Archetype | None,
    used: list[str],
    left: Mapping[str, int],
    rng: Random,
) -> SetPiece | None:
    """A set piece allowed on this level (every item in it is, and it needs no more valuables than are
    `left` to place), favoured by the theme, not repeated."""
    eligible = [
        p
        for p in pieces
        if p.id not in used
        and all(s.mineral in by_id and by_id[s.mineral].min_level <= level for s in p.slots)
        and all(n <= left.get(m, n) for m, n in _always(p).items())
    ]
    if not eligible:
        return None

    def weight(p: SetPiece) -> float:
        w = p.weight
        for tag in p.tags:
            w *= archetype.piece_tags.get(tag, 1) if archetype else 1
        return w

    return rng.choices(eligible, weights=[weight(p) for p in eligible], k=1)[0]


def _always(piece: SetPiece) -> Counter[str]:
    """How many of each item the piece always has (slots without a chance)."""
    return Counter(s.mineral for s in piece.slots if s.chance >= 1)


def _roll_slots(piece: SetPiece, left: Mapping[str, int], rng: Random) -> list[Slot]:
    """The slots to fill: a slot with a chance may stay empty, and does when its valuable has run out."""
    always = _always(piece)
    spare = {m: n - always[m] for m, n in left.items()}
    slots = []
    for s in piece.slots:
        if s.chance < 1:
            if rng.random() >= s.chance or spare.get(s.mineral, 1) <= 0:
                continue
            if s.mineral in spare:
                spare[s.mineral] -= 1
        slots.append(s)
    return slots


def _place_piece(
    items: list[FieldItem], piece: SetPiece, by_id: dict[str, Mineral], left: Mapping[str, int], rng: Random, area: FieldArea
) -> list[FieldItem]:
    """Find a spot in the piece's band where every slot fits; returns the items placed (none if no spot)."""
    slots = _roll_slots(piece, left, rng)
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
    fixed: frozenset[str] = frozenset(),
) -> None:
    """Nudge the field's quota-counting value into [target - tolerance, target + tolerance].
    Items in `protected` (set pieces, by object id) and `fixed` valuables are never removed."""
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
        removable = [
            i for i in items if id(i) not in protected and i.mineral_id not in fixed and 0 < counted(i) <= value - low
        ]
        if not removable:
            break
        items.remove(rng.choice(removable))


def _place(items: list[FieldItem], mineral: Mineral, rng: Random, area: FieldArea, tries: int = PLACEMENT_TRIES) -> bool:
    """Put one item at a random free spot; False if none was found."""
    r = mineral.radius
    for _ in range(tries):
        x = rng.uniform(area.left + r, area.right - r)
        top = area.top + (area.bottom - area.top) * DEEP_FROM if _is_deep(mineral) else area.top
        y = rng.uniform(top + r, area.bottom - r)
        if not reachable(x, y) or any(math.hypot(o.x - x, o.y - y) < o.radius + r + GAP for o in items):
            continue
        item = _make_item(len(items), mineral, x, y, rng, area)
        if item_reachable(item):
            items.append(item)
            return True
    return False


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


#: New items keep this far from what's there already, px; that many spots are looked at.
SPAWN_GAP = 6
SPAWN_TRIES = 40


def clear_spot(items: Sequence[FieldItem], radius: float, spots: Iterable[tuple[float, float]]) -> tuple[float, float]:
    """The first of `spots` where something this big touches no other item; if they're all taken, the one with the most room."""
    best, most = (0.0, 0.0), -math.inf
    for x, y in spots:
        spot = into_reach(x, y)
        room = min((math.hypot(spot[0] - o.x, spot[1] - o.y) - o.radius for o in items), default=math.inf) - radius
        if room >= SPAWN_GAP:
            return spot
        if room > most:
            best, most = spot, room
    return best


def shatter_spots(rng: Random, crystal: FieldItem, k: int, count: int, area: FieldArea = FIELD_AREA) -> Iterator[tuple[float, float]]:
    """Where shard `k` of `count` may land: 45-80 px from the crystal, each shard on its own side; then further off and further round."""
    for n in range(SPAWN_TRIES):
        more = n / SPAWN_TRIES
        a = (k / count) * 2 * math.pi + rng.uniform(-0.4, 0.4) * (1 + 4 * more)
        d = rng.uniform(45, 80 + 60 * more)
        x = min(max(crystal.x + math.cos(a) * d, area.left + 10), area.right - 10)
        y = min(max(crystal.y + math.sin(a) * d, area.top + 10), area.bottom - 10)
        yield x, y
