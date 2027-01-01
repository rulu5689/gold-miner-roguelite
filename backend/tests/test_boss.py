"""Boss levels: the Rock Golem (app/data/bosses.json)."""

import math

import pytest

from app.engine import boss_engine, game_engine
from app.engine.boss_engine import BossRuleError
from app.engine.level_engine import HOOK_X, HOOK_Y, item_reachable
from app.schemas.boss import Boss
from app.services.content import game_content

#: Frontend game/hookParams.ts DEFAULT_HOOK_PARAMS.grabRadius.
HOOK_GRAB_RADIUS = 6

content = game_content()
GOLEM = next(b for b in content.bosses if b.id == "rock_golem")
OUTER, INNER = GOLEM.layers


def golem_run(seed: int = 7, build: str = "none"):
    return game_engine.new_practice_run("boss", seed, content, GOLEM.levels[0], build=build)


def plates(run, layer=INNER):
    return [i for i in run.items if i.mineral_id == layer.plate]


def heart(run):
    return next(i for i in run.items if i.mineral_id == GOLEM.heart)


def test_golem_level_has_two_layers_of_plates_around_a_heart():
    run = golem_run()
    assert run.boss is not None and run.boss.id == "rock_golem"
    assert run.archetype_name == "Rock Golem"
    h = heart(run)
    for layer in GOLEM.layers:
        ring = plates(run, layer)
        assert len(ring) == layer.plates
        for p in ring:
            assert math.hypot(p.x - h.x, p.y - h.y) == pytest.approx(layer.ring_radius)
    # No two plates overlap, and neither do the plates and the heart
    body = [*plates(run, OUTER), *plates(run, INNER), h]
    for i, a in enumerate(body):
        assert all(math.hypot(a.x - b.x, a.y - b.y) >= a.radius + b.radius for b in body[i + 1 :])
    # Everything is in reach, and normal items keep their distance
    assert all(item_reachable(i) for i in run.items)
    others = [i for i in run.items if i.mineral_id not in (OUTER.plate, INNER.plate, GOLEM.heart, "tnt_barrel")]
    assert all(math.hypot(i.x - h.x, i.y - h.y) > GOLEM.keep_clear for i in others)
    assert sum(1 for i in run.items if i.mineral_id == "tnt_barrel" and math.hypot(i.x - h.x, i.y - h.y) < 250) >= GOLEM.tnt_nearby


def test_the_outer_layer_has_no_gap_a_plain_hook_fits_through():
    ring = plates(golem_run(), OUTER)
    gap = math.hypot(ring[0].x - ring[1].x, ring[0].y - ring[1].y) - 2 * ring[0].radius
    assert gap <= 2 * HOOK_GRAB_RADIUS


def test_boss_level_has_no_random_loot():
    # The field serves the boss alone: plates, heart and its TNT (attacks add more later).
    for seed in range(5):
        run = golem_run(seed=seed)
        ids = sorted(i.mineral_id for i in run.items)
        armour = [OUTER.plate] * OUTER.plates + [INNER.plate] * INNER.plates
        assert ids == sorted(armour + [GOLEM.heart] + ["tnt_barrel"] * GOLEM.tnt_nearby)


def test_only_boss_levels_have_a_boss():
    run = game_engine.new_run("r", 3, content)
    at = {level: b.id for b in content.bosses for level in b.levels}
    assert at == {5: "rock_golem", 10: "rock_snake", 15: "nugget_burglar", 20: "king_rex", 25: "big_gus"}
    for _ in range(16):
        assert (run.boss.id if run.boss else None) == at.get(run.level)
        run.money = 10**9
        if run.boss:
            run.boss.defeated = True
        game_engine.finish_level(run, content)
        if run.market:
            game_engine.leave_market(run, content)
        elif run.status == "choosing_upgrade":
            game_engine.choose_upgrade(run, run.upgrade_choices[0].id, content)


