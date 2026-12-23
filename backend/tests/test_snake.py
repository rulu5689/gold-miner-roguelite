"""Boss levels: the Rock Snake, which slides along a loop through the field (app/engine/snake_path.py)."""

import math
import random

import pytest
from fastapi.testclient import TestClient

from app.engine import boss_engine, game_engine, snake_path
from app.engine.boss_engine import BossRuleError
from app.engine.level_engine import FIELD_AREA, item_reachable
from app.main import app
from app.schemas.boss import Boss
from app.services.content import game_content

content = game_content()
SNAKE = next(b for b in content.bosses if b.id == "rock_snake")
STONES = sum(layer.plates for layer in SNAKE.layers)
TNT = content.minerals_by_id["tnt_barrel"]
FOOD = SNAKE.snake.eats[0]
SPACING = {layer.plate: layer.spacing for layer in SNAKE.layers}
SEEDS = range(12)


def snake_run(seed: int = 7, build: str = "none"):
    return game_engine.new_practice_run("snake", seed, content, SNAKE.levels[0], build=build)


def stones(run):
    return [i for i in run.items if i.behind is not None and i.mineral_id != SNAKE.heart]


def head(run):
    return next(i for i in run.items if i.mineral_id == SNAKE.heart)


def food(run):
    return [i for i in run.items if i.mineral_id == FOOD]


def in_line(run):
    """Where each stone belongs when the row has no gaps."""
    place, out = SNAKE.snake.head_gap, []
    for s in boss_engine.riding(run):
        out.append(place)
        place += SPACING[s.mineral_id]
    return out


def put_food_at(run, travelled):
    """A single rock on the path, right where the head will be after sliding this far."""
    snake = run.boss.snake
    run.items = [i for i in run.items if i.mineral_id != FOOD]
    spot = snake_path.point_at(snake.path, snake.path_step, travelled)
    return boss_engine._new_items(run, content, FOOD, [spot], exact=True)[0]


def barrels(run):
    return [i for i in run.items if i.mineral_id == "tnt_barrel"]


def at_barrel(run):
    """Slide the snake until the middle of its body passes a barrel; returns the barrel and how far it slid."""
    snake, barrel = run.boss.snake, barrels(run)[0]
    n = len(snake.path)
    nearest = min(range(n), key=lambda i: math.dist(snake.path[i], (barrel.x, barrel.y)))
    return barrel, (n + nearest) * snake.path_step + 500


@pytest.mark.parametrize("seed", range(40))
def test_path_is_an_even_loop_with_room_for_the_body(seed):
    path, step = snake_path.make_path(random.Random(seed))
    n = len(path)
    gaps = [math.dist(path[i], path[(i + 1) % n]) for i in range(n)]
    assert min(gaps) > step * 0.9 and max(gaps) < step * 1.05  # chords are a little shorter in bends
    assert all(FIELD_AREA.left < x < FIELD_AREA.right and FIELD_AREA.top < y < FIELD_AREA.bottom for x, y in path)
    # The loop never comes close to itself, so the snake can't lie on top of itself
    far = int(400 / step)
    for i in range(0, n, 3):
        assert all(math.dist(path[i], path[(i + k) % n]) > 100 for k in range(far, n - far, 3))


def test_point_at_wraps_around_both_ways():
    path, step = [(0.0, 0.0), (10.0, 0.0), (10.0, 10.0), (0.0, 10.0)], 10.0
    assert snake_path.point_at(path, step, 5) == pytest.approx((5, 0))
    assert snake_path.point_at(path, step, 35) == pytest.approx((0, 5))
    assert snake_path.point_at(path, step, 45) == pytest.approx((5, 0))
    assert snake_path.point_at(path, step, -5) == pytest.approx((0, 5))


