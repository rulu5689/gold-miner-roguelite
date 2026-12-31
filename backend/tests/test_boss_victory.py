"""A boss is beaten the moment the hook has its heart (or head, goblin or skull); it still comes home to pay."""

import pytest

from app.engine import game_engine
from app.engine.boss_engine import BossRuleError
from app.engine.game_engine import GameRuleError
from app.services.content import game_content

content = game_content()
BOSSES = {boss.levels[0]: boss for boss in content.bosses}


def boss_run(level: int, exposed: bool = True):
    run = game_engine.new_practice_run("victory", 7, content, level)
    run.practice = False  # the level after it matters here
    if exposed:
        run.boss.expose_at = 99
        if run.boss.fossil:  # King Rex: only his legs are left, so he's a frog now
            run.items = [i for i in run.items if i.bone in (None, "skull", "belly", "leg1", "leg2")]
            game_engine.fossil_changes(run, content)
        if run.boss.burglar:
            run.boss.burglar.sack = []
    return run


def heart(run):
    return next(i for i in run.items if i.mineral_id == run.boss.heart)


@pytest.fixture(params=sorted(BOSSES))
def level(request):
    return request.param


def test_the_grab_beats_the_boss_and_the_way_home_pays(level):
    run = boss_run(level)
    money = run.money
    game_engine.grab(run, heart(run).id, content)
    assert run.boss.defeated and run.money == money and run.trinkets == []
    paid = game_engine.collect_item(run, heart(run).id, content)
    assert paid.boss_defeated and paid.trinket is not None
    assert run.money >= money + content.minerals_by_id[BOSSES[level].heart].value


def test_a_covered_heart_beats_nobody(level):
    run = boss_run(level, exposed=False)
    with pytest.raises(BossRuleError):
        game_engine.grab(run, heart(run).id, content)
    assert not run.boss.defeated


def test_time_running_out_on_the_way_up_no_longer_loses_the_fight(level):
    run = boss_run(level)
    game_engine.grab(run, heart(run).id, content)
    end = game_engine.finish_level(run, content)
    assert end.passed and end.boss_defeated and run.level == level + 1


def test_after_closing_the_page_in_between_it_still_comes_home_and_pays(level):
    run = boss_run(level)
    game_engine.grab(run, heart(run).id, content)
    game_engine.resume(run, content)
    assert run.boss.defeated and not heart(run).hooked
    run.boss.expose_at = -1  # whatever is left around it: the hook has had it
    paid = []
    game_engine.collect_haul(run, [heart(run).id], content, on_paid=lambda item_id, result: paid.append(result))
    assert paid[0].value > 0 and paid[0].trinket is not None
    assert game_engine.finish_level(run, content).passed


def test_a_beaten_boss_does_nothing_more(level):
    run = boss_run(level)
    game_engine.grab(run, heart(run).id, content)
    left = len(run.items)
    for _ in range(4):
        assert game_engine.boss_action(run, content, 100).action == "none"
    assert len(run.items) == left


def test_dynamite_still_cant_blow_up_the_heart(level):
    run = boss_run(level)
    dynamite = next(u.id for u in content.upgrades if u.action == "destroy_carried")
    run.upgrades, run.active_charges = {dynamite: 1}, {dynamite: 1}
    game_engine.grab(run, heart(run).id, content)
    with pytest.raises(GameRuleError, match="can't be blown up"):
        game_engine.use_active(run, dynamite, content, item_ids=[heart(run).id])
