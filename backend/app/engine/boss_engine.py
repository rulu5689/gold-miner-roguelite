"""Boss levels: building a boss out of field items, its attacks, and when its heart can be taken.

A boss is plates (rocks) around a heart. Because they are ordinary field items, every hook, magnet,
drill and blast already works on them. There are five kinds:

- Rings (the Rock Golem): it stands still. Outer layers are physical cover; the heart can only be
  grabbed and collected once `expose_at` plates or fewer are left on the innermost layer. Those plates close
  ranks on the side facing the winch whenever one is lost (`close_ranks`), so there's always one to hook.
- Snakes (the Rock Snake): the heart is its head, the plates are stones riding behind it, and the whole
  row slides along a loop through the field (engine/snake_path.py). When it loses stones the rest close
  up, so it gets shorter; it only grows back by swallowing big rocks that lie on its path. The head can be
  taken once `expose_at` stones or fewer are left. The frontend moves it and says how far it has come (`boss_at`)
  whenever a rule depends on it; `move_to` then puts every stone where it is, so blasts just work.
- Burglars (the Nugget Burglar): the heart is a goblin, the armour is the loot in his sack. His rules are
  in engine/burglar.py.
- Fossils (King Rex): the heart is the skull of a walking skeleton, the armour is its bones. Their rules are in
  engine/fossil.py.
- Belts (Big Gus): the heart is the core of a furnace, the armour is the row of pieces that a conveyor belt feeds it.
  The rules are in engine/belt.py.

See app/data/bosses.json.
"""

import math
import random
from collections.abc import Callable

from app.core.rng import make_rng
from app.engine import belt, burglar, fossil
from app.engine.boss_parts import TNT, BossActionResult, BossRuleError
from app.engine.boss_parts import new_items as _new_items
from app.engine.game_content import GameContent
from app.engine.level_engine import FIELD_AREA, HOOK_X, HOOK_Y, clear_spot, into_reach, reachable
from app.engine.snake_path import distance_to_path, make_path, point_at, winch_side
from app.schemas.boss import Boss, BossState, PlateLayer, SnakeState
from app.schemas.run import FieldItem, RunState

#: Where the boss stands: its heart this far above the bottom of the field, within this distance of
#: the middle (sideways, so it stays well inside the swing).
BOSS_FROM_BOTTOM = 190
BOSS_SIDEWAYS = 330
#: Gold nuggets shaken loose by a slam land this far beyond the plates.
SLAM_NEAR, SLAM_FAR = 55, 130
#: Gold out of a golem's plates lands this far to his side: near enough, and not behind him.
BESIDE_GOLEM = (175, 255)
NUGGET = "gold_small"
#: A snake's TNT stands this far off its path (px): clear of the body, well within a blast of it.
TNT_OFF_PATH = 78
#: Things on a snake's field keep this far from its path, and from each other.
OFF_PATH = 66
APART = 110
#: Rocks a snake can swallow lie on its path, this far ahead of its head (px): time to get rid of them.
FOOD_AHEAD = (450, 1300)
#: At the start of the level they're spread out further.
FIRST_FOOD_AHEAD = (650, 2200)
#: Rocks on the path may lie this close to a barrel beside it.
NEAR_BARREL = 66
#: Special Delivery: a keg lands this far from the outside of a golem (px).
DELIVERY_FROM_GOLEM = 44
#: Slack when checking that the head has reached a rock (px).
MOUTH_SLACK = 15
#: Rock Hammer cracks plates up to this many times the distance between neighbours away.
NEXT_TO = 1.3
#: Rocks a snake spits land between these heights.
SPIT_FROM, SPIT_TO = FIELD_AREA.top + 50, FIELD_AREA.bottom - 60
#: A golem's armour gives way: a plate this close to the front (radians) may go to the other side of the heart.
FRONT = math.radians(60)
#: Attacks allowed beyond what the clock explains (network jitter, a paused game).
SPARE_ACTIONS = 2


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


