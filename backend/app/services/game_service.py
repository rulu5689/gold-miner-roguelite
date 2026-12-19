"""Glue between the API, the game engine, content and storage."""

import secrets
import uuid

from app.engine import game_engine
from app.schemas.run import (
    CollectResponse,
    ExplodeResponse,
    LevelResult,
    RunState,
    ShatterResponse,
    UseActiveRequest,
    UseActiveResponse,
)
from app.services.content import game_content
from app.services.run_store import InMemoryRunStore

store = InMemoryRunStore()


def create_run(seed: int | None = None) -> RunState:
    run = game_engine.new_run(uuid.uuid4().hex, seed if seed is not None else secrets.randbelow(2**31), game_content())
    store.save(run)
    return run


def get_run(run_id: str) -> RunState:
    return store.get(run_id)


def collect(run_id: str, item_id: int) -> CollectResponse:
    run = store.get(run_id)
    result = game_engine.collect_item(run, item_id, game_content())
    store.save(run)
    return CollectResponse(
        value=result.value,
        money=run.money,
        critical=result.critical,
        crit_chance=run.crit_chance,
        gold_rush_items=run.gold_rush_items,
        eaten=result.eaten,
        trinket=result.trinket,
        hook=run.hook,
    )


def explode(run_id: str, item_id: int) -> ExplodeResponse:
    run = store.get(run_id)
    destroyed = game_engine.explode(run, item_id, game_content())
    store.save(run)
    return ExplodeResponse(destroyed_ids=destroyed)


def shatter(run_id: str, item_id: int) -> ShatterResponse:
    run = store.get(run_id)
    shards = game_engine.shatter(run, item_id, game_content())
    store.save(run)
    return ShatterResponse(shards=shards)


def drill(run_id: str, item_id: int) -> ExplodeResponse:
    run = store.get(run_id)
    destroyed = game_engine.drill_item(run, item_id, game_content())
    store.save(run)
    return ExplodeResponse(destroyed_ids=destroyed)


def use_active(run_id: str, body: UseActiveRequest) -> UseActiveResponse:
    run = store.get(run_id)
    result = game_engine.use_active(run, body.enhancement_id, game_content(), body.item_ids, body.x, body.y)
    store.save(run)
    return UseActiveResponse(
        enhancement_id=result.enhancement.id,
        action=result.enhancement.action or "",
        params=result.enhancement.params,
        charges_left=run.active_charges[result.enhancement.id],
        destroyed_ids=result.destroyed_ids,
        gold_rush_items=run.gold_rush_items,
    )


def finish_level(run_id: str) -> LevelResult:
    run = store.get(run_id)
    money, target = run.money, run.target
    passed = game_engine.finish_level(run, game_content())
    store.save(run)
    return LevelResult(passed=passed, money=money, target=target, run=run)


def choose_upgrade(run_id: str, upgrade_id: str) -> RunState:
    run = store.get(run_id)
    game_engine.choose_upgrade(run, upgrade_id, game_content())
    store.save(run)
    return run
