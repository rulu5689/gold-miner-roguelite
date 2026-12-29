"""Lucky Dip: one random thing from the ground, once per run. And: one active at most among the cards."""

from collections import Counter

import pytest
from pydantic import ValidationError

from app.engine import boss_engine, game_engine
from app.engine.game_engine import GameRuleError
from app.engine.upgrade_engine import CHOICES_PER_LEVEL, offer_upgrades
from app.schemas.upgrade import Enhancement
from tests.test_field_items import boss_run
from tests.test_game_engine import content, item, make_run

DIP = "lucky_dip"
ODDS = content.grades.upgrades


def dip(run, *seen):
    """Use it with everything in sight (or just `seen`)."""
    return game_engine.use_active(run, DIP, content, list(seen) or [i.id for i in run.items])


def next_level(run, *upgrade_ids):
    """Pass this level, and take the first of these cards."""
    run.money = 10**7
    game_engine.finish_level(run, content)
    run.market = None
    run.upgrade_choices = [content.upgrades_by_id[uid] for uid in upgrade_ids]
    game_engine.choose_upgrade(run, upgrade_ids[0], content)


# --- The draw ------------------------------------------------------------------------------------


def test_everything_in_the_ground_is_equally_likely():
    kinds = ["rock_small", "boulder", "gold_small", "gold_giant", "diamond", "gold_chest", "clay_pot", "mole", "tnt_barrel", "crystal_cluster", "snake"]
    picks = Counter()
    for seed in range(2200):
        run = make_run([item(k, kind, 200 + 130 * k, 600) for k, kind in enumerate(kinds)], {DIP: 1})
        run.seed = seed
        picks[dip(run).picked] += 1
    assert set(picks) == set(range(len(kinds)))
    assert all(150 < n < 250 for n in picks.values())  # 200 each


def test_what_it_comes_up_with_is_a_haul_like_any_other():
    run = make_run([item(0, "diamond", 1500, 900)], {DIP: 1})
    result = dip(run)
    assert result.picked == 0 and result.destroyed_ids == [] and run.items[0].hooked
    paid = game_engine.collect_item(run, 0, content)
    assert paid.value == content.minerals_by_id["diamond"].value and run.items == [] and run.hauls == 1


@pytest.mark.parametrize("kind", ["boulder", "gold_giant"])
def test_it_lifts_what_no_hook_could(kind):
    run = make_run([item(0, kind, 900, 700)], {DIP: 1})
    assert run.items[0].weight > run.hook.max_lift_weight
    with pytest.raises(GameRuleError):
        game_engine.collect_item(run, 0, content)
    dip(run)
    assert game_engine.collect_item(run, 0, content).value == content.minerals_by_id[kind].value


def test_tnt_goes_off_where_it_lies():
    run = make_run([item(0, "tnt_barrel", 900, 700), item(1, "rock_small", 960, 700)], {DIP: 1})
    assert dip(run, 0).picked == 0 and len(run.items) == 2  # the frontend says when
    assert game_engine.explode(run, 0, content).destroyed == [1] and run.items == []


def test_a_crystal_shatters_where_it_lies():
    run = make_run([item(0, "crystal_cluster", 900, 700)], {DIP: 1})
    run.next_item_id = 1
    assert dip(run).picked == 0
    assert len(game_engine.shatter(run, 0, content)) == content.minerals_by_id["crystal_cluster"].shatter_count


def test_a_snake_is_thrown_away_and_a_charmer_sells_it():
    run = make_run([item(0, "snake", 900, 700)], {DIP: 1})
    result = dip(run)
    assert (result.picked, result.destroyed_ids, run.items) == (0, [0], [])

    run = make_run([item(0, "snake", 900, 700)], {DIP: 1, "snake_charmer": 1})
    assert dip(run).destroyed_ids == []
    assert game_engine.collect_item(run, 0, content).value == 80


def test_only_what_is_in_the_ground_is_in_the_draw():
    run = make_run([item(0, "diamond", 900, 700), item(1, "gold_small", 500, 700)], {DIP: 1})
    game_engine.grab(run, 0, content)
    assert dip(run).picked == 1  # the diamond hangs on the hook already
    game_engine.collect_item(run, 0, content)
    game_engine.collect_item(run, 1, content)
    run.active_charges[DIP] = 1
    with pytest.raises(GameRuleError):
        dip(run, 0)
    assert run.active_charges[DIP] == 1  # nothing there, nothing spent


