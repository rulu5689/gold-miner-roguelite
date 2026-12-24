"""Items that are a match for one boss: they change how that fight goes, on top of their normal effect."""

import math

import pytest
from fastapi.testclient import TestClient

from app.engine import boss_engine, burglar, fossil, game_engine
from app.engine.boss_engine import BossRuleError
from app.engine.game_engine import GameRuleError
from app.engine.level_engine import item_reachable
from app.engine.snake_path import point_at
from app.main import app
from app.services.content import game_content

content = game_content()
BOSSES = {b.id: b for b in content.bosses}
ITEMS = {i.id: i for i in (*content.upgrades, *content.trinkets) if i.against}
SEEDS = range(12)


def fight(boss: str, *items: str, seed: int = 7):
    """That boss's level with a plain hook and these items."""
    run = game_engine.new_practice_run("match", seed, content, BOSSES[boss].levels[0], build="none")
    for item in items:
        if item in content.trinkets_by_id:
            run.trinkets.append(item)
            run.equipped.append(item)
        else:
            run.upgrades[item] = 1
    game_engine._recompute(run, content)
    game_engine._start_level(run, content)
    return run


def of_kind(run, *mineral_ids):
    return [i for i in run.items if i.mineral_id in mineral_ids]


def attack(run, action: str):
    """Skip to the boss's next attack of this kind."""
    actions = BOSSES[run.boss.id].actions
    while actions[run.boss.actions_done % len(actions)] != action:
        run.boss.actions_done += 1
    return game_engine.boss_action(run, content)


def test_every_boss_has_two_matches_and_they_all_do_something_else_too():
    for boss in BOSSES:
        assert len([i for i in ITEMS.values() if i.against.boss == boss]) == 2
    only_here = {"crack_plates", "pin_tail", "feed_barrels", "bait_every", "fetch_bones", "rope_snap"}
    for item in ITEMS.values():
        assert item.effects.used_fields() - only_here or getattr(item, "action", None)
        assert item.effects.value_mult == 0 and item.effects.extra_items == 0


def test_matched_practice_gives_the_items_for_that_boss():
    for boss in BOSSES.values():
        run = game_engine.new_practice_run("p", 3, content, boss.levels[0], build="matched")
        typical = game_engine.new_practice_run("p", 3, content, boss.levels[0])
        extra = (set(run.upgrades) - set(typical.upgrades)) | set(run.equipped)
        assert extra == {i.id for i in ITEMS.values() if i.against.boss == boss.id}
    assert game_engine.new_practice_run("p", 3, content, 4, build="matched").equipped == []


# --- Rock Golem ---------------------------------------------------------------------------------


OUTER, INNER = BOSSES["rock_golem"].layers


def test_rock_hammer_cracks_the_outer_plates_beside_the_one_you_pull():
    run = fight("rock_golem", "rock_hammer")
    plate = of_kind(run, OUTER.plate)[0]
    cracked = game_engine.grab(run, plate.id, content).cracked
    assert len(cracked) == 2
    beside = sorted(of_kind(run, OUTER.plate), key=lambda p: math.dist((p.x, p.y), (plate.x, plate.y)))[1:3]
    assert {p.id for p in beside} == set(cracked)
    assert {p.id for p in run.items if p.cracked} == set(cracked)


def test_a_cracked_plate_crumbles_at_a_touch_and_cracks_nothing_else():
    run = fight("rock_golem", "rock_hammer")
    plates = of_kind(run, OUTER.plate)
    with pytest.raises(GameRuleError):
        game_engine.drill_item(run, plates[1].id, content)  # whole ones don't
    cracked = game_engine.grab(run, plates[0].id, content).cracked
    money = run.money
    blast = game_engine.drill_item(run, cracked[0], content)
    assert blast.destroyed == [cracked[0]] and blast.spawned == [] and run.money == money
    assert [p.id for p in run.items if p.cracked] == [cracked[1]]


