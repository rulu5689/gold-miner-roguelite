"""Bounties, lucky sevens, idols, interest, companions, the Phoenix and the newer trinkets."""

import math

import pytest
from fastapi.testclient import TestClient

from app.engine import game_engine
from app.engine.game_engine import (
    COMPANION_USES,
    GOOSE_EGG,
    INTEREST_ON,
    LUCKY_EVERY,
    LUCKY_MULT,
    RUSH_SECONDS,
    GameRuleError,
)
from app.engine.level_engine import FIELD_AREA, reachable
from app.main import app
from app.services import game_service
from tests.test_game_engine import content, fx, item, make_run


def trinket_run(items, *trinkets, upgrades=None):
    run = make_run(items, upgrades)
    run.trinkets, run.equipped = list(trinkets), list(trinkets)
    game_engine._recompute(run, content)
    return run


def value(mineral):
    return content.minerals_by_id[mineral].value


def start(run):
    game_engine._start_level(run, content)
    return run


# --- Money ---------------------------------------------------------------------------------------


def test_bounty_marks_one_treasure_and_pays_extra_once():
    items = [item(0, "gold_small", 300, 400), item(1, "rock_large", 500, 400), item(2, "gold_medium", 700, 400)]
    run = start(make_run(items, {"bounty_board": 1}))
    assert run.bounty_id == 2  # not a rock, not a small nugget
    result = game_engine.collect_item(run, 2, content)
    bounty = int(fx("bounty_board").bounty)
    assert result.bounty and result.bonus == bounty and result.bonus_reason == "Bounty"
    assert run.money == value("gold_medium") + bounty and run.bounty_id is None
    assert not game_engine.collect_item(run, 0, content).bounty


def test_no_bounty_without_the_board_or_without_treasure():
    assert start(make_run([item(0, "gold_medium", 300, 400)])).bounty_id is None
    assert start(make_run([item(0, "rock_small", 300, 400)], {"bounty_board": 1})).bounty_id is None


def test_every_seventh_item_is_worth_triple():
    run = make_run([item(i, "gold_small", 300 + 40 * i, 400) for i in range(8)], {"lucky_seven": 1})
    results = [game_engine.collect_item(run, i, content) for i in range(8)]
    assert [r.lucky for r in results] == [i + 1 == LUCKY_EVERY for i in range(8)]
    assert results[LUCKY_EVERY - 1].value == value("gold_small") * LUCKY_MULT


@pytest.mark.parametrize(
    "mineral, upgrades, trinkets, before, reason, amount",
    [
        ("gold_medium", {"bounty_board": 2}, [], {"bounty_id": 0}, "Bounty", 600),
        ("gold_medium", {}, ["golden_goose"], {"hauls": 69}, "Golden egg", GOOSE_EGG),
        ("gold_medium", {"mixed_bag": 1}, [], {"kinds": ["rock", "gem"]}, "Mixed Bag", int(fx("mixed_bag").mixed_bag)),
        ("rock_small", {"scrap_baron": 1}, [], {"scrap": 4}, "Scrap Baron", 250),
        ("rock_small", {"mimic_pup": 1}, ["skeleton_key"], {"rocks_fed": 2}, "Mimic Pup", None),
    ],
)
def test_the_seventh_item_triples_its_bonuses_too(mineral, upgrades, trinkets, before, reason, amount):
    def paid(lucky):
        run = trinket_run([item(0, mineral, 500, 400)], *trinkets, upgrades=upgrades | ({"lucky_seven": 1} if lucky else {}))
        run.hauls = LUCKY_EVERY - 1
        for name, was in before.items():
            setattr(run, name, was)
        result = game_engine.collect_item(run, 0, content)
        assert result.lucky == lucky and result.bonus_reason == reason and run.money == result.value + result.bonus
        return result

    plain, lucky = paid(False), paid(True)
    assert lucky.bonus == LUCKY_MULT * plain.bonus
    assert lucky.value == pytest.approx(LUCKY_MULT * plain.value, abs=1)  # (rounded once, not three times)
    assert amount is None or plain.bonus == amount


@pytest.mark.parametrize("level", [2, 4, 9])
def test_treasure_map_hides_an_idol_that_fits_the_level(level):
    run = make_run([], {"treasure_map": 1})
    run.level = level
    run.items = game_engine.new_field(7, level, content)
    run.next_item_id = len(run.items)
    others = list(run.items)
    start(run)
    idol = next(i for i in run.items if i.mineral_id == "golden_idol")
    quota = content.levels.quota(level)
    assert abs(idol.value - quota * fx("treasure_map").idol) <= 5
    assert idol.weight <= run.hook.max_lift_weight
    assert reachable(idol.x, idol.y) and idol.y > FIELD_AREA.bottom - 270
    assert all(math.hypot(idol.x - o.x, idol.y - o.y) > idol.radius for o in others)


