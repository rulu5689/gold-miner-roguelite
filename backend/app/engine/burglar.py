"""The Nugget Burglar: a goblin who runs from burrow to burrow, stealing the gold that lies around.

His armour is the loot in his sack. Every `action_every` seconds in hiding he sets out on a heist: a route
from one burrow to a nugget (`target`) and on to another burrow. The frontend runs him along it, stops at
the nugget while he stuffs it in his sack (then asks `steal`), and says how far along the route he is
(`boss_at`) whenever a rule depends on it. A hook that hits him knocks some loot out of the sack (`hit`), a
blast close to him more; the nuggets land around him, for you to reel in or for him to come back for. He's
safe in a burrow. With his sack empty he's out of breath: he steals nothing more, and a hook can catch him.

With Loose Change you toss him a few coins now and then (`BAIT`), always near the winch. He can't resist them,
tired or not, and he takes his time counting them; they don't go in his sack.
"""

import math
import random

from app.core.rng import make_rng
from app.engine.boss_parts import TNT, BossActionResult, BossRuleError, new_items
from app.engine.game_content import GameContent
from app.engine.level_engine import FIELD_AREA, HOOK_X, into_reach, reachable
from app.schemas.boss import Boss, BossState, BurglarState
from app.schemas.run import FieldItem, RunState

Point = tuple[float, float]

#: Where his burrows are, give or take BURROW_JITTER: around the edge, so his runs cross the field.
BURROWS: list[Point] = [(350, 530), (450, 855), (936, 880), (1422, 855), (1522, 530)]
BURROW_JITTER = (60, 45)
#: Loot, barrels and burrows keep this far apart.
APART = 105
#: Barrels stand this far from a nugget he may come for: a blast there reaches him.
TNT_FROM_NUGGET = 88
#: Runs shorter or longer than this (px) are avoided: too quick to react to, or too long to be out.
RUN_LENGTH = (480, 950)
#: Loot knocked out of the sack lands this far from him.
SPILL_NEAR, SPILL_FAR = 62, 135
#: When he's out of breath, or there's nothing to steal, he stops around here instead.
REST_AREA = (330, 430, 720)  # this far from the middle at most, between these heights
#: Loose Change: the coins land about here, left or right of the winch, give or take the jitter...
BAIT = "loose_coins"
BAIT_SIDE, BAIT_Y = 215, 405
BAIT_JITTER = (45, 25)
#: ...and he stays this many times as long as he'd take to stuff a nugget in his sack.
BAIT_LINGER = 1.3


def add(run: RunState, boss: Boss, content: GameContent, rng: random.Random) -> None:
    """His lair: burrows, a few nuggets lying about, and TNT next to some of them. Nothing else."""
    spec = boss.burglar
    jx, jy = BURROW_JITTER
    holes = [into_reach(x + rng.uniform(-jx, jx), y + rng.uniform(-jy, jy)) for x, y in BURROWS]
    run.items = []
    run.boss = BossState(
        id=boss.id,
        name=boss.name,
        x=holes[0][0],
        y=holes[0][1],
        heart=boss.heart,
        layers=[],
        expose_at=boss.expose_at,
        burglar=BurglarState(**spec.model_dump(), holes=holes, route=[holes[0], holes[0], holes[0]]),
        action_every=boss.action_every,
    )
    new_items(run, content, boss.heart, [holes[0]], exact=True)
    for mineral_id in spec.nuggets:
        spot = _free_spot(run, rng)
        if spot:
            new_items(run, content, mineral_id, [spot], exact=True)
    for _ in range(spec.barrels):
        _add_barrel(run, content, rng, near=None)


def length(state: BurglarState) -> float:
    a, stop, b = state.route
    return math.dist(a, stop) + math.dist(stop, b)


def hidden(state: BurglarState) -> bool:
    """In a burrow: before setting out, and again at the end of the route."""
    return state.travelled <= 0 or state.travelled >= length(state) - 0.5