@pytest.mark.parametrize("seed", SEEDS)
def test_the_field_is_the_snake_its_tnt_and_its_food_and_nothing_else(seed):
    run = snake_run(seed)
    assert run.archetype_name == "Rock Snake"
    want = [layer.plate for layer in SNAKE.layers for _ in range(layer.plates)] + [SNAKE.heart] + ["tnt_barrel"] * SNAKE.snake.barrels
    want += [FOOD] * SNAKE.snake.rocks
    assert sorted(i.mineral_id for i in run.items) == sorted(want)
    assert all(item_reachable(i) for i in run.items)
    assert head(run).behind == 0
    # Stones follow one another without lying on top of each other
    row = [head(run), *sorted(stones(run), key=lambda s: s.behind)]
    for a, b in zip(row, row[1:]):
        assert 0.75 * (a.radius + b.radius) < math.dist((a.x, a.y), (b.x, b.y)) < 1.25 * (a.radius + b.radius)


@pytest.mark.parametrize("seed", SEEDS)
def test_barrels_stand_clear_of_the_body_but_close_enough_to_hurt_it(seed):
    run = snake_run(seed)
    widest = max(s.radius for s in stones(run))
    for b in barrels(run):
        d = snake_path.distance_to_path(run.boss.snake.path, b.x, b.y)
        assert widest + b.radius < d < TNT.explosion_radius


def test_a_blast_hits_the_snake_where_it_is_now_not_where_it_started():
    run = snake_run()
    barrel, slid = at_barrel(run)
    here = [s for s in stones(run) if math.dist((s.x, s.y), (barrel.x, barrel.y)) <= TNT.explosion_radius + s.radius]
    blast = game_engine.explode(run, barrel.id, content, boss_at=slid)
    assert len(blast.destroyed) >= 3
    assert {s.id for s in here} != set(blast.destroyed)
    assert len(stones(run)) == STONES - len(blast.destroyed)
    assert run.boss.snake.travelled == slid


def test_the_snake_never_slides_backwards():
    run = snake_run()
    boss_engine.move_to(run, 900)
    boss_engine.move_to(run, 200)  # a late message
    boss_engine.move_to(run, None)
    assert run.boss.snake.travelled == 900
    assert (head(run).x, head(run).y) == pytest.approx((run.boss.x, run.boss.y))


def test_detonator_and_blasting_cap_hit_the_moving_body():
    run = snake_run()
    run.active_charges["detonator"] = 1
    boss_engine.move_to(run, 700)
    s = stones(run)[10]
    x, y = s.x, s.y
    boss_engine.move_to(run, 0)
    res = game_engine.use_active(run, "detonator", content, x=x, y=y, boss_at=700)
    assert s.id in res.destroyed_ids and len(res.destroyed_ids) >= 3

    run = snake_run()
    run.upgrades["blasting_cap"] = 1
    game_engine._recompute(run, content)
    tail = sorted(stones(run), key=lambda s: s.behind)[-3]
    res = game_engine.grab(run, tail.id, content, boss_at=400)
    assert len(res.destroyed) == 2 and tail.id not in res.destroyed  # its two neighbours


def test_a_stone_on_the_hook_is_off_the_snake():
    run = snake_run()
    s = stones(run)[-1]
    game_engine.grab(run, s.id, content, boss_at=300)
    assert s.behind is None and len(stones(run)) == STONES - 1
    where = (s.x, s.y)
    boss_engine.move_to(run, 900)  # the snake slides on without it
    assert (s.x, s.y) == where


def test_the_head_is_locked_until_enough_stones_are_gone():
    run = snake_run()
    row = stones(run)
    for s in row[: STONES - SNAKE.expose_at - 1]:
        run.items.remove(s)
    with pytest.raises(BossRuleError, match="can't be taken yet"):
        game_engine.grab(run, head(run).id, content)
    assert head(run).behind == 0  # still on the snake
    game_engine.grab(run, row[-1].id, content)
    game_engine.grab(run, head(run).id, content)
    res = game_engine.collect_item(run, head(run).id, content)
    assert res.boss_defeated and res.trinket is not None


