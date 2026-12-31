"""Boss levels: King Rex, a skeleton who wears his own bones as armour (app/engine/fossil.py)."""

import math

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.engine import boss_engine, fossil, game_engine
from app.engine.boss_engine import BossRuleError
from app.engine.level_engine import FIELD_AREA, item_reachable
from app.main import app
from app.engine.fossil_forms import along
from app.schemas.boss import Boss, FormState
from app.schemas.run import RunState
from app.services.content import game_content

content = game_content()
REX = next(b for b in content.bosses if b.id == "king_rex")
SPEC = REX.fossil
TNT = content.minerals_by_id["tnt_barrel"]
SEEDS = range(12)
SPAN = SPEC.right - SPEC.left
FORMS = {form.kind: form for form in SPEC.forms}
KINDS = sorted(FORMS)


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


def strip(run, kind="frog"):
    """Pull off everything that isn't part of a `kind`."""
    take_off(run, [i for part in ("tail", "rib", "leg", "arm") if part not in FORMS[kind].parts for i in on(run, part)])


def changed(kind, seed=7, facing=None):
    """He has turned into a `kind`."""
    run = rex_run(seed, facing)
    strip(run, kind)
    game_engine.fossil_changes(run, content)
    return run


def act(run, action):
    form = run.boss.fossil.form
    run.boss.actions_done = (form.actions if form else REX.actions).index(action)
    return game_engine.boss_action(run, content)


def skull_of(run):
    return next(i for i in run.items if i.mineral_id == REX.heart)


def lap(form):
    return sum(math.dist(a, form.path[(i + 1) % len(form.path)]) for i, a in enumerate(form.path))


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


# --- What he turns into ---------------------------------------------------------------------------


@pytest.mark.parametrize("kind", KINDS)
def test_the_bones_you_leave_decide_what_he_turns_into(kind):
    run = rex_run()
    skull = skull_of(run)
    others = [form for form in SPEC.forms if form.kind != kind]
    take_off(run, [i for part in others[0].parts for i in on(run, part)])
    last, *rest = [i for part in others[1].parts for i in on(run, part)]
    take_off(run, rest)
    with pytest.raises(BossRuleError):
        game_engine.fossil_changes(run, content)  # one bone too many
    take_off(run, [last])
    with pytest.raises(BossRuleError):
        game_engine.grab(run, skull.id, content)  # he's only falling apart
    assert not boss_engine.heart_exposed(run) and game_engine.boss_action(run, content).action == "none"
    game_engine.fossil_changes(run, content)
    assert run.boss.fossil.form.kind == kind and boss_engine.heart_exposed(run)
    game_engine.grab(run, skull.id, content)
    assert game_engine.collect_item(run, skull.id, content).boss_defeated
    assert game_engine.finish_level(run, content).passed


def test_his_jaw_counts_for_nothing():
    run = rex_run()
    take_off(run, on(run, "jaw") + on(run, "leg"))
    with pytest.raises(BossRuleError):
        game_engine.fossil_changes(run, content)
    assert changed("crab").boss.fossil.form.kind == "crab"  # still wearing it


def test_a_blast_that_takes_the_last_bones_of_all_leaves_a_frog_without_legs():
    run = rex_run(facing=1)
    strip(run, "crab")
    fossil.shake_loose(run, content, fossil.bones_on(run), run.boss.x, run.boss.y, 1000)
    game_engine.fossil_changes(run, content)
    assert run.boss.fossil.form.kind == "frog" and boss_engine.heart_exposed(run)
    assert act(run, "stomp").action == "none"


@pytest.mark.parametrize("kind", KINDS)
def test_the_hook_can_reach_all_of_him_wherever_he_goes(kind):
    for seed in SEEDS:
        run = changed(kind, seed)
        form = run.boss.fossil.form
        assert math.dist(form.path[0], form.path[-1]) > 1
        for k in range(80):
            fossil.move_to(run, form.since + k * lap(form) / 80)
            for item in run.items:
                if item.bone is not None:
                    assert item_reachable(item) and item.y <= FIELD_AREA.bottom, (item.bone, item.x, item.y)
                    assert FIELD_AREA.left <= item.x <= FIELD_AREA.right