def ring_offsets(slots: int, offsets: list[float], opened: bool) -> list[float]:
    """Where the plates of a golem's inner ring go. `offsets`: where they are now, sorted: how far round the
    heart from the side that faces the winch (radians, -pi to pi); the answer is in the same order. They stand
    shoulder to shoulder in the middle of that side, or, once the ring is `opened`, behind the heart, as many on
    the left as on the right. They never pass each other. (frontend game/ring.ts does exactly the same)"""
    step = 2 * math.pi / slots
    n = len(offsets)
    if not opened:
        return [(i - (n - 1) / 2) * step for i in range(n)]
    left = sum(1 for a in offsets if a < -1e-6)
    while left - (n - left) > 1 and -offsets[left - 1] < FRONT:
        left -= 1
    while (n - left) - left > 1 and offsets[left] < FRONT:
        left += 1
    back = math.pi - step / 2
    return [-back + i * step for i in range(left)] + [back - i * step for i in reversed(range(n - left))]


def close_ranks(run: RunState) -> None:
    """A golem's inner plates stand between its heart and the winch: the ones that are left slide together there.
    Once few enough are left, they slide behind the heart instead."""
    state = run.boss
    if state is None or not state.layers or state.snake:
        return
    ring, facing = state.inner, math.atan2(HOOK_Y - state.y, HOOK_X - state.x)

    def offset(plate: FieldItem) -> float:
        return math.remainder(math.atan2(plate.y - state.y, plate.x - state.x) - facing, 2 * math.pi)

    plates = sorted((i for i in run.items if i.mineral_id == ring.plate and not i.hooked), key=offset)
    for plate, a in zip(plates, ring_offsets(ring.plates, [offset(p) for p in plates], heart_exposed(run))):
        plate.x = state.x + math.cos(facing + a) * ring.ring_radius
        plate.y = state.y + math.sin(facing + a) * ring.ring_radius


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
    It never goes backwards. The same for a burglar on his route, a fossil on its beat and a furnace's belt. A golem stands still,
    but its inner plates may have closed ranks."""
    if run.boss and run.boss.burglar:
        return burglar.move_to(run, travelled)
    if run.boss and run.boss.fossil:
        return fossil.move_to(run, travelled)
    if run.boss and run.boss.belt:
        return belt.move_to(run, travelled)
    snake = run.boss.snake if run.boss else None
    if snake is None:
        return close_ranks(run)
    before = snake.travelled
    snake.travelled = max(before, travelled or 0)
    _close_up(run, snake.travelled - before)
    run.boss.x, run.boss.y = point_at(snake.path, snake.path_step, snake.travelled)
    for item in run.items:
        if item.behind is not None:
            item.x, item.y = point_at(snake.path, snake.path_step, snake.travelled - item.behind)


def riding(run: RunState) -> list[FieldItem]:
    """The stones on the snake, from neck to tail."""
    return sorted((i for i in run.items if i.behind is not None and not is_heart(run, i)), key=lambda i: i.behind)


def _close_up(run: RunState, moved: float) -> None:
    """While the snake travels `moved` px, stones behind a gap slide forward until they're back in line
    (frontend game/snake.ts closeUp does exactly the same)."""
    snake = run.boss.snake
    spacing = {layer.plate: layer.spacing for layer in run.boss.layers}
    place = snake.head_gap
    for stone in riding(run):
        stone.behind = max(place, stone.behind - snake.close_up * moved)
        place += spacing[stone.mineral_id]


def eat(run: RunState, rock_id: int, content: GameContent) -> tuple[list[int], list[FieldItem]]:
    """The snake's head reached a rock on its path. It swallows it, and if it had lost any stones it grows
    one at its tail. Returns what it ate and what grew. A stunned snake has no appetite. (A fossil pulls a
    loose bone back on instead, and a furnace gets what its belt brings.)"""
    state = run.boss
    if state is not None and state.fossil:
        return fossil.rebuild(run, rock_id, content)
    if state is not None and state.belt:
        return belt.feed(run, rock_id, content, make_rng(run.seed, run.level, "feed", rock_id))
    if state is None or state.snake is None:
        raise BossRuleError("There is no snake on this level")
    rock = next((i for i in run.items if i.id == rock_id), None)
    if rock is None or state.defeated or heart_exposed(run):
        return [], []  # a blast got it first, or it's too late to eat
    if rock.mineral_id not in state.snake.eats:
        raise BossRuleError("The snake doesn't eat that")
    reach = content.minerals_by_id[state.heart].radius + rock.radius + MOUTH_SLACK
    if math.hypot(rock.x - state.x, rock.y - state.y) > reach:
        raise BossRuleError("The snake isn't there yet")
    run.items.remove(rock)
    row = riding(run)
    if len(row) >= sum(layer.plates for layer in state.layers):
        return [rock.id], []
    spacing = {layer.plate: layer.spacing for layer in state.layers}
    behind = row[-1].behind + spacing[row[-1].mineral_id] if row else state.snake.head_gap
    return [rock.id], _grow_stones(run, content, [(state.layers[-1].plate, behind)])


def crack_around(run: RunState, plate: FieldItem) -> list[int]:
    """Rock Hammer: a plate was pulled off one of a golem's outer rings, and the ones next to it crack."""
    state = run.boss
    layer = next((ring for ring in state.layers[:-1] if ring.plate == plate.mineral_id), None) if state else None
    if layer is None or state.snake:
        return []
    near = NEXT_TO * 2 * layer.ring_radius * math.sin(math.pi / layer.plates)
    cracked = []
    for other in run.items:
        if other.mineral_id != plate.mineral_id or other.hooked or other.cracked:
            continue
        if math.hypot(other.x - plate.x, other.y - plate.y) <= near:
            other.cracked = True
            cracked.append(other.id)
    return cracked