def test_heart_is_locked_until_enough_inner_plates_are_gone():
    run = golem_run()
    for p in plates(run, OUTER):  # the outer layer alone doesn't free it
        game_engine.collect_item(run, p.id, content)
    with pytest.raises(BossRuleError):
        game_engine.grab(run, heart(run).id, content)
    for p in plates(run)[: INNER.plates - GOLEM.expose_at - 1]:
        game_engine.collect_item(run, p.id, content)
    with pytest.raises(BossRuleError):
        game_engine.collect_item(run, heart(run).id, content)
    game_engine.collect_item(run, plates(run)[0].id, content)
    assert boss_engine.heart_exposed(run)
    game_engine.grab(run, heart(run).id, content)


def test_the_sandworm_never_swallows_the_heart():
    for seed in range(60):
        run = golem_run(seed)
        run.upgrades = {"sandworm": 1}
        game_engine._recompute(run, content)
        assert run.effects.swallow_chance > 0
        for p in plates(run):
            run.items.remove(p)
        paid = []
        game_engine.collect_haul(run, [heart(run).id], content, on_paid=lambda item_id, result: paid.append(result))
        assert run.boss.defeated and paid[0].value > 0 and not paid[0].swallowed


def test_blasts_strip_plates():
    run = golem_run()
    h = heart(run)
    blast = game_engine._blast(run, h.x, h.y - OUTER.ring_radius, 60, content)
    assert len(blast.destroyed) >= 2
    left = len(plates(run, OUTER)) + len(plates(run, INNER))
    assert left == OUTER.plates + INNER.plates - len(blast.destroyed)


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
    # Then it just stands there (an error would look like a lost connection in the game)
    res = game_engine.boss_action(run, content)
    assert res.action == "none" and res.spawned == []


def offsets(run) -> list[float]:
    """How far round the heart each inner plate on the field is from the side that faces the winch, in degrees."""
    h = heart(run)
    facing = math.atan2(HOOK_Y - h.y, HOOK_X - h.x)
    turns = (math.atan2(p.y - h.y, p.x - h.x) - facing for p in plates(run) if not p.hooked)
    return sorted(math.degrees(math.remainder(a, 2 * math.pi)) for a in turns)


STEP = 360 / INNER.plates
#: Where they stand when the ring is whole.
ROUND = [STEP * (i - (INNER.plates - 1) / 2) for i in range(INNER.plates)]


@pytest.mark.parametrize("seed", range(5))
def test_the_inner_plates_close_ranks_toward_the_winch_until_the_heart_is_exposed(seed):
    run = golem_run(seed)
    assert offsets(run) == pytest.approx(ROUND)
    # Whichever one goes, the others stand shoulder to shoulder in front of the heart
    for left in range(INNER.plates - 1, GOLEM.expose_at - 1, -1):
        gone = plates(run)[seed % left]
        game_engine.grab(run, gone.id, content)
        boss_engine.move_to(run)
        assert offsets(run) == pytest.approx([STEP * (i - (left - 1) / 2) for i in range(left)])
        assert not boss_engine.heart_exposed(run)  # the one on the hook still counts
        game_engine.collect_item(run, gone.id, content)
        boss_engine.move_to(run)
    # Enough are gone: the way to the heart is free, the last four are behind it
    assert GOLEM.expose_at == 4
    assert boss_engine.heart_exposed(run)
    assert offsets(run) == pytest.approx([*ROUND[:2], *ROUND[-2:]])
    boss_engine.move_to(run)
    assert offsets(run) == pytest.approx([*ROUND[:2], *ROUND[-2:]])


