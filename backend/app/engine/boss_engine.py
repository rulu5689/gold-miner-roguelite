"""Boss levels: building a boss out of field items, its attacks, and when its heart can be taken.

A boss is plates (rocks) around a heart. Because they are ordinary field items, every hook, magnet,
drill and blast already works on them. There are two kinds:

- Rings (the Rock Golem): it stands still. Outer layers are physical cover; the heart can only be
  grabbed and collected once `expose_at` plates or fewer are left on the innermost layer.
- Snakes (the Rock Snake): the heart is its head, the plates are stones riding behind it, and the whole
  row slides along a loop through the field (engine/snake_path.py). The head can be taken once
  `expose_at` stones or fewer are left. The frontend moves it and says how far it has come (`boss_at`)
  whenever a rule depends on it; `move_to` then puts every stone where it is, so blasts just work.

See app/data/bosses.json.
"""

import math
import random
from collections.abc import Callable
from dataclasses import dataclass, field

from app.core.rng import make_rng
from app.engine.game_content import GameContent
from app.engine.level_engine import FIELD_AREA, HOOK_X, into_reach, reachable
from app.engine.snake_path import distance_to_path, make_path, point_at, winch_side
from app.schemas.boss import Boss, BossState, PlateLayer, SnakeState
from app.schemas.run import FieldItem, RunState

#: Where the boss stands: its heart this far above the bottom of the field, within this distance of
#: the middle (sideways, so it stays well inside the swing).
BOSS_FROM_BOTTOM = 190
BOSS_SIDEWAYS = 330
#: Gold nuggets shaken loose by a slam land this far beyond the plates.
SLAM_NEAR, SLAM_FAR = 55, 130
NUGGET = "gold_small"
TNT = "tnt_barrel"
#: A snake's TNT stands this far off its path (px): clear of the body, well within a blast of it.
TNT_OFF_PATH = 78
#: Things on a snake's field keep this far from its path, and from each other.
OFF_PATH = 66
APART = 110
#: Rocks a snake spits land between these heights.
SPIT_FROM, SPIT_TO = FIELD_AREA.top + 50, FIELD_AREA.bottom - 60
#: Attacks allowed beyond what the clock explains (network jitter, a paused game).
SPARE_ACTIONS = 2


class BossRuleError(ValueError):
    """A request the boss rules don't allow."""


@dataclass
class BossActionResult:
    action: str
    spawned: list[FieldItem] = field(default_factory=list)


def boss_for_level(level: int, content: GameContent) -> Boss | None:
    return next((b for b in content.bosses if level in b.levels), None)


def plate_slots(state: BossState, layer: PlateLayer) -> list[tuple[float, float]]:
    """Where a layer's plates sit: evenly around the heart, the first one straight above it."""
    n = layer.plates
    return [
        (state.x + math.cos(-math.pi / 2 + 2 * math.pi * i / n) * layer.ring_radius,
         state.y + math.sin(-math.pi / 2 + 2 * math.pi * i / n) * layer.ring_radius)
        for i in range(n)
    ]


def body_slots(layers: list[PlateLayer], head_gap: float) -> list[tuple[str, float]]:
    """A snake's stones from neck to tail: which mineral, and how far behind the head."""
    slots, behind = [], head_gap
    for layer in layers:
        for _ in range(layer.plates):
            slots.append((layer.plate, behind))
            behind += layer.spacing
    return slots


def move_to(run: RunState, travelled: float | None = None) -> None:
    """Put a snake's head and stones where they are after sliding this far (None: where it last was).
    It never goes backwards. Does nothing without a snake."""
    snake = run.boss.snake if run.boss else None
    if snake is None:
        return
    snake.travelled = max(snake.travelled, travelled or 0)
    run.boss.x, run.boss.y = point_at(snake.path, snake.path_step, snake.travelled)
    for item in run.items:
        if item.behind is not None:
            item.x, item.y = point_at(snake.path, snake.path_step, snake.travelled - item.behind)


def plates_left(run: RunState, layer: PlateLayer) -> int:
    return sum(1 for item in run.items if item.mineral_id == layer.plate)


def stones_left(run: RunState) -> int:
    """Stones still riding on the snake (one on the hook is already off)."""
    return sum(1 for item in run.items if item.behind is not None and not is_heart(run, item))


def heart_exposed(run: RunState) -> bool:
    if run.boss is None:
        return False
    left = stones_left(run) if run.boss.snake else plates_left(run, run.boss.inner)
    return left <= run.boss.expose_at


def is_heart(run: RunState, item: FieldItem) -> bool:
    return run.boss is not None and item.mineral_id == run.boss.heart


def check_heart(run: RunState, item: FieldItem) -> None:
    """The heart can't be taken while it's still covered by plates (or the head while the body is whole)."""
    if is_heart(run, item) and not heart_exposed(run):
        raise BossRuleError(f"The {run.boss.name} is still armored")


