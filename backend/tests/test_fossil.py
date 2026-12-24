"""Boss levels: King Rex, a skeleton who wears his own bones as armour (app/engine/fossil.py)."""

import math

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.engine import boss_engine, fossil, game_engine
from app.engine.boss_engine import BossRuleError
from app.engine.level_engine import FIELD_AREA, item_reachable
from app.main import app
from app.schemas.boss import Boss
from app.services.content import game_content

content = game_content()
REX = next(b for b in content.bosses if b.id == "king_rex")
SPEC = REX.fossil
TNT = content.minerals_by_id["tnt_barrel"]
SEEDS = range(12)
SPAN = SPEC.right - SPEC.left


def rex_run(seed: int = 7, facing: int | None = None):
    run = game_engine.new_practice_run("rex", seed, content, REX.levels[0], build="none")
    if facing is not None:  # stand him near the middle of his beat, looking this way
        run.boss.fossil.start = SPAN / 2 if facing > 0 else SPAN * 1.5
        fossil.move_to(run)
    return run


def on(run, part):
    places = [s.id for s in SPEC.bones if s.part == part]
    return [i for i in run.items if i.bone in places]


def loose(run):
    bones = {s.bone for s in SPEC.bones}
    return [i for i in run.items if i.mineral_id in bones and i.bone is None]


def take_off(run, items):
    for item in items:
        game_engine.grab(run, item.id, content)
        game_engine.collect_item(run, item.id, content)


def strip(run, left=REX.expose_at):
    take_off(run, fossil.bones_on(run)[left:])


def act(run, action):
    run.boss.actions_done = REX.actions.index(action)
    return game_engine.boss_action(run, content)


def test_his_ground_holds_only_him_and_some_tnt():
    for seed in SEEDS:
        run = rex_run(seed)
        assert sorted(i.bone for i in fossil.bones_on(run)) == sorted(s.id for s in SPEC.bones)
        assert sum(i.mineral_id == TNT.id for i in run.items) == SPEC.barrels
        assert len(run.items) == len(SPEC.bones) + 2 + SPEC.barrels  # his skull and the amber


def test_the_hook_can_reach_every_bone_all_along_his_beat():
    run = rex_run()
    for k in range(41):
        fossil.move_to(run, k * 2 * SPAN / 40)
        for item in run.items:
            assert item_reachable(item), (item.mineral_id, item.x, item.y)
            assert item.y <= FIELD_AREA.bottom


def test_he_walks_up_and_down_and_turns_around():
    run = rex_run()
    run.boss.fossil.start = 0
    assert fossil.hip(run.boss.fossil) == (SPEC.left, 1)
    fossil.move_to(run, SPAN - 10)
    assert fossil.hip(run.boss.fossil) == (SPEC.right - 10, 1)
    skull = next(i for i in run.items if i.bone == "skull")
    assert skull.x > run.boss.x
    fossil.move_to(run, SPAN + 30)
    assert fossil.hip(run.boss.fossil) == (SPEC.right - 30, -1)
    assert skull.x < run.boss.x
    fossil.move_to(run, 5)  # an old message can't make him walk backwards
    assert run.boss.fossil.travelled == SPAN + 30


def test_reeled_in_bones_are_gone_for_good_and_the_tail_closes_up():
    run = rex_run()
    take_off(run, [next(i for i in run.items if i.bone == "tail2")])
    fossil.move_to(run)
    assert sorted(i.bone for i in on(run, "tail")) == ["tail1", "tail2", "tail3"]
    assert len(fossil.bones_on(run)) == len(SPEC.bones) - 1
    assert loose(run) == []


def test_a_blast_shakes_a_few_bones_loose_and_they_fall_to_the_ground():
    run = rex_run(facing=1)
    ribs = on(run, "rib")
    barrel = next(i for i in run.items if i.mineral_id == TNT.id)
    barrel.x, barrel.y = ribs[1].x, ribs[1].y + 40
    before = len(fossil.bones_on(run))
    result = game_engine.explode(run, barrel.id, content)
    assert len(result.destroyed) == len(result.spawned) == 4
    assert len(fossil.bones_on(run)) == before - 4
    assert {i.id for i in loose(run)} == {i.id for i in result.spawned}
    assert result.paid == 0
    for bone in loose(run):
        assert bone.y > run.boss.y + 150 and item_reachable(bone)