@pytest.mark.parametrize("seed", range(6))
def test_most_wanted_puts_the_bounty_on_the_idol(seed):
    bounties = []
    for upgrades in ({"bounty_board": 1}, {"bounty_board": 1, "treasure_map": 1}):
        run = make_run([], upgrades)
        run.seed = seed
        run.items = game_engine.new_field(seed, 4, content)
        run.next_item_id = len(run.items)
        start(run)
        bounties.append(next(i for i in run.items if i.id == run.bounty_id))
        assert game_engine.collect_item(run, run.bounty_id, content).bonus == fx("bounty_board").bounty
    assert [b.mineral_id == "golden_idol" for b in bounties] == [False, True]


def test_boss_levels_get_no_idol_and_no_bounty():
    run = game_engine.new_practice_run("r", 3, content, 5)
    run.upgrades |= {"treasure_map": 1, "bounty_board": 1}
    game_engine._recompute(run, content)
    start(run)
    assert run.boss and run.bounty_id is None
    assert not any(i.mineral_id == "golden_idol" for i in run.items)


def test_interest_is_paid_after_a_passed_level_up_to_a_cap():
    rate = fx("interest").interest
    for money, paid_on in ((2000, 2000), (INTEREST_ON * 5, INTEREST_ON)):
        run = make_run([], {"interest": 1})
        run.money = money
        run.target = 1000
        end = game_engine.finish_level(run, content)
        assert end.passed and end.interest == round(paid_on * rate)
        assert run.money == money + end.interest
    run = make_run([], {"interest": 1})
    run.money, run.target = 500, 1000
    assert game_engine.finish_level(run, content).interest == 0


def test_rush_hour_only_counts_at_the_end():
    pay = lambda left: game_engine.collect_item(make_run([item(0, "gold_large", 300, 400)], {"rush_hour": 1}), 0, content, time_left=left).value  # noqa: E731
    assert pay(None) == pay(RUSH_SECONDS + 1) == value("gold_large")
    assert pay(RUSH_SECONDS) == round(value("gold_large") * (1 + fx("rush_hour").rush_bonus))


def test_loose_change_pays_at_the_start_of_a_level():
    run = trinket_run([], "loose_change")
    start(run)
    assert run.money == content.trinkets_by_id["loose_change"].effects.level_money


def test_rock_hammer_triples_rocks_only():
    run = trinket_run([item(0, "rock_large", 300, 400), item(1, "gold_small", 500, 400)], "rock_hammer")
    assert game_engine.collect_item(run, 0, content).value == value("rock_large") * 3
    assert game_engine.collect_item(run, 1, content).value == value("gold_small")


def test_demolition_expert_pays_for_rubble():
    rocks = [item(1, "rock_small", 620, 600), item(2, "rock_large", 560, 600)]
    run = make_run([item(0, "tnt_barrel", 600, 600), *rocks], {"demolition_expert": 1})
    blast = game_engine.explode(run, 0, content)
    assert sorted(blast.destroyed) == [1, 2]
    assert blast.paid == run.money == value("rock_small") + value("rock_large")
    plain = make_run([item(0, "tnt_barrel", 600, 600), *[r.model_copy() for r in rocks]])
    assert game_engine.explode(plain, 0, content).paid == plain.money == 0


# --- Crits and time ------------------------------------------------------------------------------


def test_clover_makes_the_first_item_of_a_level_a_crit():
    run = trinket_run([item(i, "gold_small", 300 + 50 * i, 400) for i in range(3)], "four_leaf_clover")
    assert [game_engine.collect_item(run, i, content).critical for i in range(2)] == [True, False]
    run.first_haul_done = False
    run.crits_disabled = True  # Midas Claw
    assert not game_engine.collect_item(run, 2, content).critical


def test_hourglass_sand_adds_time_for_rocks():
    run = make_run([item(0, "rock_small", 300, 400), item(1, "gold_small", 500, 400)], {"hourglass_sand": 2})
    assert game_engine.collect_item(run, 0, content).time_bonus == pytest.approx(2 * fx("hourglass_sand").time_per_rock)
    assert game_engine.collect_item(run, 1, content).time_bonus == 0


# --- Actives -------------------------------------------------------------------------------------


