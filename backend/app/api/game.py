"""Game run endpoints. Thin layer: all rules live in app/engine."""

from fastapi import APIRouter, HTTPException, Request

from app.engine.boss_engine import BossRuleError
from app.engine.cave_in import RoofRuleError
from app.engine.game_engine import GameRuleError
from app.schemas.cave_in import RoofRequest, RoofResponse, RoofState
from app.schemas.run import (
    BossActionRequest,
    BossActionResponse,
    ChangeResponse,
    ChooseUpgradeRequest,
    CollectRequest,
    CollectResponse,
    CompanionRequest,
    CompanionResponse,
    CreateRunRequest,
    EquipTrinketsRequest,
    ExplodeResponse,
    GrabResponse,
    GrabRequest,
    GrowResponse,
    HaulRequest,
    HaulResponse,
    ItemRequest,
    ItemsRequest,
    LevelResult,
    RunState,
    ShatterResponse,
    SpawnResponse,
    UseActiveRequest,
    UseActiveResponse,
)
from app.services import game_service
from app.services.database import StorageError
from app.services.run_store import RunNotFoundError

router = APIRouter(prefix="/game", tags=["game"])


def _handle(fn, *args):
    try:
        return fn(*args)
    except RunNotFoundError:
        raise HTTPException(status_code=404, detail="Run not found") from None
    except StorageError:
        raise HTTPException(status_code=503, detail="Saved runs can't be reached right now") from None
    except (GameRuleError, BossRuleError, RoofRuleError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from None


@router.post("/runs", response_model=RunState, status_code=201)
def create_run(request: Request, body: CreateRunRequest | None = None) -> RunState:
    body = body or CreateRunRequest()
    if body.practice and request.app.state.published:
        raise HTTPException(status_code=403, detail="Practice levels are only in the development version")
    return _handle(game_service.create_run, body.seed, body.achievements, body.practice)


@router.get("/runs/{run_id}", response_model=RunState)
def get_run(run_id: str) -> RunState:
    return _handle(game_service.get_run, run_id)


@router.post("/runs/{run_id}/resume", response_model=RunState)
def resume(run_id: str) -> RunState:
    """The player is back after leaving the page: whatever was on the hook is on the field again."""
    return _handle(game_service.resume, run_id)


@router.post("/runs/{run_id}/grab", response_model=GrabResponse)
def grab(run_id: str, body: GrabRequest) -> GrabResponse:
    """The hook grabbed item `item_id` (on-grab enhancements fire here)."""
    return _handle(game_service.grab, run_id, body.item_id, body.boss_at, body.dynamo)


@router.post("/runs/{run_id}/collect", response_model=CollectResponse)
def collect(run_id: str, body: CollectRequest) -> CollectResponse:
    return _handle(game_service.collect, run_id, body.item_id, body.haul_size, body.boss_at, body.time_left)


@router.post("/runs/{run_id}/haul", response_model=HaulResponse)
def haul(run_id: str, body: HaulRequest) -> HaulResponse:
    """Everything one throw brought back, paid out together (one round trip, however many items)."""
    return _handle(game_service.haul, run_id, body.item_ids, body.haul_size, body.boss_at, body.time_left)


@router.post("/runs/{run_id}/gold-rain", response_model=SpawnResponse)
def gold_rain(run_id: str) -> SpawnResponse:
    """Gold Rain Totem: nuggets fall into the field."""
    return _handle(game_service.gold_rain, run_id)


@router.post("/runs/{run_id}/grow", response_model=GrowResponse)
def grow(run_id: str, body: ItemRequest) -> GrowResponse:
    """Golden Soil: nugget `item_id` grows one size."""
    return _handle(game_service.grow, run_id, body.item_id)


@router.post("/runs/{run_id}/boss", response_model=BossActionResponse)
def boss_action(run_id: str, body: BossActionRequest | None = None) -> BossActionResponse:
    """The boss's next attack (asked every few seconds on a boss level)."""
    return _handle(game_service.boss_action, run_id, body.boss_at if body else None)


@router.post("/runs/{run_id}/eat", response_model=ExplodeResponse)
def eat(run_id: str, body: ItemRequest) -> ExplodeResponse:
    """A boss snake reached rock `item_id`: it swallows it and may grow a stone (in `spawned`). Or a boss fossil
    pulls loose bone `item_id` back on (the bone in its place is in `spawned`), or piece `item_id` on a belt reached
    the furnace (more pieces for the belt are in `spawned`)."""
    return _handle(game_service.eat, run_id, body.item_id, body.boss_at)


@router.post("/runs/{run_id}/change", response_model=ChangeResponse)
def change(run_id: str, body: BossActionRequest | None = None) -> ChangeResponse:
    """A boss fossil has only one group of bones left: it turns into what they're good for."""
    return _handle(game_service.change, run_id, body.boss_at if body else None)


@router.post("/runs/{run_id}/burst", response_model=ExplodeResponse)
def burst(run_id: str, body: ItemRequest) -> ExplodeResponse:
    """On a furnace boss's belt, piece `item_id` rolled up to others like it: three or more alike burst."""
    return _handle(game_service.burst, run_id, body.item_id, body.boss_at)


@router.post("/runs/{run_id}/unload", status_code=204)
def unload(run_id: str, body: ItemsRequest) -> None:
    """Lightning pulled these pieces off a furnace boss's belt: the row closes up. They pay when they arrive (`/haul`)."""
    _handle(game_service.unload, run_id, body.item_ids, body.boss_at)


@router.post("/runs/{run_id}/steal", response_model=ExplodeResponse)
def steal(run_id: str, body: ItemRequest) -> ExplodeResponse:
    """A burglar boss stuffed nugget `item_id` into his sack."""
    return _handle(game_service.steal, run_id, body.item_id, body.boss_at)


@router.post("/runs/{run_id}/hit", response_model=ExplodeResponse)
def hit(run_id: str, body: BossActionRequest | None = None) -> ExplodeResponse:
    """The hook ran into a burglar boss: loot falls out of his sack (in `spawned`)."""
    return _handle(game_service.hit, run_id, body.boss_at if body else None)


@router.post("/runs/{run_id}/explode", response_model=ExplodeResponse)
def explode(run_id: str, body: ItemRequest) -> ExplodeResponse:
    return _handle(game_service.explode, run_id, body.item_id, body.boss_at)


@router.post("/runs/{run_id}/finish-level", response_model=LevelResult)
def finish_level(run_id: str) -> LevelResult:
    return _handle(game_service.finish_level, run_id)


@router.post("/runs/{run_id}/one-more-rock", response_model=RoofState)
def one_more_rock(run_id: str) -> RoofState:
    """Time is up and the target is reached: from now on everything goes into the pot."""
    return _handle(game_service.one_more_rock, run_id)


@router.post("/runs/{run_id}/roof", response_model=RoofResponse)
def shake_the_roof(run_id: str, body: RoofRequest) -> RoofResponse:
    """An extra throw turned around: does the roof hold until it's home?"""
    return _handle(game_service.shake_the_roof, run_id, body.item_ids)


@router.post("/runs/{run_id}/upgrades", response_model=RunState)
def choose_upgrade(run_id: str, body: ChooseUpgradeRequest) -> RunState:
    return _handle(game_service.choose_upgrade, run_id, body.upgrade_id)


@router.post("/runs/{run_id}/market", response_model=RunState)
def buy(run_id: str, body: ChooseUpgradeRequest) -> RunState:
    """After a boss: buy one of the enhancements on sale."""
    return _handle(game_service.buy, run_id, body.upgrade_id)


@router.post("/runs/{run_id}/go-home", response_model=RunState)
def go_home(run_id: str) -> RunState:
    """The last boss is beaten: end the run here, won."""
    return _handle(game_service.go_home, run_id)


@router.post("/runs/{run_id}/keep-digging", response_model=RunState)
def keep_digging(run_id: str) -> RunState:
    """The last boss is beaten: go on all the same."""
    return _handle(game_service.keep_digging, run_id)


@router.post("/runs/{run_id}/market/leave", response_model=RunState)
def leave_market(run_id: str) -> RunState:
    """Done at the market: the next level starts."""
    return _handle(game_service.leave_market, run_id)


@router.post("/runs/{run_id}/trinkets", response_model=RunState)
def equip_trinkets(run_id: str, body: EquipTrinketsRequest) -> RunState:
    """Between levels: which trinkets are in use."""
    return _handle(game_service.equip_trinkets, run_id, body.trinket_ids)


@router.post("/runs/{run_id}/shatter", response_model=ShatterResponse)
def shatter(run_id: str, body: ItemRequest) -> ShatterResponse:
    """The hook hit crystal `item_id`; returns the shards it broke into."""
    return _handle(game_service.shatter, run_id, body.item_id)


@router.post("/runs/{run_id}/drill", response_model=ExplodeResponse)
def drill(run_id: str, body: ItemRequest) -> ExplodeResponse:
    """The hook went through rock `item_id`: Bore Drill shreds it, Phoenix melts it (nugget in `spawned`)."""
    return _handle(game_service.drill, run_id, body.item_id, body.boss_at)


@router.post("/runs/{run_id}/companion", response_model=CompanionResponse)
def companion(run_id: str, body: CompanionRequest) -> CompanionResponse:
    """The mole fetched nugget `item_id`, the golem stomped rock `item_id`, or the pup ran off with bone `item_id`."""
    return _handle(game_service.companion, run_id, body)


@router.post("/runs/{run_id}/actives", response_model=UseActiveResponse)
def use_active(run_id: str, body: UseActiveRequest) -> UseActiveResponse:
    return _handle(game_service.use_active, run_id, body)
