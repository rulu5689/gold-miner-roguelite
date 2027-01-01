"""Run rules: grabbing, collecting, crits, chests, explosions, actives, levels, upgrades and
transformations. Pure, no FastAPI.

Functions take the current RunState and mutate it in place. Every random roll is seeded by the run
seed, the level and what it is for, so a run replays exactly.
"""

import math
import random
from collections.abc import Callable
from dataclasses import dataclass, field, replace

from app.core.rng import make_rng
from app.engine import belt, boss_engine, burglar, fossil, grades, ground, market
from app.engine.cave_in import into_the_pot, settle
from app.engine.difficulty_engine import LEVEL_DURATION_SECONDS
from app.engine.game_content import GameContent
from app.engine.level_engine import DEEP_Y, FIELD_AREA, SPAWN_TRIES, WORLD_WIDTH, FieldArea, LevelLayout, build_level, clear_spot, into_reach, pick_archetype, shatter_spots
from app.engine.typical import typical_upgrades
from app.engine.upgrade_engine import (
    active_transformations,
    available_upgrades,
    goods_for_sale,
    hook_modifiers,
    offer_upgrades,
    total_effects,
)
from app.schemas.gem import GemBonus, RunGems
from app.schemas.mineral import Mineral
from app.schemas.run import FieldItem, Motion, RunState
from app.schemas.trinket import Trinket
from app.schemas.upgrade import Enhancement

#: Chance that a golden chest holds a trinket instead of gold, with no trinkets yet...
CHEST_TRINKET_CHANCE = 0.25
#: ...multiplied by this for every trinket you hold, in use or in the bag (about 4 by level 13).
CHEST_TRINKET_DECAY = 0.5
#: Enhancements this strong are offered once: pass on one, and it's gone for the rest of the run.
OFFERED_ONCE = frozenset({"S", "SS"})
#: The most a hook form may eat, so a haul is never worth nothing.
MAX_LOOT_EATEN = 0.9
#: Item categories that count as treasure (for streaks, Leech Line, ...).
TREASURE = frozenset({"gold", "gem", "chest", "creature", "pot"})
#: What Echo Grab copies besides gems and chests: anything worth at least this much untouched (giant gold, a
#: Golden Idol, a Golden Scarab, a Diamond Mole).
HIGH_VALUE = 500
#: What spawned nuggets are.
NUGGET = "gold_small"
#: What a Special Delivery drops: TNT that doesn't stop the hook.
KEG = "tnt_keg"
#: Alchemist's Touch stone is priced like a rock: this much per unit of weight (rocks are ~$6.7/weight).
STONE_VALUE_PER_WEIGHT = 7
STONE_MIN_VALUE = 10
#: Mimic Pup's chest roll pays out like this chest.
MIMIC_CHEST = "gold_chest"
# Trigger thresholds
BIG_HAUL = 400
KNOCKOUT_HAUL = 300
SHRINE_PRICE = 500
SCRAP_PER_PAYOUT = 5
SCRAP_PAYOUT = 250
SCRAP_VALUE = 0.01
GOLD_RAINS_PER_LEVEL = 3
PRISM_TARGETS = 3
LUCKY_EVERY = 7
LUCKY_MULT = 3
#: Interest is paid on at most this much money.
INTEREST_ON = 8000
#: Rush Hour and Buzzer Beater: the last seconds of a level.
RUSH_SECONDS = 10
BUZZER_SECONDS = 10
#: Golden Soil: more growths than any level has time for (rain and fountains that water it included).
GROWTHS_PER_LEVEL = 24
#: Something that grows needs this much room around it, px.
GROWING_ROOM = 2
GOOSE_EGG = 200
IDOL = "golden_idol"
#: Snakeskin Boots: with Snake Boots, charmed snakes sell for this many times as much.
SNAKESKIN = 2
#: Mixed Bag pays for this many different kinds in a row.
MIXED_KINDS = 3
#: How often each companion may help in one level (twice that for a Beastmaster).
COMPANION_USES = 10
#: Run-long value bonuses stop growing here, so they can't snowball forever.
GREEDY_MAX = 0.25
HEIRLOOM_MAX = 0.30


class GameRuleError(ValueError):
    """The requested action is not allowed by the game rules."""


@dataclass
class CollectResult:
    value: int
    critical: bool
    trinket: Trinket | None = None
    eaten: int = 0
    #: The Sandworm ate all of it: `eaten` is what it was worth.
    swallowed: bool = False
    spawned: list[FieldItem] = field(default_factory=list)
    destroyed: list[int] = field(default_factory=list)
    refilled: str | None = None
    charges_added: int = 0
    hot: bool = False
    bonus: int = 0
    bonus_reason: str = ""
    boss_defeated: bool = False
    time_bonus: float = 0
    lucky: bool = False
    buzzer: bool = False
    bounty: bool = False
    coin: str = ""

    def add_bonus(self, amount: int, reason: str) -> None:
        self.bonus += amount
        self.bonus_reason = f"{self.bonus_reason} + {reason}" if self.bonus_reason else reason


@dataclass
class GrabResult:
    value: int
    transmuted: bool = False
    petrified: bool = False
    echoed: bool = False
    lightning: bool = False
    time_bonus: float = 0
    destroyed: list[int] = field(default_factory=list)
    spawned: list[FieldItem] = field(default_factory=list)
    boosted: dict[int, int] = field(default_factory=dict)
    cracked: list[int] = field(default_factory=list)
    paid: int = 0


@dataclass
class BlastResult:
    destroyed: list[int]
    spawned: list[FieldItem]
    paid: int = 0
    #: Mole Sapper: where the treasure is now.
    moved: tuple[float, float] | None = None


@dataclass
class ActiveResult:
    enhancement: Enhancement
    destroyed_ids: list[int]
    spawned: list[FieldItem] = field(default_factory=list)
    revalued: dict[int, int] = field(default_factory=dict)
    moved: dict[int, tuple[float, float]] = field(default_factory=dict)
    picked: int | None = None
    paid: int = 0


@dataclass
class LevelEnd:
    passed: bool
    shrine_trinket: Trinket | None = None
    heirloom: float = 0
    interest: int = 0
    insured: int = 0
    boss_name: str = ""
    boss_defeated: bool = False


def new_run(run_id: str, seed: int, content: GameContent, unlocked: list[str] | tuple[str, ...] = ()) -> RunState:
    layout = new_level(seed, 1, content)
    items = layout.items
    run = RunState(
        run_id=run_id,
        seed=seed,
        level=1,
        money=0,
        target=_plan(content).quota(1),
        time_limit=LEVEL_DURATION_SECONDS,
        status="playing",
        items=items,
        next_item_id=len(items),
        unlocked=sorted(set(unlocked)),
    )
    _set_theme(run, layout)
    _recompute(run, content)
    _start_level(run, content)
    return run


def can_continue(run: RunState, content: GameContent) -> bool:
    """A run that isn't over, with a field (or a market, or cards to choose from) the game still knows: saved runs outlive updates."""
    return (
        run.status != "game_over"
        and all(item.mineral_id in content.minerals_by_id for item in run.items)
        and (run.status != "choosing_upgrade" or run.market is not None or any(u.id in content.upgrades_by_id for u in run.upgrade_choices))
    )


def _catch_up(run: RunState, content: GameContent) -> None:
    """Saved runs outlive updates: enhancements and trinkets that left the game leave the run too, and the
    others do (and say) what they do now. One that still has several actives keeps the last one picked."""
    known = content.upgrades_by_id
    run.upgrades = {uid: n for uid, n in run.upgrades.items() if uid in known}
    if held := owned_actives(run, content):
        _put_away(run, held[:-1])
    run.active_charges = {uid: n for uid, n in run.active_charges.items() if uid in run.upgrades}
    run.upgrade_choices = [known[u.id] for u in run.upgrade_choices if u.id in known]
    if run.market:
        run.upgrade_choices = []  # there used to be free cards after the market
        run.market.offers = [o for o in run.market.offers if o.upgrade.id in known]
        for offer in run.market.offers:
            offer.upgrade = known[offer.upgrade.id]
    run.trinkets = [t for t in run.trinkets if t in content.trinkets_by_id]
    run.equipped = [t for t in run.equipped if t in content.trinkets_by_id]
    if run.crit_from_items > 0:  # from before every gem was counted: rubies, at 3% each
        run.gems["ruby"] = run.gems.get("ruby", 0) + max(1, round(run.crit_from_items / 0.03))
        run.crit_from_items = 0
    if run.boss and run.boss.fossil and not run.boss.fossil.forms:  # from before he turned into anything
        run.boss.fossil.forms = next(b.fossil.forms for b in content.bosses if b.id == run.boss.id)
    _recompute(run, content)