def test_a_plain_hook_never_runs_out_of_tnt():
    lift = snake_run().hook.max_lift_weight
    light = sum(layer.plates for layer in SNAKE.layers if content.minerals_by_id[layer.plate].weight <= lift)
    heavy = STONES - light
    assert heavy > 0  # Heavy Duty (or a blast) has something to do
    assert content.minerals_by_id[SNAKE.heart].weight <= lift
    # The rest needs blasts, so TNT must keep coming: with none left, the next "barrels" attack brings some.
    run = snake_run()
    for b in barrels(run):
        run.items.remove(b)
    run.boss.actions_done = SNAKE.actions.index("barrels")
    res = game_engine.boss_action(run, content, boss_at=500)
    assert res.action == "barrels" and len(res.spawned) == SNAKE.snake.more_barrels


@pytest.mark.parametrize("seed", SEEDS)
def test_attacks_land_off_its_path_and_are_seeded(seed):
    a, b = snake_run(seed), snake_run(seed)
    widest = max(s.radius for s in stones(a))
    seen = []
    for k in range(9):
        run_barrels = barrels(a)
        if run_barrels:
            for run in (a, b):  # make room, so "barrels" has something to do
                run.items = [i for i in run.items if i.id != run_barrels[0].id]
        ra, rb = (game_engine.boss_action(run, content, boss_at=k * 300) for run in (a, b))
        assert [(i.mineral_id, i.x, i.y) for i in ra.spawned] == [(i.mineral_id, i.x, i.y) for i in rb.spawned]
        seen.append(ra.action)
        for item in ra.spawned:
            assert item_reachable(item)
            off = snake_path.distance_to_path(a.boss.snake.path, item.x, item.y)
            assert off < 13 if ra.action == "rocks" else off > widest + 10  # food lies on its path, the rest doesn't
        if ra.action == "rocks":  # some way ahead, so there's time to take it
            assert all(math.dist((i.x, i.y), (a.boss.x, a.boss.y)) > 100 for i in ra.spawned)
        assert len(barrels(a)) <= SNAKE.snake.max_barrels and len(food(a)) <= SNAKE.snake.max_rocks
    assert {"throw", "barrels", "rocks", "dash"} <= set(seen)


def test_it_gets_shorter_when_it_loses_stones():
    run = snake_run()
    boss_engine.move_to(run, 500)
    row = boss_engine.riding(run)
    front, lost, behind = row[:4], row[4:8], row[8:]
    long = row[-1].behind
    for s in lost:
        run.items.remove(s)
    before = [s.behind for s in front]
    boss_engine.move_to(run, 520)  # part of the way: the gap is closing
    assert long - 120 < row[-1].behind < long
    boss_engine.move_to(run, 700)
    assert [s.behind for s in front] == before  # the front doesn't move back
    assert [s.behind for s in boss_engine.riding(run)] == pytest.approx(in_line(run))
    assert row[-1].behind == pytest.approx(long - sum(SPACING[s.mineral_id] for s in lost))
    assert boss_engine.riding(run) == front + behind  # nobody overtakes


def test_closing_up_does_not_depend_on_how_often_the_snake_is_moved():
    # The frontend moves it every frame, the backend only when something happens.
    a, b = snake_run(), snake_run()
    for run in (a, b):
        for s in [boss_engine.riding(run)[k] for k in (2, 3, 9, 14)]:
            run.items.remove(s)
    for k in range(1, 61):
        boss_engine.move_to(a, k)
    boss_engine.move_to(b, 60)
    assert [s.behind for s in boss_engine.riding(a)] == pytest.approx([s.behind for s in boss_engine.riding(b)])


