"""Ten items that each do something of their own (safety_net to skeleton_key), and the one slot for an active."""

import pytest
from fastapi.testclient import TestClient

from app.engine import game_engine
from app.engine.game_engine import COMPANION_USES, GameRuleError
from app.engine.level_engine import DEEP_Y
from app.main import app
from app.services import game_service
from app.services.content import load_enhancements
from tests.test_game_engine import content, fx, item, make_run
from tests.test_new_items import start, trinket_run, value

ACTIVES = [u.id for u in content.upgrades if u.kind == "active"]


def offered(run, *upgrade_ids):
    """The cards after a level, chosen by hand."""
    run.status = "choosing_upgrade"
    run.upgrade_choices = [content.upgrades_by_id[uid] for uid in upgrade_ids]
    return run


# --- One active at a time ------------------------------------------------------------------------


def test_another_active_takes_the_place_of_the_one_you_have():
    run = offered(make_run([], {"dynamite": 2, "quick_reel": 1}), "time_freeze")
    game_engine.choose_upgrade(run, "time_freeze", content)
    assert run.upgrades == {"quick_reel": 1, "time_freeze": 1} and run.active_charges == {"time_freeze": 1}


def test_more_of_the_same_active_is_kept():
    run = offered(make_run([], {"dynamite": 1}), "dynamite")
    game_engine.choose_upgrade(run, "dynamite", content)
    assert run.upgrades == {"dynamite": 2} and run.active_charges == {"dynamite": 2}


def test_an_active_from_the_market_replaces_it_too():
    run = offered(make_run([], {"dynamite": 1}), "quick_reel")
    run.market = game_engine.market.Market(offers=[{"upgrade": content.upgrades_by_id["turbo_reel"], "price": 50}], purse=100, quota=600)
    run.money = 1000
    game_engine.buy(run, "turbo_reel", content)
    assert run.upgrades == {"turbo_reel": 1}


def test_a_transformation_goes_with_the_active_that_made_it():
    run = offered(make_run([], {"dynamite": 1, "blasting_cap": 1, "demolition_expert": 1}), "turbo_reel")
    assert run.transformations == ["demolitionist"]
    game_engine.choose_upgrade(run, "turbo_reel", content)
    assert run.transformations == []


def test_a_saved_run_with_several_actives_keeps_the_last_one_picked():
    run = make_run([], {"dynamite": 1, "quick_reel": 1, "turbo_reel": 1})
    game_engine.resume(run, content)
    assert run.upgrades == {"quick_reel": 1, "turbo_reel": 1} and run.active_charges == {"turbo_reel": 2}


def test_every_transformation_can_still_be_reached_with_one_active():
    live = {u.id for u in content.upgrades} | {t.id for t in content.trinkets}
    for t in content.transformations:
        members = live & set(t.members)
        assert len(members - set(ACTIVES)) + bool(members & set(ACTIVES)) > t.needs, t.id


# --- After a miss --------------------------------------------------------------------------------


def test_safety_net_is_about_the_hook():
    assert make_run([], {"safety_net": 1}).hook.empty_reel == fx("safety_net").empty_reel == 2
    assert make_run([]).hook.empty_reel == 0


def test_momentum_counts_throws_on_the_frontend():
    e = make_run([], {"momentum": 1}).effects
    assert (e.momentum, e.momentum_max) == (0.1, 1)
    assert make_run([]).effects.momentum == 0


def test_the_magpie_fetches_small_nuggets_and_nothing_else():
    run = make_run([item(0, "gold_small", 500, 400), item(1, "gold_medium", 600, 400), item(2, "gold_small", 700, 400)], {"magpie": 1, "midas_touch": 1})
    result = game_engine.companion(run, "magpie", 0, content)
    assert result.paid == run.money == round(value("gold_small") * (1 + run.value_mult))
    assert run.hauls == 0  # not a haul
    with pytest.raises(GameRuleError, match="small nuggets"):
        game_engine.companion(run, "magpie", 1, content)
    with pytest.raises(GameRuleError):
        game_engine.companion(run, "mole", 2, content)  # there's no mole here
    run.companion_uses["magpie"] = COMPANION_USES
    with pytest.raises(GameRuleError, match="done for this level"):
        game_engine.companion(run, "magpie", 2, content)


# --- The ground ----------------------------------------------------------------------------------


def test_sandstone_softens_every_rock_of_the_level_and_nothing_else():
    items = [item(0, "rock_large", 400, 500), item(1, "boulder", 700, 500), item(2, "gold_large", 1000, 500)]
    run = make_run([i.model_copy() for i in items], {"sandstone": 1})
    size, weight = 1 - fx("sandstone").rock_shrink, 1 - fx("sandstone").rock_lighten
    for before, now in zip(items[:2], run.items):
        assert (now.radius, now.weight) == pytest.approx((before.radius * size, before.weight * weight))
    assert run.items[2] == items[2]
    assert game_engine.collect_item(run, 0, content).value == value("rock_large")  # worth as much as ever