def resume(run: RunState, content: GameContent) -> None:
    """The player left in the middle of something and is back: the hook starts empty, so what it held is
    on the field again, and a burglar is in his burrow."""
    _catch_up(run, content)
    for item in run.items:
        if item.hooked and run.boss and run.boss.belt and item.mineral_id in run.boss.belt.loads:
            item.y += belt.BELOW  # the row has closed up: there's no place for it on the belt any more
        item.hooked = False
    boss_engine.close_ranks(run)
    if run.boss and run.boss.burglar and not run.boss.defeated:
        burglar.hide(run)


def stone_value(weight: float) -> int:
    """What a nugget turned to stone is worth: a rock of the same weight."""
    return max(STONE_MIN_VALUE, round(weight * STONE_VALUE_PER_WEIGHT))


def new_practice_run(
    run_id: str,
    seed: int,
    content: GameContent,
    level: int,
    archetype_id: str | None = None,
    build: str = "typical",
    unlocked: list[str] | tuple[str, ...] = (),
) -> RunState:
    """A run that plays one chosen level: money and target as if you'd reached it, a pre-tested
    field (of the chosen theme when the pool has one), and optionally the typical build ("matched": with the
    items that are a match for this level's boss on top)."""
    plan = _plan(content)
    design = content.design
    archetype = None
    if archetype_id:
        archetype = next((a for a in design.archetypes if a.id == archetype_id), None) if design else None
        if archetype is None:
            raise GameRuleError(f"Unknown theme {archetype_id!r}")
        if archetype.min_level > level:
            raise GameRuleError(f"{archetype.name} starts at level {archetype.min_level}")
    pool = plan.seed_pool.get(level, [])
    if archetype and design:
        pool = [s for s in pool if pick_archetype(s, level, design.archetypes) == archetype]
    rng = make_rng(seed, "practice", level)
    fs = rng.choice(pool) if pool else seed
    layout = build_level(
        fs, level, content.minerals, plan.field_value(level), plan.tolerance,
        design=design, archetype=archetype, valuables=plan.valuables(level),
    )
    run = RunState(
        run_id=run_id,
        seed=seed,
        level=level,
        money=plan.target(level - 1),
        target=plan.target(level),
        time_limit=LEVEL_DURATION_SECONDS,
        status="playing",
        items=layout.items,
        next_item_id=len(layout.items),
        unlocked=sorted(set(unlocked)),
        practice=True,
        upgrades={} if build == "none" else typical_upgrades(level),
    )
    _set_theme(run, layout)
    _add_boss(run, content)
    if build == "matched" and run.boss:
        matches = lambda entries: [e.id for e in entries if e.against and e.against.boss == run.boss.id]
        run.upgrades |= {uid: 1 for uid in matches(content.upgrades)}
        run.trinkets = matches(content.trinkets)
        run.equipped = run.trinkets[: run.trinket_slots]
    _recompute(run, content)
    _start_level(run, content)
    return run


# --- Grabbing (payloads) -------------------------------------------------------------------------


@into_the_pot
def grab(run: RunState, item_id: int, content: GameContent, boss_at: float | None = None, dynamo: bool = False) -> GrabResult:
    """The hook grabbed an item (treasure or rock). Applies on-grab effects; the item stays on the field
    until it is collected. `boss_at`: how far a boss snake had slid (it moves, and blasts need to know).
    `dynamo`: the full Dynamo let go, and its bolt pulled something along."""
    item = _find_item(run, item_id)
    mineral = content.minerals_by_id[item.mineral_id]
    if mineral.category in ("explosive", "crystal") or (mineral.category == "hazard" and not run.effects.charm_snakes):
        raise GameRuleError(f"{mineral.name} has its own rule, not a grab")
    boss_engine.check_heart(run, item)
    boss_engine.move_to(run, boss_at)
    item.behind = item.bone = None  # off the snake or the skeleton, onto the hook
    item.hooked = True
    if boss_engine.is_heart(run, item):
        boss_engine.defeat(run)
    e = run.effects
    if dynamo:
        if e.dynamo <= 0 or run.dynamo < e.dynamo:
            raise GameRuleError("The dynamo isn't full")
        run.dynamo = 0
    if mineral.category == "hazard":
        item.value = _snake_value(run)
    result = GrabResult(value=item.value)
    treasure = _category(item, mineral) in TREASURE

    if e.static_charges > 0:
        run.static_charge += 1
        if run.static_charge >= e.static_charges:
            run.static_charge = 0
            result.lightning = True
    if treasure:
        result.time_bonus = e.time_per_grab
    if mineral.category == "gold" and e.transmute_chance > 0:
        # One roll, two outcomes of equal chance: a gem worth 3x, or stone worth a rock of its weight.
        roll = make_rng(run.seed, run.level, "transmute", item.id).random()
        if roll < e.transmute_chance:
            item.value *= 3
            item.transmuted = True
            result.transmuted = True
        elif roll < 2 * e.transmute_chance:
            item.value = stone_value(item.weight)
            item.petrified = True
            result.petrified = True
    if e.echo_chance > 0 and is_high_value(item, mineral) and make_rng(run.seed, run.level, "echo", item.id).random() < e.echo_chance:
        motion = item.motion.model_copy(update={"phase": item.motion.phase + math.pi}) if item.motion else None
        result.spawned += _spawn(run, content, item.mineral_id, [(item.x, item.y)], motion=motion, value=item.value)
        result.echoed = True
    if mineral.is_gem and e.prism_boost > 0:
        nuggets = sorted(
            (o for o in run.items if o is not item and content.minerals_by_id[o.mineral_id].category == "gold"),
            key=lambda o: math.hypot(o.x - item.x, o.y - item.y),
        )[:PRISM_TARGETS]
        for o in nuggets:
            o.value = round(o.value * (1 + e.prism_boost))
            result.boosted[o.id] = o.value
    if e.blast_on_grab > 0:
        blast = _blast(run, item.x, item.y, e.blast_on_grab, content, keep=item)
        result.destroyed, result.spawned, result.paid = blast.destroyed, result.spawned + blast.spawned, blast.paid
    if e.crack_plates > 0:
        result.cracked = boss_engine.crack_around(run, item)
    result.value = item.value
    return result


# --- Collecting (triggers) -----------------------------------------------------------------------


def _category(item: FieldItem, mineral: Mineral) -> str:
    """What an item counts as now: stone is a rock, smelted rock is gold, a charmed snake is a creature."""
    if item.petrified:
        return "rock"
    if item.smelted:
        return "gold"
    return "creature" if mineral.category == "hazard" else mineral.category


def is_high_value(item: FieldItem, mineral: Mineral) -> bool:
    """A gem (gold turned into one included), a chest, or another find worth a lot. Not a boss's heart."""
    if item.petrified or mineral.category == "boss":
        return False
    return item.transmuted or mineral.is_gem or mineral.category == "chest" or mineral.value >= HIGH_VALUE


def _snake_value(run: RunState) -> int:
    """Snake Charmer: what a snake sells for (Snakeskin Boots: twice as much)."""
    return int(run.effects.charm_snakes * (SNAKESKIN if run.effects.bite_proof > 0 else 1))