def test_eating_a_rock_makes_it_a_stone_longer():
    run = snake_run()
    for s in boss_engine.riding(run)[3:6]:
        run.items.remove(s)
    boss_engine.move_to(run, 800)
    tail = boss_engine.riding(run)[-1]
    rock = put_food_at(run, 860)
    meal = game_engine.boss_eats(run, rock.id, content, boss_at=805)
    assert meal.destroyed == [rock.id] and not food(run)
    grown = meal.spawned[0]
    assert grown.mineral_id == SNAKE.layers[-1].plate  # a light one, at the tail
    assert boss_engine.riding(run)[-1] is grown and len(stones(run)) == STONES - 2
    assert grown.behind == pytest.approx(tail.behind + SPACING[tail.mineral_id])


def test_it_never_grows_past_its_full_length():
    run = snake_run()
    rock = put_food_at(run, 300)
    meal = game_engine.boss_eats(run, rock.id, content, boss_at=290)
    assert meal.destroyed == [rock.id] and meal.spawned == [] and len(stones(run)) == STONES


def test_it_only_eats_what_it_has_reached():
    run = snake_run()
    rock = put_food_at(run, 900)
    with pytest.raises(BossRuleError, match="isn't there"):
        game_engine.boss_eats(run, rock.id, content, boss_at=600)
    with pytest.raises(BossRuleError, match="doesn't eat"):
        game_engine.boss_eats(run, barrels(run)[0].id, content, boss_at=600)
    run.items.remove(rock)  # a blast got it a moment before
    meal = game_engine.boss_eats(run, rock.id, content, boss_at=890)
    assert meal.destroyed == [] and meal.spawned == []


def test_a_stunned_snake_neither_eats_nor_dashes():
    run = snake_run()
    for s in stones(run)[SNAKE.expose_at :]:
        run.items.remove(s)
    rock = put_food_at(run, 300)
    meal = game_engine.boss_eats(run, rock.id, content, boss_at=290)
    assert meal.destroyed == [] and len(stones(run)) == SNAKE.expose_at and rock in run.items
    for action in ("rocks", "dash"):
        run.boss.actions_done = SNAKE.actions.index(action)
        assert game_engine.boss_action(run, content).action == "throw"


def test_bad_snakes_are_rejected():
    data = SNAKE.model_dump()
    with pytest.raises(ValueError, match="expose_at"):
        Boss.model_validate({**data, "expose_at": STONES})
    with pytest.raises(ValueError, match="spacing"):
        Boss.model_validate({**data, "layers": [{**layer, "spacing": 0} for layer in data["layers"]]})
    with pytest.raises(ValueError, match="only snakes"):
        Boss.model_validate({**data, "snake": None})
    with pytest.raises(ValueError, match="eating"):
        Boss.model_validate({**data, "actions": ["regrow"]})
    with pytest.raises(ValueError, match="spit"):
        Boss.model_validate({**data, "throw_rocks": [FOOD]})


def test_snake_level_over_the_api():
    client = TestClient(app)
    run = client.post("/game/runs", json={"seed": 4, "practice": {"level": 10, "build": "none"}}).json()
    url = f"/game/runs/{run['run_id']}"
    snake = run["boss"]["snake"]
    assert len(snake["path"]) > 100 and snake["travelled"] == 0
    barrel = next(i for i in run["items"] if i["mineral_id"] == "tnt_barrel")
    assert client.post(f"{url}/boss", json={"boss_at": 120.5}).json()["action"] == "rocks"
    rock = next(i for i in run["items"] if i["mineral_id"] == FOOD)
    assert client.post(f"{url}/eat", json={"item_id": rock["id"], "boss_at": 121}).status_code == 400  # far away
    assert client.post(f"{url}/explode", json={"item_id": barrel["id"], "boss_at": 640}).status_code == 200
    assert client.get(url).json()["boss"]["snake"]["travelled"] == 640
    assert client.post(f"{url}/boss", json={"boss_at": -1}).status_code == 422
    assert client.post(f"{url}/boss").status_code == 200  # older clients send no body