#: The same table is in frontend/tests/ring.test.ts: (slots, degrees now, opened, degrees they go to).
RING_CASES = [
    (7, [-154, -103, -51, 0, 51, 103, 154], False, [-154.29, -102.86, -51.43, 0, 51.43, 102.86, 154.29]),
    (7, [-154, -103, 51, 103, 154], False, [-102.86, -51.43, 0, 51.43, 102.86]),
    (7, [-103, -51, 0, 51], True, [-154.29, -102.86, 102.86, 154.29]),
    (7, [-51, 0, 51, 103], True, [-154.29, -102.86, 102.86, 154.29]),
    (7, [-77, -26, 26, 77], True, [-154.29, -102.86, 102.86, 154.29]),
    (7, [-154, -103, 103], True, [-154.29, -102.86, 154.29]),
    (7, [51, 103, 154], True, [-154.29, 102.86, 154.29]),
    (7, [103, 154], True, [102.86, 154.29]),
    (7, [0], True, [154.29]),
    (7, [], True, []),
    (8, [-158, -112, -68, -22, 22, 68, 112, 158], False, [-157.5, -112.5, -67.5, -22.5, 22.5, 67.5, 112.5, 157.5]),
    (8, [-158, -112, -68, 22, 68, 112, 158], False, [-135, -90, -45, 0, 45, 90, 135]),
    (8, [-68, -22, 22, 68], True, [-157.5, -112.5, 112.5, 157.5]),
    (8, [-112, -68, 112], True, [-157.5, -112.5, 157.5]),
]


@pytest.mark.parametrize("slots, now, opened, then", RING_CASES)
def test_where_the_inner_plates_go(slots, now, opened, then):
    got = boss_engine.ring_offsets(slots, [math.radians(a) for a in now], opened)
    assert [math.degrees(a) for a in got] == pytest.approx(then, abs=0.01)


def test_a_blast_opens_the_ring_too_and_a_continued_fight_starts_in_line():
    run = golem_run()
    top = min(plates(run), key=lambda p: p.y)
    game_engine._blast(run, top.x, top.y, 20, content)
    left = len(plates(run))
    assert GOLEM.expose_at < left < INNER.plates
    boss_engine.move_to(run)
    assert offsets(run)[0] == pytest.approx(-offsets(run)[-1])
    # A plate that was on the hook when the page closed joins the row again
    game_engine.grab(run, plates(run)[0].id, content)
    boss_engine.move_to(run)
    game_engine.resume(run, content)
    assert len(offsets(run)) == left
    assert all(b - a == pytest.approx(STEP) for a, b in zip(offsets(run), offsets(run)[1:]))


def test_regrow_heals_the_outer_layer_first_but_nothing_once_the_heart_is_exposed():
    run = golem_run()
    lost_inner, lost_outer = plates(run, INNER)[0], plates(run, OUTER)[0]
    run.items.remove(lost_inner)
    run.items.remove(lost_outer)
    for gone in (lost_outer, lost_inner):
        run.boss.actions_done = GOLEM.actions.index("regrow")
        res = game_engine.boss_action(run, content)
        assert res.action == "regrow"
        assert res.spawned[0].mineral_id == gone.mineral_id
        if gone is lost_outer:
            assert (res.spawned[0].x, res.spawned[0].y) == pytest.approx((gone.x, gone.y))
    # The inner one joined the row at one of its ends: behind the heart, as the ring is whole again
    assert offsets(run) == pytest.approx(ROUND)
    h, grown = heart(run), res.spawned[0]
    assert (grown.x - h.x) * (HOOK_X - h.x) + (grown.y - h.y) * (HOOK_Y - h.y) < 0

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


def test_bad_layers_are_rejected():
    data = GOLEM.model_dump()
    with pytest.raises(ValueError, match="outermost"):
        Boss.model_validate({**data, "layers": data["layers"][::-1]})
    with pytest.raises(ValueError, match="own kind"):
        Boss.model_validate({**data, "layers": [data["layers"][0], {**data["layers"][1], "plate": OUTER.plate}]})
    with pytest.raises(ValueError, match="expose_at"):
        Boss.model_validate({**data, "expose_at": INNER.plates})


def test_dynamite_cannot_destroy_the_heart():
    # Losing it would make the level unwinnable.
    run = golem_run()
    for p in plates(run)[GOLEM.expose_at :]:
        run.items.remove(p)
    game_engine.grab(run, heart(run).id, content)
    run.active_charges["dynamite"] = 1
    with pytest.raises(game_engine.GameRuleError):
        game_engine.use_active(run, "dynamite", content, item_ids=[heart(run).id])
    assert heart(run) and run.active_charges["dynamite"] == 1  # not spent


def test_no_attacks_without_a_boss():
    run = game_engine.new_run("r", 3, content)
    with pytest.raises(BossRuleError):
        game_engine.boss_action(run, content)