def test_rock_hammer_leaves_inner_plates_whole_and_needs_owning():
    run = fight("rock_golem", "rock_hammer")
    assert game_engine.grab(run, of_kind(run, INNER.plate)[0].id, content).cracked == []
    run = fight("rock_golem")
    assert game_engine.grab(run, of_kind(run, OUTER.plate)[0].id, content).cracked == []
    for boss in ("rock_snake", "nugget_burglar", "king_rex"):  # nothing to crack there
        run = fight(boss, "rock_hammer")
        item = next(i for i in run.items if content.minerals_by_id[i.mineral_id].category in ("rock", "gold"))
        assert game_engine.grab(run, item.id, content).cracked == []


def stick(run, arm):
    return game_engine.use_active(run, "pickaxe_throw", content, arm=arm)


def test_a_pickaxe_in_the_shoulder_keeps_that_arm_out_of_four_attacks():
    run = fight("rock_golem", "pickaxe_throw")
    before = len(run.items)
    stick(run, "left")
    assert run.boss.arms_out == (4, 0) and len(run.items) == before and run.active_charges["pickaxe_throw"] == 1
    thrown = attack(run, "throw").spawned  # one hand left: only the small rock
    assert [i.mineral_id for i in thrown] == [BOSSES["rock_golem"].throw_rocks[1]]
    assert game_engine.boss_action(run, content).action == "helpless"  # slamming takes two
    assert len(game_engine.boss_action(run, content).spawned) == 1
    assert run.boss.arms_out == (1, 0)
    assert attack(run, "slam").action == "helpless" and run.boss.arms_out == (0, 0)
    assert len(attack(run, "throw").spawned) == 2


def test_a_golem_with_one_arm_puts_no_plate_back_and_with_none_it_does_nothing():
    run = fight("rock_golem", "pickaxe_throw")
    plate = of_kind(run, OUTER.plate)[0]
    game_engine.grab(run, plate.id, content)
    game_engine.collect_item(run, plate.id, content)
    stick(run, "right")
    assert attack(run, "regrow").action == "helpless"
    assert len(of_kind(run, OUTER.plate)) == OUTER.plates - 1
    stick(run, "left")
    result = attack(run, "throw")
    assert result.action == "helpless" and result.spawned == []


def test_the_pickaxe_needs_a_golem_with_that_arm_free():
    run = fight("rock_golem", "pickaxe_throw")
    stick(run, "left")
    with pytest.raises(BossRuleError):
        stick(run, "left")
    assert run.active_charges["pickaxe_throw"] == 1  # a throw that isn't allowed costs nothing
    for boss in ("rock_snake", "nugget_burglar", "king_rex"):
        with pytest.raises(BossRuleError):
            stick(fight(boss, "pickaxe_throw"), "left")


def test_the_pickaxe_still_smashes_plates():
    run = fight("rock_golem", "pickaxe_throw")
    plate = of_kind(run, OUTER.plate)[0]
    assert game_engine.use_active(run, "pickaxe_throw", content, [plate.id]).destroyed_ids == [plate.id]


# --- Rock Snake ---------------------------------------------------------------------------------


def test_snake_boots_pin_the_tail_when_it_wants_to_dash():
    assert attack(fight("rock_snake"), "dash").action == "dash"
    assert attack(fight("rock_snake", "snake_boots"), "dash").action == "pinned"


def beside_a_barrel(run):
    """Slide the snake on until its head is next to a barrel."""
    snake, barrel = run.boss.snake, of_kind(run, "tnt_barrel")[0]
    n = len(snake.path)
    nearest = min(range(n), key=lambda i: math.dist(snake.path[i], (barrel.x, barrel.y)))
    boss_engine.move_to(run, (n + nearest) * snake.path_step)
    return barrel


def test_the_boots_make_it_hiss_where_it_would_spit_rocks():
    assert attack(fight("rock_snake", "snake_boots"), "throw").action == "pinned"
    plain = attack(fight("rock_snake"), "throw")
    assert plain.action == "throw" and plain.spawned


