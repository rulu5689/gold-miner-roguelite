"""Big Gus: a fat, lazy furnace robot who lies next to a conveyor belt and lets it feed him.

His armour is the row of gold, rock and coal on the belt: as long as enough of it is coming, his fire burns, and
nobody can reach into the furnace. The belt comes out of a pit, runs left, goes up through a tunnel and runs right
again, into his mouth. Every piece is a field item with a place in the row (`FieldItem.behind`), so hooks, magnets,
drills and blasts work on it. Take one out and the ones behind it roll up; when three or more alike touch, they
`burst`. Gold that bursts pays, rock jams the belt (the frontend stops it for a while), and coal goes up in flames
and takes the piece on either side with it (two, if some of your Dynamite Belt got into it). What does reach the furnace (`feed`) keeps him going: more comes out of
the pit. With `expose_at` pieces or fewer left his fire goes out, and a hook can take the furnace's core.

The frontend runs the belt and says how far it has come (`boss_at`) whenever a rule depends on it. It also sees when
a gap has closed and three alike touch, and asks for the `burst`; what's in the row, and in what order, is the same on
both sides. The belt never runs backwards, and the front piece never waits: only the ones behind a gap roll up.
"""

import math
import random

from app.engine.boss_parts import TNT, BossActionResult, BossRuleError, new_items
from app.engine.game_content import GameContent
from app.engine.level_engine import FIELD_AREA, HOOK_X, reachable
from app.schemas.boss import BeltState, Boss, BossState
from app.schemas.run import FieldItem, RunState

Point = tuple[float, float]

#: This many alike burst.
ALIKE = 3
#: Slack when checking that a piece has reached the furnace (px).
MOUTH_SLACK = 40
#: Two pieces touch if there's no more than this between them (px).
TOUCHING = 1.0
#: TNT stands this far above the upper belt (px), and cinders lie at least this far above it.
TNT_ABOVE = 84
CINDERS_ABOVE = 95
CINDERS_FROM = FIELD_AREA.top + 25
#: Barrels and cinders keep this far apart.
APART = 120
#: Gold out of a stomped piece falls this far, to the ground under the belt.
BELOW = 105


def add(run: RunState, boss: Boss, content: GameContent, rng: random.Random) -> None:
    """His den: the robot, the belt with its load, and a barrel of TNT. Nothing else."""
    spec = boss.belt
    mirrored = rng.random() < 0.5
    flip = (lambda p: (2 * HOOK_X - p[0], p[1])) if mirrored else (lambda p: p)
    state = BeltState(**spec.model_dump(), path=[flip(p) for p in (*spec.lower, *spec.upper)], mirrored=mirrored)
    state.travelled = length(state) - spec.lead
    x, y = flip(spec.furnace)
    run.items = []
    run.boss = BossState(
        id=boss.id, name=boss.name, x=x, y=y, heart=boss.heart, layers=[], expose_at=boss.expose_at, belt=state, action_every=boss.action_every
    )
    new_items(run, content, boss.heart, [(x, y)], exact=True)
    _load(run, content, rng, spec.pieces, 0)
    move_to(run)
    new_items(run, content, TNT, barrel_spots(run, rng, spec.barrels), exact=True)


# --- Where everything is -------------------------------------------------------------------------


def length(state: BeltState) -> float:
    """From the pit to the furnace, tunnel and all."""
    a, b, c, d = state.path
    return math.dist(a, b) + state.tunnel + math.dist(c, d)


def place(state: BeltState, s: float) -> Point:
    """The point `s` px along the belt (frontend game/belt.ts does exactly the same)."""
    a, b, c, d = state.path
    lower, upper = math.dist(a, b), math.dist(c, d)
    if s <= lower:
        p, q, f = a, b, max(0.0, s) / lower
    elif s <= lower + state.tunnel:
        p, q, f = b, c, (s - lower) / state.tunnel
    else:
        p, q, f = c, d, min(1.0, (s - lower - state.tunnel) / upper)
    return p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f


def row(run: RunState) -> list[FieldItem]:
    """The pieces on the belt, the one nearest the furnace first (one on the hook is already off)."""
    return sorted((i for i in run.items if i.behind is not None and not i.hooked), key=lambda i: i.behind)


def move_to(run: RunState, travelled: float | None = None) -> None:
    """Put every piece where it is after the belt has come this far (None: as far as it last was). By the time
    anyone asks, the ones behind a gap have rolled up."""
    state = run.boss.belt
    state.travelled = max(state.travelled, travelled or 0)
    before: FieldItem | None = None
    for piece in row(run):
        if before is not None:
            piece.behind = before.behind + state.spacing
        piece.x, piece.y = place(state, state.travelled - piece.behind)
        before = piece


def starved(run: RunState) -> bool:
    """His fire is out."""
    return len(row(run)) <= run.boss.expose_at


# --- The load ------------------------------------------------------------------------------------


def burst(run: RunState, item_id: int, content: GameContent) -> tuple[list[int], int]:
    """A gap closed (or a rock turned to gold), and piece `item_id` touches others like it: three or more burst.
    Returns what's gone, and what the gold among it paid."""
    pieces = row(run)
    at = next((k for k, i in enumerate(pieces) if i.id == item_id), None)
    if at is None or run.boss.defeated:
        return [], 0  # the hook or a blast was faster
    first, last = alike(pieces, at)
    if last - first + 1 < ALIKE:
        return [], 0
    reach = int(run.effects.burst_reach) + (pieces[at].mineral_id == run.boss.belt.coal)
    first, last = max(0, first - reach), min(len(pieces) - 1, last + reach)
    gone = pieces[first : last + 1]
    run.items = [i for i in run.items if i not in gone]
    gold = [i for i in gone if content.minerals_by_id[i.mineral_id].category == "gold"]
    paid = sum(round(i.value * (1 + run.value_mult)) for i in gold)
    run.money += paid
    return [i.id for i in gone], paid