@into_the_pot
def collect_item(
    run: RunState,
    item_id: int,
    content: GameContent,
    haul_size: int = 1,
    boss_at: float | None = None,
    time_left: float | None = None,
) -> CollectResult:
    """The hook brought an item back to the miner. `haul_size` = items the same throw brought back,
    `time_left` = seconds on the clock when it did."""
    item, mineral = _find_collectable(run, item_id, content)
    boss_engine.move_to(run, boss_at)
    run.items.remove(item)
    e = run.effects
    # Lucky Seven: whatever this one pays is tripled, its bonuses too
    lucky = e.lucky_seven > 0 and (run.hauls + 1) % LUCKY_EVERY == 0
    result = CollectResult(value=0, critical=False, lucky=lucky)

    if boss_engine.is_heart(run, item):
        # The beaten boss's heart pays out, and it always drops a trinket (some have one of their own).
        boss_engine.defeat(run)  # (it was when the hook got hold of it)
        result.boss_defeated = True
        own = [t for t in content.trinkets if t.dropped_by == run.boss.id and t.id not in run.trinkets and _room_for_trinkets(run)]
        result.trinket = own[0] if own else draw_trinket(run, content, make_rng(run.seed, run.level, "boss-trinket"))
        if result.trinket:
            result.charges_added = _gain_trinket(run, result.trinket)
            _recompute(run, content)

    # Streaks and rock-fed rules
    category = _category(item, mineral)
    if category in TREASURE:
        run.streak += 1
        result.hot = e.hot_streak > 0 and run.streak % int(e.hot_streak) == 0
    elif category == "rock":
        run.streak = 0
        result.time_bonus += e.time_per_rock
        _feed_rock(run, item, content, result)
    if item.id == run.bounty_id:
        run.bounty_id = None
        result.bounty = True
        _pay_bonus(run, result, int(e.bounty), "Bounty")
    if e.mixed_bag > 0 and category != "boss":
        # A Diamond Mole is a creature and a gem: it counts as the one that isn't in the bag yet (or is there the longest)
        ways = [category, "gem"] if mineral.holds_gem else [category]
        _mix(run, min(ways, key=lambda kind: run.kinds.index(kind) if kind in run.kinds else -1), result)

    if mineral.category == "chest":
        trinket = _roll_chest_trinket(run, item, content)
        if trinket:
            result.charges_added = _gain_trinket(run, trinket)
            _recompute(run, content)
            result.trinket = trinket
            if e.chest_gold <= 0:  # a Skeleton Key gets at the gold as well
                _after_haul(run, item, content, result)
                return result

    value = _worth(run, item, mineral, time_left)
    if e.flip_win > 0:
        result.coin = make_rng(run.seed, run.level, "flip", item.id).choice(("heads", "tails"))
        value *= 1 + e.flip_win if result.coin == "heads" else 1 - e.flip_loss
    sure = e.first_crit > 0 and not run.first_haul_done and not run.crits_disabled
    result.critical = sure or make_rng(run.seed, run.level, "crit", item.id).random() < run.crit_chance
    if result.lucky:
        value *= LUCKY_MULT
    if result.critical:
        value *= 2 + e.crit_mult
    if run.gold_rush_items > 0:
        value *= run.gold_rush_mult
        run.gold_rush_items -= 1
    if haul_size >= 3 and e.jackpot_mult > 0:
        value *= 1 + e.jackpot_mult
    if e.buzzer > 0 and time_left is not None and time_left <= BUZZER_SECONDS:
        value *= 1 + e.buzzer
        result.buzzer = True
    result.eaten = round(value * run.loot_eaten)
    value = round(value) - result.eaten
    if e.tithe > 0:
        offering = round(value * e.tithe)
        run.shrine += offering
        value -= offering
    run.money += value
    result.value = value

    if mineral.is_gem:
        run.gems[mineral.id] = run.gems.get(mineral.id, 0) + 1
        _recompute(run, content)
    if value >= BIG_HAUL and e.big_haul_bonus > 0 and run.greedy_total < GREEDY_MAX:
        gain = min(e.big_haul_bonus, GREEDY_MAX - run.greedy_total)
        run.greedy_total += gain
        run.bonus_value_mult += gain
        _recompute(run, content)
    if result.critical and e.crit_refill > 0:
        actives = sorted(run.active_charges)
        if actives:
            pick = make_rng(run.seed, run.level, "cascade", item.id).choice(actives)
            run.active_charges[pick] += 1
            result.refilled = pick
    if value >= KNOCKOUT_HAUL and e.knockout > 0:
        rocks = [o for o in run.items if content.minerals_by_id[o.mineral_id].category == "rock"]
        if rocks:
            target = min(rocks, key=lambda o: math.hypot(o.x - WORLD_WIDTH / 2, o.y - FIELD_AREA.top))
            run.items.remove(target)
            result.destroyed.append(target.id)
    _after_haul(run, item, content, result)
    return result


def _worth(run: RunState, item: FieldItem, mineral: Mineral, time_left: float | None) -> float:
    """What an item pays before luck (critical hits, Lucky Seven) and before anyone takes a share."""
    e = run.effects
    category = _category(item, mineral)
    base = item.value
    if category == "rock":
        base *= 1 + e.rock_value
    if category == "rock" and run.rock_value_per_weight > 0:
        base = max(base, round(run.rock_value_per_weight * mineral.weight))  # Sandstone is lighter, but pays the same
    gem = mineral.is_gem or item.transmuted
    extra = e.gem_value if gem else 0
    if category == "creature":
        extra += e.creature_value
    if category == "chest":
        extra += e.chest_gold
    if run.boss is None and (item.y >= DEEP_Y or item.from_deep):
        extra += e.deep_value
    if time_left is not None and time_left <= RUSH_SECONDS:
        extra += e.rush_bonus
    return base * (1 + run.value_mult + extra)


def _swallows(run: RunState, item_ids: list[int]) -> bool:
    """Sandworm: now and then it eats all of a throw. Never one that holds a boss's heart: that fight is won."""
    if run.effects.swallow_chance <= 0 or any(boss_engine.is_heart(run, item) for item in run.items if item.id in item_ids):
        return False
    return make_rng(run.seed, run.level, "swallow", item_ids[0]).random() < run.effects.swallow_chance


def _swallow(run: RunState, item_id: int, content: GameContent, time_left: float | None) -> CollectResult:
    """An item the Sandworm ate whole. It never reached the miner, so it pays nothing and sets nothing off."""
    item, mineral = _find_collectable(run, item_id, content)
    run.items.remove(item)
    if item.id == run.bounty_id:
        run.bounty_id = None
    return CollectResult(value=0, critical=False, eaten=round(_worth(run, item, mineral, time_left)), swallowed=True)


def collect_haul(
    run: RunState,
    item_ids: list[int],
    content: GameContent,
    haul_size: int | None = None,
    boss_at: float | None = None,
    time_left: float | None = None,
    on_paid: Callable[[int, CollectResult], None] = lambda item_id, result: None,
) -> None:
    """Everything one throw brought back, in order; `on_paid` hears about each item right after it's paid.
    All of it is checked first, so a haul counts as a whole or not at all. An item that an earlier one of
    the same haul removed (Knockout Coin) is left out."""
    if len(set(item_ids)) != len(item_ids):
        raise GameRuleError("The same item can't be in a haul twice")
    haul = [_find_collectable(run, item_id, content)[0] for item_id in item_ids]
    for item in haul:
        item.hooked = True  # one that lightning pulled along was never grabbed
    if item_ids and _swallows(run, item_ids):
        boss_engine.move_to(run, boss_at)
        for item_id in item_ids:
            on_paid(item_id, _swallow(run, item_id, content, time_left))
        return
    gone: set[int] = set()
    for item_id in item_ids:
        if item_id in gone:
            continue
        result = collect_item(run, item_id, content, haul_size or len(item_ids), boss_at, time_left)
        gone.update(result.destroyed)
        on_paid(item_id, result)


def _pay_bonus(run: RunState, result: CollectResult, amount: int, reason: str) -> None:
    """Money on top of what an item is worth."""
    if result.lucky:
        amount *= LUCKY_MULT
    run.money += amount
    result.add_bonus(amount, reason)


def _feed_rock(run: RunState, rock: FieldItem, content: GameContent, result: CollectResult) -> None:
    e = run.effects
    if e.scrap_baron > 0:
        run.scrap += 1
        if run.scrap % SCRAP_PER_PAYOUT == 0:
            run.bonus_value_mult += SCRAP_VALUE
            _pay_bonus(run, result, SCRAP_PAYOUT, "Scrap Baron")
            _recompute(run, content)
    if e.mimic_rocks > 0:
        run.rocks_fed += 1
        if run.rocks_fed >= _sooner(run, e.mimic_rocks):
            run.rocks_fed = 0
            rng = make_rng(run.seed, run.level, "mimic", rock.id)
            trinket = draw_trinket(run, content, rng) if rng.random() < chest_trinket_chance(run) else None
            if trinket:
                result.charges_added = _gain_trinket(run, trinket)
                result.trinket = trinket
                _recompute(run, content)
            if trinket is None or e.chest_gold > 0:  # a Skeleton Key opens the pup's chests too
                chest = content.minerals_by_id[MIMIC_CHEST]
                gold = round(rng.randint(chest.value, chest.value_max or chest.value) * (1 + e.chest_gold))
                _pay_bonus(run, result, gold, "Mimic Pup")