def test_a_charmed_snake_swallows_the_barrel_it_passes():
    for seed in SEEDS:
        run = fight("rock_snake", "snake_charmer", seed=seed)
        barrel = beside_a_barrel(run)
        radius = barrel.radius
        meal = game_engine.boss_eats(run, barrel.id, content)
        assert meal.destroyed == [] and [i.id for i in meal.spawned] == [barrel.id]
        assert (barrel.x, barrel.y) == (run.boss.x, run.boss.y)
        assert barrel.radius > radius and item_reachable(barrel)
        # The body slides over it, and once the tail has passed it's an ordinary barrel again
        at = run.boss.snake.travelled
        boss_engine.move_to(run, at + 300)
        assert barrel.swallowed_at == at
        boss_engine.move_to(run, at + 3000)
        assert barrel.swallowed_at is None and barrel.radius == radius


def test_blowing_the_snake_up_from_inside_takes_more_than_from_beside():
    inside, beside = [], []
    for seed in SEEDS:
        for charmed, counts in ((True, inside), (False, beside)):
            run = fight("rock_snake", "snake_charmer", seed=seed)
            barrel = beside_a_barrel(run)
            if charmed:
                game_engine.boss_eats(run, barrel.id, content)
            blast = game_engine.explode(run, barrel.id, content, run.boss.snake.travelled + 500)
            counts.append(len(blast.destroyed))
    assert sum(inside) > 1.2 * sum(beside)
    assert min(inside) >= 6


def test_it_swallows_one_barrel_at_a_time_only_when_charmed_and_only_up_close():
    run = fight("rock_snake", "snake_charmer")
    barrel = beside_a_barrel(run)
    x, y = run.boss.x, run.boss.y
    second = boss_engine._new_items(run, content, "tnt_barrel", [(x + 50, y)], exact=True)[0]
    game_engine.boss_eats(run, barrel.id, content)
    assert game_engine.boss_eats(run, second.id, content).spawned == [] and second.swallowed_at is None
    run = fight("rock_snake")
    with pytest.raises(BossRuleError):
        game_engine.boss_eats(run, beside_a_barrel(run).id, content)
    run = fight("rock_snake", "snake_charmer")
    beside_a_barrel(run)
    far = max(of_kind(run, "tnt_barrel"), key=lambda b: math.dist((b.x, b.y), (run.boss.x, run.boss.y)))
    with pytest.raises(BossRuleError):
        game_engine.boss_eats(run, far.id, content)


def test_a_swallowed_barrel_lies_on_the_path_it_was_swallowed_on():
    run = fight("rock_snake", "snake_charmer")
    barrel = beside_a_barrel(run)
    game_engine.boss_eats(run, barrel.id, content)
    snake = run.boss.snake
    assert (barrel.x, barrel.y) == pytest.approx(point_at(snake.path, snake.path_step, barrel.swallowed_at))


# --- Nugget Burglar -----------------------------------------------------------------------------


def coins(run):
    return of_kind(run, burglar.BAIT)


def stop_at(run) -> float:
    start, stop, _ = run.boss.burglar.route
    return math.dist(start, stop)


def test_he_goes_for_your_coins_every_third_time():
    for seed in SEEDS:
        run = fight("nugget_burglar", "loose_change", seed=seed)
        for heist in range(7):
            result = game_engine.boss_action(run, content)
            state = run.boss.burglar
            if heist % 3:
                assert state.linger == 1 and state.target not in {i.id for i in coins(run)}
                continue
            [bait] = coins(run)
            assert bait in result.spawned and item_reachable(bait)
            assert state.target == bait.id and state.route[1] == (bait.x, bait.y)
            assert state.linger == burglar.BAIT_LINGER
            assert abs(bait.x - 936) < 300 and bait.y < 450  # near the winch
            full = list(state.sack)
            assert game_engine.burglar_steals(run, bait.id, content, stop_at(run)).destroyed == [bait.id]
            assert coins(run) == [] and state.sack == full  # small change doesn't fill his sack