def test_smelter_turns_rocks_on_the_hook_into_gold():
    run = make_run([item(0, "rock_large", 300, 400), item(1, "gold_small", 340, 400)], {"smelter": 1, "scrap_baron": 1})
    start(run)
    with pytest.raises(GameRuleError):
        game_engine.use_active(run, "smelter", content, [0, 1])  # not on the hook yet
    game_engine.grab(run, 0, content)
    game_engine.grab(run, 1, content)
    result = game_engine.use_active(run, "smelter", content, [0, 1])
    worth = round(content.minerals_by_id["rock_large"].weight * content.upgrades_by_id["smelter"].params["per_weight"])
    assert result.revalued == {0: worth}
    assert run.active_charges["smelter"] == content.upgrades_by_id["smelter"].charges - 1
    with pytest.raises(GameRuleError):
        game_engine.use_active(run, "smelter", content, [0])  # it's gold already
    assert game_engine.collect_item(run, 0, content).value == worth
    assert run.streak == 1 and run.scrap == 0  # counts as treasure, not as a rock


def test_pickaxe_smashes_a_rock_and_leaves_a_nugget():
    run = make_run([item(0, "boulder", 500, 400), item(1, "gold_small", 700, 400)], {"pickaxe_throw": 1})
    start(run)
    for wrong in ([], [1]):
        with pytest.raises(GameRuleError):
            game_engine.use_active(run, "pickaxe_throw", content, wrong)
    result = game_engine.use_active(run, "pickaxe_throw", content, [0])
    assert result.destroyed_ids == [0] and [s.mineral_id for s in result.spawned] == ["gold_small"]
    assert (result.spawned[0].x, result.spawned[0].y) == (500, 400)


# --- Creatures and companions --------------------------------------------------------------------


def test_charmed_snakes_can_be_caught_and_sold():
    run = make_run([item(0, "snake", 500, 400)], {"snake_charmer": 1})
    assert game_engine.grab(run, 0, content).value == fx("snake_charmer").charm_snakes
    result = game_engine.collect_item(run, 0, content)
    assert result.value == run.money == fx("snake_charmer").charm_snakes
    assert run.streak == 1


def test_charmed_snakes_sell_for_twice_as_much_with_snake_boots():
    run = trinket_run([item(0, "snake", 500, 400)], "snake_boots", upgrades={"snake_charmer": 1})
    assert game_engine.grab(run, 0, content).value == 2 * fx("snake_charmer").charm_snakes
    assert game_engine.collect_item(run, 0, content).value == 160


def test_beast_whistle_makes_creatures_worth_more():
    run = trinket_run([item(0, "mole", 500, 400), item(1, "gold_small", 600, 400)], "beast_whistle")
    bonus = content.trinkets_by_id["beast_whistle"].effects.creature_value
    assert game_engine.collect_item(run, 0, content).value == round(value("mole") * (1 + bonus))
    assert game_engine.collect_item(run, 1, content).value == value("gold_small")


def test_the_mole_fetches_small_nuggets_only():
    run = make_run([item(0, "gold_small", 500, 400), item(1, "gold_large", 600, 400), item(2, "gold_small", 700, 400)], {"mole_companion": 1, "midas_touch": 1})
    result = game_engine.companion(run, "mole", 0, content)
    assert result.paid == run.money == round(value("gold_small") * (1 + run.value_mult)) > value("gold_small")
    assert run.hauls == 0  # not a haul
    with pytest.raises(GameRuleError):
        game_engine.companion(run, "mole", 1, content)
    game_engine.grab(run, 2, content)
    with pytest.raises(GameRuleError, match="hook"):
        game_engine.companion(run, "mole", 2, content)
    with pytest.raises(GameRuleError):
        game_engine.companion(run, "golem", 1, content)  # no golem on this run


def test_the_golem_stomps_loose_rocks_and_leaves_a_nugget():
    run = make_run([item(0, "rock_large", 500, 400), item(1, "golem_plate", 600, 400)], {"rock_golem": 1})
    result = game_engine.companion(run, "golem", 0, content)
    assert result.destroyed == [0] and [s.mineral_id for s in result.spawned] == ["gold_small"] and run.money == 0
    with pytest.raises(GameRuleError):
        game_engine.companion(run, "golem", 1, content)  # a boss's plate


def test_companions_have_a_limit_per_level():
    run = make_run([item(i, "gold_small", 300, 400) for i in range(COMPANION_USES + 1)], {"mole_companion": 1})
    for i in range(COMPANION_USES):
        game_engine.companion(run, "mole", i, content)
    with pytest.raises(GameRuleError, match="done"):
        game_engine.companion(run, "mole", COMPANION_USES, content)
    start(run)
    game_engine.companion(run, "mole", COMPANION_USES, content)  # rested


