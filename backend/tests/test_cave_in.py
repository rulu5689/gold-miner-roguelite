"""One more rock: extra throws after the clock has run out, a pot that grows, and a roof that doesn't hold forever."""

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.engine import cave_in, game_engine
from app.engine.cave_in import RoofRuleError
from app.main import app
from app.schemas.cave_in import CaveInRules
from app.services import game_service
from app.services.content import game_content
from tests.test_game_engine import by_id, content, item, make_run

RULES = game_content().cave_in
SAFE = RULES.model_copy(update={"risk_first": 0.0, "risk_step": 0.0, "heavy_risk": 0.0})
DOOMED = RULES.model_copy(update={"risk_first": 1.0, "risk_most": 1.0})


def done_run(*items, **upgrades):
    """A level whose target is reached."""
    run = make_run(list(items), upgrades)
    run.money = run.target + 100
    return run


def bring_home(run, *ids, rules=SAFE):
    cave_in.throw(run, list(ids), rules)
    game_engine.collect_haul(run, list(ids), content)


# --- When it's on --------------------------------------------------------------------------------


def test_only_once_the_target_is_reached():
    run = done_run()
    run.money = run.target - 1
    with pytest.raises(RoofRuleError):
        cave_in.start(run, RULES)
    run.money = run.target
    assert cave_in.start(run, RULES).throws == 0
    with pytest.raises(RoofRuleError):
        cave_in.throw(done_run(), [], RULES)  # not without having started


def test_not_on_a_boss_level():
    run = game_engine.new_practice_run("r", 1, game_content(), 5)
    run.money = run.target
    with pytest.raises(RoofRuleError):
        cave_in.start(run, RULES)


def test_starting_again_after_a_reload_changes_nothing():
    run = done_run(item(0, "gold_large", 300, 400))
    cave_in.start(run, RULES)
    bring_home(run, 0)
    before = run.roof.model_copy()
    assert cave_in.start(run, RULES) == before and before.throws == 1


# --- The pot -------------------------------------------------------------------------------------


def test_every_throw_pays_more_and_the_money_goes_into_the_pot():
    run = done_run(item(0, "gold_large", 300, 400), item(1, "diamond", 500, 400), item(2, "gold_small", 700, 400))
    money = run.money
    cave_in.start(run, SAFE)
    assert run.roof.next_pay == RULES.pay_first
    expected = 0
    for n, mineral in enumerate(("gold_large", "diamond", "gold_small")):
        bring_home(run, n)
        expected += by_id[mineral].value * (RULES.pay_first + n * RULES.pay_step)
        assert (run.roof.pot, run.money) == (expected, money)
    assert cave_in.settle(run) == (expected, 0)
    assert run.money == money + expected and run.roof is None


def test_an_empty_throw_counts_too():
    run = done_run()
    cave_in.start(run, RULES)
    first = run.roof.next_risk
    cave_in.throw(run, [], RULES)
    assert run.roof.throws == 1 and run.roof.next_pay == RULES.pay_first + RULES.pay_step
    assert run.roof.next_risk == pytest.approx(first + RULES.risk_step)


def test_a_bonus_goes_into_the_pot_as_well():
    run = done_run(item(0, "gold_small", 300, 400), bounty_board=1)
    run.bounty_id = 0
    money, bounty = run.money, run.effects.bounty
    cave_in.start(run, SAFE)
    bring_home(run, 0)
    assert run.money == money and run.roof.pot == (by_id["gold_small"].value + bounty) * RULES.pay_first


def test_without_extra_throws_money_is_money():
    run = done_run(item(0, "gold_large", 300, 400))
    money = run.money
    assert game_engine.collect_item(run, 0, content).value == by_id["gold_large"].value
    assert run.money == money + by_id["gold_large"].value and run.roof is None


# --- The roof ------------------------------------------------------------------------------------


