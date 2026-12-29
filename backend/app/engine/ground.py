"""Items that change what lies in the ground: where a delivery of TNT lands (Special Delivery), and what an
earthquake moves (Seismograph). Pure: they look at the items and say where things go."""

import math
from collections.abc import Callable, Iterable, Sequence

from app.engine.level_engine import FIELD_AREA, GAP, GRAB_RADIUS, HOOK_X, HOOK_Y, into_reach, reachable
from app.schemas.mineral import Mineral
from app.schemas.run import FieldItem, RunState

Point = tuple[float, float]


def soften(run: RunState, item: FieldItem, mineral: Mineral) -> None:
    """Sandstone: a rock is smaller and lighter. What a boss is made of only gets lighter: its armour stays tight."""
    if mineral.category != "rock":
        return
    item.weight = mineral.weight * (1 - run.effects.rock_lighten)
    if mineral.spawns:
        item.radius = mineral.radius * (1 - run.effects.rock_shrink)


#: Directions tried around every rock for a barrel to land.
AROUND = 16
#: What a barrel's spot is worth: every rock in its blast, and more the heavier it is (big rocks leave big gold).
PER_WEIGHT = 0.2
#: A quake tries this many steps between not moving and moving all the way.
QUAKE_STEPS = 12
#: Treasure rises no higher than this below the top of the ground, px.
QUAKE_TOP = 26
#: What the Mole Sapper digs out. It never pushes anything closer to the winch than this, px.
SAPPED = frozenset({"gold", "gem", "chest", "pot", "crystal"})
SAPPER_STOPS = 230
#: With something in the way it goes on until it's past it, this much further at most, px.
SAPPER_DETOUR = 90


def is_loose_rock(item: FieldItem, by_id: dict[str, Mineral]) -> bool:
    mineral = by_id[item.mineral_id]
    return mineral.category == "rock" and mineral.spawns and not item.hooked


def _fits(x: float, y: float, radius: float, others: Iterable[FieldItem], gap: float = GAP) -> bool:
    """In the ground, in reach of a throw, and clear of everything else."""
    return (
        FIELD_AREA.left + radius <= x <= FIELD_AREA.right - radius
        and FIELD_AREA.top + radius <= y <= FIELD_AREA.bottom - radius
        and reachable(x, y)
        and all(math.hypot(x - o.x, y - o.y) >= radius + o.radius + gap for o in others)
    )


def _hides(near: tuple[float, float, float], far: tuple[float, float, float]) -> bool:
    """Whether a throw at the middle of `far` hits `near` first (both: x, y, radius)."""
    near_far, far_far = (math.hypot(x - HOOK_X, y - HOOK_Y) for x, y, _ in (near, far))
    if near_far >= far_far:
        return False
    between = abs(math.atan2(near[0] - HOOK_X, near[1] - HOOK_Y) - math.atan2(far[0] - HOOK_X, far[1] - HOOK_Y))
    return math.sin(min(between, math.pi / 2)) * near_far < near[2] + GRAB_RADIUS


def _best_spot(rocks: list[FieldItem], lying: list[FieldItem], taken: list[Point], radius: float, blast: float, in_sight: bool) -> Point | None:
    """The spot beside a rock where a blast takes the most rocks with it (`in_sight`: where nothing's in front of it)."""
    best: tuple[float, Point] | None = None
    for rock in rocks:
        for k in range(AROUND):
            a = 2 * math.pi * k / AROUND
            away = rock.radius + radius + GAP + 2
            x, y = rock.x + math.cos(a) * away, rock.y + math.sin(a) * away
            if not _fits(x, y, radius, lying) or any(math.hypot(x - sx, y - sy) < 2 * radius + GAP for sx, sy in taken):
                continue
            if in_sight and any(_hides((o.x, o.y, o.radius), (x, y, radius)) for o in lying):
                continue
            score = sum(1 + PER_WEIGHT * r.weight for r in rocks if math.hypot(r.x - x, r.y - y) <= blast + r.radius)
            if best is None or score > best[0]:
                best = (score, (x, y))
    return best[1] if best else None


