"""Glue between the API, the game engine, content and storage."""

import secrets
import uuid

from app.engine import cave_in, game_engine
from app.schemas.boss import BurglarState
from app.schemas.cave_in import RoofResponse, RoofState
from app.schemas.run import (
    BossActionResponse,
    ChangeResponse,
    CollectedItem,
    CollectResponse,
    CompanionRequest,
    CompanionResponse,
    ExplodeResponse,
    FieldItem,
    GrabResponse,
    GrowResponse,
    HaulResponse,
    LevelResult,
    PracticeRequest,
    RunState,
    ShatterResponse,
    SpawnResponse,
    UseActiveRequest,
    UseActiveResponse,
)
from app.services.content import game_content, load_achievements
from app.services.run_store import RunNotFoundError, RunStore
from app.services.storage import database

store = RunStore(database)


def create_run(seed: int | None = None, achievements: list[str] | None = None, practice: PracticeRequest | None = None) -> RunState:
    seed = seed if seed is not None else secrets.randbelow(2**31)
    known = {a.id for a in load_achievements() if a.status == "live"}
    unlocked = [a for a in achievements or [] if a in known]  # ignore ids the server doesn't know
    if practice:
        run = game_engine.new_practice_run(
            uuid.uuid4().hex, seed, game_content(), practice.level, practice.archetype, practice.build, unlocked
        )
    else:
        run = game_engine.new_run(uuid.uuid4().hex, seed, game_content(), unlocked)
    store.save(run)
    return run


def get_run(run_id: str) -> RunState:
    return store.get(run_id)


def resume(run_id: str) -> RunState:
    """Back to a run after leaving the page. Raises RunNotFoundError when it can't be played any more."""
    run = store.get(run_id)
    if not game_engine.can_continue(run, game_content()):
        raise RunNotFoundError(run_id)
    game_engine.resume(run, game_content())
    store.save(run)
    return run


def grab(run_id: str, item_id: int, boss_at: float | None = None, dynamo: bool = False) -> GrabResponse:
    run = store.get(run_id)
    result = game_engine.grab(run, item_id, game_content(), boss_at, dynamo)
    store.save(run)
    return GrabResponse(
        item_id=item_id,
        value=result.value,
        transmuted=result.transmuted,
        petrified=result.petrified,
        echoed=result.echoed,
        lightning=result.lightning,
        dynamo=run.dynamo,
        static_charge=run.static_charge,
        time_bonus=result.time_bonus,
        destroyed_ids=result.destroyed,
        spawned=result.spawned,
        boosted=result.boosted,
        cracked_ids=result.cracked,
        paid=result.paid,
        money=run.money,
        pot=_pot(run),
        burglar=_burglar(run),
    )


def collect(run_id: str, item_id: int, haul_size: int = 1, boss_at: float | None = None, time_left: float | None = None) -> CollectResponse:
    run = store.get(run_id)
    result = game_engine.collect_item(run, item_id, game_content(), haul_size, boss_at, time_left)
    store.save(run)
    return CollectResponse(**_paid(run, result))


def haul(
    run_id: str, item_ids: list[int], haul_size: int | None = None, boss_at: float | None = None, time_left: float | None = None
) -> HaulResponse:
    """Everything one throw brought back, in one go."""
    run = store.get(run_id)
    paid: list[CollectedItem] = []
    game_engine.collect_haul(
        run,
        item_ids,
        game_content(),
        haul_size,
        boss_at,
        time_left,
        lambda i, r: paid.append(CollectedItem(item_id=i, **_paid(run, r))),
    )
    store.save(run)
    return HaulResponse(items=paid)