def test_the_goose_lays_an_egg_every_so_many_items():
    every = int(content.trinkets_by_id["golden_goose"].effects.goose_every)
    run = trinket_run([item(i, "gold_small", 300, 400) for i in range(every)], "golden_goose")
    bonuses = [game_engine.collect_item(run, i, content).bonus for i in range(every)]
    assert bonuses == [0] * (every - 1) + [GOOSE_EGG]


def test_beastmaster_doubles_creatures_and_hurries_companions():
    run = trinket_run(
        [item(0, "mole", 500, 400)] + [item(i, "rock_small", 300, 400) for i in range(1, 4)],
        "golden_goose",
        upgrades={"mimic_pup": 1, "mole_companion": 1},
    )
    assert run.transformations == ["beastmaster"]
    assert game_engine.collect_item(run, 0, content).value == value("mole") * 2
    game_engine.collect_item(run, 1, content)
    assert run.rocks_fed == 1
    game_engine.collect_item(run, 2, content)
    assert run.rocks_fed == 0  # 2 rocks instead of 3
    assert game_engine._sooner(run, 10) == 5


# --- Phoenix -------------------------------------------------------------------------------------


@pytest.mark.parametrize(("rock", "gold"), [("rock_small", "gold_small"), ("rock_large", "gold_medium"), ("boulder", "gold_large")])
def test_phoenix_melts_rocks_into_gold_of_their_size(rock: str, gold: str):
    run = make_run([item(0, rock, 500, 400)], {"phoenix": 1})
    assert run.hook_form == "phoenix" and run.hook.drill > 0
    melted = game_engine.drill_item(run, 0, content)
    assert melted.destroyed == [0] and [(s.mineral_id, s.x, s.y) for s in melted.spawned] == [(gold, 500, 400)]


def test_phoenix_gets_no_gold_out_of_a_boss_and_bore_drill_out_of_no_rock():
    burnt = make_run([item(0, "golem_plate", 700, 400)], {"phoenix": 1})
    assert game_engine.drill_item(burnt, 0, content).spawned == []
    drilled = make_run([item(0, "boulder", 500, 400)], {"bore_drill": 1})
    assert game_engine.drill_item(drilled, 0, content).spawned == []


def test_every_loose_rock_melts_into_gold_that_fits_in_its_place():
    for rock in (m for m in content.minerals if m.category == "rock"):
        assert (rock.melts_into is not None) == rock.spawns, rock.id
        if rock.melts_into:
            gold = content.minerals_by_id[rock.melts_into]
            assert gold.category == "gold" and gold.radius < rock.radius and gold.value > rock.value


# --- API -----------------------------------------------------------------------------------------

client = TestClient(app)


def with_upgrades(**upgrades):
    run = client.post("/game/runs", json={"seed": 11}).json()
    state = game_service.store.get(run["run_id"])
    state.upgrades |= upgrades
    game_engine._recompute(state, content)
    return run


def test_companion_endpoint():
    run = with_upgrades(mole_companion=1)
    url = f"/game/runs/{run['run_id']}/companion"
    nugget = next(i for i in run["items"] if i["mineral_id"] == "gold_small")
    res = client.post(url, json={"who": "mole", "item_id": nugget["id"]})
    assert res.status_code == 200
    assert res.json()["value"] == res.json()["money"] == nugget["value"]
    assert client.post(url, json={"who": "mole", "item_id": nugget["id"]}).status_code == 400
    assert client.post(url, json={"who": "cat", "item_id": 0}).status_code == 422


def test_haul_reports_time_left_and_the_haul_count():
    run = with_upgrades(rush_hour=1, hourglass_sand=1)
    url = f"/game/runs/{run['run_id']}/haul"
    gold = next(i for i in run["items"] if i["mineral_id"] == "gold_small")
    rock = next(i for i in run["items"] if i["mineral_id"] == "rock_small")
    paid = client.post(url, json={"item_ids": [gold["id"], rock["id"]], "time_left": 4.2}).json()["items"]
    assert paid[0]["value"] == round(gold["value"] * 1.5) and [p["hauls"] for p in paid] == [1, 2]
    assert paid[1]["time_bonus"] == fx("hourglass_sand").time_per_rock
    assert client.post(url, json={"item_ids": [0], "time_left": -1}).status_code == 422