def _mix(run: RunState, category: str, result: CollectResult) -> None:
    """Mixed Bag: one more thing in the bag. A kind that's in there already starts it over, from the first thing after it."""
    kinds = run.kinds[run.kinds.index(category) + 1 :] if category in run.kinds else run.kinds
    run.kinds = [*kinds, category]
    if len(run.kinds) == MIXED_KINDS:
        run.kinds = []
        _pay_bonus(run, result, int(run.effects.mixed_bag), "Mixed Bag")


def _sooner(run: RunState, every: float) -> int:
    """A companion that acts every so many items: a Beastmaster's needs fewer."""
    return math.ceil(every / (1 + run.effects.companion_speed))


def _after_haul(run: RunState, item: FieldItem, content: GameContent, result: CollectResult) -> None:
    """Fountains, golden eggs, the dynamo and regrowing crystals: things that happen after any haul."""
    e = run.effects
    run.hauls += 1
    run.first_haul_done = True
    if e.dynamo > 0:
        run.dynamo = min(run.dynamo + item.weight, e.dynamo)  # full: it waits for a grab with treasure around
    if e.goose_every > 0 and run.hauls % _sooner(run, e.goose_every) == 0:
        _pay_bonus(run, result, GOOSE_EGG, "Golden egg")
    if e.fountain_every > 0 and run.hauls % int(e.fountain_every) == 0:
        rng = make_rng(run.seed, run.level, "fountain", run.hauls)
        near_the_top = replace(FIELD_AREA, left=FIELD_AREA.left + 40, right=FIELD_AREA.right - 40, top=FIELD_AREA.top + 10, bottom=FIELD_AREA.top + 130)
        for _ in range(int(e.fountain_count)):
            result.spawned += _spawn_clear(run, content, NUGGET, near_the_top, rng)
    if item.parent_id is not None and e.crystal_regrow > 0 and item.parent_id not in run.regrown:
        if not any(o.parent_id == item.parent_id for o in run.items):
            rng = make_rng(run.seed, run.level, "regrow", item.parent_id)
            garden = replace(FIELD_AREA, left=FIELD_AREA.left + 60, right=FIELD_AREA.right - 60, top=FIELD_AREA.top + 120, bottom=FIELD_AREA.bottom - 40)
            grown = _spawn_clear(run, content, "crystal_cluster", garden, rng)
            run.regrown += [item.parent_id, grown[0].id]
            result.spawned += grown


# --- Explosions, crystals, drills ----------------------------------------------------------------


@into_the_pot
def explode(run: RunState, item_id: int, content: GameContent, boss_at: float | None = None) -> BlastResult:
    """The hook touched an explosive. Removes it and nearby rocks."""
    barrel = _find_item(run, item_id)
    mineral = content.minerals_by_id[barrel.mineral_id]
    if mineral.category != "explosive" or mineral.explosion_radius is None:
        raise GameRuleError("Item is not an explosive")
    boss_engine.move_to(run, boss_at)
    run.items.remove(barrel)
    return _blast(run, barrel.x, barrel.y, mineral.explosion_radius, content, rubble=mineral.rubble)


def shatter(run: RunState, item_id: int, content: GameContent) -> list[FieldItem]:
    """The hook hit a crystal: it breaks into shards that scatter nearby. Returns the new shards."""
    crystal = _find_item(run, item_id)
    mineral = content.minerals_by_id[crystal.mineral_id]
    if mineral.category != "crystal" or mineral.shatter_into is None:
        raise GameRuleError("Item is not a crystal")
    run.items.remove(crystal)
    rng = make_rng(run.seed, run.level, "shatter", crystal.id)
    radius = content.minerals_by_id[mineral.shatter_into].radius
    shards: list[FieldItem] = []
    for k in range(mineral.shatter_count):  # one by one, so they keep clear of each other too
        spot = clear_spot(run.items, radius, shatter_spots(rng, crystal, k, mineral.shatter_count))
        shards += _spawn(run, content, mineral.shatter_into, [spot], parent_id=crystal.id)
    for shard in shards:
        shard.from_deep = crystal.from_deep
    return shards


@into_the_pot
def drill_item(run: RunState, item_id: int, content: GameContent, boss_at: float | None = None) -> BlastResult:
    """The hook went straight through a rock. Bore Drill shreds it (no money); Phoenix melts it into gold,
    the bigger the rock the more. Any hook goes through a plate that Rock Hammer cracked."""
    item = _find_item(run, item_id)
    mineral = content.minerals_by_id[item.mineral_id]
    if run.hook.drill <= 0 and not item.cracked:
        raise GameRuleError("The hook cannot drill")
    if mineral.category != "rock":
        raise GameRuleError("Only rocks can be drilled")
    boss_engine.move_to(run, boss_at)
    run.items.remove(item)
    melted = _leave_gold(run, content, item, mineral.melts_into) if run.effects.melt_rocks > 0 else []
    return BlastResult(destroyed=[item.id], spawned=melted)


@into_the_pot
def companion(run: RunState, who: str, item_id: int, content: GameContent, boss_at: float | None = None) -> BlastResult:
    """A companion got to work on an item the hook doesn't have: the mole and the magpie bring a small nugget
    home (it pays what it's worth, and doesn't count as a haul), the golem stomps a rock and leaves a nugget,
    the mimic pup runs off with a loose bone of King Rex's (to chew on: it pays nothing), and the sapper heaves a
    treasure closer to the winch (never in a boss fight: what lies there is part of the fight)."""
    item = _find_item(run, item_id)
    mineral = content.minerals_by_id[item.mineral_id]
    e = run.effects
    if {"mole": e.mole, "magpie": e.magpie, "golem": e.golem, "pup": e.fetch_bones, "sapper": e.sapper}[who] <= 0:
        raise GameRuleError(f"No {who} on this run")
    used = run.companion_uses.get(who, 0)
    if used >= COMPANION_USES * (1 + e.companion_speed):
        raise GameRuleError(f"The {who} is done for this level")
    if item.hooked:
        raise GameRuleError("The hook has it")
    if who in ("mole", "magpie") and item.mineral_id != NUGGET:
        raise GameRuleError(f"The {who} only carries small nuggets")
    if who == "golem" and mineral.category != "rock":
        raise GameRuleError("The golem only stomps rocks")
    if who == "pup" and not fossil.is_loose_bone(run, item):
        raise GameRuleError("The pup only wants loose bones")
    if who == "sapper" and (run.boss or mineral.category not in ground.SAPPED):
        raise GameRuleError("The sapper only digs out treasure that lies still")
    run.companion_uses[who] = used + 1
    if who == "sapper":
        moved = _lift(run, lambda: [item] if ground.push(item, run.items, content.minerals_by_id, e.sapper) else [])
        return BlastResult(destroyed=[], spawned=[], moved=(item.x, item.y) if moved else None)
    boss_engine.move_to(run, boss_at)
    run.items.remove(item)
    if who == "golem":
        return BlastResult(destroyed=[item.id], spawned=_leave_gold(run, content, item, NUGGET))
    if who == "pup":
        return BlastResult(destroyed=[item.id], spawned=[])
    value = round((stone_value(item.weight) if item.petrified else item.value) * (1 + run.value_mult))
    run.money += value
    return BlastResult(destroyed=[item.id], spawned=[], paid=value)


def _lift(run: RunState, move: Callable[[], list[FieldItem]]) -> list[FieldItem]:
    """Move things in the ground. What came out of the deep remembers it (Mine Elevator: a Deep Diver still gets the bonus)."""
    deep = {item.id for item in run.items if item.y >= DEEP_Y}
    moved = move()
    for item in moved:
        item.from_deep = item.from_deep or item.id in deep
    return moved


