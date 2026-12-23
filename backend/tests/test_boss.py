"""Boss levels: the Rock Golem (app/data/bosses.json)."""

import math

import pytest

from app.engine import boss_engine, game_engine
from app.engine.boss_engine import BossRuleError
from app.engine.level_engine import item_reachable
from app.services.content import game_content

content = game_content()
GOLEM = next(b for b in content.bosses if b.id == "rock_golem")


def golem_run(seed: int = 7, build: str = "none"):
    return game_engine.new_practice_run("boss", seed, content, GOLEM.levels[0], build=build)


def plates(run):
    return [i for i in run.items if i.mineral_id == GOLEM.plate]


def heart(run):
    return next(i for i in run.items if i.mineral_id == GOLEM.heart)


def test_golem_level_has_plates_around_a_heart():
    run = golem_run()
    assert run.boss is not None and run.boss.id == "rock_golem"
    assert run.archetype_name == "Rock Golem"
    h = heart(run)
    assert len(plates(run)) == GOLEM.plates
    for p in plates(run):
        assert math.hypot(p.x - h.x, p.y - h.y) == pytest.approx(GOLEM.ring_radius)
    # Everything is in reach, and normal items keep their distance
    assert all(item_reachable(i) for i in run.items)
    others = [i for i in run.items if i.mineral_id not in (GOLEM.plate, GOLEM.heart, "tnt_barrel")]
    assert all(math.hypot(i.x - h.x, i.y - h.y) > GOLEM.keep_clear for i in others)
    assert sum(1 for i in run.items if i.mineral_id == "tnt_barrel" and math.hypot(i.x - h.x, i.y - h.y) < 250) >= GOLEM.tnt_nearby


def test_boss_level_has_no_random_loot():
    # The field serves the boss alone: plates, heart and its TNT (attacks add more later).
    for seed in range(5):
        run = golem_run(seed=seed)
        ids = sorted(i.mineral_id for i in run.items)
        assert ids == sorted([GOLEM.plate] * GOLEM.plates + [GOLEM.heart] + ["tnt_barrel"] * GOLEM.tnt_nearby)


def test_only_boss_levels_have_a_boss():
    run = game_engine.new_run("r", 3, content)
    for _ in range(9):
        assert (run.boss is not None) == (run.level in GOLEM.levels)
        run.money = 10**9
        if run.boss:
            run.boss.defeated = True
        game_engine.finish_level(run, content)
        if run.status == "choosing_upgrade":
            game_engine.choose_upgrade(run, run.upgrade_choices[0].id, content)


def test_heart_is_locked_until_enough_plates_are_gone():
    run = golem_run()
    with pytest.raises(BossRuleError):
        game_engine.grab(run, heart(run).id, content)
    for p in plates(run)[: GOLEM.plates - GOLEM.expose_at - 1]:
        game_engine.collect_item(run, p.id, content)
    with pytest.raises(BossRuleError):
        game_engine.collect_item(run, heart(run).id, content)
    game_engine.collect_item(run, plates(run)[0].id, content)
    assert boss_engine.heart_exposed(run)
    game_engine.grab(run, heart(run).id, content)


def test_blasts_strip_plates():
    run = golem_run()
    h = heart(run)
    blast = game_engine._blast(run, h.x, h.y - GOLEM.ring_radius, 60, content)
    assert len(blast.destroyed) >= 2
    assert len(plates(run)) == GOLEM.plates - len(blast.destroyed)


def test_collecting_the_heart_wins_the_level_and_drops_a_trinket():
    run = golem_run()
    for p in plates(run):
        run.items.remove(p)
    res = game_engine.collect_item(run, heart(run).id, content)
    assert res.boss_defeated and run.boss.defeated
    assert res.trinket is not None and res.trinket.id in run.trinkets
    assert res.value >= content.minerals_by_id[GOLEM.heart].value


def test_boss_level_passes_only_by_beating_the_boss():
    rich = game_engine.new_run("r", 3, content)
    rich.level = GOLEM.levels[0] - 1
    rich.money = 10**9
    game_engine.finish_level(rich, content)  # into the boss level
    if rich.status == "choosing_upgrade":
        game_engine.choose_upgrade(rich, rich.upgrade_choices[0].id, content)
    assert rich.boss is not None
    end = game_engine.finish_level(rich, content)  # loads of money, boss alive
    assert not end.passed and end.boss_name == "Rock Golem" and rich.status == "game_over"

    poor = game_engine.new_run("r", 3, content)
    poor.level = GOLEM.levels[0] - 1
    poor.money = poor.target = 10**6
    game_engine.finish_level(poor, content)
    if poor.status == "choosing_upgrade":
        game_engine.choose_upgrade(poor, poor.upgrade_choices[0].id, content)
    poor.boss.defeated = True  # beat the boss but fell short on money
    end = game_engine.finish_level(poor, content)
    assert end.passed and end.boss_defeated
    assert poor.boss is None  # the next level is a normal one
    assert poor.target - poor.money == content.levels.quota(poor.level)  # the shortfall was forgiven


def test_attacks_cycle_and_are_limited():
    run = golem_run()
    actions = [game_engine.boss_action(run, content).action for _ in range(len(GOLEM.actions))]
    # The plates are all there, so "regrow" has nothing to do and becomes a throw.
    assert actions == [a if a != "regrow" else "throw" for a in GOLEM.actions]
    allowed = math.ceil(run.time_limit / GOLEM.action_every) + boss_engine.SPARE_ACTIONS
    for _ in range(allowed - len(GOLEM.actions)):
        game_engine.boss_action(run, content)
    with pytest.raises(BossRuleError):
        game_engine.boss_action(run, content)


def test_regrow_refills_an_empty_slot_but_not_once_the_heart_is_exposed():
    run = golem_run()
    gone = plates(run)[0]
    run.items.remove(gone)
    run.boss.actions_done = GOLEM.actions.index("regrow")
    res = game_engine.boss_action(run, content)
    assert res.action == "regrow"
    assert (res.spawned[0].x, res.spawned[0].y) == pytest.approx((gone.x, gone.y))

    run = golem_run()
    for p in plates(run)[GOLEM.expose_at :]:
        run.items.remove(p)
    run.boss.actions_done = GOLEM.actions.index("regrow")
    assert game_engine.boss_action(run, content).action == "throw"  # staggered


def test_attacks_spawn_reachable_items_and_are_seeded():
    a, b = golem_run(seed=11), golem_run(seed=11)
    for _ in range(6):
        ra, rb = game_engine.boss_action(a, content), game_engine.boss_action(b, content)
        assert [(i.mineral_id, i.x, i.y) for i in ra.spawned] == [(i.mineral_id, i.x, i.y) for i in rb.spawned]
        assert all(item_reachable(i) for i in ra.spawned)


def test_no_attacks_without_a_boss():
    run = game_engine.new_run("r", 3, content)
    with pytest.raises(BossRuleError):
        game_engine.boss_action(run, content)
