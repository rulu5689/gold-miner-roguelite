"""Every gem you bring home helps for the rest of the run, up to a cap (app/data/gems.json)."""

import pytest

from app.engine import game_engine
from app.schemas.run import RunState
from app.services import game_service
from tests.test_game_engine import content, item, make_run


def bring_home(gem: str, count: int, upgrades=None):
    run = make_run([item(i, gem, 100 + 10 * i, 300) for i in range(count)], upgrades)
    for i in range(count):
        game_engine.collect_item(run, i, content)
    return run


def bonus(run, stat):
    return next(b for b in run.gem_bonuses if b.stat == stat)


@pytest.mark.parametrize(
    "gem, stat, count, now",
    [
        ("ruby", "crit_chance", 1, 0.03),
        ("ruby", "crit_chance", 9, 0.27),
        ("ruby", "crit_chance", 11, 0.3),
        ("diamond", "reel_speed_mult", 1, 0.02),
        ("mole_diamond", "reel_speed_mult", 3, 0.06),
        ("diamond", "reel_speed_mult", 12, 0.2),
        ("crystal_shard", "grab_radius", 2, 0),
        ("crystal_shard", "grab_radius", 3, 1),
        ("crystal_shard", "grab_radius", 8, 2),
        ("crystal_shard", "grab_radius", 40, 5),
        ("rex_amber", "value_mult", 2, 0.05),
    ],
)
def test_gems_add_up_to_a_cap(gem, stat, count, now):
    run, plain = bring_home(gem, count), make_run([])
    assert (bonus(run, stat).count, bonus(run, stat).now) == (count, pytest.approx(now))
    assert getattr(run.effects, stat) - getattr(plain.effects, stat) == pytest.approx(now)
    others = [b for b in run.gem_bonuses if b.stat != stat]
    assert len(others) == 3 and all(b.now == b.count == 0 for b in others)


def test_what_they_do_to_the_hook_and_the_money():
    plain = make_run([])
    assert bring_home("diamond", 5).hook.reel_speed_mult == pytest.approx(plain.hook.reel_speed_mult + 0.1)
    assert bring_home("crystal_shard", 15).hook.grab_radius == plain.hook.grab_radius + 5
    assert bring_home("rex_amber", 1).value_mult == pytest.approx(0.05)
    assert bring_home("ruby", 4).crit_chance == pytest.approx(0.12)


def test_diamonds_and_diamond_moles_share_a_cap():
    run = make_run([item(i, "diamond" if i % 2 else "mole_diamond", 100 + 10 * i, 300) for i in range(14)])
    for i in range(14):
        game_engine.collect_item(run, i, content)
    assert (bonus(run, "reel_speed_mult").count, bonus(run, "reel_speed_mult").now) == (14, pytest.approx(0.2))


def test_they_come_on_top_of_enhancements():
    run = bring_home("ruby", 20, {"lucky_strike": 2})
    assert run.crit_chance == pytest.approx(0.5)
    assert bring_home("ruby", 20, {"midas_claw": 1}).crit_chance == 0  # no crits at all


def test_a_nugget_that_turned_into_a_gem_is_still_gold():
    run = make_run([item(0, "gold_large", 400, 400)])
    run.items[0].transmuted = True
    game_engine.collect_item(run, 0, content)
    assert run.gems == {}


def test_the_answer_to_a_haul_says_what_the_gems_add_up_to():
    run = make_run([item(0, "ruby", 400, 400)])
    paid = game_service._paid(run, game_engine.collect_item(run, 0, content))
    assert [(b.gems, b.count) for b in paid["gem_bonuses"] if b.count] == [(["ruby"], 1)]


def test_gems_last_through_levels_and_saving():
    run = bring_home("diamond", 3)
    run.money = run.target
    game_engine.finish_level(run, content)
    saved = RunState.model_validate_json(run.model_dump_json())
    game_engine.resume(saved, content)
    assert saved.gems == {"diamond": 3} and bonus(saved, "reel_speed_mult").now == pytest.approx(0.06)


def test_a_run_from_before_keeps_its_rubies():
    run = make_run([])
    run.crit_from_items = 0.12
    game_engine.resume(run, content)
    assert run.gems == {"ruby": 4} and run.crit_chance == pytest.approx(0.12)
    game_engine.resume(run, content)
    assert run.gems == {"ruby": 4}
