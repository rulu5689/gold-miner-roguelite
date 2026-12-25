"""Lightning: what bolts charge, who sends them down, and Superconductor."""

import pytest
from fastapi.testclient import TestClient

from app.engine import game_engine
from app.engine.game_engine import GameRuleError
from app.engine.lightning import CHARGE_BOOST
from app.main import app
from app.services import game_service
from tests.test_game_engine import content, fx, item, make_run

UP = 1 + CHARGE_BOOST
STORM = {"static_charge": 1, "chain_lightning": 1, "storm_cloud": 1}


def by_id(run, i):
    return next(o for o in run.items if o.id == i)


def cloud(run, i):
    return [o.id for o in game_engine.companion(run, "cloud", i, content).charged]


# --- Storm Cloud ----------------------------------------------------------------------------------


def test_the_cloud_charges_a_treasure_and_leaves_it_there():
    run = make_run([item(0, "gold_large", 500, 400), item(1, "diamond", 700, 400)], {"storm_cloud": 1})
    assert cloud(run, 0) == [0]
    assert by_id(run, 0).charged and by_id(run, 0).value == 400 * UP
    assert not by_id(run, 1).charged and by_id(run, 1).value == 800
    assert run.money == 0  # nothing is paid until it's brought back
    assert game_engine.collect_item(run, 0, content).value == 400 * UP


@pytest.mark.parametrize("mineral", ["gold_small", "rock_large", "tnt_barrel", "gold_chest", "crystal_cluster", "snake", "mole"])
def test_not_worth_a_bolt(mineral):
    run = make_run([item(0, mineral, 500, 400)], {"storm_cloud": 1})
    value = run.items[0].value
    assert cloud(run, 0) == [] and run.items[0].value == value and not run.companion_uses


def test_no_bolt_for_what_is_charged_hooked_or_too_heavy():
    run = make_run([item(0, "gold_large", 500, 400), item(1, "ruby", 700, 400), item(2, "gold_giant", 900, 400)], {"storm_cloud": 1})
    cloud(run, 0)
    assert [cloud(run, i) for i in (0, 2)] == [[], []]
    game_engine.grab(run, 1, content)
    with pytest.raises(GameRuleError):
        cloud(run, 1)
    assert by_id(run, 0).value == 400 * UP  # once is enough
    run = make_run([item(0, "gold_giant", 900, 400)], {"storm_cloud": 1, "heavy_duty": 1})
    assert cloud(run, 0) == [0]


def test_no_cloud_no_bolt():
    with pytest.raises(GameRuleError):
        cloud(make_run([item(0, "gold_large", 500, 400)]), 0)


# --- Dynamo ---------------------------------------------------------------------------------------


def test_the_dynamo_charges_a_treasure_when_it_is_full():
    full = int(fx("dynamo").dynamo)
    rocks = [item(i, "rock_large", 300 + 50 * i, 400) for i in range(2)]  # weight 9 each
    run = make_run([*rocks, item(4, "gold_medium", 500, 500), item(5, "gold_large", 900, 700), item(6, "ruby", 700, 700)], {"dynamo": 1})
    run.items[-1].value = 300
    assert not game_engine.collect_item(run, 0, content).charged and run.dynamo == 9
    assert [o.id for o in game_engine.collect_item(run, 1, content).charged] == [5]  # the best there is
    assert run.dynamo == 18 - full and by_id(run, 5).value == 400 * UP


def test_a_full_dynamo_waits_for_something_to_strike():
    full = fx("dynamo").dynamo
    run = make_run([item(i, "rock_large", 300 + 50 * i, 400) for i in range(4)], {"dynamo": 1})
    for i in range(3):
        assert not game_engine.collect_item(run, i, content).charged
    assert run.dynamo == full
    run.items.append(item(9, "ruby", 900, 700))
    assert [o.id for o in game_engine.collect_item(run, 3, content).charged] == [9]


def test_the_dynamo_never_strikes_the_haul_it_came_from():
    run = make_run([item(0, "rock_large", 300, 400), item(1, "gold_large", 400, 400), item(2, "gold_large", 900, 700)], {"dynamo": 1})
    run.dynamo = 10
    paid = {}
    game_engine.collect_haul(run, [0, 1], content, on_paid=lambda i, r: paid.update({i: r}))  # nobody grabbed 1: lightning pulled it along
    assert [o.id for o in paid[0].charged] == [2] and paid[1].value == 400


def test_stone_and_copies():
    """Gold that turns to stone loses its charge, and the copy of a charged treasure is charged (once)."""
    alchemy = {"alchemists_touch": 1, "storm_cloud": 1}
    for i in range(100):
        run = make_run([item(i, "gold_medium", 500, 400)], alchemy)
        assert cloud(run, i) == [i]
        if game_engine.grab(run, i, content).petrified:
            assert not by_id(run, i).charged
            break
    else:
        pytest.fail("never turned to stone")
    for i in range(100):
        run = make_run([item(i, "diamond", 500, 400)], {"echo_grab": 1, "storm_cloud": 1})
        cloud(run, i)
        copies = game_engine.grab(run, i, content).spawned
        if copies:
            assert copies[0].charged and copies[0].value == 800 * UP and cloud(run, copies[0].id) == []
            break
    else:
        pytest.fail("never copied")