def gold_rain(run: RunState, content: GameContent) -> list[FieldItem]:
    """Gold Rain Totem: nuggets fall into the field (3 times a level at most)."""
    _require_playing(run)
    if run.effects.gold_rain <= 0:
        raise GameRuleError("No Gold Rain Totem")
    if run.rains >= GOLD_RAINS_PER_LEVEL:
        raise GameRuleError("No more gold rain this level")
    run.rains += 1
    rng = make_rng(run.seed, run.level, "rain", run.rains)
    ground = replace(FIELD_AREA, left=FIELD_AREA.left + 30, right=FIELD_AREA.right - 30, top=FIELD_AREA.top + 20, bottom=FIELD_AREA.bottom - 30)
    return [nugget for _ in range(int(run.effects.gold_rain)) for nugget in _spawn_clear(run, content, NUGGET, ground, rng)]


def grow(run: RunState, item_id: int, content: GameContent) -> FieldItem | None:
    """Golden Soil: a small nugget grows one size, and goes on growing the next times unless it's brought home. None if
    there's no room for it. A boss's ground is part of the fight: nothing grows there."""
    item = _find_item(run, item_id)
    if run.effects.golden_soil <= 0:
        raise GameRuleError("No Golden Soil")
    if run.growths >= GROWTHS_PER_LEVEL:
        raise GameRuleError("Nothing more grows on this level")
    mineral = content.minerals_by_id[item.mineral_id]
    if run.boss or mineral.grows_into is None or not (item.grown or item.mineral_id == NUGGET):
        raise GameRuleError("Only nuggets grow")
    if item.hooked or item.petrified or item.transmuted:
        raise GameRuleError("It isn't in the ground, or isn't gold")
    size = content.minerals_by_id[mineral.grows_into]
    if any(math.hypot(o.x - item.x, o.y - item.y) < o.radius + size.radius + GROWING_ROOM for o in run.items if o is not item and o.motion is None and not o.hooked):
        return None
    run.growths += 1
    item.value = round(item.value * size.value / mineral.value)  # a shimmering one (Prism Claw) keeps its shimmer
    item.mineral_id, item.radius, item.weight, item.grown = size.id, size.radius, size.weight, True
    return item


# --- Actives -------------------------------------------------------------------------------------


@into_the_pot
def use_active(
    run: RunState,
    enhancement_id: str,
    content: GameContent,
    item_ids: list[int] | None = None,
    x: float | None = None,
    y: float | None = None,
    boss_at: float | None = None,
    arm: str | None = None,
) -> ActiveResult:
    """The player triggered an active enhancement."""
    _require_playing(run)
    enhancement = content.upgrades_by_id.get(enhancement_id)
    if enhancement is None or enhancement.kind != "active":
        raise GameRuleError(f"{enhancement_id} is not an active enhancement")
    if run.active_charges.get(enhancement_id, 0) <= 0:
        raise GameRuleError(f"No uses of {enhancement.name} left")

    result = ActiveResult(enhancement=enhancement, destroyed_ids=[])
    params = enhancement.params
    match enhancement.action:
        case "destroy_carried":
            if not item_ids:
                raise GameRuleError("The hook is not carrying anything")
            carried = [_find_item(run, i) for i in item_ids]
            if any(boss_engine.is_heart(run, item) for item in carried):
                raise GameRuleError("A boss's heart can't be blown up")  # it's worth too much, and it drops a trinket
            for item in carried:
                run.items.remove(item)
                result.destroyed_ids.append(item.id)
        case "value_boost":
            run.gold_rush_items += int(params["items"])
            run.gold_rush_mult = params["mult"]
        case "explode_at_hook":
            if x is None or y is None:
                raise GameRuleError("Hook position is required")
            boss_engine.move_to(run, boss_at)
            blast = _blast(run, x, y, params["radius"], content)
            result.destroyed_ids, result.spawned, result.paid = blast.destroyed, blast.spawned, blast.paid
        case "smelt_carried":
            rocks = [r for i in item_ids or [] if _is_loose_rock(r := _find_item(run, i), content) and r.hooked]
            if not rocks:
                raise GameRuleError("There is no rock on the hook")
            for rock in rocks:
                rock.smelted, rock.petrified = True, False
                rock.value = round(content.minerals_by_id[rock.mineral_id].weight * params["per_weight"])
                result.revalued[rock.id] = rock.value
        case "smash_rock" if arm is not None:
            boss_engine.disarm(run, arm, int(params["disarm"]))
        case "smash_rock":
            rock = _find_item(run, item_ids[0]) if item_ids else None
            if rock is None or rock.hooked or content.minerals_by_id[rock.mineral_id].category != "rock":
                raise GameRuleError("The pickaxe needs a rock to hit")
            boss_engine.move_to(run, boss_at)
            run.items.remove(rock)
            result.destroyed_ids = [rock.id]
            result.paid = _pay_for_rubble(run, [rock])
            for _ in range(int(params["nuggets"])):
                result.spawned += _leave_gold(run, content, rock, NUGGET)
        case "thunderbolt":
            # The treasure it pulls up stays listed until it arrives: then it's a haul like any other
            hit = [_find_item(run, i) for i in item_ids or []]
            rocks = [i for i in hit if content.minerals_by_id[i.mineral_id].category == "rock"]
            treasure = [i for i in hit if i not in rocks]
            if not hit or len({i.id for i in hit}) != len(hit):
                raise GameRuleError("The bolt needs something to hit")
            if any(rock.hooked for rock in rocks):
                raise GameRuleError("The hook has it")
            if len(treasure) > 1 + (run.effects.conduct > 0):
                raise GameRuleError("The bolt pulls up one treasure")
            if any(i.hooked or _find_collectable(run, i.id, content)[1].category not in TREASURE for i in treasure):
                raise GameRuleError("The bolt only pulls up treasure")
            boss_engine.move_to(run, boss_at)
            run.items = [i for i in run.items if i not in rocks]
            if run.boss and run.boss.belt:
                belt_unload(run, [i.id for i in treasure])
            result.destroyed_ids = [rock.id for rock in rocks]
            result.paid = _pay_for_rubble(run, rocks)
            for item in treasure:
                item.hooked = True
        case "deliver_tnt":
            boss_engine.move_to(run, boss_at)
            keg = content.minerals_by_id[KEG]
            if run.boss:
                spots = boss_engine.delivery_spots(run, content, int(params["boss_barrels"]))
            else:
                blast = keg.explosion_radius * (1 + run.effects.blast_mult)
                spots = ground.barrel_spots(run.items, content.minerals_by_id, int(params["barrels"]), keg.radius, blast)
            if not spots:
                raise GameRuleError("There is nothing left to blow up")
            result.spawned = _spawn(run, content, KEG, spots)
        case "quake":
            boss_engine.move_to(run, boss_at)
            if run.boss is None:
                moved = _lift(run, lambda: ground.quake(run.items, content.minerals_by_id, params["rise"], params["sink"]))
                result.moved = {item.id: (item.x, item.y) for item in moved}
        case "random_pull":
            boss_engine.move_to(run, boss_at)
            _lucky_dip(run, set(item_ids or []), content, result)
        case "slow_swing" if run.boss and run.boss.belt:  # his belt has the same brake
            boss_engine.move_to(run, boss_at)
            result.destroyed_ids = belt.fling(run, int(params["fling"]))
        case "add_time" | "boost_reel" | "slow_swing" | "harpoon":
            pass  # The clock and the hook live in the frontend; the backend only counts the use.
        case _:
            raise GameRuleError(f"Action {enhancement.action} is not implemented")

    run.active_charges[enhancement_id] -= 1
    run.used_active = True
    return result


def _lucky_dip(run: RunState, seen: set[int], content: GameContent, result: ActiveResult) -> None:
    """One of the things in the ground, each as likely as any other. It comes up however heavy it is, and stays
    listed until it arrives: then it's a haul like any other. TNT and crystals go to pieces where they lie, with
    their own rules, and a snake that can't be sold is thrown away."""
    pool = [i for i in run.items if i.id in seen and not i.hooked and boss_engine.in_the_draw(run, i)]
    if not pool:
        raise GameRuleError("There is nothing left in the ground")
    item = make_rng(run.seed, run.level, "lucky-dip", run.hauls, len(run.items)).choice(pool)
    result.picked = item.id
    category = content.minerals_by_id[item.mineral_id].category
    if category in ("explosive", "crystal"):
        return
    if category == "hazard":
        if not run.effects.charm_snakes:
            run.items.remove(item)
            result.destroyed_ids = [item.id]
            return
        item.value = _snake_value(run)
    item.behind = item.bone = None
    item.hooked = True
    item.weight = min(item.weight, run.hook.max_lift_weight)


