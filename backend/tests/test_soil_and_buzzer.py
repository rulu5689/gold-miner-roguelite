"""Buzzer Beater, Golden Soil, S and SS cards that come only once, and trinkets that get rarer the more you hold."""

import pytest
from fastapi.testclient import TestClient

from app.engine import game_engine
from app.engine.game_engine import BUZZER_SECONDS, GROWTHS_PER_LEVEL, RUSH_SECONDS, GameRuleError
from app.main import app
from app.services import game_service
from tests.test_game_engine import by_id, content, fx, item, make_run
from tests.test_new_items import trinket_run, value
from tests.test_ten_items import offered

# --- Buzzer Beater -------------------------------------------------------------------------------


def paid(left, upgrades, mineral="gold_large", **run_fields):
    run = make_run([item(0, mineral, 300, 400)], upgrades)
    for name, v in run_fields.items():
        setattr(run, name, v)
    return game_engine.collect_item(run, 0, content, time_left=left)


def test_the_last_ten_seconds_pay_double():
    assert BUZZER_SECONDS == 10
    for left in (None, 10.1, 45):
        result = paid(left, {"buzzer_beater": 1})
        assert result.value == value("gold_large") and not result.buzzer
    for left in (10, 3.2, 0):  # 0: time is up, and an Old Camera still brings it home
        result = paid(left, {"buzzer_beater": 1})
        assert result.value == 2 * value("gold_large") and result.buzzer
    assert not paid(3, {}).buzzer


def test_it_doubles_whatever_the_item_would_have_paid():
    both = {"buzzer_beater": 1, "rush_hour": 1}
    assert paid(RUSH_SECONDS, both).value == 2 * round(value("gold_large") * (1 + fx("rush_hour").rush_bonus))
    assert paid(5, {"buzzer_beater": 1}, crit_chance=1.0).value == 4 * value("gold_large")
    assert paid(5, {"buzzer_beater": 1, "lucky_seven": 1}, hauls=6).value == 6 * value("gold_large")


def test_a_bounty_stays_what_it_is():
    assert paid(5, {"buzzer_beater": 1, "bounty_board": 1}, bounty_id=0).bonus == fx("bounty_board").bounty


# --- Golden Soil ---------------------------------------------------------------------------------


def soil(*items, **upgrades):
    return make_run(list(items), {"golden_soil": 1, **upgrades})


def test_a_nugget_grows_from_size_to_size():
    run = soil(item(0, "gold_small", 500, 400))
    for size in ("gold_medium", "gold_large"):
        grown = game_engine.grow(run, 0, content)
        m = by_id[size]
        assert (grown.mineral_id, grown.radius, grown.weight, grown.value, grown.grown) == (size, m.radius, m.weight, m.value, True)
        assert (grown.x, grown.y) == (500, 400)
    with pytest.raises(GameRuleError):
        game_engine.grow(run, 0, content)  # that's as large as it gets
    assert game_engine.collect_item(run, 0, content).value == value("gold_large")


def test_only_small_nuggets_start_to_grow():
    for mineral in ("gold_medium", "gold_large", "diamond", "rock_small"):
        with pytest.raises(GameRuleError):
            game_engine.grow(soil(item(0, mineral, 500, 400)), 0, content)


@pytest.mark.parametrize("state", ["hooked", "petrified", "transmuted"])
def test_nothing_grows_that_is_on_the_hook_or_not_gold_any_more(state):
    run = soil(item(0, "gold_small", 500, 400))
    setattr(run.items[0], state, True)
    with pytest.raises(GameRuleError):
        game_engine.grow(run, 0, content)


def test_it_never_grows_into_its_neighbours():
    gap = by_id["gold_medium"].radius + by_id["rock_large"].radius
    crowded = soil(item(0, "gold_small", 500, 400), item(1, "rock_large", 500 + gap, 400))
    assert game_engine.grow(crowded, 0, content) is None
    assert crowded.items[0].mineral_id == "gold_small" and crowded.growths == 0
    roomy = soil(item(0, "gold_small", 500, 400), item(1, "rock_large", 502.1 + gap, 400))
    assert game_engine.grow(roomy, 0, content).mineral_id == "gold_medium"


def test_what_is_on_the_hook_is_not_in_the_way():
    run = soil(item(0, "gold_small", 500, 400), item(1, "rock_large", 520, 400))
    run.items[1].hooked = True
    assert game_engine.grow(run, 0, content)


def test_a_shimmering_nugget_keeps_its_shimmer():
    run = soil(item(0, "gold_small", 500, 400, value=75))  # Prism Claw: +50%
    assert game_engine.grow(run, 0, content).value == 1.5 * value("gold_medium")


def test_growing_has_a_limit_a_level_and_needs_the_soil():
    run = soil(item(0, "gold_small", 500, 400))
    run.growths = GROWTHS_PER_LEVEL
    with pytest.raises(GameRuleError):
        game_engine.grow(run, 0, content)
    game_engine._start_level(run, content)
    assert run.growths == 0 and game_engine.grow(run, 0, content)
    with pytest.raises(GameRuleError):
        game_engine.grow(make_run([item(0, "gold_small", 500, 400)]), 0, content)


