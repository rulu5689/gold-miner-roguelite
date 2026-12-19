"""Run rules: collecting, crits, chests, explosions, actives, levels and upgrades. Pure, no FastAPI.

Functions take the current RunState and mutate it in place.
"""

import math
from dataclasses import dataclass

from app.core.rng import make_rng
from app.engine.difficulty_engine import LEVEL_DURATION_SECONDS, level_quota
from app.engine.game_content import GameContent
from app.engine.level_engine import generate_level, shatter_positions
from app.engine.upgrade_engine import hook_modifiers, offer_upgrades, total_effects
from app.schemas.run import FieldItem, RunState
from app.schemas.trinket import Trinket
from app.schemas.upgrade import Enhancement

#: Chance that a golden chest holds a trinket instead of gold.
CHEST_TRINKET_CHANCE = 0.4


class GameRuleError(ValueError):
    """The requested action is not allowed by the game rules."""


#: The most a hook form may eat, so a haul is never worth nothing.
MAX_LOOT_EATEN = 0.9


@dataclass
class CollectResult:
    value: int
    critical: bool
    trinket: Trinket | None = None
    eaten: int = 0


@dataclass
class ActiveResult:
    enhancement: Enhancement
    destroyed_ids: list[int]


def new_run(run_id: str, seed: int, content: GameContent) -> RunState:
    items = generate_level(seed, 1, content.minerals)
    run = RunState(
        run_id=run_id,
        seed=seed,
        level=1,
        money=0,
        target=level_quota(items, 1, content.minerals_by_id),
        time_limit=LEVEL_DURATION_SECONDS,
        status="playing",
        items=items,
        next_item_id=len(items),
    )
    _recompute(run, content)
    _start_level(run, content)
    return run


def collect_item(run: RunState, item_id: int, content: GameContent) -> CollectResult:
    """The hook brought an item back to the miner."""
    item = _find_item(run, item_id)
    mineral = content.minerals_by_id[item.mineral_id]
    if mineral.category in ("explosive", "hazard", "crystal"):
        raise GameRuleError(f"{mineral.name} cannot be collected")
    if item.weight > run.hook.max_lift_weight:
        raise GameRuleError("Item is too heavy to lift")
    run.items.remove(item)

    if mineral.category == "chest":
        trinket = _roll_chest_trinket(run, item, content)
        if trinket:
            run.trinkets.append(trinket.id)
            _recompute(run, content)
            return CollectResult(value=0, critical=False, trinket=trinket)

    base = item.value
    if mineral.category == "rock" and run.rock_value_per_weight > 0:
        base = max(base, round(run.rock_value_per_weight * item.weight))
    value = base * (1 + run.value_mult)
    critical = make_rng(run.seed, run.level, "crit", item.id).random() < run.crit_chance
    if critical:
        value *= 2
    if run.gold_rush_items > 0:
        value *= run.gold_rush_mult
        run.gold_rush_items -= 1
    eaten = round(value * run.loot_eaten)
    value = round(value) - eaten
    run.money += value

    if mineral.crit_bonus:
        run.crit_from_items += mineral.crit_bonus
        _recompute(run, content)
    return CollectResult(value=value, critical=critical, eaten=eaten)


def explode(run: RunState, item_id: int, content: GameContent) -> list[int]:
    """The hook touched an explosive. Removes it and nearby rocks; returns destroyed rock ids."""
    barrel = _find_item(run, item_id)
    mineral = content.minerals_by_id[barrel.mineral_id]
    if mineral.category != "explosive" or mineral.explosion_radius is None:
        raise GameRuleError("Item is not an explosive")
    run.items.remove(barrel)
    return _blast(run, barrel.x, barrel.y, mineral.explosion_radius, content)


def shatter(run: RunState, item_id: int, content: GameContent) -> list[FieldItem]:
    """The hook hit a crystal: it breaks into shards that scatter nearby. Returns the new shards."""
    crystal = _find_item(run, item_id)
    mineral = content.minerals_by_id[crystal.mineral_id]
    if mineral.category != "crystal" or mineral.shatter_into is None:
        raise GameRuleError("Item is not a crystal")
    shard = content.minerals_by_id[mineral.shatter_into]
    run.items.remove(crystal)
    shards = []
    for x, y in shatter_positions(run.seed, run.level, crystal, mineral.shatter_count):
        shards.append(
            FieldItem(id=run.next_item_id, mineral_id=shard.id, x=x, y=y, radius=shard.radius, weight=shard.weight, value=shard.value)
        )
        run.next_item_id += 1
    run.items.extend(shards)
    return shards


def drill_item(run: RunState, item_id: int, content: GameContent) -> list[int]:
    """Bore Drill: the hook shredded a rock it passed through. No money."""
    item = _find_item(run, item_id)
    if run.hook.drill <= 0:
        raise GameRuleError("The hook cannot drill")
    if content.minerals_by_id[item.mineral_id].category != "rock":
        raise GameRuleError("Only rocks can be drilled")
    run.items.remove(item)
    return [item.id]