# --- Levels and upgrades -------------------------------------------------------------------------


def finish_level(run: RunState, content: GameContent) -> LevelEnd:
    """Time is up. If the target was reached, settle end-of-level rules, prepare the next level and offer
    upgrades (after a boss: open the market instead); else end the run."""
    _require_playing(run)
    settle(run)
    boss = run.boss
    loot = run.money - run.start_money if run.start_money is not None else 0
    insured = 0 if boss else _claim_insurance(run, content)
    end = LevelEnd(passed=boss.defeated if boss else run.money >= run.target, insured=insured)
    if boss:
        end.boss_name, end.boss_defeated = boss.name, boss.defeated
        if boss.defeated:
            run.target = min(run.target, run.money)  # the boss was the quota: any shortfall is forgiven
    if run.practice:  # one level only
        run.status = "game_over"
        run.items = []
        return end
    if end.passed:
        ending = bool(boss) and not run.won and run.level == _plan(content).ending_after
        e = run.effects
        if e.tithe > 0 and run.shrine >= SHRINE_PRICE:
            end.shrine_trinket = draw_trinket(run, content, make_rng(run.seed, run.level, "shrine"))
            if end.shrine_trinket:
                _gain_trinket(run, end.shrine_trinket)
                run.shrine -= SHRINE_PRICE
        if e.heirloom_bonus > 0 and not run.used_active and run.heirloom_total < HEIRLOOM_MAX:
            gain = min(e.heirloom_bonus, HEIRLOOM_MAX - run.heirloom_total)
            run.heirloom_total += gain
            run.bonus_value_mult += gain
            end.heirloom = gain
        end.interest = round(min(run.money, INTEREST_ON) * e.interest)
        run.money += end.interest
        _recompute(run, content)
        run.level += 1
        layout = new_level(run.seed, run.level, content)
        run.items = layout.items
        _set_theme(run, layout)
        run.next_item_id = len(run.items)
        _add_boss(run, content)
        run.regrown = []
        spare = run.money - run.target
        run.target += _plan(content).quota(run.level)  # cumulative: surplus carries over
        if boss and content.market:
            _open_market(run, max(spare, loot), content)
        else:
            run.upgrade_choices = offer_upgrades(
                run.seed, run.level, run.upgrades, _still_offered(run, content), content.grades.upgrades, run.hook_form, run.crits_disabled,
                extra=int(run.effects.extra_cards),
            )
        if run.market or run.upgrade_choices:
            run.status = "choosing_upgrade"
        else:  # you own everything there is
            _start_level(run, content)
        if ending:
            run.won, run.status = True, "won"
    else:
        run.status = "game_over"
        run.items = []
    return end


def go_home(run: RunState) -> None:
    """The last boss is beaten, and that's enough: the run ends here, won. (Twice does no harm: the first answer may
    have got lost on the way. The same below.)"""
    if run.status == "game_over" and run.won:
        return
    if run.status != "won":
        raise GameRuleError("The run isn't won yet")
    run.status = "game_over"
    run.items, run.upgrade_choices, run.market = [], [], None


def keep_digging(run: RunState, content: GameContent) -> None:
    """The last boss is beaten, but there's always one more rock: on to what comes after any other level."""
    if run.status != "won":
        if run.won and run.status != "game_over":
            return
        raise GameRuleError("The run isn't won yet")
    if run.market or run.upgrade_choices:
        run.status = "choosing_upgrade"
    else:
        _start_level(run, content)


def _claim_insurance(run: RunState, content: GameContent) -> int:
    """Insurance Policy: a level that ended a little short of the target is paid up, and the policy is gone."""
    short = run.target - run.money
    if run.practice or not 0 < short <= _plan(content).quota(run.level) * run.effects.insurance:
        return 0
    run.money = run.target
    used = {t.id for t in content.trinkets if t.effects.insurance > 0}
    run.trinkets = [t for t in run.trinkets if t not in used]
    run.equipped = [t for t in run.equipped if t not in used]
    _recompute(run, content)
    return short


def owned_actives(run: RunState, content: GameContent) -> list[str]:
    return [uid for uid in run.upgrades if content.upgrades_by_id[uid].kind == "active"]


def _put_away(run: RunState, upgrade_ids: list[str]) -> None:
    run.upgrades = {uid: n for uid, n in run.upgrades.items() if uid not in upgrade_ids}


def _gain_upgrade(run: RunState, upgrade_id: str, content: GameContent) -> None:
    """One more level of an enhancement. There's room for one active: another one takes its place."""
    if content.upgrades_by_id[upgrade_id].kind == "active":
        _put_away(run, [uid for uid in owned_actives(run, content) if uid != upgrade_id])
    run.upgrades[upgrade_id] = run.upgrades.get(upgrade_id, 0) + 1
    _recompute(run, content)


def choose_upgrade(run: RunState, upgrade_id: str, content: GameContent) -> None:
    if run.status != "choosing_upgrade":
        raise GameRuleError("No upgrade to choose right now")
    if upgrade_id not in {u.id for u in run.upgrade_choices}:
        raise GameRuleError(f"Upgrade {upgrade_id} was not offered")
    # You saw them and took something else: the strong ones don't come back (of one you have, there may be more later)
    run.passed_on += [u.id for u in run.upgrade_choices if u.id != upgrade_id and u.grade in OFFERED_ONCE and u.id not in run.upgrades]
    _gain_upgrade(run, upgrade_id, content)
    run.upgrade_choices = []
    _start_level(run, content)


def _open_market(run: RunState, purse: int, content: GameContent) -> None:
    """A boss is beaten: enhancements are for sale, in place of the free ones to choose from after other levels."""
    rng = make_rng(run.seed, run.level, "market")
    goods = goods_for_sale(_available(run, content), content.market.offers, content.grades.upgrades, rng)
    run.market = market.open_market(goods, content.market, _plan(content).quota(run.level), purse, rng)


def buy(run: RunState, upgrade_id: str, content: GameContent) -> None:
    """Buy an enhancement at the market. The next level never asks more than its own quota: if you spend
    what the boss paid you while you were behind, the target comes down with it."""
    if run.status != "choosing_upgrade" or run.market is None:
        raise GameRuleError("The market isn't open")
    offer = next((o for o in run.market.offers if o.upgrade.id == upgrade_id), None)
    if offer is None or offer.sold:
        raise GameRuleError(f"{upgrade_id} is not for sale")
    if offer.price > run.market.purse:
        raise GameRuleError(f"{offer.upgrade.name} costs ${offer.price}, and you can spend ${run.market.purse}")
    offer.sold = True
    run.market.purse -= offer.price
    run.money -= offer.price
    run.target = min(run.target, run.money + _plan(content).quota(run.level))
    _gain_upgrade(run, upgrade_id, content)


def leave_market(run: RunState, content: GameContent) -> None:
    """On to the next level, with or without having bought something. Leaving twice does no harm (the first answer
    may have got lost on the way)."""
    if run.market is None:
        if run.status == "playing":
            return
        raise GameRuleError("The market isn't open")
    run.market = None
    _start_level(run, content)


def _still_offered(run: RunState, content: GameContent) -> list[Enhancement]:
    """Everything but the S and SS enhancements you passed on."""
    return [u for u in content.upgrades if u.id not in run.passed_on]


def _available(run: RunState, content: GameContent) -> list[Enhancement]:
    return available_upgrades(run.level, run.upgrades, _still_offered(run, content), run.hook_form, run.crits_disabled)


def equip_trinkets(run: RunState, trinket_ids: list[str], content: GameContent) -> None:
    """Between levels: choose which owned trinkets take effect (the rest wait in the bag)."""
    if run.status != "choosing_upgrade":
        raise GameRuleError("Trinkets can only be swapped between levels")
    if len(set(trinket_ids)) != len(trinket_ids):
        raise GameRuleError("The same trinket can't fill two slots")
    if len(trinket_ids) > run.trinket_slots:
        raise GameRuleError(f"Only {run.trinket_slots} trinkets can be in use at once")
    missing = [t for t in trinket_ids if t not in run.trinkets]
    if missing:
        raise GameRuleError(f"Trinkets not owned: {', '.join(missing)}")
    run.equipped = list(trinket_ids)
    _recompute(run, content)