def disarm(run: RunState, arm: str, attacks: int) -> None:
    """A pickaxe is stuck in a golem's shoulder: that arm sits out its next few attacks."""
    state = run.boss
    if state is None or state.snake or not state.layers:
        raise BossRuleError("There is no golem on this level")
    left, right = state.arms_out
    if state.defeated or (left if arm == "left" else right) > 0:
        raise BossRuleError("That arm is no use to it already")
    state.arms_out = (attacks, right) if arm == "left" else (left, attacks)


def plates_left(run: RunState, layer: PlateLayer) -> int:
    return sum(1 for item in run.items if item.mineral_id == layer.plate)


def stones_left(run: RunState) -> int:
    """Stones still riding on the snake (one on the hook is already off)."""
    return len(riding(run))


def heart_exposed(run: RunState) -> bool:
    if run.boss is None:
        return False
    if run.boss.burglar:
        return burglar.tired(run)
    if run.boss.fossil:
        return fossil.falling_apart(run)
    if run.boss.belt:
        return belt.starved(run)
    left = stones_left(run) if run.boss.snake else plates_left(run, run.boss.inner)
    return left <= run.boss.expose_at


def rubble_spot(run: RunState, rock: FieldItem, radius: float) -> tuple[float, float]:
    """Where the gold out of a broken rock lies: where the rock was. Out of a golem's plate it falls to the ground
    beside him, or it would be in the way of the next throw."""
    state = run.boss
    if state is not None and state.belt and rock.behind is not None:
        return rock.x, rock.y + belt.BELOW  # off the belt, to the ground under it
    if state is None or state.snake or not state.layers or all(rock.mineral_id != layer.plate for layer in state.layers):
        return rock.x, rock.y
    rng = make_rng(run.seed, run.level, "rubble", rock.id)
    side = (rock.x > state.x) - (rock.x < state.x) or rng.choice((-1, 1))
    ground = min(state.y + state.radius + 30, FIELD_AREA.bottom - radius)
    spots = [(state.x + side * rng.uniform(*BESIDE_GOLEM), ground - rng.uniform(0, 45)) for _ in range(16)]
    return clear_spot(run.items, radius, spots)


