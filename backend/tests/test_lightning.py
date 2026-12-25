"""Lightning pulls treasure onto the hook. The frontend picks what it strikes; the backend counts what the
Dynamo has stored, checks a Thunderbolt, and gets everything as an ordinary haul."""

import pytest
from fastapi.testclient import TestClient

from app.engine import game_engine
from app.engine.boss_parts import BossRuleError
from app.engine.game_engine import GameRuleError
from app.main import app
from app.services import game_service
from tests.test_game_engine import content, fx, item, make_run

STORM = {"static_charge": 1, "chain_lightning": 1, "storm_cloud": 1}
FULL = int(fx("dynamo").dynamo)


def ids(run):
    return [o.id for o in run.items]


# --- What came along is paid like anything else -----------------------------------------------------


def test_what_lightning_pulled_in_is_paid_with_the_haul():
    run = make_run([item(0, "gold_large", 500, 400), item(1, "diamond", 700, 400)], {"storm_cloud": 1})
    game_engine.grab(run, 0, content)  # nobody grabbed the diamond
    paid = {}
    game_engine.collect_haul(run, [0, 1], content, on_paid=lambda i, r: paid.update({i: r.value}))
    assert paid == {0: 400, 1: 800} and run.items == [] and run.money == 1200


def test_no_single_lightning_pick_adds_more_than_one_item():
    for name in ("static_charge", "chain_lightning", "storm_cloud", "dynamo"):
        assert fx(name).extra_items == 1
    assert content.trinkets_by_id["storm_bottle"].effects.extra_items == 1
    assert next(t for t in content.transformations if t.id == "superconductor").effects.extra_items == 1


# --- Dynamo ---------------------------------------------------------------------------------------


def test_the_dynamo_fills_with_weight_and_stops_when_it_is_full():
    rocks = [item(i, "rock_large", 300 + 50 * i, 400) for i in range(7)]  # weight 9 each
    run = make_run(rocks, {"dynamo": 1})
    for i in range(6):
        game_engine.collect_item(run, i, content)
        assert run.dynamo == min(9 * (i + 1), FULL)


def test_the_dynamo_lets_go_on_a_grab():
    run = make_run([item(0, "rock_large", 300, 400), item(1, "ruby", 400, 400), item(2, "ruby", 900, 400)], {"dynamo": 1})
    with pytest.raises(GameRuleError):
        game_engine.grab(run, 0, content, dynamo=True)  # not yet
    run.dynamo = FULL
    game_engine.grab(run, 0, content)
    assert run.dynamo == FULL  # no treasure around: it waits
    game_engine.grab(run, 1, content, dynamo=True)
    assert run.dynamo == 0
    game_engine.collect_haul(run, [1, 2], content)
    assert run.dynamo == run.hauls == 2  # what came along fills it again (a ruby weighs 1)


def test_no_dynamo_no_bolt():
    run = make_run([item(0, "rock_large", 300, 400)])
    with pytest.raises(GameRuleError):
        game_engine.grab(run, 0, content, dynamo=True)


# --- Thunderbolt ----------------------------------------------------------------------------------


def bolt(run, ids):
    return game_engine.use_active(run, "thunderbolt", content, item_ids=ids)


def lane(upgrades=None):
    items = [item(0, "rock_large", 700, 300), item(1, "rock_small", 700, 400), item(2, "diamond", 700, 600), item(3, "ruby", 800, 600), item(4, "ruby", 900, 600)]
    run = make_run(items, {"thunderbolt": 1} | (upgrades or {}))
    run.active_charges = {"thunderbolt": 1}
    return run


def test_thunderbolt_bursts_rocks_and_the_treasure_behind_them_comes_up():
    run = lane()
    result = bolt(run, [0, 1, 2])
    assert result.destroyed_ids == [0, 1] and ids(run) == [2, 3, 4]
    assert run.items[0].hooked  # nobody else can take it on its way
    assert run.active_charges["thunderbolt"] == 0
    assert game_engine.collect_item(run, 2, content).value == 800


def test_thunderbolt_works_without_a_treasure_and_pays_for_rubble():
    run = lane({"demolition_expert": 1})
    result = bolt(run, [0])
    assert result.destroyed_ids == [0] and result.paid == 60 and not any(o.hooked for o in run.items)


@pytest.mark.parametrize("hit", [[], [0, 0], [2, 3], [99]])
def test_thunderbolt_is_checked(hit):
    run = lane()
    with pytest.raises(GameRuleError):
        bolt(run, hit)
    assert ids(run) == [0, 1, 2, 3, 4] and run.active_charges["thunderbolt"] == 1


@pytest.mark.parametrize("mineral", ["gold_giant", "crystal_cluster", "tnt_barrel", "snake"])
def test_thunderbolt_only_pulls_up_treasure_it_can_lift(mineral):
    run = lane()
    run.items.append(item(9, mineral, 500, 500))
    with pytest.raises(GameRuleError):
        bolt(run, [0, 9])
    assert 0 in ids(run)


def test_a_superconductors_thunderbolt_pulls_up_two():
    run = lane(STORM)
    assert run.transformations == ["superconductor"]
    with pytest.raises(GameRuleError):
        bolt(run, [2, 3, 4])
    bolt(run, [0, 1, 2, 3])
    assert [o.id for o in run.items if o.hooked] == [2, 3]


def test_thunderbolt_runs_off_a_bosss_armour():
    run = game_engine.new_practice_run("boss", 1, content, 5, build="none")
    run.upgrades = {"thunderbolt": 1}
    run.active_charges = {"thunderbolt": 1}
    plate = next(i for i in run.items if i.mineral_id == "golem_plate")
    with pytest.raises(GameRuleError):
        bolt(run, [plate.id])
    heart = next(i for i in run.items if content.minerals_by_id[i.mineral_id].category == "boss")
    with pytest.raises(BossRuleError):
        bolt(run, [heart.id])


# --- API ------------------------------------------------------------------------------------------


def test_what_the_api_says():
    client = TestClient(app)
    run = make_run([item(0, "gold_large", 500, 400), item(1, "rock_large", 700, 400), item(2, "ruby", 900, 400)], {"dynamo": 1, "thunderbolt": 1})
    run.run_id, run.dynamo, run.active_charges = "storm", FULL - 1, {"thunderbolt": 1}
    game_service.store.save(run)
    assert client.post("/game/runs/storm/actives", json={"enhancement_id": "thunderbolt", "item_ids": [1, 2]}).json()["destroyed_ids"] == [1]
    (paid,) = client.post("/game/runs/storm/haul", json={"item_ids": [2]}).json()["items"]
    assert paid["dynamo"] == FULL and paid["value"] == 500
    assert client.post("/game/runs/storm/grab", json={"item_id": 0, "dynamo": True}).status_code == 200
    (paid,) = client.post("/game/runs/storm/haul", json={"item_ids": [0]}).json()["items"]
    assert paid["dynamo"] == 8