def test_the_soil_rests_in_a_boss_fight():
    run = game_engine.new_practice_run("r", 3, content, 15)
    run.upgrades["golden_soil"] = 1
    game_engine._recompute(run, content)
    run.items.append(item(9999, "gold_small", 500, 400))
    with pytest.raises(GameRuleError):
        game_engine.grow(run, 9999, content)


@pytest.mark.parametrize("seed", range(6))
def test_on_real_maps_nothing_ends_up_on_top_of_anything_else(seed):
    def overlaps(items):
        still = [i for i in items if i.motion is None]
        return {(a.id, b.id) for a in still for b in still if a.id < b.id and (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < (a.radius + b.radius) ** 2}

    run = soil(*game_engine.new_field(seed, 7, content))
    before = overlaps(run.items)
    grew = 0
    for nugget in [i for i in run.items if i.mineral_id == "gold_small"]:
        run.growths = 0
        while nugget.mineral_id != "gold_large" and game_engine.grow(run, nugget.id, content):
            grew += 1
    assert grew >= 4 and overlaps(run.items) <= before


def test_growing_over_the_api():
    client = TestClient(app)
    run_id = client.post("/game/runs", json={"seed": 5}).json()["run_id"]
    run = game_service.store.get(run_id)
    run.upgrades = {"golden_soil": 1, "buzzer_beater": 1}
    game_engine._recompute(run, content)
    run.items = [item(0, "gold_small", 500, 400), item(1, "gold_small", 700, 400), item(2, "rock_large", 700 + 48, 400)]
    game_service.store.save(run)
    assert client.post(f"/game/runs/{run_id}/grow", json={"item_id": 0}).json()["grown"]["mineral_id"] == "gold_medium"
    assert client.post(f"/game/runs/{run_id}/grow", json={"item_id": 1}).json() == {"grown": None}
    [home] = client.post(f"/game/runs/{run_id}/haul", json={"item_ids": [0], "time_left": 4}).json()["items"]
    assert home["buzzer"] and home["value"] == 2 * value("gold_medium")
    assert client.post(f"/game/runs/{run_id}/grow", json={"item_id": 0}).status_code == 400


# --- Offered only once ---------------------------------------------------------------------------


def test_a_strong_card_you_pass_on_never_comes_back():
    run = offered(make_run([]), "phase_hook", "orbiting_pebbles", "quick_reel")
    game_engine.choose_upgrade(run, "quick_reel", content)
    assert run.passed_on == ["phase_hook", "orbiting_pebbles"]
    pool = {u.id for u in game_engine._available(run.model_copy(update={"level": 12}), content)}
    assert not pool & {"phase_hook", "orbiting_pebbles"} and {"quick_reel", "bore_drill"} <= pool


def test_weaker_cards_and_the_one_you_take_do_come_back():
    run = offered(make_run([]), "midas_touch", "coin_fountain", "orbiting_pebbles")
    game_engine.choose_upgrade(run, "orbiting_pebbles", content)
    assert run.passed_on == []


def test_the_next_level_of_a_strong_one_you_have_is_not_gone():
    stacks = next(u.id for u in content.upgrades if u.grade == "S" and u.max_stacks > 1 and u.kind == "passive")
    run = offered(make_run([], {stacks: 1}), stacks, "quick_reel", "midas_touch")
    game_engine.choose_upgrade(run, "quick_reel", content)
    assert run.passed_on == []


def test_in_whole_runs_no_strong_card_is_offered_twice():
    for seed in range(12):
        run = game_engine.new_run("r", seed, content)
        seen = []
        for _ in range(19):
            run.items, run.money = [], run.target
            if run.boss:
                run.boss.defeated = True
            game_engine.finish_level(run, content)
            if run.market:
                assert not {o.upgrade.id for o in run.market.offers} & set(run.passed_on)
                game_engine.leave_market(run, content)
                continue
            seen += [u.id for u in run.upgrade_choices if u.grade in ("S", "SS")]
            weakest = max(run.upgrade_choices, key=lambda u: ["SS", "S", "A", "B"].index(u.grade))
            game_engine.choose_upgrade(run, weakest.id, content)
        assert len(seen) == len(set(seen)) or set(x for x in seen if seen.count(x) > 1) <= set(run.upgrades)


# --- Trinkets ------------------------------------------------------------------------------------


def test_every_trinket_you_hold_halves_the_chance_for_another():
    run = make_run([])
    for held, chance in enumerate((0.25, 0.125, 0.0625, 0.03125)):
        run.trinkets = [t.id for t in content.trinkets[:held]]
        for equipped in ([], run.trinkets):  # in the bag or in use: it's all the same
            run.equipped = list(equipped)
            assert game_engine.chest_trinket_chance(run) == chance


def test_the_mimic_pup_follows_the_same_rule():
    def found(held):
        n = 0
        for seed in range(400):
            run = trinket_run([item(k, "rock_small", 300 + 60 * k, 400) for k in range(3)], *[t.id for t in content.trinkets[:held]], upgrades={"mimic_pup": 1})
            run.seed = seed
            n += any(game_engine.collect_item(run, k, content).trinket for k in range(3))
        return n / 400

    assert found(0) == pytest.approx(0.25, abs=0.07)
    assert found(3) < 0.08
