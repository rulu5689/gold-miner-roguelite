"""Enhancement and trinket rules: what is offered, and what owned things do. Pure, no FastAPI."""

from collections.abc import Mapping, Sequence

from app.core.rng import make_rng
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
    "rock_value_per_weight",
    "no_crit",
    "blast_on_grab",
    "transmute_chance",
    "echo_chance",
    "time_per_grab",
    "static_charges",
    "prism_boost",
    "fountain_every",
    "fountain_count",
    "big_haul_bonus",
    "hot_streak",
    "tithe",
    "crit_refill",
    "knockout",
    "jackpot_mult",
    "scrap_baron",
    "heirloom_bonus",
    "gold_rain",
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
    "level_money",
    "rock_value",
    "blast_pay",
    "first_crit",
    "time_per_rock",
    "photo_finish",
    "second_wind",
    "bite_proof",
    "charm_snakes",
    "creature_slow",
    "creature_value",
    "mole",
    "golem",
    "goose_every",
    "companion_speed",
    "crack_plates",
    "pin_tail",
    "feed_barrels",
    "bait_every",
    "fetch_bones",
    "rope_snap",
}

#: Hook forms the frontend can draw and the engine supports.
SUPPORTED_HOOK_FORMS = frozenset({"sandworm", "black_hole", "bore_drill", "kraken", "midas_claw", "phoenix"})

#: Active actions the game implements, with the params each one needs.
SUPPORTED_ACTIONS: dict[str, frozenset[str]] = {
    "destroy_carried": frozenset(),
    "add_time": frozenset({"seconds"}),
    "boost_reel": frozenset({"mult", "seconds"}),
    "value_boost": frozenset({"mult", "items"}),
    "explode_at_hook": frozenset({"radius"}),
    "smelt_carried": frozenset({"per_weight"}),
    "smash_rock": frozenset({"nuggets", "disarm"}),
}


def offer_upgrades(
    seed: int,
    level: int,
    owned: Mapping[str, int],
    upgrades: Sequence[Enhancement],
    hook_form: str | None = None,
    crits_disabled: bool = False,
) -> list[Enhancement]:
    """Pick up to 3 distinct upgrades, weighted by `offer_weight`. Deterministic per (seed, level).

    Skips maxed-out upgrades, upgrades above their `min_level`, other hook forms once the run has one,
    and crit upgrades while crits are disabled (they would do nothing).
    """
    pool = [
        u
        for u in upgrades
        if owned.get(u.id, 0) < u.max_stacks
        and u.min_level <= level
        and not (hook_form and u.hook_form and u.hook_form != hook_form)
        and not (crits_disabled and "crit_chance" in u.effects.used_fields())
    ]
    rng = make_rng(seed, "upgrades", level)
    picks: list[Enhancement] = []
    while pool and len(picks) < CHOICES_PER_LEVEL:
        pick = rng.choices(pool, weights=[u.offer_weight for u in pool], k=1)[0]
        picks.append(pick)
        pool.remove(pick)
    return picks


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