def test_out_of_breath_he_still_cannot_leave_them_alone():
    run = fight("nugget_burglar", "loose_change")
    run.boss.burglar.sack = []
    game_engine.boss_action(run, content)
    [bait] = coins(run)
    assert run.boss.burglar.route[1] == (bait.x, bait.y)
    # Coins he left lying are good for the next time
    for _ in range(3):
        game_engine.boss_action(run, content)
    assert coins(run) == [bait] and run.boss.burglar.target == bait.id


def test_no_coins_without_loose_change():
    run = fight("nugget_burglar")
    for _ in range(4):
        game_engine.boss_action(run, content)
        assert coins(run) == [] and run.boss.burglar.linger == 1


# --- King Rex -----------------------------------------------------------------------------------


def test_the_pup_runs_off_with_loose_bones_for_good():
    run = fight("king_rex", "mimic_pup")
    worn = fossil.bones_on(run)[0]
    with pytest.raises(GameRuleError):
        game_engine.companion(run, "pup", worn.id, content)  # it wouldn't dare
    with pytest.raises(GameRuleError):
        game_engine.companion(run, "pup", of_kind(run, "tnt_barrel")[0].id, content)
    [bone, *_] = fossil.shake_loose(run, content, [worn], worn.x, worn.y, 110)[1]
    money = run.money
    assert game_engine.companion(run, "pup", bone.id, content).destroyed == [bone.id]
    assert run.money == money and not of_kind(run, burglar.BAIT)
    assert game_engine.boss_eats(run, bone.id, content).spawned == []  # he can't call it back any more


def test_the_pup_needs_owning_and_leaves_the_hooks_bone_alone():
    run = fight("king_rex", "mimic_pup")
    worn = fossil.bones_on(run)[0]
    bone = fossil.shake_loose(run, content, [worn], worn.x, worn.y, 110)[1][0]
    game_engine.grab(run, bone.id, content)
    with pytest.raises(GameRuleError):
        game_engine.companion(run, "pup", bone.id, content)
    run = fight("king_rex")
    worn = fossil.bones_on(run)[0]
    bone = fossil.shake_loose(run, content, [worn], worn.x, worn.y, 110)[1][0]
    with pytest.raises(GameRuleError):
        game_engine.companion(run, "pup", bone.id, content)


# --- Over the API -------------------------------------------------------------------------------


def test_king_rex_would_rather_bite_a_rubber_rope_than_swat_it():
    assert attack(fight("king_rex"), "sweep").action == "sweep"
    run = fight("king_rex", "rubber_band")
    assert attack(run, "sweep").action == "bite" and attack(run, "bite").action == "bite"
    run.items = [i for i in run.items if i.bone != "jaw"]  # nothing to bite with
    assert attack(run, "sweep").action == "sweep"


def test_the_endpoints_carry_it():
    client = TestClient(app)
    run = client.post("/game/runs", json={"seed": 5, "practice": {"level": 5, "build": "matched"}}).json()
    url = f"/game/runs/{run['run_id']}"
    plate = next(i for i in run["items"] if i["mineral_id"] == OUTER.plate)
    cracked = client.post(f"{url}/grab", json={"item_id": plate["id"]}).json()["cracked_ids"]
    assert len(cracked) == 2
    assert client.post(f"{url}/drill", json={"item_id": cracked[0]}).json()["destroyed_ids"] == [cracked[0]]
    used = client.post(f"{url}/actives", json={"enhancement_id": "pickaxe_throw", "arm": "right"})
    assert used.status_code == 200 and used.json()["params"]["disarm"] == 4
    assert client.post(f"{url}/boss", json={}).json()["arms_out"] == [0, 3]
    again = client.post(f"{url}/actives", json={"enhancement_id": "pickaxe_throw", "arm": "right"})
    assert again.status_code == 400
    told = {i["id"]: i["against"]["boss"] for path in ("upgrades", "trinkets") for i in client.get(f"/config/{path}").json() if i["against"]}
    assert told == {i.id: i.against.boss for i in ITEMS.values()}