def fling(run: RunState, count: int) -> list[int]:
    """The belt stops dead, and what's in front flies off. (Not once his fire is out: then it stands still anyway.)"""
    gone = [] if starved(run) or run.boss.defeated else row(run)[:count]
    run.items = [i for i in run.items if i not in gone]
    return [i.id for i in gone]


def alike(pieces: list[FieldItem], at: int) -> tuple[int, int]:
    """The first and the last of the pieces like the one `at` that touch each other, itself included."""
    kind = pieces[at].mineral_id
    first = last = at
    while first > 0 and pieces[first - 1].mineral_id == kind:
        first -= 1
    while last < len(pieces) - 1 and pieces[last + 1].mineral_id == kind:
        last += 1
    return first, last


def feed(run: RunState, item_id: int, content: GameContent, rng: random.Random) -> tuple[list[int], list[FieldItem]]:
    """The front piece fell into the furnace. It keeps his fire going, and more comes out of the pit. Returns
    what he ate and what's new on the belt."""
    state = run.boss.belt
    pieces = row(run)
    piece = next((i for i in pieces if i.id == item_id), None)
    if piece is None or run.boss.defeated or starved(run):
        return [], []
    if piece is not pieces[0] or state.travelled - piece.behind < length(state) - MOUTH_SLACK:
        raise BossRuleError("It hasn't reached the furnace yet")
    run.items.remove(piece)
    room = state.max_pieces - len(pieces) + 1
    return [piece.id], _load(run, content, rng, min(room, state.refill), max(state.travelled, pieces[-1].behind + state.spacing))


def _load(run: RunState, content: GameContent, rng: random.Random, count: int, behind: float) -> list[FieldItem]:
    """More pieces at the end of the row, from this far behind on. Never three alike in a row: those are yours to make."""
    state = run.boss.belt
    kinds = [i.mineral_id for i in row(run)]
    out = []
    for k in range(count):
        twice = kinds[-1] if len(kinds) > 1 and kinds[-1] == kinds[-2] else None
        kinds.append(rng.choice([kind for kind in state.loads if kind != twice]))
        [piece] = new_items(run, content, kinds[-1], [state.path[0]], exact=True)
        piece.behind = behind + k * state.spacing
        piece.x, piece.y = place(state, state.travelled - piece.behind)
        out.append(piece)
    return out


def turn_to_gold(run: RunState, content: GameContent, piece: FieldItem, gold: str) -> list[FieldItem]:
    """Phoenix, or a powder keg: a piece on the belt turned into gold, right where it was."""
    [new] = new_items(run, content, gold, [(piece.x, piece.y)], exact=True)
    new.behind, new.replaces = piece.behind, piece.id
    return [new]


# --- What he does --------------------------------------------------------------------------------


def act(run: RunState, boss: Boss, action: str, content: GameContent, rng: random.Random) -> BossActionResult:
    """He's too lazy to get up. He pulls the lever (the belt hurries), coughs up cinders, or his snoring
    shakes a barrel loose."""
    if starved(run):
        return BossActionResult("none")
    state = run.boss.belt
    if action == "lever":
        return BossActionResult("lever")
    if action == "barrels":
        room = state.max_barrels - sum(1 for i in run.items if i.mineral_id == TNT)
        dropped = new_items(run, content, TNT, barrel_spots(run, rng, min(room, state.more_barrels)), exact=True)
        if dropped:
            return BossActionResult("barrels", dropped)
    cinders: list[FieldItem] = []
    room = state.max_cinders - sum(1 for i in run.items if i.mineral_id in boss.throw_rocks)
    for mineral_id in boss.throw_rocks[: max(0, room)]:
        for _ in range(40):
            spot = (HOOK_X + rng.uniform(-420, 420), rng.uniform(CINDERS_FROM, FIELD_AREA.bottom))
            if spot[1] <= belt_y(state, spot[0]) - CINDERS_ABOVE and _clear(run, spot):
                cinders += new_items(run, content, mineral_id, [spot], exact=True)
                break
    return BossActionResult("throw" if cinders else "none", cinders)


def belt_y(state: BeltState, x: float) -> float:
    """How high the pieces on the upper belt are at this x (as if it ran on both ways)."""
    (ax, ay), (bx, by) = state.path[2:]
    return ay + (by - ay) * (x - ax) / (bx - ax)


def barrel_spots(run: RunState, rng: random.Random, wanted: int) -> list[Point]:
    """Room for something explosive just above the upper belt, where pieces will come by."""
    state = run.boss.belt
    (ax, _), (bx, _) = state.path[2:]
    out: list[Point] = []
    for _ in range(max(0, wanted)):
        for _ in range(60):
            x = ax + (bx - ax) * rng.uniform(0.22, 0.8)
            spot = (x, belt_y(state, x) - TNT_ABOVE)
            if _clear(run, spot, out):
                out.append(spot)
                break
    return out


def _clear(run: RunState, spot: Point, others: list[Point] = []) -> bool:
    lying = [(i.x, i.y) for i in run.items if i.behind is None and i.mineral_id != run.boss.heart] + others
    return reachable(*spot) and all(math.dist(spot, o) >= APART for o in lying)