def test_a_cave_in_takes_the_pot_and_nothing_else():
    run = done_run(item(0, "gold_large", 300, 400), item(1, "diamond", 500, 400))
    money = run.money
    cave_in.start(run, SAFE)
    bring_home(run, 0)
    pot = run.roof.pot
    fall = cave_in.throw(run, [1], DOOMED.model_copy())
    run.roof.next_risk = 1
    if fall.holds:  # (the first throw had no risk, so the next one may still have held)
        fall = cave_in.throw(run, [1], DOOMED)
    assert not fall.holds and RULES.falls[0] <= fall.at <= RULES.falls[1]
    assert run.roof.fallen and (run.roof.pot, run.roof.lost) == (0, pot)
    game_engine.collect_haul(run, [1], content)  # one that was on its way already: under the rubble
    assert run.money == money and run.roof.pot == 0
    with pytest.raises(RoofRuleError):
        cave_in.throw(run, [], RULES)
    end = game_engine.finish_level(run, content)
    assert end.passed and run.roof is None and run.money == money


def test_a_heavy_load_shakes_it_harder():
    def risk(*minerals):
        run = done_run(*(item(i, m, 300 + 100 * i, 400) for i, m in enumerate(minerals)))
        cave_in.start(run, RULES)
        return cave_in.throw(run, list(range(len(minerals))), RULES).risk

    light, heavy = risk("diamond"), risk("gold_giant")
    assert light == RULES.risk_first == risk()
    assert heavy == pytest.approx(RULES.risk_first + (by_id["gold_giant"].weight - RULES.heavy_from) * RULES.heavy_risk)
    assert risk("gold_large", "gold_giant") > heavy
    assert risk("boulder", "boulder", "boulder") == pytest.approx(RULES.risk_first + RULES.heavy_most)


def test_it_falls_about_as_often_as_it_says():
    """300 first throws and 300 second ones."""
    for throws, risk in ((0, RULES.risk_first), (1, RULES.risk_first + RULES.risk_step)):
        falls = 0
        for seed in range(300):
            run = done_run()
            run.seed = seed
            cave_in.start(run, RULES)
            run.roof.throws, run.roof.next_risk = throws, risk
            falls += not cave_in.throw(run, [], RULES).holds
        assert falls / 300 == pytest.approx(risk, abs=0.06)


def test_the_same_run_falls_at_the_same_throw():
    def story():
        run = done_run()
        cave_in.start(run, RULES)
        told = []
        while not run.roof.fallen:
            told.append((t := cave_in.throw(run, [], RULES)).holds and t.risk)
        return told

    assert story() == story()


def test_the_risk_has_a_ceiling():
    run = done_run()
    cave_in.start(run, RULES)
    run.roof.next_risk = RULES.risk_most
    assert cave_in.throw(run, [], RULES).risk == RULES.risk_most == run.roof.next_risk


def test_the_rules_have_to_make_sense():
    with pytest.raises(ValidationError):
        CaveInRules.model_validate({**RULES.model_dump(), "falls": [0.9, 0.2]})
    with pytest.raises(ValidationError):
        CaveInRules.model_validate({**RULES.model_dump(), "risk_step": 1.5})


# --- Through the API -----------------------------------------------------------------------------


def test_a_level_with_extra_throws_over_the_api():
    api = TestClient(app)
    run_id = api.post("/game/runs", json={"seed": 4}).json()["run_id"]
    url = f"/game/runs/{run_id}"
    assert api.post(f"{url}/one-more-rock").status_code == 400  # the target isn't reached
    run = game_service.store.get(run_id)
    run.money = run.target
    run.items = [item(0, "gold_large", 300, 400)]
    game_service.store.save(run)
    target = run.target

    roof = api.post(f"{url}/one-more-rock").json()
    assert (roof["pot"], roof["next_pay"], roof["next_risk"]) == (0, RULES.pay_first, RULES.risk_first)
    throw = api.post(f"{url}/roof", json={"item_ids": [0]}).json()
    assert throw["risk"] > RULES.risk_first
    if throw["holds"]:
        paid = api.post(f"{url}/haul", json={"item_ids": [0], "time_left": 0}).json()["items"][0]
        assert (paid["money"], paid["pot"]) == (target, 400 * RULES.pay_first)
        assert api.get(url).json()["roof"]["pot"] == 400 * RULES.pay_first  # a reload keeps it
    end = api.post(f"{url}/finish-level").json()
    assert end["passed"] and end["caved_in"] != throw["holds"]
    assert end["pot"] == (400 * RULES.pay_first if throw["holds"] else 0)
    assert end["money"] == target + end["pot"] and end["run"]["roof"] is None