def test_a_frog_leaps_and_a_crab_stays_on_the_ground():
    for seed in SEEDS:
        for kind in ("frog", "crab"):
            form = changed(kind, seed).boss.fossil.form
            come = 0.0
            for i, a in enumerate(form.path):
                b = form.path[(i + 1) % len(form.path)]
                assert form.hop[0] - 1 <= abs(b[0] - a[0]) <= form.hop[1] + 1
                assert along(form, come + 0.01)[:2] == pytest.approx(a, abs=0.1)
                middle = along(form, come + abs(b[0] - a[0]) / 2)
                assert middle[1] == pytest.approx(form.height - form.leap * abs(b[0] - a[0]), abs=0.1)
                assert middle[2] == (form.facing if kind == "crab" else 1 if b[0] > a[0] else -1)
                come += abs(b[0] - a[0])


def test_a_dragons_tail_goes_where_its_skull_went():
    run = changed("dragon")
    form = run.boss.fossil.form
    fossil.move_to(run, form.since + 700)
    tail = next(i for i in run.items if i.bone == "tail2")
    where = (tail.x, tail.y)
    other = changed("dragon")
    fossil.move_to(other, form.since + 700 - form.seats["tail2"][0])
    assert (skull_of(other).x, skull_of(other).y) == pytest.approx(where)


@pytest.mark.parametrize("kind", KINDS)
def test_he_starts_where_he_fell_apart(kind):
    for seed in SEEDS:
        run = rex_run(seed)
        skull, before = skull_of(run), skull_of(run).x
        strip(run, kind)
        game_engine.fossil_changes(run, content)
        assert abs(skull.x - before) < 130


def test_a_frog_and_a_crab_drop_the_amber_and_a_dragon_chases_it():
    for kind in ("frog", "crab"):
        run = rex_run()
        strip(run, kind)
        [amber] = game_engine.fossil_changes(run, content)
        assert amber.mineral_id == SPEC.treasure and amber.bone is None and amber.y > 900 and item_reachable(amber)
        assert all(abs(amber.x - x) > 180 for x, _ in run.boss.fossil.form.path)  # he never stops in front of it
        game_engine.grab(run, amber.id, content)
        assert game_engine.collect_item(run, amber.id, content).value >= amber.value
    run = rex_run()
    strip(run, "dragon")
    assert game_engine.fossil_changes(run, content) == []
    amber, skull = next(i for i in run.items if i.mineral_id == SPEC.treasure), skull_of(run)
    fossil.move_to(run, run.boss.fossil.form.since + 500)
    assert 150 < math.dist((amber.x, amber.y), (skull.x, skull.y)) < 310
    game_engine.grab(run, amber.id, content)  # nothing in the way any more
    assert game_engine.collect_item(run, amber.id, content).value >= amber.value


def test_an_amber_you_took_before_does_not_come_back():
    run = rex_run()
    take_off(run, on(run, "rib") + [i for i in run.items if i.mineral_id == SPEC.treasure])
    take_off(run, on(run, "arm") + on(run, "tail"))
    assert game_engine.fossil_changes(run, content) == []
    assert all(i.mineral_id != SPEC.treasure for i in run.items)


def test_what_he_does_depends_on_what_he_is():
    frog = changed("frog")
    stomp = act(frog, "stomp")
    assert stomp.action == "stomp" and stomp.spawned and all(item_reachable(i) for i in stomp.spawned)
    assert act(frog, "bite").action == "bite"
    take_off(frog, on(frog, "leg") + on(frog, "jaw"))
    assert act(frog, "stomp").action == act(frog, "bite").action == "none"
    crab = changed("crab")
    assert act(crab, "pinch").action == "pinch"
    take_off(crab, on(crab, "arm"))
    assert act(crab, "pinch").action == "bite"
    dragon = changed("dragon")
    dragon.items = [i for i in dragon.items if i.mineral_id != TNT.id]
    assert act(dragon, "barrels").action == "barrels"
    assert act(dragon, "bite").action == "bite"


def test_a_rubber_rope_tastes_as_good_to_a_frog():
    run = changed("frog")
    run.effects.rope_snap = 3
    assert act(run, "stomp").action == "bite"


def test_he_changes_only_once_and_the_same_way_every_time():
    a, b = changed("dragon", 3), changed("dragon", 3)
    assert a.boss == b.boss and a.items == b.items
    before = a.boss.fossil.form.model_copy(deep=True)
    assert game_engine.fossil_changes(a, content, 5000) == []
    assert a.boss.fossil.form == before
    assert RunState.model_validate_json(a.model_dump_json()) == a