@pytest.mark.parametrize("upgrades", [{"midas_claw": 1}, {"smelter": 1}])
def test_lighter_rocks_make_as_much_gold(upgrades):
    def pay(more):
        run = make_run([item(0, "rock_large", 400, 500)], upgrades | more)
        if "smelter" in upgrades:
            game_engine.grab(run, 0, content)
            game_engine.use_active(run, "smelter", content, [0])
        return game_engine.collect_item(run, 0, content).value

    assert pay({}) == pay({"sandstone": 1}) > value("rock_large")


def test_sandstone_leaves_bosses_alone():
    for level in (5, 10, 20):
        soft, hard = (game_engine.new_practice_run("p", 3, content, level, build="none") for _ in range(2))
        soft.upgrades = {"sandstone": 1}
        game_engine._recompute(soft, content)
        start(soft)
        assert [(i.radius, i.weight) for i in soft.items] == [(i.radius, i.weight) for i in hard.items]


def test_finds_from_the_deep_are_worth_more():
    items = [item(0, "gold_medium", 500, DEEP_Y - 1), item(1, "gold_medium", 700, DEEP_Y), item(2, "gold_medium", 900, 1000)]
    run = make_run(items, {"deep_diver": 1})
    top, edge, bottom = (game_engine.collect_item(run, i, content).value for i in range(3))
    assert top == value("gold_medium") and edge == bottom == round(top * (1 + fx("deep_diver").deep_value))


def test_a_boss_level_has_no_deep():
    run = game_engine.new_practice_run("p", 3, content, 5, build="none")
    run.upgrades = {"deep_diver": 1}
    game_engine._recompute(run, content)
    stone = next(i for i in run.items if i.mineral_id == "golem_plate")
    stone.y = 1000
    assert game_engine.collect_item(run, stone.id, content).value == value("golem_plate")


# --- Money ---------------------------------------------------------------------------------------


def kinds_paid(*mineral_ids, pay=True):
    run = make_run([item(i, m, 300 + 60 * i, 400) for i, m in enumerate(mineral_ids)], {"mixed_bag": 1} if pay else {})
    return [game_engine.collect_item(run, i, content).bonus for i in range(len(mineral_ids))], run.kinds


def test_three_different_kinds_in_a_row_pay():
    pay = int(fx("mixed_bag").mixed_bag)
    assert kinds_paid("gold_small", "rock_small", "ruby") == ([0, 0, pay], [])
    assert kinds_paid("gold_small", "rock_small", "ruby", pay=False) == ([0, 0, 0], [])
    # The same kind again: the bag starts over from the first thing after it
    assert kinds_paid("gold_small", "gold_large", "rock_small") == ([0, 0, 0], ["gold", "rock"])
    assert kinds_paid("gold_small", "rock_small", "gold_small", "clay_pot") == ([0, 0, 0, pay], [])
    assert kinds_paid("gold_small", "rock_small", "rock_small", "ruby") == ([0, 0, 0, 0], ["rock", "gem"])


def test_a_diamond_mole_is_a_creature_or_a_gem_whichever_the_bag_needs():
    pay = int(fx("mixed_bag").mixed_bag)
    assert kinds_paid("mole", "mole_diamond", "gold_small") == ([0, 0, pay], [])
    assert kinds_paid("ruby", "mole_diamond", "gold_small") == ([0, 0, pay], [])
    # Both are in there already: then the bag loses as little as possible
    assert kinds_paid("mole", "ruby", "mole_diamond") == ([0, 0, 0], ["gem", "creature"])
    assert kinds_paid("ruby", "mole", "mole_diamond") == ([0, 0, 0], ["creature", "gem"])
    assert kinds_paid("mole", "mole", "gold_small") == ([0, 0, 0], ["creature", "gold"])


def test_the_mixed_bag_goes_with_you_to_the_next_level():
    run = make_run([item(0, "gold_small", 300, 400), item(1, "rock_small", 500, 400)], {"mixed_bag": 1})
    for i in range(2):
        game_engine.collect_item(run, i, content)
    assert start(run).kinds == ["gold", "rock"]


def test_gamblers_coin_pays_one_of_two_ways_and_more_on_average():
    n = 400
    run = make_run([item(i, "gold_medium", 300 + i, 400) for i in range(n)], {"gamblers_coin": 1})
    results = [game_engine.collect_item(run, i, content) for i in range(n)]
    e, base = fx("gamblers_coin"), value("gold_medium")
    pay = {"heads": round(base * (1 + e.flip_win)), "tails": round(base * (1 - e.flip_loss))}
    assert all(r.value == pay[r.coin] for r in results)
    assert 0.4 < sum(r.coin == "heads" for r in results) / n < 0.6
    assert e.flip_win > e.flip_loss > 0
    assert game_engine.collect_item(make_run([item(0, "gold_medium", 300, 400)]), 0, content).coin == ""


