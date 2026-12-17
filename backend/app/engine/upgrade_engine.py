"""Enhancement and trinket rules: what is offered, and what owned things do. Pure, no FastAPI."""

from collections.abc import Mapping, Sequence

from app.core.rng import make_rng
from app.schemas.trinket import Trinket
from app.schemas.upgrade import Effects, Enhancement, HookModifiers

CHOICES_PER_LEVEL = 3

#: Effect keys the game applies today. Live entries may only use these.
SUPPORTED_EFFECTS = frozenset(HookModifiers.model_fields) | {
    "crit_chance",
    "time_bonus",
    "value_mult",
    "loot_eaten",
    "rock_value_per_weight",
    "no_crit",
}

#: Hook forms the frontend can draw and the engine supports.
SUPPORTED_HOOK_FORMS = frozenset({"sandworm", "black_hole", "bore_drill", "kraken", "midas_claw"})

#: Active actions the game implements, with the params each one needs.
SUPPORTED_ACTIONS: dict[str, frozenset[str]] = {
    "destroy_carried": frozenset(),
    "add_time": frozenset({"seconds"}),
    "boost_reel": frozenset({"mult", "seconds"}),
    "value_boost": frozenset({"mult", "items"}),
    "explode_at_hook": frozenset({"radius"}),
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
    owned_trinkets: Sequence[str] = (),
    trinkets_by_id: Mapping[str, Trinket] | None = None,
) -> Effects:
    """Sum of all effects: each enhancement counts once per stack, each trinket once."""
    sources: list[tuple[Effects, int]] = [(upgrades_by_id[i].effects, n) for i, n in owned_upgrades.items()]
    sources += [(trinkets_by_id[i].effects, 1) for i in owned_trinkets] if trinkets_by_id else []
    totals = {field: sum(getattr(effects, field) * n for effects, n in sources) for field in SUPPORTED_EFFECTS}
    return Effects(**totals)


def hook_modifiers(effects: Effects) -> HookModifiers:
    mods = HookModifiers()
    for field in HookModifiers.model_fields:
        setattr(mods, field, getattr(mods, field) + getattr(effects, field))
    return mods
