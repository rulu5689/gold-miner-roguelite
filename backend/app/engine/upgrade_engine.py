"""Enhancement and trinket rules: what is offered, and what owned things do. Pure, no FastAPI."""

import random
from collections.abc import Mapping, Sequence

from app.core.rng import make_rng
from app.engine import grades
from app.schemas.grade import Odds
from app.schemas.transformation import Transformation
from app.schemas.trinket import Trinket
from app.schemas.upgrade import Effects, Enhancement, HookModifiers

CHOICES_PER_LEVEL = 3

#: Effect keys the game applies today. Live entries may only use these.
SUPPORTED_EFFECTS = frozenset(HookModifiers.model_fields) | {
    "crit_chance",
    "crit_mult",
    "gem_value",
    "extra_charges",
    "time_bonus",
    "value_mult",
    "loot_eaten",
    "swallow_chance",
    "rock_value_per_weight",
    "no_crit",
    "blast_on_grab",
    "transmute_chance",
    "echo_chance",
    "time_per_grab",
    "static_charges",
    "gem_lightning",
    "dynamo",
    "opening_bolts",
    "conduct",
    "prism_boost",
    "fountain_every",
    "fountain_count",
    "big_haul_bonus",
    "steady",
    "hot_streak",
    "momentum",
    "momentum_max",
    "tithe",
    "crit_refill",
    "knockout",
    "jackpot_mult",
    "scrap_baron",
    "heirloom_bonus",
    "gold_rain",
    "golden_soil",
    "crystal_regrow",
    "mimic_rocks",
    "blast_mult",
    "blast_gold",
    "time_per_1000",
    "reel_pauses_timer",
    "melt_rocks",
    "bounty",
    "lucky_seven",
    "idol",
    "interest",
    "rush_bonus",
    "buzzer",
    "level_money",
    "rock_value",
    "blast_pay",
    "first_crit",
    "deep_value",
    "mixed_bag",
    "flip_win",
    "flip_loss",
    "chest_gold",
    "extra_cards",
    "insurance",
    "rock_shrink",
    "rock_lighten",
    "time_per_rock",
    "photo_finish",
    "second_wind",
    "bite_proof",
    "charm_snakes",
    "creature_slow",
    "creature_value",
    "mole",
    "sapper",
    "golem",
    "storm_cloud",
    "goose_every",
    "magpie",
    "mule_loads",
    "companion_speed",
    "crack_plates",
    "pin_tail",
    "confuse_every",
    "confuse_seconds",
    "bait_every",
    "fetch_bones",
    "rope_snap",
    "burst_reach",
}

#: Hook forms the frontend can draw and the engine supports.
SUPPORTED_HOOK_FORMS = frozenset({"sandworm", "black_hole", "bore_drill", "kraken", "midas_claw", "phoenix"})

#: Active actions the game implements, with the params each one needs.
SUPPORTED_ACTIONS: dict[str, frozenset[str]] = {
    "destroy_carried": frozenset(),
    "add_time": frozenset({"seconds"}),
    "boost_reel": frozenset({"mult", "seconds"}),
    "slow_swing": frozenset({"mult", "fling"}),
    "harpoon": frozenset(),
    "value_boost": frozenset({"mult", "items"}),
    "explode_at_hook": frozenset({"radius"}),
    "smelt_carried": frozenset({"per_weight"}),
    "smash_rock": frozenset({"nuggets", "disarm"}),
    "thunderbolt": frozenset(),
    "deliver_tnt": frozenset({"barrels", "boss_barrels"}),
    "quake": frozenset({"rise", "sink", "boss_seconds"}),
    "random_pull": frozenset(),
}


def available_upgrades(
    level: int,
    owned: Mapping[str, int],
    upgrades: Sequence[Enhancement],
    hook_form: str | None = None,
    crits_disabled: bool = False,
) -> list[Enhancement]:
    """What a run can still use: no maxed-out upgrades, none above their `min_level`, no other hook form once
    the run has one, and nothing the run's hook form makes useless (crits while they're disabled, Chain Hook
    with a Black Hole)."""
    return [
        u
        for u in upgrades
        if owned.get(u.id, 0) < u.max_stacks
        and u.min_level <= level
        and not (hook_form and u.hook_form and u.hook_form != hook_form)
        and hook_form not in u.useless_with
        and not (crits_disabled and "crit_chance" in u.effects.used_fields())
    ]