@pytest.mark.parametrize("level", [5, 10, 15, 20])
def test_the_boss_itself_is_never_in_the_draw(level):
    run = boss_run(level, DIP)
    out = [i for i in run.items if not boss_engine.in_the_draw(run, i)]
    assert any(boss_engine.is_heart(run, i) for i in out)
    with pytest.raises(GameRuleError):
        dip(run, *(i.id for i in out))
    picks = set()
    for hauls in range(150):
        again = run.model_copy(deep=True)
        again.hauls = hauls
        picks.add(dip(again).picked)
    assert picks and not picks & {i.id for i in out}


@pytest.mark.parametrize("level", [5, 10, 20])
def test_a_bosss_stone_comes_off_and_is_paid(level):
    run = boss_run(level, DIP)
    stones = [i for i in run.items if content.minerals_by_id[i.mineral_id].category == "rock" and boss_engine.in_the_draw(run, i)]
    stone = max(stones, key=lambda i: i.weight)
    dip(run, stone.id)
    assert stone.hooked and stone.behind is None and stone.bone is None
    assert game_engine.collect_item(run, stone.id, content).value > 0
    assert stone.id not in {i.id for i in run.items}


# --- Once per run ---------------------------------------------------------------------------------


def test_once_used_it_stays_used():
    run = make_run([item(0, "gold_small", 500, 700)], {DIP: 1})
    dip(run)
    with pytest.raises(GameRuleError):
        dip(run)
    next_level(run, "quick_reel")
    assert run.active_charges == {DIP: 0}


def test_unused_it_waits_for_a_better_level():
    run = make_run([item(0, "gold_small", 500, 700)])
    next_level(run, DIP)
    assert run.active_charges == {DIP: 1}
    next_level(run, "quick_reel")
    assert run.active_charges == {DIP: 1}  # not two


def test_a_belt_gives_it_a_use_in_every_level_and_a_crit_another():
    run = make_run([item(0, "gold_small", 500, 700), item(1, "gold_small", 700, 700)], {DIP: 1, "crit_cascade": 1})
    run.crit_chance = 1
    dip(run, 0)
    assert game_engine.collect_item(run, 0, content).refilled == DIP and run.active_charges[DIP] == 1
    dip(run, 1)
    run.trinkets, run.equipped = ["dynamite_belt"], ["dynamite_belt"]
    game_engine._recompute(run, content)
    next_level(run, "quick_reel")
    assert run.active_charges == {DIP: 1}


def test_another_active_takes_its_place_and_the_next_one_is_a_fresh_one():
    run = make_run([item(0, "gold_small", 500, 700)], {DIP: 1})
    dip(run)
    next_level(run, "time_freeze")
    assert run.active_charges == {"time_freeze": 1}
    next_level(run, DIP)
    assert run.active_charges == {DIP: 1}


def test_other_actives_still_refill():
    run = make_run([], {"time_freeze": 1})
    game_engine.use_active(run, "time_freeze", content)
    next_level(run, "quick_reel")
    assert run.active_charges == {"time_freeze": 1}


def test_only_actives_have_uses_per_run():
    with pytest.raises(ValidationError):
        Enhancement(id="x", name="X", description="", kind="passive", status="planned", per_run=True)


# --- One active among the cards --------------------------------------------------------------------


@pytest.mark.parametrize("extra", [0, 1])
@pytest.mark.parametrize("owned", [{}, {"thunderbolt": 1}], ids=["none yet", "one already"])
def test_one_active_at_most_among_the_cards(extra, owned):
    counts = Counter()
    for seed in range(1500):
        cards = offer_upgrades(seed, 12, owned, content.upgrades, ODDS, extra=extra)
        assert len({u.id for u in cards}) == CHOICES_PER_LEVEL + extra
        counts[sum(u.kind == "active" for u in cards)] += 1
    assert set(counts) == {0, 1}
    assert counts[1] > 300  # they do turn up


def test_when_only_actives_are_left_there_is_one_card():
    actives = [u for u in content.upgrades if u.kind == "active"]
    assert len(offer_upgrades(1, 12, {}, actives, ODDS)) == 1