# --- Thunderbolt ----------------------------------------------------------------------------------


def bolt(run, ids):
    return game_engine.use_active(run, "thunderbolt", content, item_ids=ids)


def lane(upgrades=None):
    items = [item(0, "rock_large", 700, 300), item(1, "rock_small", 700, 400), item(2, "diamond", 700, 600), item(3, "ruby", 900, 600)]
    run = make_run(items, {"thunderbolt": 1} | (upgrades or {}))
    run.active_charges = {"thunderbolt": 2}
    return run


def test_thunderbolt_bursts_rocks_and_charges_the_treasure_behind_them():
    run = lane()
    result = bolt(run, [0, 1, 2])
    assert result.destroyed_ids == [0, 1] and [o.id for o in result.charged] == [2]
    assert [o.id for o in run.items] == [2, 3] and by_id(run, 2).value == 800 * UP
    assert run.active_charges["thunderbolt"] == 1


def test_thunderbolt_works_without_a_treasure_and_pays_for_rubble():
    run = lane({"demolition_expert": 1})
    result = bolt(run, [0])
    assert result.destroyed_ids == [0] and not result.charged and result.paid == 60


def test_thunderbolt_on_something_charged_still_bursts_the_rocks():
    run = lane({"storm_cloud": 1})
    cloud(run, 2)
    result = bolt(run, [0, 1, 2])
    assert result.destroyed_ids == [0, 1] and not result.charged and by_id(run, 2).value == 800 * UP


@pytest.mark.parametrize("ids", [[], [0, 0], [2, 3], [99]])
def test_thunderbolt_is_checked(ids):
    run = lane()
    with pytest.raises(GameRuleError):
        bolt(run, ids)
    assert len(run.items) == 4 and run.active_charges["thunderbolt"] == 2


def test_thunderbolt_runs_off_a_bosss_armour():
    run = game_engine.new_practice_run("boss", 1, content, 5, build="none")
    run.upgrades = {"thunderbolt": 1}
    run.active_charges = {"thunderbolt": 1}
    plate = next(i for i in run.items if i.mineral_id == "golem_plate")
    with pytest.raises(GameRuleError):
        bolt(run, [plate.id])


# --- Storm in a Bottle ----------------------------------------------------------------------------


def test_the_bottle_charges_two_treasures_at_the_start_of_every_level():
    def begin(trinkets):
        run = game_engine.new_run("r", 5, content)
        run.trinkets = run.equipped = trinkets
        game_engine._recompute(run, content)
        game_engine._start_level(run, content)
        return [i.id for i in run.items if i.charged]

    assert begin([]) == []
    struck = begin(["storm_bottle"])
    assert len(struck) == 2 and struck == begin(["storm_bottle"])  # the same ones every time


# --- Superconductor -------------------------------------------------------------------------------


def test_superconductor_leaps_on_to_the_nearest_other_treasure():
    field = [item(0, "gold_large", 500, 400), item(1, "gold_small", 520, 400), item(2, "ruby", 700, 400), item(3, "diamond", 1300, 400)]
    run = make_run(field, STORM)
    assert run.transformations == ["superconductor"]
    assert cloud(run, 0) == [0, 2]  # not the small nugget next to it
    assert by_id(run, 2).value == 500 * UP and by_id(run, 3).value == 800


def test_superconductor_and_thunderbolt():
    run = lane(STORM)
    assert [o.id for o in bolt(run, [0, 1, 2]).charged] == [2, 3]
    run = lane(STORM)
    assert [o.id for o in bolt(run, [0]).charged] == [2]  # no treasure on the line: it leaps off the rock


def test_nowhere_left_to_leap():
    run = make_run([item(0, "gold_large", 500, 400)], STORM)
    assert cloud(run, 0) == [0]


# --- API ------------------------------------------------------------------------------------------


def test_what_the_api_says():
    client = TestClient(app)
    run = make_run([item(0, "gold_large", 500, 400), item(1, "rock_large", 700, 400), item(2, "ruby", 900, 400)], {"storm_cloud": 1, "dynamo": 1, "thunderbolt": 1})
    run.run_id, run.dynamo, run.active_charges = "storm", 12, {"thunderbolt": 1}
    game_service.store.save(run)
    assert run.transformations == ["superconductor"]
    done = client.post("/game/runs/storm/companion", json={"who": "cloud", "item_id": 0}).json()
    assert done["charged"] == [{"item_id": 0, "value": 600}, {"item_id": 2, "value": 750}]
    paid = client.post("/game/runs/storm/haul", json={"item_ids": [1]}).json()["items"][0]
    assert paid["dynamo"] == fx("dynamo").dynamo and paid["charged"] == []  # everything is charged: it waits