def test_a_little_pop_shakes_only_one_bone_loose_and_a_bigger_blast_more():
    for radius, bones in ((45, 1), (110, 4), (145, 5)):
        run = rex_run(facing=1)
        at = on(run, "rib")[1]
        assert len(game_engine._blast(run, at.x, at.y, radius, content).spawned) == bones


def test_loose_bones_can_be_reeled_in_or_smashed():
    run = rex_run(facing=1)
    _, fallen = fossil.shake_loose(run, content, on(run, "rib")[:2], run.boss.x, run.boss.y, 110)
    take_off(run, fallen[:1])
    assert len(loose(run)) == 1
    game_engine._blast(run, fallen[1].x, fallen[1].y, 30, content)
    assert fallen[1] not in run.items


def test_he_pulls_loose_bones_back_on_when_they_are_near():
    run = rex_run(facing=1)
    _, fallen = fossil.shake_loose(run, content, on(run, "rib")[:2], run.boss.x, run.boss.y, 110)
    result = game_engine.boss_eats(run, fallen[0].id, content)
    assert result.destroyed == [fallen[0].id]
    assert result.spawned[0].bone in {"rib1", "rib2"}
    assert len(on(run, "rib")) == 3
    fallen[1].x = run.boss.x + SPEC.rebuild_reach + 200
    with pytest.raises(BossRuleError):
        game_engine.boss_eats(run, fallen[1].id, content)


def test_he_cannot_have_a_bone_the_hook_has_or_one_that_is_gone():
    run = rex_run(facing=1)
    _, fallen = fossil.shake_loose(run, content, on(run, "rib")[:2], run.boss.x, run.boss.y, 110)
    game_engine.grab(run, fallen[0].id, content)
    assert game_engine.boss_eats(run, fallen[0].id, content).spawned == []
    assert game_engine.boss_eats(run, 9999, content).spawned == []


def test_what_he_can_still_do_depends_on_his_bones():
    run = rex_run()
    assert act(run, "sweep").action == "sweep"
    assert act(run, "bite").action == "bite"
    take_off(run, on(run, "tail"))
    assert act(run, "sweep").action == "stomp"
    take_off(run, on(run, "jaw"))
    assert act(run, "bite").action == "stomp"


def test_without_legs_he_sits_down_and_cannot_stomp():
    run = rex_run()
    take_off(run, on(run, "leg"))
    fossil.move_to(run)
    assert run.boss.y == SPEC.hip_y + SPEC.sit_drop
    assert act(run, "stomp").action == "none"
    assert all(item_reachable(i) and i.y <= FIELD_AREA.bottom for i in run.items)


def test_stomps_and_dropped_tnt_land_where_a_throw_can_reach():
    for seed in SEEDS:
        run = rex_run(seed)
        rocks = act(run, "stomp")
        assert rocks.action == "stomp" and rocks.spawned
        barrels = act(run, "barrels")
        assert all(item_reachable(i) for i in rocks.spawned + barrels.spawned)
        for _ in range(6):
            act(run, "barrels")
        assert sum(i.mineral_id == TNT.id for i in run.items) <= SPEC.max_barrels


def test_the_amber_waits_behind_his_ribs():
    run = rex_run()
    amber = next(i for i in run.items if i.mineral_id == SPEC.treasure)
    with pytest.raises(BossRuleError):
        game_engine.grab(run, amber.id, content)
    take_off(run, on(run, "rib")[SPEC.treasure_ribs :])
    game_engine.grab(run, amber.id, content)
    assert game_engine.collect_item(run, amber.id, content).value >= amber.value


def test_his_skull_comes_off_once_he_falls_apart():
    run = rex_run()
    skull = next(i for i in run.items if i.mineral_id == REX.heart)
    strip(run, REX.expose_at + 1)
    with pytest.raises(BossRuleError):
        game_engine.grab(run, skull.id, content)
    strip(run)
    assert boss_engine.heart_exposed(run)
    assert act(run, "stomp").action == "none"
    game_engine.grab(run, skull.id, content)
    result = game_engine.collect_item(run, skull.id, content)
    assert result.boss_defeated
    assert game_engine.finish_level(run, content).passed