def _gain_trinket(run: RunState, trinket: Trinket) -> int:
    """A new trinket fills a free slot, or goes in the bag (call _recompute after). Returns how many
    uses your active gained (Dynamite Belt counts from this level on)."""
    run.trinkets.append(trinket.id)
    if len(run.equipped) >= run.trinket_slots:
        return 0
    run.equipped.append(trinket.id)
    extra = int(trinket.effects.extra_charges)
    for uid in run.active_charges:
        run.active_charges[uid] += extra
    return extra if run.active_charges else 0


def _start_level(run: RunState, content: GameContent) -> None:
    """Reset per-level state: active uses refill, Gold Rush ends, streaks and rains reset."""
    run.status = "playing"
    run.start_money = run.money
    run.active_charges = {
        uid: (e.charges or 0) * stacks + int(run.effects.extra_charges)
        for uid, stacks in run.upgrades.items()
        if (e := content.upgrades_by_id[uid]).kind == "active"
    }
    run.gold_rush_items = 0
    run.gold_rush_mult = 1
    run.streak = 0
    run.rains = 0
    run.growths = 0
    run.used_active = False
    run.first_haul_done = False
    run.companion_uses = {}
    run.money += int(run.effects.level_money)
    run.bounty_id = None
    if run.effects.rock_lighten > 0:
        for item in run.items:
            ground.soften(run, item, content.minerals_by_id[item.mineral_id])
    if run.boss:
        return  # a boss level is about the boss
    if run.effects.idol > 0:
        value = round(_plan(content).quota(run.level) * run.effects.idol / 10) * 10
        _spawn(run, content, IDOL, [_deep_spot(run, content.minerals_by_id[IDOL].radius)], value=value)
    if run.effects.bounty > 0:
        wanted = [
            i.id
            for i in run.items
            if i.weight <= run.hook.max_lift_weight and content.minerals_by_id[i.mineral_id].category in TREASURE and i.mineral_id != NUGGET
        ]
        # Most Wanted: with a Treasure Map it's always the idol, and the poster gives away where that's buried
        idol = next((i.id for i in run.items if i.mineral_id == IDOL and i.id in wanted), None)
        if wanted:
            run.bounty_id = make_rng(run.seed, run.level, "bounty").choice(wanted) if idol is None else idol


def _deep_spot(run: RunState, radius: float) -> tuple[float, float]:
    """Somewhere near the bottom with as much room around it as 40 tries can find."""
    rng = make_rng(run.seed, run.level, "idol")
    spots = [
        into_reach(rng.uniform(FIELD_AREA.left + 60, FIELD_AREA.right - 60), rng.uniform(FIELD_AREA.bottom - 260, FIELD_AREA.bottom - radius - 15))
        for _ in range(40)
    ]
    return max(spots, key=lambda s: min((math.hypot(s[0] - i.x, s[1] - i.y) - i.radius for i in run.items), default=0))


def _gems_so_far(run: RunState, bonus: GemBonus) -> RunGems:
    count = sum(run.gems.get(gem, 0) for gem in bonus.gems)
    return RunGems(**bonus.model_dump(), count=count, now=bonus.worth(count))


def _recompute(run: RunState, content: GameContent) -> None:
    """Refresh everything derived from upgrades, equipped trinkets, transformations, gems and run-long bonuses."""
    forms = active_transformations(run.upgrades, run.equipped, content.transformations)
    run.transformations = [t.id for t in forms]
    effects = total_effects(run.upgrades, content.upgrades_by_id, run.equipped, content.trinkets_by_id, forms)
    run.gem_bonuses = [_gems_so_far(run, bonus) for bonus in content.gems]
    for bonus in run.gem_bonuses:
        setattr(effects, bonus.stat, getattr(effects, bonus.stat) + bonus.now)
    run.effects = effects
    run.hook = hook_modifiers(effects)
    run.crits_disabled = effects.no_crit > 0
    run.crit_chance = 0.0 if run.crits_disabled else min(1.0, effects.crit_chance)
    run.rock_value_per_weight = effects.rock_value_per_weight
    run.value_mult = effects.value_mult + run.bonus_value_mult
    run.time_limit = LEVEL_DURATION_SECONDS + round(effects.time_bonus)
    run.loot_eaten = min(MAX_LOOT_EATEN, effects.loot_eaten)
    run.hook_form = next(
        (form for uid in run.upgrades if (form := content.upgrades_by_id[uid].hook_form)), None
    )


def chest_trinket_chance(run: RunState) -> float:
    """Chests (the Mimic Pup's too) give trinkets less often the more you own, so a run can't collect them all."""
    return CHEST_TRINKET_CHANCE * CHEST_TRINKET_DECAY ** len(run.trinkets)


def _roll_chest_trinket(run: RunState, chest: FieldItem, content: GameContent) -> Trinket | None:
    rng = make_rng(run.seed, run.level, "chest", chest.id)
    return draw_trinket(run, content, rng) if rng.random() < chest_trinket_chance(run) else None


def _blast(
    run: RunState, x: float, y: float, radius: float, content: GameContent, keep: FieldItem | None = None, rubble: bool = False
) -> BlastResult:
    """Destroy every rock within `radius` of (x, y) (gold and gems are safe). Demolitionist makes blasts
    bigger, and blasts that destroy a rock leave nuggets behind (an empty blast leaves nothing, so
    Blasting Cap can't print gold from thin air)."""
    radius *= 1 + run.effects.blast_mult
    destroyed = [
        item
        for item in run.items
        if item is not keep
        and content.minerals_by_id[item.mineral_id].category == "rock"
        and math.hypot(item.x - x, item.y - y) <= radius + item.radius
    ]
    spawned: list[FieldItem] = []
    bones = [item for item in destroyed if item.bone is not None]
    destroyed = [item for item in destroyed if item.bone is None]
    run.items = [item for item in run.items if item not in destroyed]
    paid = _pay_for_rubble(run, destroyed)
    if bones:  # a fossil's bones don't break: some fall off, and lie on the ground from now on
        off, fallen = fossil.shake_loose(run, content, bones, x, y, radius)
        destroyed += off
        spawned += fallen
    if rubble:  # a keg from a Special Delivery: every rock it breaks leaves gold
        for rock in destroyed:
            if rock not in bones:  # (those fell off, but they're whole)
                spawned += _leave_gold(run, content, rock, content.minerals_by_id[rock.mineral_id].melts_into)
    if run.effects.blast_gold > 0 and destroyed:
        rng = make_rng(run.seed, run.level, "blast", run.next_item_id)
        spots = []
        for _ in range(int(run.effects.blast_gold)):
            a = rng.uniform(0, 2 * math.pi)
            d = rng.uniform(15, 45)
            spots.append(_clamp(x + math.cos(a) * d, y + math.sin(a) * d))
        spawned += _spawn(run, content, NUGGET, spots)
    if run.boss and run.boss.burglar:
        spawned += burglar.blasted(run, content, x, y, radius)
    return BlastResult(destroyed=[item.id for item in destroyed], spawned=spawned, paid=paid)


def _leave_gold(run: RunState, content: GameContent, rock: FieldItem, gold: str) -> list[FieldItem]:
    """What a broken rock leaves behind. On a furnace's belt, a rock that turns into gold stays in its place."""
    if run.boss and run.boss.belt and rock.behind is not None and gold in run.boss.belt.loads:
        return belt.turn_to_gold(run, content, rock, gold)
    return _spawn(run, content, gold, [boss_engine.rubble_spot(run, rock, content.minerals_by_id[gold].radius)])


def _pay_for_rubble(run: RunState, rocks: list[FieldItem]) -> int:
    """Demolition Expert: rocks that were blown to pieces pay their value."""
    if run.effects.blast_pay <= 0:
        return 0
    paid = round(sum(rock.value for rock in rocks) * (1 + run.effects.rock_value) * (1 + run.value_mult))
    run.money += paid
    return paid