def is_heart(run: RunState, item: FieldItem) -> bool:
    return run.boss is not None and item.mineral_id == run.boss.heart


def check_heart(run: RunState, item: FieldItem) -> None:
    """The heart can't be taken while it's still covered by plates (or the head while the body is whole), nor
    what a fossil keeps behind its ribs. Once the hook has had it, it's the player's."""
    if run.boss is not None and run.boss.fossil:
        fossil.check_treasure(run, item)
    if is_heart(run, item) and not run.boss.defeated and not heart_exposed(run):
        raise BossRuleError(f"The {run.boss.name} can't be taken yet")


def in_the_draw(run: RunState, item: FieldItem) -> bool:
    """Whether a Lucky Dip may come up with it: anything but the boss itself, and what a fossil keeps behind its ribs."""
    return not is_heart(run, item) and not (run.boss is not None and run.boss.fossil and fossil.behind_ribs(run, item))


def add_boss(run: RunState, boss: Boss, content: GameContent) -> None:
    """Turn the level just generated into a boss level: thin the field out, clear room around the boss,
    and place its plates, its heart and its TNT."""
    rng = make_rng(run.seed, run.level, "boss", boss.id)
    if boss.burglar:
        burglar.add(run, boss, content, rng)
    elif boss.fossil:
        fossil.add(run, boss, content, rng)
    elif boss.belt:
        belt.add(run, boss, content, rng)
    elif boss.snake:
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
    close_ranks(run)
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
    _drop_food(run, content, rng, boss.snake.rocks, FIRST_FOOD_AHEAD)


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
    if state.actions_done >= allowed and not state.burglar:
        # Time won during the level (Leech Line, Tycoon) can outlast its attacks: it just runs out of them.
        # A burglar always comes out again, or he could never be caught.
        return BossActionResult(action="none")
    boss = next(b for b in content.bosses if b.id == state.id)
    action = boss.actions[state.actions_done % len(boss.actions)]
    state.actions_done += 1
    rng = make_rng(run.seed, run.level, "boss-action", state.actions_done)
    if state.burglar:
        return burglar.heist(run, content, rng)
    if state.fossil:
        return fossil.act(run, boss, action, content, rng)
    if state.belt:
        return belt.act(run, boss, action, content, rng)
    if state.snake:
        return _snake_action(run, boss, action, content, rng)

    # A golem throws with both hands. The rest it can't do at all with one.
    lame = [out > 0 for out in state.arms_out]
    state.arms_out = tuple(max(0, out - 1) for out in state.arms_out)
    if all(lame) or (any(lame) and action != "throw"):
        return BossActionResult("helpless")
    if action == "regrow":
        # The outermost damaged layer heals first: it closes the gap you made rather than undoing
        # progress on the plates that count.
        damaged = [(layer, gaps) for layer in state.layers if (gaps := _gaps(run, layer))]
        if heart_exposed(run) or not damaged:
            action = "throw"  # staggered, or nothing to regrow
        else:
            layer, gaps = damaged[0]
            rng.shuffle(gaps)
            grown = _new_items(run, content, layer.plate, gaps[: boss.regrow_plates], exact=True)
            close_ranks(run)  # (an inner one joins the row)
            return BossActionResult("regrow", grown)
    if action == "throw":
        spots = [
            (HOOK_X + rng.uniform(-450, 450), rng.uniform(FIELD_AREA.top + 70, state.y - state.radius - 90))
            for _ in boss.throw_rocks
        ]
        spawned = []
        rocks = boss.throw_rocks[-1:] if any(lame) else boss.throw_rocks  # one hand can only manage the last, small one
        for mineral_id, spot in zip(rocks, spots):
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
    if action == "throw" and run.effects.pin_tail > 0:
        action = "dash"  # it hates those boots: where it would spit rocks, it hisses and goes for you
    if action == "dash" and not heart_exposed(run):
        return BossActionResult("pinned" if run.effects.pin_tail > 0 else "dash")
    if action == "rocks" and not heart_exposed(run):
        room = snake.max_rocks - sum(1 for item in run.items if item.mineral_id in snake.eats)
        dropped = _drop_food(run, content, rng, min(room, snake.more_rocks), FOOD_AHEAD)
        if dropped:
            return BossActionResult("rocks", dropped)
    if action == "barrels":
        room = snake.max_barrels - sum(1 for item in run.items if item.mineral_id == TNT)
        spots = _barrel_spots(run, rng, min(room, snake.more_barrels))
        if spots:
            return BossActionResult("barrels", _new_items(run, content, TNT, spots, exact=True))
    # Spit rocks: also when it's stunned, or the field already has enough TNT or food.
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


