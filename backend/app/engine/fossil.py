"""King Rex: a T-rex skeleton that walks up and down underground, wearing his own bones as armour.

Every bone is a field item in one place (`FieldItem.bone`) on his skeleton, so hooks, magnets and drills work
on it. A blast doesn't break his bones: it shakes a few loose, and they fall to the ground. What the hook reels
in is gone for good, but loose bones he pulls back on when he rests near them (`rebuild`). Taking bones changes
him: without his tail he can't sweep, without his jaw he can't bite, with one leg he limps, and without legs
he sits down for good. The amber behind his ribs can be taken once most of them are off. With `expose_at`
bones or fewer left on him he's falling apart, and a hook can take his skull.

He walks a beat between two points; the frontend walks him, and says how far he has come (`boss_at`) whenever
a rule depends on it. The roar, the sweep and the bite only touch the hook, so they happen in the frontend.
"""

import math
import random

from app.core.rng import make_rng
from app.engine.boss_parts import TNT, BossActionResult, BossRuleError, new_items
from app.engine.game_content import GameContent
from app.engine.level_engine import FIELD_AREA, HOOK_X, into_reach, reachable
from app.schemas.boss import BoneSlot, Boss, BossState, FossilState
from app.schemas.run import FieldItem, RunState

#: Places on his skeleton that aren't armour: his skull, and what's inside his ribs.
SKULL, BELLY = "skull", "belly"
#: Loose bones land this far below his hip (his feet), give or take the second number, and roll this far.
GROUND, GROUND_JITTER = 215, 18
ROLL = 70
#: Slack when checking that a bone is near enough to pull back on (px).
REACH_SLACK = 60
#: TNT lies this far apart, between these heights: beside his legs, tail and ribs as he walks by.
BARRELS_APART = 150
BARREL_AREA = (640, 900)
#: ...and at least this far from him when it drops.
BARREL_CLEAR = 105
#: Rocks a stomp shakes loose land in the upper part of the field, and this far apart.
STOMP_FROM, STOMP_TO = FIELD_AREA.top + 30, FIELD_AREA.top + 190
STOMP_APART = 90


def add(run: RunState, boss: Boss, content: GameContent, rng: random.Random) -> None:
    """His ground: him, whole, and some TNT. Nothing else."""
    spec = boss.fossil
    run.items = []
    run.boss = BossState(
        id=boss.id,
        name=boss.name,
        x=spec.left,
        y=spec.hip_y,
        heart=boss.heart,
        layers=[],
        expose_at=boss.expose_at,
        fossil=FossilState(**spec.model_dump(), start=rng.uniform(0, 2 * (spec.right - spec.left))),
        action_every=boss.action_every,
    )
    for slot in spec.bones:
        _put_on(run, content, slot)
    for place, mineral_id in ((BELLY, spec.treasure), (SKULL, boss.heart)):
        new_items(run, content, mineral_id, [(spec.left, spec.hip_y)], exact=True)[0].bone = place
    move_to(run)
    _add_barrels(run, content, rng, spec.barrels)


# --- Where he is --------------------------------------------------------------------------------


def hip(state: FossilState) -> tuple[float, int]:
    """Where his hip is (world x) and which way he faces (1 = right)."""
    span = state.right - state.left
    along = (state.start + state.travelled) % (2 * span)
    return (state.left + along, 1) if along <= span else (state.right - (along - span), -1)


def move_to(run: RunState, travelled: float | None = None) -> None:
    """Put him and his bones where they are after walking this far (None: where he was last heard of)."""
    state = run.boss.fossil
    state.travelled = max(state.travelled, travelled or 0)
    _close_up_tail(run)
    x, facing = hip(state)
    y = state.hip_y + (0 if count(run, "leg") else state.sit_drop)
    run.boss.x, run.boss.y = x, y
    spots = {slot.id: (slot.x, slot.y) for slot in state.bones} | {SKULL: state.skull, BELLY: state.treasure_at}
    for item in run.items:
        if item.bone is not None:
            dx, dy = spots[item.bone]
            item.x, item.y = x + facing * dx, y + dy


def _close_up_tail(run: RunState) -> None:
    """When a tail bone goes, the ones behind it move up (frontend game/fossil.ts does the same)."""
    places = [slot.id for slot in run.boss.fossil.bones if slot.part == "tail"]
    left = sorted((i for i in run.items if i.bone in places), key=lambda i: places.index(i.bone))
    for place, item in zip(places, left):
        item.bone = place


# --- His bones ----------------------------------------------------------------------------------


def bones_on(run: RunState) -> list[FieldItem]:
    """His armour: the bones still on him (one on the hook is already off)."""
    return [i for i in run.items if i.bone is not None and i.bone not in (SKULL, BELLY)]


def count(run: RunState, part: str) -> int:
    """How many of his legs, ribs, ... are still on."""
    places = {slot.id for slot in run.boss.fossil.bones if slot.part == part}
    return sum(1 for i in run.items if i.bone in places)


def falling_apart(run: RunState) -> bool:
    return len(bones_on(run)) <= run.boss.expose_at


def behind_ribs(run: RunState, item: FieldItem) -> bool:
    return item.bone == BELLY and count(run, "rib") > run.boss.fossil.treasure_ribs


def check_treasure(run: RunState, item: FieldItem) -> None:
    """The amber can't be taken through his ribs."""
    if behind_ribs(run, item):
        raise BossRuleError("His ribs are in the way")