def add_boss(run: RunState, boss: Boss, content: GameContent) -> None:
    """Turn the level just generated into a boss level: thin the field out, clear room around the boss,
    and place its plates, its heart and its TNT."""
    rng = make_rng(run.seed, run.level, "boss", boss.id)
    if boss.snake:
        _add_snake(run, boss, content, rng)
    else:
        _add_golem(run, boss, content, rng)
    run.archetype, run.archetype_name, run.archetype_blurb = boss.id, boss.name, boss.blurb


def _add_golem(run: RunState, boss: Boss, content: GameContent, rng: random.Random) -> None:
    x = HOOK_X + rng.uniform(-BOSS_SIDEWAYS, BOSS_SIDEWAYS)
    y = FIELD_AREA.bottom - BOSS_FROM_BOTTOM
    run.boss = BossState(
        id=boss.id,
        name=boss.name,
        x=x,
        y=y,
        heart=boss.heart,
        layers=boss.layers,
        expose_at=boss.expose_at,
        action_every=boss.action_every,
    )
    _thin_out(run, boss, content, rng, lambda i: math.hypot(i.x - x, i.y - y))
    for layer in boss.layers:
        _new_items(run, content, layer.plate, plate_slots(run.boss, layer), exact=True)
    _new_items(run, content, boss.heart, [(x, y)], exact=True)
    side = 1 if x < HOOK_X else -1  # the barrel stands on the side nearer the middle
    away = run.boss.radius + 95
    spots = [(x + side * away, y - 25), (x - side * away, y - 25)]
    _new_items(run, content, TNT, spots[: boss.tnt_nearby])


def _add_snake(run: RunState, boss: Boss, content: GameContent, rng: random.Random) -> None:
    path, step = make_path(rng)
    run.boss = BossState(
        id=boss.id,
        name=boss.name,
        x=path[0][0],
        y=path[0][1],
        heart=boss.heart,
        layers=boss.layers,
        expose_at=boss.expose_at,
        snake=SnakeState(**boss.snake.model_dump(), path=path, path_step=step),
        action_every=boss.action_every,
    )
    _thin_out(run, boss, content, rng, lambda i: distance_to_path(path, i.x, i.y))
    _new_items(run, content, boss.heart, [path[0]], exact=True)[0].behind = 0
    _grow_stones(run, content, body_slots(boss.layers, boss.snake.head_gap))
    _new_items(run, content, TNT, _barrel_spots(run, rng, boss.snake.barrels), exact=True)


def _thin_out(
    run: RunState, boss: Boss, content: GameContent, rng: random.Random, distance: Callable[[FieldItem], float]
) -> None:
    """Room around the boss, then only `rock_share` of the rocks and `field_share` of everything else's value."""
    by_id = content.minerals_by_id
    items = [i for i in run.items if distance(i) > boss.keep_clear]
    is_rock = [by_id[i.mineral_id].category == "rock" for i in items]
    budget = boss.field_share * sum(i.value for i, rock in zip(items, is_rock) if not rock)
    order = list(range(len(items)))
    rng.shuffle(order)
    kept, total = [], 0
    for k in order:
        item = items[k]
        if is_rock[k]:
            if rng.random() < boss.rock_share:
                kept.append(item)
        elif budget > 0 and total + item.value <= budget:  # nothing at all (not even $0 items) when it's 0
            kept.append(item)
            total += item.value
    run.items = kept


def boss_action(run: RunState, content: GameContent) -> BossActionResult:
    """The boss's next attack (the frontend asks every `action_every` seconds)."""
    state = run.boss
    if state is None:
        raise BossRuleError("There is no boss on this level")
    if state.defeated:
        return BossActionResult(action="none")
    allowed = math.ceil(run.time_limit / state.action_every) + SPARE_ACTIONS
    if state.actions_done >= allowed:
        raise BossRuleError("The boss has no more attacks this level")
    boss = next(b for b in content.bosses if b.id == state.id)
    action = boss.actions[state.actions_done % len(boss.actions)]
    state.actions_done += 1
    rng = make_rng(run.seed, run.level, "boss-action", state.actions_done)
    if state.snake:
        return _snake_action(run, boss, action, content, rng)

    if action == "regrow":
        # The outermost damaged layer heals first: it closes the gap you made rather than undoing
        # progress on the plates that count.
        damaged = [(layer, gaps) for layer in state.layers if (gaps := _gaps(run, layer))]
        if heart_exposed(run) or not damaged:
            action = "throw"  # staggered, or nothing to regrow
        else:
            layer, gaps = damaged[0]
            rng.shuffle(gaps)
            return BossActionResult("regrow", _new_items(run, content, layer.plate, gaps[: boss.regrow_plates], exact=True))
    if action == "throw":
        spots = [
            (HOOK_X + rng.uniform(-450, 450), rng.uniform(FIELD_AREA.top + 70, state.y - state.radius - 90))
            for _ in boss.throw_rocks
        ]
        spawned = []
        for mineral_id, spot in zip(boss.throw_rocks, spots):
            spawned += _new_items(run, content, mineral_id, [spot])
        return BossActionResult("throw", spawned)
    # slam: nuggets shaken loose around the boss
    spots = []
    for _ in range(boss.slam_nuggets):
        a = rng.uniform(-math.pi * 0.95, math.pi * 0.95) + math.pi / 2  # anywhere but straight above
        d = state.radius + rng.uniform(SLAM_NEAR, SLAM_FAR)
        spots.append((state.x + math.cos(a) * d, state.y + math.sin(a) * d * 0.7))
    return BossActionResult("slam", _new_items(run, content, NUGGET, spots))


