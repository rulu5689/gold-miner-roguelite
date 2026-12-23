"""Boss levels: building a boss out of field items, its attacks, and when its heart can be taken.

A boss is plates (rocks) in a ring around a heart. Because they are ordinary field items, every hook,
magnet, drill and blast already works on them. The heart can only be grabbed and collected once
`expose_at` plates or fewer are left. See app/data/bosses.json.
"""

import math
from dataclasses import dataclass, field

from app.core.rng import make_rng
from app.engine.game_content import GameContent
from app.engine.level_engine import FIELD_AREA, HOOK_X, into_reach
from app.schemas.boss import Boss, BossState
from app.schemas.run import FieldItem, RunState

#: Where the boss stands: its heart this far above the bottom of the field, within this distance of
#: the middle (sideways, so it stays well inside the swing).
BOSS_FROM_BOTTOM = 190
BOSS_SIDEWAYS = 330
#: Gold nuggets shaken loose by a slam land this far beyond the plates.
SLAM_NEAR, SLAM_FAR = 55, 130
NUGGET = "gold_small"
TNT = "tnt_barrel"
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


def plate_slots(state: BossState) -> list[tuple[float, float]]:
    """Where the plates sit: evenly around the heart, the first one straight above it."""
    n = state.plates_total
    return [
        (state.x + math.cos(-math.pi / 2 + 2 * math.pi * i / n) * state.ring_radius,
         state.y + math.sin(-math.pi / 2 + 2 * math.pi * i / n) * state.ring_radius)
        for i in range(n)
    ]


def plates_left(run: RunState) -> int:
    if run.boss is None:
        return 0
    return sum(1 for item in run.items if item.mineral_id == run.boss.plate)


def heart_exposed(run: RunState) -> bool:
    return run.boss is not None and plates_left(run) <= run.boss.expose_at


def is_heart(run: RunState, item: FieldItem) -> bool:
    return run.boss is not None and item.mineral_id == run.boss.heart


def check_heart(run: RunState, item: FieldItem) -> None:
    """The heart can't be taken while it's still covered by plates."""
    if is_heart(run, item) and not heart_exposed(run):
        raise BossRuleError("The heart is still covered by plates")


def add_boss(run: RunState, boss: Boss, content: GameContent) -> None:
    """Turn the level just generated into a boss level: thin the field out, clear room around the boss,
    and place its plates, its heart and a TNT barrel beside it."""
    rng = make_rng(run.seed, run.level, "boss", boss.id)
    x = HOOK_X + rng.uniform(-BOSS_SIDEWAYS, BOSS_SIDEWAYS)
    y = FIELD_AREA.bottom - BOSS_FROM_BOTTOM
    run.boss = BossState(
        id=boss.id,
        name=boss.name,
        x=x,
        y=y,
        plate=boss.plate,
        heart=boss.heart,
        plates_total=boss.plates,
        expose_at=boss.expose_at,
        ring_radius=boss.ring_radius,
        action_every=boss.action_every,
    )
    by_id = content.minerals_by_id
    # Room around the boss, then only `rock_share` of the rocks and `field_share` of everything else's value.
    items = [i for i in run.items if math.hypot(i.x - x, i.y - y) > boss.keep_clear]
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
    _new_items(run, content, boss.plate, plate_slots(run.boss), exact=True)
    _new_items(run, content, boss.heart, [(x, y)], exact=True)
    side = 1 if x < HOOK_X else -1  # the barrel stands on the side nearer the middle
    spots = [(x + side * (boss.ring_radius + 95), y - 25), (x - side * (boss.ring_radius + 95), y - 25)]
    _new_items(run, content, TNT, spots[: boss.tnt_nearby])
    run.archetype, run.archetype_name, run.archetype_blurb = boss.id, boss.name, boss.blurb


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

    if action == "regrow":
        missing = [s for s in plate_slots(state) if not _occupied(run, s)]
        if heart_exposed(run) or not missing:
            action = "throw"  # staggered, or nothing to regrow
        else:
            rng.shuffle(missing)
            return BossActionResult("regrow", _new_items(run, content, state.plate, missing[: boss.regrow_plates], exact=True))
    if action == "throw":
        spots = [
            (HOOK_X + rng.uniform(-450, 450), rng.uniform(FIELD_AREA.top + 70, state.y - state.ring_radius - 90))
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
        d = state.ring_radius + rng.uniform(SLAM_NEAR, SLAM_FAR)
        spots.append((state.x + math.cos(a) * d, state.y + math.sin(a) * d * 0.7))
    return BossActionResult("slam", _new_items(run, content, NUGGET, spots))


def defeat(run: RunState) -> None:
    if run.boss is not None:
        run.boss.defeated = True


def _occupied(run: RunState, spot: tuple[float, float]) -> bool:
    return any(item.mineral_id == run.boss.plate and math.hypot(item.x - spot[0], item.y - spot[1]) < 12 for item in run.items)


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