def test_the_same_run_flips_the_same_coins():
    def flips():
        run = make_run([item(i, "gold_small", 300 + 9 * i, 400) for i in range(20)], {"gamblers_coin": 1})
        return [game_engine.collect_item(run, i, content).coin for i in range(20)]

    assert flips() == flips()


# --- Actives -------------------------------------------------------------------------------------


def test_handbrake_only_costs_a_use():
    run = make_run([item(0, "gold_small", 300, 400)], {"handbrake": 1})
    before = run.items[:]
    result = game_engine.use_active(run, "handbrake", content)
    assert result.enhancement.action == "slow_swing" and 0 < result.enhancement.params["mult"] < 1
    assert run.items == before and run.active_charges["handbrake"] == content.upgrades_by_id["handbrake"].charges - 1


# --- Trinkets ------------------------------------------------------------------------------------


def test_skeleton_key_finds_gold_under_the_trinket():
    def open_chests(*trinkets):
        run = trinket_run([item(i, "gold_chest", 40 + 30 * i, 300, value=300) for i in range(30)], *trinkets)
        return [game_engine.collect_item(run, i, content) for i in range(8)]

    assert next(r for r in open_chests() if r.trinket).value == 0  # one or the other, without the key
    keyed = open_chests("skeleton_key")
    assert any(r.trinket for r in keyed)
    assert all(r.value >= round(300 * (1 + content.trinkets_by_id["skeleton_key"].effects.chest_gold)) for r in keyed)


def short_by(share, *trinkets):
    run = trinket_run([], *trinkets)
    quota = content.levels.quota(run.level)
    run.money = run.target - round(quota * share)
    return run, run.target


def test_insurance_pays_what_was_missing_once():
    cover = content.trinkets_by_id["insurance_policy"].effects.insurance
    run, target = short_by(cover - 0.02, "copper_coin", "insurance_policy")
    missing = target - run.money
    end = game_engine.finish_level(run, content)
    assert end.passed and end.insured == missing and run.money == target
    assert run.trinkets == run.equipped == ["copper_coin"] and run.effects.insurance == 0
    assert run.target == target + content.levels.quota(2)  # the next level asks what it always does
    game_engine.choose_upgrade(run, run.upgrade_choices[0].id, content)
    run.money = run.target - 10
    end = game_engine.finish_level(run, content)
    assert not end.passed and end.insured == 0


def test_insurance_does_not_cover_a_disaster_or_a_level_you_won():
    cover = content.trinkets_by_id["insurance_policy"].effects.insurance
    run, _ = short_by(cover + 0.02, "insurance_policy")
    assert not game_engine.finish_level(run, content).passed
    run, _ = short_by(0, "insurance_policy")
    end = game_engine.finish_level(run, content)
    assert end.passed and end.insured == 0 and run.trinkets == ["insurance_policy"]
    run, _ = short_by(0.1, "insurance_policy")
    run.equipped = []  # in the bag
    game_engine._recompute(run, content)
    assert not game_engine.finish_level(run, content).passed


def test_a_boss_is_not_insured():
    run = game_engine.new_practice_run("p", 3, content, 5, build="none")
    run.practice = False
    run.trinkets = run.equipped = ["insurance_policy"]
    game_engine._recompute(run, content)
    run.money = run.target - 10
    end = game_engine.finish_level(run, content)
    assert not end.passed and end.insured == 0


# --- Over the wire -------------------------------------------------------------------------------


def test_the_frontend_hears_about_all_of_it():
    client = TestClient(app)
    run = client.post("/game/runs", json={"seed": 11}).json()
    state = game_service.store.get(run["run_id"])
    state.upgrades = {"gamblers_coin": 1, "mixed_bag": 1, "magpie": 1}
    state.trinkets = state.equipped = ["insurance_policy"]
    game_engine._recompute(state, content)
    game_service.store.save(state)
    url = f"/game/runs/{run['run_id']}"
    nuggets = [i for i in run["items"] if i["mineral_id"] == "gold_small"]
    paid = client.post(f"{url}/collect", json={"item_id": nuggets[0]["id"]}).json()
    assert paid["coin"] in ("heads", "tails") and paid["kinds"] == ["gold"]
    assert client.post(f"{url}/companion", json={"who": "magpie", "item_id": nuggets[1]["id"]}).json()["value"] == nuggets[1]["value"]
    state = game_service.store.get(run["run_id"])
    state.money = state.target - 5
    game_service.store.save(state)
    end = client.post(f"{url}/finish-level").json()
    assert end["passed"] and end["insured"] == 5 and end["money"] == end["target"] - 5 and end["run"]["money"] == end["target"]


def test_the_hints_about_bosses_give_nothing_away():
    """Something is up with that boss: what it is, is for the player to find out."""
    for thing in (*load_enhancements(), *content.trinkets):
        if thing.against:
            assert len(thing.against.effect) <= 60 and not any(c.isdigit() for c in thing.against.effect), thing.id