def _snake_action(run: RunState, boss: Boss, action: str, content: GameContent, rng: random.Random) -> BossActionResult:
    snake = run.boss.snake
    if action == "dash" and not heart_exposed(run):
        return BossActionResult("dash")
    if action == "regrow" and not heart_exposed(run):
        taken = {item.behind for item in run.items}
        gaps = [slot for slot in body_slots(run.boss.layers, snake.head_gap) if slot[1] not in taken]
        if gaps:
            rng.shuffle(gaps)
            return BossActionResult("regrow", _grow_stones(run, content, gaps[: boss.regrow_plates]))
    if action == "barrels":
        room = snake.max_barrels - sum(1 for item in run.items if item.mineral_id == TNT)
        spots = _barrel_spots(run, rng, min(room, snake.more_barrels))
        if spots:
            return BossActionResult("barrels", _new_items(run, content, TNT, spots, exact=True))
    # Spit rocks: also when it's staggered, has nothing to regrow or the field is full of TNT.
    spawned = []
    for mineral_id in boss.throw_rocks:
        spot = _free_spot(run, rng)
        if spot:
            spawned += _new_items(run, content, mineral_id, [spot], exact=True)
    return BossActionResult("throw", spawned)


def _grow_stones(run: RunState, content: GameContent, slots: list[tuple[str, float]]) -> list[FieldItem]:
    snake = run.boss.snake
    out = []
    for mineral_id, behind in slots:
        spot = point_at(snake.path, snake.path_step, snake.travelled - behind)
        stone = _new_items(run, content, mineral_id, [spot], exact=True)[0]
        stone.behind = behind
        out.append(stone)
    return out


def _barrel_spots(run: RunState, rng: random.Random, count: int) -> list[tuple[float, float]]:
    """Spots beside the snake's path, spread around the loop, on the side the hook comes from (so the
    snake never stands in front of the barrel it's passing)."""
    if count <= 0:
        return []
    path = run.boss.snake.path
    n = len(path)
    start = rng.randrange(n)
    spots: list[tuple[float, float]] = []
    for k in range(count):
        for _ in range(30):
            i = (start + round((k + rng.uniform(-0.35, 0.35)) * n / count)) % n
            spot = winch_side(path, i, TNT_OFF_PATH)
            if _is_free(run, spot, TNT_OFF_PATH - 4, spots):
                spots.append(spot)
                break
    return spots


def _free_spot(run: RunState, rng: random.Random) -> tuple[float, float] | None:
    for _ in range(60):
        spot = (HOOK_X + rng.uniform(-620, 620), rng.uniform(SPIT_FROM, SPIT_TO))
        if _is_free(run, spot, OFF_PATH, []):
            return spot
    return None


def _is_free(run: RunState, spot: tuple[float, float], off_path: float, others: list[tuple[float, float]]) -> bool:
    """In reach, off the snake's path, and clear of whatever already lies there."""
    x, y = spot
    lying = [(i.x, i.y) for i in run.items if i.behind is None] + others
    return (
        reachable(x, y)
        and FIELD_AREA.left + 20 <= x <= FIELD_AREA.right - 20
        and FIELD_AREA.top + 20 <= y <= FIELD_AREA.bottom - 20
        and distance_to_path(run.boss.snake.path, x, y) >= off_path
        and all(math.hypot(x - ox, y - oy) >= APART for ox, oy in lying)
    )


def defeat(run: RunState) -> None:
    if run.boss is not None:
        run.boss.defeated = True


def _gaps(run: RunState, layer: PlateLayer) -> list[tuple[float, float]]:
    """The layer's slots with no plate in them."""
    plates = [item for item in run.items if item.mineral_id == layer.plate]
    return [(x, y) for x, y in plate_slots(run.boss, layer) if not any(math.hypot(p.x - x, p.y - y) < 12 for p in plates)]


def _new_items(
    run: RunState, content: GameContent, mineral_id: str, spots: list[tuple[float, float]], exact: bool = False
) -> list[FieldItem]:
    m = content.minerals_by_id[mineral_id]
    out = []
    for sx, sy in spots:
        sx = min(max(sx, FIELD_AREA.left + 10), FIELD_AREA.right - 10)
        sy = min(max(sy, FIELD_AREA.top + 10), FIELD_AREA.bottom - 10)
        x, y = (sx, sy) if exact else into_reach(sx, sy)
        out.append(FieldItem(id=run.next_item_id, mineral_id=m.id, x=x, y=y, radius=m.radius, weight=m.weight, value=m.value))
        run.next_item_id += 1
    run.items.extend(out)
    return out