def barrel_spots(items: Sequence[FieldItem], by_id: dict[str, Mineral], count: int, radius: float, blast: float) -> list[Point]:
    """Where `count` barrels land: each beside the rocks where its blast takes the most with it, where a throw can
    reach it (the hook flies on through the blast, so it may well lie in front of a treasure). Fewer when there are
    no more rocks to blow up, none when there's no rock at all."""
    lying = [i for i in items if not i.hooked]
    rocks = [i for i in lying if is_loose_rock(i, by_id)]
    spots: list[Point] = []
    for _ in range(count):
        best = _best_spot(rocks, lying, spots, radius, blast, in_sight=True)
        if best is None and not spots and rocks:  # better one that's hard to hit than none
            best = _best_spot(rocks, lying, spots, radius, blast, in_sight=False) or into_reach(rocks[0].x, rocks[0].y - rocks[0].radius - radius)
        if best is None:
            break
        spots.append(best)
        x, y = best
        rocks = [r for r in rocks if math.hypot(r.x - x, r.y - y) > blast + r.radius]
    return spots


def quake(items: Sequence[FieldItem], by_id: dict[str, Mineral], rise: float, sink: float) -> list[FieldItem]:
    """The ground shakes: treasure rises by up to `rise` px and rocks sink by up to `sink`, as far as there's room.
    Moves the items and returns the ones that moved. Creatures, and what's on the hook, stay."""
    lying = [i for i in items if not i.hooked]
    still = [i for i in lying if i.motion is None]
    treasure = [i for i in still if by_id[i.mineral_id].category in ("gold", "gem", "chest", "pot", "crystal")]
    rocks = [i for i in still if is_loose_rock(i, by_id)]
    moved: list[FieldItem] = []

    def shift(item: FieldItem, by: float, allowed: Callable[[float], bool]) -> None:
        others = [o for o in lying if o is not item]
        for k in range(QUAKE_STEPS, 0, -1):
            y = item.y + by * k / QUAKE_STEPS
            if allowed(y) and _fits(item.x, y, item.radius, others, gap=2):
                item.y = y
                moved.append(item)
                return

    # What's on top goes first, so it makes room for what's below; rocks the other way around, and then
    # treasure that a rock was sitting on gets another chance.
    for item in sorted(treasure, key=lambda i: i.y):
        shift(item, -rise, lambda y, top=FIELD_AREA.top + QUAKE_TOP: y >= top)
    for item in sorted(rocks, key=lambda i: -i.y):
        shift(item, sink, lambda y: True)
    stuck = [i for i in treasure if i not in moved]
    for item in sorted(stuck, key=lambda i: i.y):
        shift(item, -rise, lambda y, top=FIELD_AREA.top + QUAKE_TOP: y >= top)
    return moved


def push(item: FieldItem, items: Sequence[FieldItem], by_id: dict[str, Mineral], far: float) -> bool:
    """The Mole Sapper heaves a treasure `far` px straight toward the winch, so you still aim where you aimed. With
    something in the way it stops before it, or else goes on until it's past it. False: there's no room for it."""
    if by_id[item.mineral_id].category not in SAPPED or item.motion or item.hooked or item.petrified:
        return False
    others = [o for o in items if o is not item and not o.hooked]
    dx, dy = HOOK_X - item.x, HOOK_Y - item.y
    away = math.hypot(dx, dy)
    short = [far * (1 - k / 6) for k in range(5)]
    past = [far + SAPPER_DETOUR * k / 9 for k in range(1, 10)]
    for by in (*short, *past):
        x, y = item.x + dx * by / away, item.y + dy * by / away
        if away - by >= SAPPER_STOPS and _fits(x, y, item.radius, others, gap=3):
            item.x, item.y = x, y
            return True
    return False
