"""Enhancement and trinket rules: what is offered, and what owned things do. Pure, no FastAPI."""

from collections.abc import Mapping, Sequence

from app.core.rng import make_rng
from app.schemas.trinket import Trinket
from app.schemas.upgrade import Effects, Enhancement, HookModifiers

CHOICES_PER_LEVEL = 3

#: Effect keys the game applies today. Live entries may only use these.
SUPPORTED_EFFECTS = frozenset(HookModifiers.model_fields) | {"crit_chance", "time_bonus", "value_mult"}

#: Active actions the game implements, with the params each one needs.
SUPPORTED_ACTIONS: dict[str, frozenset[str]] = {
    "destroy_carried": frozenset(),
    "add_time": frozenset({"seconds"}),
    "boost_reel": frozenset({"mult", "seconds"}),
    "value_boost": frozenset({"mult", "items"}),
    "explode_at_hook": frozenset({"radius"}),
}


def offer_upgrades(seed: int, level: int, owned: Mapping[str, int], upgrades: Sequence[Enhancement]) -> list[Enhancement]:
    """Pick up to 3 distinct upgrades that are not maxed out. Deterministic per (seed, level)."""
    available = [u for u in upgrades if owned.get(u.id, 0) < u.max_stacks]
    rng = make_rng(seed, "upgrades", level)
    return rng.sample(available, k=min(CHOICES_PER_LEVEL, len(available)))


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