def _drop_food(
    run: RunState, content: GameContent, rng: random.Random, count: int, ahead: tuple[float, float]
) -> list[FieldItem]:
    """Big rocks on the snake's path, some way ahead of its head: it swallows what's still there when it comes by."""
    snake = run.boss.snake
    out: list[FieldItem] = []
    for _ in range(count):
        for _ in range(40):
            x, y = point_at(snake.path, snake.path_step, snake.travelled + rng.uniform(*ahead))
            lying = [i for i in run.items if i.behind is None]
            if all(math.hypot(x - i.x, y - i.y) >= (NEAR_BARREL if i.mineral_id == TNT else APART) for i in lying):
                out += _new_items(run, content, rng.choice(snake.eats), [(x, y)], exact=True)
                break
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


def delivery_spots(run: RunState, content: GameContent, count: int) -> list[tuple[float, float]]:
    """Special Delivery: where kegs land in a boss fight, close enough for the blast to hurt."""
    state = run.boss
    rng = make_rng(run.seed, run.level, "delivery", run.next_item_id)
    if state.burglar:
        spots: list[tuple[float, float]] = []
        for _ in range(count):
            spot = burglar.barrel_spot(run, content, rng, others=tuple(spots))
            spots += [spot] if spot else []
    elif state.fossil:
        spots = fossil.barrel_spots(run, rng, count)
    elif state.belt:
        spots = belt.barrel_spots(run, rng, count)
    elif state.snake:
        spots = _barrel_spots(run, rng, count)
    else:  # over his shoulders, first on one side, then on the other
        side = rng.choice((-1, 1))
        spots = []
        for k in range(count):
            a = math.radians(rng.uniform(22, 62)) * side * (-1) ** k
            away = state.radius + DELIVERY_FROM_GOLEM
            spots.append((state.x + math.sin(a) * away, state.y - math.cos(a) * away))
    return spots or [into_reach(state.x + rng.uniform(-260, 260), FIELD_AREA.top + 150)]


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
    """The hook has its heart: that's the fight won, whatever happens on the way up. It still has to come
    home to pay."""
    if run.boss is not None:
        run.boss.defeated = True


def _gaps(run: RunState, layer: PlateLayer) -> list[tuple[float, float]]:
    """The layer's slots with no plate in them (for the inner ring: at either end of the row that's left)."""
    plates = [item for item in run.items if item.mineral_id == layer.plate]
    if layer is run.boss.inner:
        facing, half = math.atan2(HOOK_Y - run.boss.y, HOOK_X - run.boss.x), len(plates) * math.pi / layer.plates
        ends = [facing - half, facing + half] if len(plates) < layer.plates else []
        return [(run.boss.x + math.cos(a) * layer.ring_radius, run.boss.y + math.sin(a) * layer.ring_radius) for a in ends]
    return [(x, y) for x, y in plate_slots(run.boss, layer) if not any(math.hypot(p.x - x, p.y - y) < 12 for p in plates)]