def move_to(run: RunState, travelled: float | None = None) -> None:
    """Put him where he is after running this far along his route (None: where he was last heard of)."""
    state = run.boss.burglar
    state.travelled = min(length(state), max(state.travelled, travelled or 0))
    a, stop, b = state.route
    first = math.dist(a, stop)
    d = state.travelled
    (p, q, d, leg) = (a, stop, d, first) if d <= first else (stop, b, d - first, math.dist(stop, b))
    f = d / leg if leg > 0 else 0
    run.boss.x, run.boss.y = p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f
    him = next((i for i in run.items if i.mineral_id == run.boss.heart), None)
    if him:
        him.x, him.y = run.boss.x, run.boss.y


def hide(run: RunState) -> None:
    """Straight into the burrow his route ends in."""
    run.boss.burglar.target = None
    move_to(run, length(run.boss.burglar))


def tired(run: RunState) -> bool:
    return len(run.boss.burglar.sack) <= run.boss.expose_at


def heist(run: RunState, content: GameContent, rng: random.Random) -> BossActionResult:
    """He sets out again: which burrow he pops out of, what he's after, and where he dives in."""
    state = run.boss.burglar
    every = int(run.effects.bait_every)
    baited = every > 0 and (run.boss.actions_done - 1) % every == 0
    tossed = _toss_bait(run, content, rng) if baited else []
    bait = [i for i in run.items if i.mineral_id == BAIT and not i.hooked] if baited else []
    loot = bait or ([] if tired(run) else [i for i in run.items if _is_nugget(i, content)])
    state.linger = BAIT_LINGER if bait else 1
    best, best_score = None, math.inf
    for _ in range(24):
        start, end = rng.sample(state.holes, 2)
        target = rng.choice(loot) if loot else None
        stop = (target.x, target.y) if target else _rest_spot(rng)
        run_length = math.dist(start, stop) + math.dist(stop, end)
        low, high = RUN_LENGTH
        score = max(0, low - run_length, run_length - high) + max(0, 200 - math.dist(start, stop))
        if score < best_score:
            best, best_score = (start, stop, end, target), score
    start, stop, end, target = best
    state.route = [start, stop, end]
    state.target = target.id if target else None
    state.travelled = 0
    move_to(run)
    spawned = tossed
    if run.boss.actions_done % state.barrel_every == 0:
        if sum(1 for i in run.items if i.mineral_id == TNT) < state.max_barrels:
            spawned += _add_barrel(run, content, rng, near=stop)
    return BossActionResult("heist", spawned)


def steal(run: RunState, item_id: int, content: GameContent) -> list[int]:
    """He's done stuffing a nugget into his sack. Returns what's gone from the field."""
    state = run.boss.burglar
    item = next((i for i in run.items if i.id == item_id), None)
    if item is None or item.hooked or item_id != state.target or tired(run) or run.boss.defeated:
        return []  # someone was faster, or a hit made him forget about it
    if item.mineral_id == BAIT:  # small change: into his pocket, not his sack
        state.target = None
        run.items.remove(item)
        return [item.id]
    if not _is_nugget(item, content):
        raise BossRuleError("He only steals nuggets")
    if math.hypot(item.x - run.boss.x, item.y - run.boss.y) > item.radius + 30:
        raise BossRuleError("He isn't there yet")
    state.target = None
    if len(state.sack) >= state.sack_max:
        return []  # it won't fit
    run.items.remove(item)
    state.sack.append(item.mineral_id)
    return [item.id]


def spill(run: RunState, content: GameContent, count: int) -> list[FieldItem]:
    """Loot falls out of his sack and lands around him, and he gives up on whatever he was after."""
    state = run.boss.burglar
    if hidden(state) or run.boss.defeated:
        return []
    state.target = None
    rng = make_rng(run.seed, run.level, "spill", run.next_item_id)
    out: list[FieldItem] = []
    turn = rng.uniform(0, 2 * math.pi)
    count = min(count, len(state.sack))
    for k in range(count):
        spots = []
        for _ in range(12):
            a = turn + 2 * math.pi * (k + rng.uniform(-0.3, 0.3)) / count
            d = rng.uniform(SPILL_NEAR, SPILL_FAR)
            spots.append(_inside(run.boss.x + math.cos(a) * d, run.boss.y + math.sin(a) * d))
        # The roomiest of a few spots, so nuggets don't land on top of each other
        lying = [i for i in run.items if i.mineral_id != run.boss.heart]
        spot = max(spots, key=lambda s: min((math.hypot(s[0] - i.x, s[1] - i.y) for i in lying), default=0))
        out += new_items(run, content, state.sack.pop(), [spot], exact=True)
    return out