def use_active(
    run: RunState,
    enhancement_id: str,
    content: GameContent,
    item_ids: list[int] | None = None,
    x: float | None = None,
    y: float | None = None,
) -> ActiveResult:
    """The player triggered an active enhancement."""
    _require_playing(run)
    enhancement = content.upgrades_by_id.get(enhancement_id)
    if enhancement is None or enhancement.kind != "active":
        raise GameRuleError(f"{enhancement_id} is not an active enhancement")
    if run.active_charges.get(enhancement_id, 0) <= 0:
        raise GameRuleError(f"No uses of {enhancement.name} left this level")

    destroyed: list[int] = []
    params = enhancement.params
    match enhancement.action:
        case "destroy_carried":
            if not item_ids:
                raise GameRuleError("The hook is not carrying anything")
            for item in [_find_item(run, i) for i in item_ids]:
                run.items.remove(item)
                destroyed.append(item.id)
        case "value_boost":
            run.gold_rush_items += int(params["items"])
            run.gold_rush_mult = params["mult"]
        case "explode_at_hook":
            if x is None or y is None:
                raise GameRuleError("Hook position is required")
            destroyed = _blast(run, x, y, params["radius"], content)
        case "add_time" | "boost_reel":
            pass  # Timer and reel speed live in the frontend; the backend only counts the use.
        case _:
            raise GameRuleError(f"Action {enhancement.action} is not implemented")

    run.active_charges[enhancement_id] -= 1
    return ActiveResult(enhancement=enhancement, destroyed_ids=destroyed)


def finish_level(run: RunState, content: GameContent) -> bool:
    """Time is up. If the target was reached, prepare the next level and offer upgrades; else end the run."""
    _require_playing(run)
    passed = run.money >= run.target
    if passed:
        run.level += 1
        run.items = generate_level(run.seed, run.level, content.minerals)
        run.next_item_id = len(run.items)
        run.target += level_quota(run.items, run.level, content.minerals_by_id)  # cumulative: surplus carries over
        run.upgrade_choices = offer_upgrades(
            run.seed, run.level, run.upgrades, content.upgrades, run.hook_form, run.crits_disabled
        )
        if run.upgrade_choices:
            run.status = "choosing_upgrade"
        else:
            _start_level(run, content)
    else:
        run.status = "game_over"
        run.items = []
    return passed


def choose_upgrade(run: RunState, upgrade_id: str, content: GameContent) -> None:
    if run.status != "choosing_upgrade":
        raise GameRuleError("No upgrade to choose right now")
    if upgrade_id not in {u.id for u in run.upgrade_choices}:
        raise GameRuleError(f"Upgrade {upgrade_id} was not offered")
    run.upgrades[upgrade_id] = run.upgrades.get(upgrade_id, 0) + 1
    run.upgrade_choices = []
    _recompute(run, content)
    _start_level(run, content)


def _start_level(run: RunState, content: GameContent) -> None:
    """Reset per-level state: active uses refill, Gold Rush ends."""
    run.status = "playing"
    run.active_charges = {
        uid: (e.charges or 0) * stacks
        for uid, stacks in run.upgrades.items()
        if (e := content.upgrades_by_id[uid]).kind == "active"
    }
    run.gold_rush_items = 0
    run.gold_rush_mult = 1


def _recompute(run: RunState, content: GameContent) -> None:
    """Refresh everything derived from upgrades, trinkets and rubies."""
    effects = total_effects(run.upgrades, content.upgrades_by_id, run.trinkets, content.trinkets_by_id)
    run.hook = hook_modifiers(effects)
    run.crits_disabled = effects.no_crit > 0
    run.crit_chance = 0.0 if run.crits_disabled else min(1.0, run.crit_from_items + effects.crit_chance)
    run.rock_value_per_weight = effects.rock_value_per_weight
    run.value_mult = effects.value_mult
    run.time_limit = LEVEL_DURATION_SECONDS + round(effects.time_bonus)
    run.loot_eaten = min(MAX_LOOT_EATEN, effects.loot_eaten)
    run.hook_form = next(
        (form for uid in run.upgrades if (form := content.upgrades_by_id[uid].hook_form)), None
    )


def _roll_chest_trinket(run: RunState, chest: FieldItem, content: GameContent) -> Trinket | None:
    available = [t for t in content.trinkets if t.id not in run.trinkets]
    rng = make_rng(run.seed, run.level, "chest", chest.id)
    if not available or rng.random() >= CHEST_TRINKET_CHANCE:
        return None
    return rng.choices(available, weights=[t.drop_weight for t in available], k=1)[0]


def _blast(run: RunState, x: float, y: float, radius: float, content: GameContent) -> list[int]:
    """Destroy every rock within `radius` of (x, y). Gold and gems are not affected."""
    destroyed = [
        item
        for item in run.items
        if content.minerals_by_id[item.mineral_id].category == "rock"
        and math.hypot(item.x - x, item.y - y) <= radius + item.radius
    ]
    run.items = [item for item in run.items if item not in destroyed]
    return [item.id for item in destroyed]


def _require_playing(run: RunState) -> None:
    if run.status != "playing":
        raise GameRuleError(f"Run is not in play (status: {run.status})")


def _find_item(run: RunState, item_id: int) -> FieldItem:
    _require_playing(run)
    for item in run.items:
        if item.id == item_id:
            return item
    raise GameRuleError(f"Item {item_id} is not on the field")