def test_falling_apart_he_pulls_nothing_back_on():
    run = rex_run(facing=1)
    _, fallen = fossil.shake_loose(run, content, on(run, "rib")[:2], run.boss.x, run.boss.y, 110)
    strip(run)
    assert game_engine.boss_eats(run, fallen[0].id, content).spawned == []


def test_he_always_drops_the_midas_crown_and_nothing_else_does():
    crown = content.trinkets_by_id["midas_crown"]
    assert crown.dropped_by == REX.id
    for seed in SEEDS:
        run = rex_run(seed)
        assert crown not in game_engine.trinket_pool(run, content)
        strip(run)
        skull = next(i for i in run.items if i.mineral_id == REX.heart)
        assert game_engine.collect_item(run, skull.id, content).trinket == crown


def test_same_seed_same_fight():
    a, b = rex_run(5), rex_run(5)
    for action in ("stomp", "barrels", "stomp"):
        assert act(a, action) == act(b, action)
    assert a.items == b.items


def test_a_left_fight_goes_on_where_it_was():
    run = rex_run(facing=1)
    rib = on(run, "rib")[0]
    game_engine.grab(run, rib.id, content, boss_at=120)
    game_engine.resume(run, content)
    assert rib.bone is None and not rib.hooked  # it lies where the hook had it
    assert run.boss.fossil.travelled == 120


@pytest.mark.parametrize(
    "change",
    [
        {"actions": ["heist"]},
        {"expose_at": len(SPEC.bones)},
        {"fossil": SPEC.model_dump() | {"left": 900, "right": 900}},
        {"fossil": SPEC.model_dump() | {"bones": [SPEC.bones[0].model_dump()] * 6}},
    ],
)
def test_the_register_catches_bad_fossils(change):
    with pytest.raises(ValidationError):
        Boss.model_validate(REX.model_dump() | change)


def test_only_fossils_stomp():
    golem = next(b for b in content.bosses if b.id == "rock_golem")
    with pytest.raises(ValidationError):
        Boss.model_validate(golem.model_dump() | {"actions": ["stomp"]})


def test_the_whole_fight_over_the_api():
    client = TestClient(app)
    run = client.post("/game/runs", json={"seed": 3, "practice": {"level": 20, "archetype": None, "build": "none"}}).json()
    url, skull = f"/game/runs/{run['run_id']}", None
    assert run["boss"]["fossil"]["bones"][0]["id"] == "tail1"
    bones = [i for i in run["items"] if i["bone"] not in (None, "skull", "belly")]
    skull = next(i for i in run["items"] if i["bone"] == "skull")
    at = 0.0
    for bone in bones[: len(bones) - REX.expose_at]:
        at += 25
        assert client.post(f"{url}/grab", json={"item_id": bone["id"], "boss_at": at}).status_code == 200
        assert client.post(f"{url}/haul", json={"item_ids": [bone["id"]], "boss_at": at}).status_code == 200
    assert client.post(f"{url}/boss", json={"boss_at": at}).json()["action"] == "none"
    assert client.post(f"{url}/grab", json={"item_id": skull["id"], "boss_at": at}).status_code == 200
    paid = client.post(f"{url}/haul", json={"item_ids": [skull["id"]], "boss_at": at}).json()["items"][0]
    assert paid["boss_defeated"] and paid["trinket"]["id"] == "midas_crown"


def test_his_parts_fit_together():
    """Bones hang where the frontend draws them: legs under the hip, tail behind it, jaw under the skull."""
    by_part = {part: [s for s in SPEC.bones if s.part == part] for part in ("tail", "rib", "leg", "arm", "jaw")}
    assert all(s.x < 0 for s in by_part["tail"]) and all(s.y > 0 for s in by_part["leg"])
    tail = [abs(s.x) for s in by_part["tail"]]
    assert tail == sorted(tail)
    assert math.dist((by_part["jaw"][0].x, by_part["jaw"][0].y), SPEC.skull) < 140