def test_once_he_falls_apart_he_pulls_nothing_back_on():
    for change in (False, True):
        run = rex_run(facing=1)
        _, fallen = fossil.shake_loose(run, content, on(run, "rib")[:2], run.boss.x, run.boss.y, 110)
        strip(run)
        if change:
            game_engine.fossil_changes(run, content)
        assert game_engine.boss_eats(run, fallen[0].id, content).spawned == []


def test_a_blast_shakes_bones_off_a_crab_too():
    run = changed("crab")
    rib = on(run, "rib")[0]
    result = game_engine._blast(run, rib.x, rib.y, 110, content)
    assert result.spawned and len(fossil.bones_on(run)) == 6 - len(result.spawned)


def test_a_fight_saved_before_he_could_change_goes_on():
    run = rex_run()
    run.boss.fossil.forms, run.boss.expose_at = [], 3
    bones = fossil.bones_on(run)
    take_off(run, bones[4:])
    assert not boss_engine.heart_exposed(run)
    take_off(run, bones[3:4])  # a page that's still open plays by the old rules
    assert boss_engine.heart_exposed(run) and run.boss.fossil.form is None
    game_engine.resume(run, content)
    assert run.boss.fossil.forms == SPEC.forms


def test_both_sides_agree_on_where_he_is():
    """The same table is in frontend/tests/fossilForms.test.ts."""
    base = {"parts": ["leg"], "seats": {"leg1": (0, 0)}, "speed": 100, "slowest": 0.5, "rest_seconds": 1, "actions": ["bite"], "since": 0, "facing": -1}
    path = [(400, 800), (800, 800), (600, 800)]
    frog = FormState(**base, kind="frog", leap=0.5, path=path)
    crab = FormState(**base, kind="crab", path=path)
    dragon = FormState(**base, kind="dragon", path=[(0, 0), (30, 40), (30, 100)])
    for form, distance, spot in [
        (frog, 0, (400, 800, 1)), (frog, 100, (500, 650, 1)), (frog, 200, (600, 600, 1)), (frog, 400, (800, 800, -1)),
        (frog, 700, (500, 700, -1)), (frog, 900, (500, 650, 1)), (crab, 100, (500, 800, -1)), (crab, 500, (700, 800, -1)),
        (dragon, 25, (15, 20, 1)), (dragon, 80, (30, 70, 1)), (dragon, -math.hypot(30, 100) / 2, (15, 50, -1)),
    ]:
        assert along(form, distance) == pytest.approx(spot), (form.kind, distance)


# --- Winning ------------------------------------------------------------------------------------


def test_he_always_drops_the_midas_crown_and_nothing_else_does():
    crown = content.trinkets_by_id["midas_crown"]
    assert crown.dropped_by == REX.id
    for seed in SEEDS:
        run = rex_run(seed)
        assert crown not in game_engine.trinket_pool(run, content)
        strip(run)
        game_engine.fossil_changes(run, content)
        assert game_engine.collect_item(run, skull_of(run).id, content).trinket == crown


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
        {"fossil": SPEC.model_dump() | {"forms": []}},
        {"fossil": SPEC.model_dump() | {"forms": [form.model_dump() for form in SPEC.forms[:2]]}},
        {"fossil": SPEC.model_dump() | {"forms": [form.model_dump() | {"seats": {"jaw": (0, 0)}} for form in SPEC.forms]}},
        {"fossil": SPEC.model_dump() | {"forms": [form.model_dump() | {"hop": (0, 0)} for form in SPEC.forms]}},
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
    bones = [i for i in run["items"] if (i["bone"] or "")[:3] in ("tai", "rib", "arm")]
    skull = next(i for i in run["items"] if i["bone"] == "skull")
    at = 0.0
    assert client.post(f"{url}/change", json={"boss_at": at}).status_code == 400
    for bone in bones:
        at += 25
        assert client.post(f"{url}/grab", json={"item_id": bone["id"], "boss_at": at}).status_code == 200
        assert client.post(f"{url}/haul", json={"item_ids": [bone["id"]], "boss_at": at}).status_code == 200
    change = client.post(f"{url}/change", json={"boss_at": at}).json()
    assert change["form"]["kind"] == "frog" and change["form"]["since"] == at and change["fallen"][0]["bone"] is None
    assert client.post(f"{url}/boss", json={"boss_at": at}).json()["action"] in ("stomp", "bite")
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