def _paid(run: RunState, result: game_engine.CollectResult) -> dict:
    """What an item paid, and the run right after it."""
    return dict(
        value=result.value,
        money=run.money,
        pot=_pot(run),
        critical=result.critical,
        crit_chance=run.crit_chance,
        gold_rush_items=run.gold_rush_items,
        eaten=result.eaten,
        swallowed=result.swallowed,
        trinket=result.trinket,
        equipped=run.equipped,
        hook=run.hook,
        spawned=result.spawned,
        destroyed_ids=result.destroyed,
        refilled=result.refilled,
        charges_added=result.charges_added,
        hot=result.hot,
        dynamo=run.dynamo,
        bonus=result.bonus,
        bonus_reason=result.bonus_reason,
        time_bonus=result.time_bonus,
        lucky=result.lucky,
        hauls=run.hauls,
        buzzer=result.buzzer,
        bounty=result.bounty,
        coin=result.coin,
        kinds=run.kinds,
        gem_bonuses=run.gem_bonuses,
        boss_defeated=result.boss_defeated,
        shrine=run.shrine,
        transformations=run.transformations,
        effects=run.effects,
    )


def gold_rain(run_id: str) -> SpawnResponse:
    run = store.get(run_id)
    spawned = game_engine.gold_rain(run, game_content())
    store.save(run)
    return SpawnResponse(spawned=spawned)


def grow(run_id: str, item_id: int) -> GrowResponse:
    run = store.get(run_id)
    grown = game_engine.grow(run, item_id, game_content())
    store.save(run)
    return GrowResponse(grown=grown)


def explode(run_id: str, item_id: int, boss_at: float | None = None) -> ExplodeResponse:
    run = store.get(run_id)
    blast = game_engine.explode(run, item_id, game_content(), boss_at)
    store.save(run)
    return ExplodeResponse(destroyed_ids=blast.destroyed, spawned=blast.spawned, paid=blast.paid, money=run.money, pot=_pot(run), burglar=_burglar(run))


def shatter(run_id: str, item_id: int) -> ShatterResponse:
    run = store.get(run_id)
    shards = game_engine.shatter(run, item_id, game_content())
    store.save(run)
    return ShatterResponse(shards=shards)


def eat(run_id: str, item_id: int, boss_at: float | None = None) -> ExplodeResponse:
    run = store.get(run_id)
    meal = game_engine.boss_eats(run, item_id, game_content(), boss_at)
    store.save(run)
    return ExplodeResponse(destroyed_ids=meal.destroyed, spawned=meal.spawned)


def change(run_id: str, boss_at: float | None = None) -> ChangeResponse:
    run = store.get(run_id)
    fallen = game_engine.fossil_changes(run, game_content(), boss_at)
    store.save(run)
    return ChangeResponse(form=run.boss.fossil.form, fallen=fallen)


def burst(run_id: str, item_id: int, boss_at: float | None = None) -> ExplodeResponse:
    run = store.get(run_id)
    result = game_engine.belt_burst(run, item_id, game_content(), boss_at)
    store.save(run)
    return ExplodeResponse(destroyed_ids=result.destroyed, paid=result.paid, money=run.money, pot=_pot(run))


def unload(run_id: str, item_ids: list[int], boss_at: float | None = None) -> None:
    run = store.get(run_id)
    game_engine.belt_unload(run, item_ids, boss_at)
    store.save(run)


def _pot(run: RunState) -> int:
    return run.roof.pot if run.roof else 0


def _burglar(run: RunState) -> BurglarState | None:
    return run.boss.burglar if run.boss else None


def steal(run_id: str, item_id: int, boss_at: float | None = None) -> ExplodeResponse:
    run = store.get(run_id)
    theft = game_engine.burglar_steals(run, item_id, game_content(), boss_at)
    store.save(run)
    return ExplodeResponse(destroyed_ids=theft.destroyed, burglar=_burglar(run))


def hit(run_id: str, boss_at: float | None = None) -> ExplodeResponse:
    run = store.get(run_id)
    result = game_engine.burglar_hit(run, game_content(), boss_at)
    store.save(run)
    return ExplodeResponse(destroyed_ids=[], spawned=result.spawned, burglar=_burglar(run))


def drill(run_id: str, item_id: int, boss_at: float | None = None) -> ExplodeResponse:
    run = store.get(run_id)
    result = game_engine.drill_item(run, item_id, game_content(), boss_at)
    store.save(run)
    return ExplodeResponse(destroyed_ids=result.destroyed, spawned=result.spawned, money=run.money, pot=_pot(run))