def shake_loose(
    run: RunState, content: GameContent, hit: list[FieldItem], x: float, y: float, radius: float
) -> tuple[list[FieldItem], list[FieldItem]]:
    """A blast at (x, y) reached the bones in `hit`: the nearest few come off and fall to the ground (the
    bigger the blast, the more).
    Returns the bones that left the skeleton, and the same bones lying on the ground."""
    state = run.boss.fossil
    most = max(1, int(radius / state.blast_per_bone))
    off = sorted(hit, key=lambda i: math.hypot(i.x - x, i.y - y))[: most]
    rng = make_rng(run.seed, run.level, "bones", run.next_item_id)
    fallen = []
    for item in off:
        run.items.remove(item)
        ground = state.hip_y + GROUND + rng.uniform(-GROUND_JITTER, GROUND_JITTER)
        spots = [into_reach(item.x + rng.uniform(-ROLL, ROLL), ground) for _ in range(8)]
        lying = [i for i in run.items if i.bone is None]
        spot = max(spots, key=lambda s: min((math.hypot(s[0] - i.x, s[1] - i.y) for i in lying), default=0))
        fallen += new_items(run, content, item.mineral_id, [spot], exact=True)
    return off, fallen


def is_loose_bone(run: RunState, item: FieldItem) -> bool:
    """One of his bones, lying on the ground."""
    state = run.boss.fossil if run.boss else None
    return state is not None and item.bone is None and any(slot.bone == item.mineral_id for slot in state.bones)


def rebuild(run: RunState, item_id: int, content: GameContent) -> tuple[list[int], list[FieldItem]]:
    """He pulls a loose bone back on. Returns what left the ground and the bone back in its place. Nothing
    happens when the hook was faster, or when he's falling apart already."""
    state = run.boss.fossil
    item = next((i for i in run.items if i.id == item_id), None)
    if item is None or item.hooked or item.bone is not None or run.boss.defeated or falling_apart(run):
        return [], []
    if not is_loose_bone(run, item):
        raise BossRuleError("That's not one of his bones")
    if abs(item.x - run.boss.x) > state.rebuild_reach + REACH_SLACK:
        raise BossRuleError("It's too far away for him")
    taken = {i.bone for i in run.items}
    slot = next((s for s in state.bones if s.bone == item.mineral_id and s.id not in taken), None)
    if slot is None:
        return [], []
    run.items.remove(item)
    back = _put_on(run, content, slot)
    move_to(run)
    return [item.id], [back]


def _put_on(run: RunState, content: GameContent, slot: BoneSlot) -> FieldItem:
    bone = new_items(run, content, slot.bone, [(run.boss.x, run.boss.y)], exact=True)[0]
    bone.bone = slot.id
    return bone


# --- His attacks --------------------------------------------------------------------------------


def act(run: RunState, boss: Boss, action: str, content: GameContent, rng: random.Random) -> BossActionResult:
    """What he does next, given what's left of him."""
    if falling_apart(run):
        return BossActionResult("none")  # he can barely stand
    state = run.boss.fossil
    if action == "sweep" and run.effects.rope_snap > 0 and count(run, "jaw"):
        action = "bite"  # a rubber rope looks far too tasty to swat away
    if action == "sweep" and count(run, "tail"):
        return BossActionResult("sweep")
    if action == "bite" and count(run, "jaw"):
        return BossActionResult("bite")
    if action == "barrels":
        room = state.max_barrels - sum(1 for i in run.items if i.mineral_id == TNT)
        dropped = _add_barrels(run, content, rng, min(room, state.more_barrels))
        if dropped:
            return BossActionResult("barrels", dropped)
    if not count(run, "leg"):
        return BossActionResult("none")  # nothing to stomp with
    spawned: list[FieldItem] = []
    for mineral_id in boss.throw_rocks:
        for _ in range(40):
            spot = (HOOK_X + rng.uniform(-430, 430), rng.uniform(STOMP_FROM, STOMP_TO))
            if reachable(*spot) and all(math.hypot(spot[0] - i.x, spot[1] - i.y) >= STOMP_APART for i in run.items if i.bone is None):
                spawned += new_items(run, content, mineral_id, [spot], exact=True)
                break
    return BossActionResult("stomp", spawned)


def _add_barrels(run: RunState, content: GameContent, rng: random.Random, wanted: int) -> list[FieldItem]:
    """TNT on his beat, so it goes off beside him when he walks by."""
    return new_items(run, content, TNT, barrel_spots(run, rng, wanted), exact=True)


def barrel_spots(run: RunState, rng: random.Random, wanted: int) -> list[tuple[float, float]]:
    """Room for something explosive on his beat."""
    state = run.boss.fossil
    out: list[tuple[float, float]] = []
    for _ in range(max(0, wanted)):
        for _ in range(200):
            spot = (rng.uniform(state.left - 260, state.right + 260), rng.uniform(*BARREL_AREA))
            lying = [(i.x, i.y) for i in run.items if i.bone is None] + out
            on_him = any(math.hypot(spot[0] - i.x, spot[1] - i.y) < BARREL_CLEAR for i in run.items if i.bone is not None)
            if reachable(*spot) and not on_him and all(math.hypot(spot[0] - x, spot[1] - y) >= BARRELS_APART for x, y in lying):
                out.append(spot)
                break
    return out