def hit(run: RunState, content: GameContent) -> list[FieldItem]:
    """The hook ran into him (it can't lift him while his sack is full)."""
    return spill(run, content, run.boss.burglar.hook_spills)


def blasted(run: RunState, content: GameContent, x: float, y: float, radius: float) -> list[FieldItem]:
    """A blast at (x, y): when it reaches him he drops a good part of his loot."""
    reach = radius + content.minerals_by_id[run.boss.heart].radius
    if math.hypot(run.boss.x - x, run.boss.y - y) > reach:
        return []
    return spill(run, content, run.boss.burglar.blast_spills)


def _toss_bait(run: RunState, content: GameContent, rng: random.Random) -> list[FieldItem]:
    """Loose Change: coins near the winch, if there aren't any left from the last time."""
    if any(i.mineral_id == BAIT for i in run.items):
        return []
    jx, jy = BAIT_JITTER
    spots = [
        (HOOK_X + rng.choice((-1, 1)) * BAIT_SIDE + rng.uniform(-jx, jx), BAIT_Y + rng.uniform(-jy, jy)) for _ in range(12)
    ]
    lying = [i for i in run.items if i.mineral_id != run.boss.heart]
    spot = max(spots, key=lambda s: min((math.hypot(s[0] - i.x, s[1] - i.y) for i in lying), default=0))
    return new_items(run, content, BAIT, [spot])


def _is_nugget(item: FieldItem, content: GameContent) -> bool:
    """Gold lying on the field: what he steals."""
    return item.mineral_id != BAIT and content.minerals_by_id[item.mineral_id].category == "gold" and not item.hooked


def _rest_spot(rng: random.Random) -> Point:
    sideways, top, bottom = REST_AREA
    return HOOK_X + rng.uniform(-sideways, sideways), rng.uniform(top, bottom)


def _inside(x: float, y: float) -> Point:
    x = min(max(x, FIELD_AREA.left + 30), FIELD_AREA.right - 30)
    y = min(max(y, FIELD_AREA.top + 30), FIELD_AREA.bottom - 30)
    return into_reach(x, y)


def _clear(run: RunState, spot: Point, apart: float = APART, ignore: Point | None = None) -> bool:
    lying = [(i.x, i.y) for i in run.items if i.mineral_id != run.boss.heart] + run.boss.burglar.holes
    return reachable(*spot) and _inside(*spot) == spot and all(math.dist(spot, o) >= apart for o in lying if o != ignore)


def _free_spot(run: RunState, rng: random.Random) -> Point | None:
    for _ in range(80):
        spot = (HOOK_X + rng.uniform(-600, 600), rng.uniform(FIELD_AREA.top + 130, FIELD_AREA.bottom - 120))
        if _clear(run, spot, APART * 1.3):
            return spot
    return None


def _add_barrel(run: RunState, content: GameContent, rng: random.Random, near: Point | None) -> list[FieldItem]:
    """TNT beside a nugget, so a blast catches him when he comes for it (`near`: beside this spot)."""
    spot = barrel_spot(run, content, rng, near)
    return new_items(run, content, TNT, [spot], exact=True) if spot else []


def barrel_spot(run: RunState, content: GameContent, rng: random.Random, near: Point | None = None, others: tuple[Point, ...] = ()) -> Point | None:
    """Room for something explosive beside a nugget (`near`: beside this spot), and not right next to `others`."""
    for _ in range(60):
        spot = near
        if spot is None:
            nugget = rng.choice([i for i in run.items if _is_nugget(i, content)] or [None])
            if nugget is None:
                return None
            spot = (nugget.x, nugget.y)
        a = rng.uniform(-0.6, 0.6) + (math.pi if spot[0] < HOOK_X else 0)  # on the far side, out of the way of a throw
        at = (spot[0] + math.cos(a) * TNT_FROM_NUGGET, spot[1] + math.sin(a) * TNT_FROM_NUGGET)
        if _clear(run, at, 70) and all(math.hypot(at[0] - x, at[1] - y) >= 70 for x, y in others):
            return at
    return None