def companion(run_id: str, body: CompanionRequest) -> CompanionResponse:
    run = store.get(run_id)
    result = game_engine.companion(run, body.who, body.item_id, game_content(), body.boss_at)
    store.save(run)
    return CompanionResponse(
        who=body.who, item_id=body.item_id, value=result.paid, money=run.money, pot=_pot(run), spawned=result.spawned, moved=result.moved
    )


def use_active(run_id: str, body: UseActiveRequest) -> UseActiveResponse:
    run = store.get(run_id)
    result = game_engine.use_active(run, body.enhancement_id, game_content(), body.item_ids, body.x, body.y, body.boss_at, body.arm)
    store.save(run)
    return UseActiveResponse(
        enhancement_id=result.enhancement.id,
        action=result.enhancement.action or "",
        params=result.enhancement.params,
        charges_left=run.active_charges[result.enhancement.id],
        destroyed_ids=result.destroyed_ids,
        spawned=result.spawned,
        gold_rush_items=run.gold_rush_items,
        revalued=result.revalued,
        moved=result.moved,
        picked=result.picked,
        paid=result.paid,
        money=run.money,
        pot=_pot(run),
        burglar=_burglar(run),
    )


def finish_level(run_id: str) -> LevelResult:
    run = store.get(run_id)
    caved_in = run.roof is not None and run.roof.fallen
    pot, pot_lost = cave_in.settle(run)
    money, target = run.money, run.target
    end = game_engine.finish_level(run, game_content())
    store.save(run)
    return LevelResult(
        passed=end.passed,
        money=money,
        target=target,
        run=run,
        shrine_trinket=end.shrine_trinket,
        heirloom=end.heirloom,
        interest=end.interest,
        insured=end.insured,
        boss_name=end.boss_name,
        boss_defeated=end.boss_defeated,
        pot=pot,
        pot_lost=pot_lost,
        caved_in=caved_in,
    )


def one_more_rock(run_id: str) -> RoofState:
    """The clock has run out with the target reached: the extra throws begin."""
    run = store.get(run_id)
    roof = cave_in.start(run, game_content().cave_in)
    store.save(run)
    return roof


def shake_the_roof(run_id: str, item_ids: list[int]) -> RoofResponse:
    """An extra throw is on its way home."""
    run = store.get(run_id)
    result = cave_in.throw(run, item_ids, game_content().cave_in)
    store.save(run)
    return RoofResponse(roof=run.roof, risk=result.risk, holds=result.holds, at=result.at)


def boss_action(run_id: str, boss_at: float | None = None) -> BossActionResponse:
    run = store.get(run_id)
    result = game_engine.boss_action(run, game_content(), boss_at)
    store.save(run)
    return BossActionResponse(
        action=result.action,
        spawned=result.spawned,
        burglar=_burglar(run),
        arms_out=run.boss.arms_out if run.boss else (0, 0),
    )


def equip_trinkets(run_id: str, trinket_ids: list[str]) -> RunState:
    run = store.get(run_id)
    game_engine.equip_trinkets(run, trinket_ids, game_content())
    store.save(run)
    return run


def go_home(run_id: str) -> RunState:
    run = store.get(run_id)
    game_engine.go_home(run)
    store.save(run)
    return run


def keep_digging(run_id: str) -> RunState:
    run = store.get(run_id)
    game_engine.keep_digging(run, game_content())
    store.save(run)
    return run


def buy(run_id: str, upgrade_id: str) -> RunState:
    run = store.get(run_id)
    game_engine.buy(run, upgrade_id, game_content())
    store.save(run)
    return run


def leave_market(run_id: str) -> RunState:
    run = store.get(run_id)
    game_engine.leave_market(run, game_content())
    store.save(run)
    return run


def choose_upgrade(run_id: str, upgrade_id: str) -> RunState:
    run = store.get(run_id)
    game_engine.choose_upgrade(run, upgrade_id, game_content())
    store.save(run)
    return run