def draw_upgrades(pool: Sequence[Enhancement], count: int, odds: Odds, rng: random.Random) -> list[Enhancement]:
    """Up to `count` distinct upgrades: the stronger, the rarer. One active at most: you can only carry one."""
    pool = list(pool)
    picks: list[Enhancement] = []
    while pool and len(picks) < count:
        pick = grades.draw(pool, odds, rng)
        picks.append(pick)
        pool = [u for u in pool if u is not pick and not _both_active(u, pick)]
    return picks


def offer_upgrades(
    seed: int,
    level: int,
    owned: Mapping[str, int],
    upgrades: Sequence[Enhancement],
    odds: Odds,
    hook_form: str | None = None,
    crits_disabled: bool = False,
    extra: int = 0,
) -> list[Enhancement]:
    """The 3 upgrades to choose from after a level, and `extra` more. Deterministic per (seed, level)."""
    pool = available_upgrades(level, owned, upgrades, hook_form, crits_disabled)
    return draw_upgrades(pool, CHOICES_PER_LEVEL + extra, odds, make_rng(seed, "upgrades", level))


def goods_for_sale(pool: Sequence[Enhancement], count: int, odds: Odds, rng: random.Random) -> list[Enhancement]:
    """Like `draw_upgrades`, but nothing in the result makes another pick useless: one hook form and one active
    at most, and nothing next to a form it does nothing with."""
    pool = list(pool)
    goods: list[Enhancement] = []
    while pool and len(goods) < count:
        [pick] = draw_upgrades(pool, 1, odds, rng)
        goods.append(pick)
        pool = [u for u in pool if u is not pick and not _clash(u, pick)]
    return goods


def _both_active(a: Enhancement, b: Enhancement) -> bool:
    return a.kind == "active" and b.kind == "active"


def _clash(a: Enhancement, b: Enhancement) -> bool:
    def kills_crits(x: Enhancement, y: Enhancement) -> bool:
        return x.effects.no_crit > 0 and "crit_chance" in y.effects.used_fields()

    useless = a.hook_form in b.useless_with or b.hook_form in a.useless_with
    return bool(a.hook_form and b.hook_form) or _both_active(a, b) or useless or kills_crits(a, b) or kills_crits(b, a)


def total_effects(
    owned_upgrades: Mapping[str, int],
    upgrades_by_id: Mapping[str, Enhancement],
    equipped_trinkets: Sequence[str] = (),
    trinkets_by_id: Mapping[str, Trinket] | None = None,
    transformations: Sequence[Transformation] = (),
) -> Effects:
    """Sum of all effects: each enhancement once per stack, each trinket in use and active transformation once."""
    sources: list[tuple[Effects, int]] = [(upgrades_by_id[i].effects, n) for i, n in owned_upgrades.items()]
    sources += [(trinkets_by_id[i].effects, 1) for i in equipped_trinkets] if trinkets_by_id else []
    sources += [(t.effects, 1) for t in transformations]
    totals = {field: sum(getattr(effects, field) * n for effects, n in sources) for field in SUPPORTED_EFFECTS}
    return Effects(**totals)


def active_transformations(
    owned_upgrades: Mapping[str, int], equipped_trinkets: Sequence[str], transformations: Sequence[Transformation]
) -> list[Transformation]:
    """Transformations whose family you have enough different members of (trinkets in the bag don't count)."""
    owned = set(owned_upgrades) | set(equipped_trinkets)
    return [t for t in transformations if len(owned & set(t.members)) >= t.needs]


#: However many magnet sources stack, the pull reaches at most this far (px)...
MAX_MAGNET_RADIUS = 80
#: ...and sticks at most this many items to the hook per throw (magnet, pebbles, lodestone).
MAX_STICK_CAPACITY = 3


def hook_modifiers(effects: Effects) -> HookModifiers:
    mods = HookModifiers()
    for field in HookModifiers.model_fields:
        setattr(mods, field, getattr(mods, field) + getattr(effects, field))
    # Magnets stack, but only so far: past this, one throw would sweep a quarter of the field.
    mods.magnet_radius = min(mods.magnet_radius, MAX_MAGNET_RADIUS)
    mods.stick_capacity = min(mods.stick_capacity, MAX_STICK_CAPACITY)
    return mods