def _is_loose_rock(item: FieldItem, content: GameContent) -> bool:
    """A rock (or a nugget turned to stone) that isn't gold already."""
    return not item.smelted and _category(item, content.minerals_by_id[item.mineral_id]) == "rock"


def field_seed(seed: int, level: int, content: GameContent) -> int:
    """Which field a run plays on `level`: a pre-tested one from the seed pool when the level has
    one (picked by the run seed), else the run's own seed."""
    pool = _plan(content).seed_pool.get(level)
    return make_rng(seed, level, "pool").choice(pool) if pool else seed


def new_level(seed: int, level: int, content: GameContent, use_pool: bool = True) -> LevelLayout:
    """The field for `level` (theme, set pieces, items), fitted to the level plan's value for it."""
    plan = _plan(content)
    fs = field_seed(seed, level, content) if use_pool else seed
    return build_level(
        fs, level, content.minerals, plan.field_value(level), plan.tolerance,
        design=content.design, valuables=plan.valuables(level),
    )


def new_field(seed: int, level: int, content: GameContent, use_pool: bool = True) -> list[FieldItem]:
    return new_level(seed, level, content, use_pool).items


def _add_boss(run: RunState, content: GameContent) -> None:
    """A boss level: the boss joins the field (or the boss of the level before leaves)."""
    run.boss = None
    boss = boss_engine.boss_for_level(run.level, content)
    if boss:
        boss_engine.add_boss(run, boss, content)


def boss_action(run: RunState, content: GameContent, boss_at: float | None = None) -> boss_engine.BossActionResult:
    _require_playing(run)
    boss_engine.move_to(run, boss_at)
    return boss_engine.boss_action(run, content)


def boss_eats(run: RunState, rock_id: int, content: GameContent, boss_at: float | None = None) -> BlastResult:
    """A boss snake's head reached a rock: it swallows it, and grows a stone if it isn't at full length. Or a
    fossil pulls a loose bone back on, or the front piece of a belt fell into the furnace."""
    _require_playing(run)
    boss_engine.move_to(run, boss_at)
    eaten, grown = boss_engine.eat(run, rock_id, content)
    return BlastResult(destroyed=eaten, spawned=grown)


def fossil_changes(run: RunState, content: GameContent, boss_at: float | None = None) -> list[FieldItem]:
    """King Rex has only one group of bones left, falls apart and turns into something else. Returns what fell out of
    him."""
    _require_playing(run)
    if run.boss is None or run.boss.fossil is None:
        raise GameRuleError("There is no fossil on this level")
    boss_engine.move_to(run, boss_at)
    return fossil.change(run, content)


def _belt_level(run: RunState, boss_at: float | None) -> None:
    _require_playing(run)
    if run.boss is None or run.boss.belt is None:
        raise GameRuleError("There is no belt on this level")
    boss_engine.move_to(run, boss_at)


def belt_unload(run: RunState, item_ids: list[int], boss_at: float | None = None) -> None:
    """Something other than the hook has these pieces of a furnace boss's belt (lightning): they're off it from now
    on, though they only count as brought home once they arrive."""
    _belt_level(run, boss_at)
    for item in run.items:
        if item.id in item_ids and item.behind is not None:
            item.hooked = True


def belt_burst(run: RunState, item_id: int, content: GameContent, boss_at: float | None = None) -> BlastResult:
    """On a furnace boss's belt, piece `item_id` rolled up to others like it: three or more alike burst."""
    _belt_level(run, boss_at)
    gone, paid = belt.burst(run, item_id, content)
    return BlastResult(destroyed=gone, spawned=[], paid=paid)


def _burglar_level(run: RunState, boss_at: float | None) -> None:
    _require_playing(run)
    if run.boss is None or run.boss.burglar is None:
        raise GameRuleError("There is no burglar on this level")
    boss_engine.move_to(run, boss_at)


def burglar_steals(run: RunState, item_id: int, content: GameContent, boss_at: float | None = None) -> BlastResult:
    """A burglar boss stuffed nugget `item_id` into his sack."""
    _burglar_level(run, boss_at)
    return BlastResult(destroyed=burglar.steal(run, item_id, content), spawned=[])


def burglar_hit(run: RunState, content: GameContent, boss_at: float | None = None) -> BlastResult:
    """The hook ran into a burglar boss: loot falls out of his sack."""
    _burglar_level(run, boss_at)
    return BlastResult(destroyed=[], spawned=burglar.hit(run, content))


def _set_theme(run: RunState, layout: LevelLayout) -> None:
    a = layout.archetype
    run.archetype, run.archetype_name, run.archetype_blurb = (a.id, a.name, a.blurb) if a else ("", "", "")


def _plan(content: GameContent):
    if content.levels is None:
        raise ValueError("GameContent needs a level plan (app/data/levels.json)")
    return content.levels


def unlocked_trinkets(run: RunState, content: GameContent) -> list[Trinket]:
    """Trinkets that drop in this run, owned ones included (some need an achievement). The ones only a boss
    drops aren't among them."""
    return [t for t in content.trinkets if t.dropped_by is None and (t.unlocked_by is None or t.unlocked_by in run.unlocked)]


def trinket_pool(run: RunState, content: GameContent) -> list[Trinket]:
    """Trinkets that can still drop: the ones you don't have yet."""
    return [t for t in unlocked_trinkets(run, content) if t.id not in run.trinkets]


def _room_for_trinkets(run: RunState) -> bool:
    return len(run.trinkets) < run.max_trinkets


def draw_trinket(run: RunState, content: GameContent, rng: random.Random) -> Trinket | None:
    """A trinket you don't have yet, the stronger the rarer; None if you own them all, or as many as you can hold."""
    pool = trinket_pool(run, content) if _room_for_trinkets(run) else []
    return grades.draw(pool, content.grades.trinkets, rng) if pool else None


def _clamp(x: float, y: float) -> tuple[float, float]:
    return (min(max(x, FIELD_AREA.left + 10), FIELD_AREA.right - 10), min(max(y, FIELD_AREA.top + 10), FIELD_AREA.bottom - 10))


def _spawn(
    run: RunState,
    content: GameContent,
    mineral_id: str,
    spots: list[tuple[float, float]],
    parent_id: int | None = None,
    motion: Motion | None = None,
    value: int | None = None,
) -> list[FieldItem]:
    """Create new items mid-level (fresh ids), always somewhere a throw can reach."""
    m = content.minerals_by_id[mineral_id]
    out = []
    for spot in spots:
        x, y = into_reach(*spot)
        out.append(
            FieldItem(
                id=run.next_item_id,
                mineral_id=m.id,
                x=x,
                y=y,
                radius=m.radius,
                weight=m.weight,
                value=m.value if value is None else value,
                motion=motion,
                parent_id=parent_id,
            )
        )
        run.next_item_id += 1
    run.items.extend(out)
    return out


def _spawn_clear(run: RunState, content: GameContent, mineral_id: str, area: FieldArea, rng: random.Random) -> list[FieldItem]:
    """Create one new item anywhere in `area`, where it doesn't lie on top of another."""
    spots = ((rng.uniform(area.left, area.right), rng.uniform(area.top, area.bottom)) for _ in range(SPAWN_TRIES))
    return _spawn(run, content, mineral_id, [clear_spot(run.items, content.minerals_by_id[mineral_id].radius, spots)])


def _require_playing(run: RunState) -> None:
    if run.status != "playing":
        raise GameRuleError(f"Run is not in play (status: {run.status})")


def _find_collectable(run: RunState, item_id: int, content: GameContent) -> tuple[FieldItem, Mineral]:
    """An item on the field that the hook may bring back."""
    item = _find_item(run, item_id)
    mineral = content.minerals_by_id[item.mineral_id]
    if mineral.category in ("explosive", "crystal") or (mineral.category == "hazard" and not run.effects.charm_snakes):
        raise GameRuleError(f"{mineral.name} cannot be collected")
    if item.weight > run.hook.max_lift_weight:
        raise GameRuleError("Item is too heavy to lift")
    boss_engine.check_heart(run, item)
    return item, mineral


def _find_item(run: RunState, item_id: int) -> FieldItem:
    _require_playing(run)
    for item in run.items:
        if item.id == item_id:
            return item
    raise GameRuleError(f"Item {item_id} is not on the field")
