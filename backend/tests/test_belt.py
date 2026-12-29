"""Boss levels: Big Gus, a furnace robot fed by a conveyor belt (app/engine/belt.py)."""

import math
import random

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.engine import belt, boss_engine, game_engine
from app.engine.boss_engine import BossRuleError
from app.engine.level_engine import FIELD_AREA, reachable
from app.main import app
from app.schemas.boss import Boss
from app.schemas.run import RunState
from app.services.content import game_content

content = game_content()
GUS = next(b for b in content.bosses if b.id == "big_gus")
SPEC = GUS.belt
G, R, C = "belt_gold", "belt_rock", "belt_coal"
KINDS = {"G": G, "R": R, "C": C}
SEEDS = range(12)


def gus_run(load: str | None = None, seed: int = 7, upgrades: dict[str, int] | None = None):
    """A fight; `load`: what's on the belt, the piece nearest the furnace first."""
    run = game_engine.new_practice_run("gus", seed, content, GUS.levels[0], build="none")
    run.upgrades = dict(upgrades or {})
    game_engine._recompute(run, content)
    if load is not None:
        run.items = [i for i in run.items if i.behind is None and i.mineral_id != "tnt_barrel"]
        for k, letter in enumerate(load):
            [piece] = belt.new_items(run, content, KINDS[letter], [(900, 600)], exact=True)
            piece.behind = k * SPEC.spacing
        belt.move_to(run)
    return run


def seen(run) -> str:
    return "".join(next(k for k, m in KINDS.items() if m == i.mineral_id) for i in belt.row(run))


def pull(run, at: int):
    piece = belt.row(run)[at]
    game_engine.grab(run, piece.id, content)
    return piece


def burst(run, at: int):
    return game_engine.belt_burst(run, belt.row(run)[at].id, content)


def to_the_furnace(run):
    """Run the belt until the front piece falls in."""
    state = run.boss.belt
    front = belt.row(run)[0]
    return front, game_engine.boss_eats(run, front.id, content, belt.length(state) + front.behind)


def test_his_den_holds_only_him_his_belt_and_a_barrel():
    for seed in SEEDS:
        run = gus_run(seed=seed)
        assert len(belt.row(run)) == SPEC.pieces
        assert len(run.items) == SPEC.pieces + 1 + SPEC.barrels
        assert not boss_engine.heart_exposed(run)
        assert not any(run_of_three(seen(run)))


def run_of_three(row: str):
    return [a == b == c for a, b, c in zip(row, row[1:], row[2:])]


def test_it_comes_both_ways_round_and_never_the_same():
    runs = [gus_run(seed=seed) for seed in SEEDS]
    assert {run.boss.belt.mirrored for run in runs} == {True, False}
    assert all((run.boss.x < 936) == run.boss.belt.mirrored for run in runs)
    assert len({seen(run) for run in runs}) > len(SEEDS) / 2


def test_the_hook_reaches_the_furnace_and_nearly_all_of_the_belt():
    for seed in SEEDS:
        run = gus_run(seed=seed)
        assert reachable(run.boss.x, run.boss.y)
        state, total = run.boss.belt, belt.length(run.boss.belt)
        lower = math.dist(*state.path[:2])
        for s in range(0, int(total), 10):
            x, y = belt.place(state, s)
            assert FIELD_AREA.left < x < FIELD_AREA.right and FIELD_AREA.top < y < FIELD_AREA.bottom
            if s <= lower or s >= lower + state.tunnel + 130:
                assert reachable(x, y), (s, x, y)


def test_the_belt_runs_from_the_pit_through_the_tunnel_to_the_furnace():
    state = gus_run().boss.belt
    a, b, c, d = state.path
    lower = math.dist(a, b)
    assert belt.place(state, -50) == a and belt.place(state, 0) == a
    assert belt.place(state, lower) == b and belt.place(state, lower + state.tunnel) == pytest.approx(c)
    assert belt.place(state, belt.length(state)) == pytest.approx(d)
    assert belt.place(state, 99999) == pytest.approx(d)


def test_pieces_ride_along_and_never_backwards():
    run = gus_run()
    front, last = belt.row(run)[0], belt.row(run)[-1]
    before = (front.x, last.x)
    start = run.boss.belt.travelled
    belt.move_to(run, start + 100)
    assert abs(front.x - before[0]) > 80 and abs(last.x - before[1]) > 80
    assert (front.x > before[0]) != (last.x > before[1])  # one stretch runs this way, the other that way
    belt.move_to(run, start)
    assert run.boss.belt.travelled == start + 100


def test_the_ones_behind_a_gap_roll_up_and_the_ones_before_it_stay():
    run = gus_run("GRCGRC")
    ahead, behind = belt.row(run)[1], belt.row(run)[3]
    x, y = ahead.x, behind.behind
    pull(run, 2)
    belt.move_to(run)
    assert ahead.x == x and behind.behind == y - SPEC.spacing
    pull(run, 0)  # nothing rolls up to the furnace: the front piece bought you some time
    belt.move_to(run)
    assert ahead.x == x and belt.row(run)[0] is ahead


def test_three_alike_burst_when_they_meet():
    run = gus_run("RGRGGC")
    money = run.money
    pull(run, 2)
    assert seen(run) == "RGGGC"
    gone = burst(run, 2)
    assert len(gone.destroyed) == 3 and seen(run) == "RC"
    assert gone.paid == 3 * content.minerals_by_id[G].value and run.money == money + gone.paid


def test_gold_that_bursts_is_worth_more_with_your_bonuses():
    run = gus_run("GGRG")
    run.value_mult = 0.5
    pull(run, 2)
    assert burst(run, 0).paid == 3 * 1.5 * content.minerals_by_id[G].value


def test_two_alike_do_not_burst_and_neither_does_what_the_hook_has():
    run = gus_run("RGRGC")
    pull(run, 2)
    assert burst(run, 1).destroyed == [] and seen(run) == "RGGC"
    run = gus_run("GGRGC")
    hooked = belt.row(run)[0]
    pull(run, 0), pull(run, 1)
    assert burst(run, 0).destroyed == [] and hooked in run.items


def test_a_burst_can_set_off_the_next_one():
    run = gus_run("CRRGRGGRC")
    pull(run, 4)
    burst(run, 3)
    assert seen(run) == "CRRRC"
    burst(run, 1)
    assert seen(run) == "CC"


def test_burning_coal_takes_a_piece_on_either_side_along():
    run = gus_run("RGCCRCGR")
    pull(run, 4)
    gone = burst(run, 3)
    assert len(gone.destroyed) == 5 and seen(run) == "RR"
    assert gone.paid == 2 * content.minerals_by_id[G].value
    run = gus_run("CRCCG")  # at the end of the row there may be nothing to take
    pull(run, 1)
    burst(run, 0)
    assert seen(run) == ""


def test_what_he_eats_brings_more():
    run = gus_run("GRCGRCGRCGRC")
    front, meal = to_the_furnace(run)
    assert meal.destroyed == [front.id] and len(meal.spawned) == SPEC.refill
    assert len(belt.row(run)) == 11 + SPEC.refill
    pit = run.boss.belt.path[0]
    assert all((i.x, i.y) == pit for i in meal.spawned)  # they come out of the pit...
    belt.move_to(run)
    assert [i.id for i in belt.row(run)[-SPEC.refill :]] == [i.id for i in meal.spawned]  # ... and join the end
    gaps = [b.behind - a.behind for a, b in zip(belt.row(run), belt.row(run)[1:])]
    assert gaps == pytest.approx([SPEC.spacing] * len(gaps))


def test_the_belt_is_never_overloaded_and_new_ones_never_burst_by_themselves():
    for seed in SEEDS:
        run = gus_run(seed=seed)
        for _ in range(30):
            to_the_furnace(run)
        assert len(belt.row(run)) == SPEC.max_pieces
        assert not any(run_of_three(seen(run)))


def test_he_only_eats_what_has_arrived():
    run = gus_run("GRCGRCGRC")
    with pytest.raises(BossRuleError):
        game_engine.boss_eats(run, belt.row(run)[0].id, content)
    with pytest.raises(BossRuleError):  # not the front one
        game_engine.boss_eats(run, belt.row(run)[1].id, content, 99999)
    piece = pull(run, 0)
    assert game_engine.boss_eats(run, piece.id, content, 99999).destroyed == []  # the hook was faster


def test_the_core_can_be_taken_once_his_fire_is_out():
    run = gus_run("GRGRGC")
    core = next(i for i in run.items if i.mineral_id == GUS.heart)
    assert len(belt.row(run)) == GUS.expose_at + 1
    with pytest.raises(BossRuleError):
        game_engine.grab(run, core.id, content)
    pull(run, 5)
    assert boss_engine.heart_exposed(run)
    front = belt.row(run)[0]
    assert game_engine.boss_eats(run, front.id, content, 99999).destroyed == []  # no fire, no appetite
    game_engine.grab(run, core.id, content)
    assert run.boss.defeated
    won = game_engine.collect_item(run, core.id, content)
    assert won.boss_defeated and won.value == core.value and won.trinket


def test_what_he_does():
    run = gus_run()
    for action in GUS.actions * 3:
        run.boss.actions_done = GUS.actions.index(action)
        result = game_engine.boss_action(run, content)
        assert result.action in (action, "throw", "none")
        for new in result.spawned:
            assert reachable(new.x, new.y)
            pieces = [i for i in belt.row(run) if math.dist((i.x, i.y), (new.x, new.y)) < i.radius + new.radius + 8]
            assert not pieces
    kinds = [i.mineral_id for i in run.items]
    assert kinds.count("tnt_barrel") <= SPEC.max_barrels and kinds.count("rock_small") <= SPEC.max_cinders
    for piece in belt.row(run)[GUS.expose_at :]:
        run.items.remove(piece)
    assert game_engine.boss_action(run, content).action == "none"  # out like a light


def test_tnt_above_the_belt_blows_the_rocks_off_it():
    for seed in SEEDS:
        run = gus_run(seed=seed)
        tnt = next(i for i in run.items if i.mineral_id == "tnt_barrel")
        state = run.boss.belt
        lower = math.dist(*state.path[:2]) + state.tunnel
        along = lower + abs(tnt.x - state.path[2][0]) * math.dist(*state.path[2:]) / abs(state.path[3][0] - state.path[2][0])
        front = belt.row(run)[0]
        rocks = [i for i in belt.row(run) if i.mineral_id != G]
        belt.move_to(run, max(state.travelled, along + 3 * SPEC.spacing + front.behind))
        blast = game_engine.explode(run, tnt.id, content)
        assert 1 <= len(blast.destroyed) <= 4 and set(blast.destroyed) <= {i.id for i in rocks}


def test_a_phoenix_turns_a_rock_into_gold_where_it_is():
    run = gus_run("CGGRC", upgrades={"phoenix": 1})
    rock = belt.row(run)[3]
    melted = game_engine.drill_item(run, rock.id, content)
    assert seen(run) == "CGGGC" and melted.spawned[0].behind == rock.behind and melted.spawned[0].replaces == rock.id
    burst(run, 3)
    assert seen(run) == "CC"


def test_a_drill_just_takes_it_out():
    run = gus_run("CGRGC", upgrades={"bore_drill": 1})
    assert game_engine.drill_item(run, belt.row(run)[2].id, content).spawned == []
    assert seen(run) == "CGGC"


def test_a_powder_keg_turns_what_it_breaks_into_gold():
    run = gus_run("GRCRG", upgrades={"special_delivery": 1})
    game_engine._start_level(run, content)
    keg = game_engine.use_active(run, "special_delivery", content).spawned[0]
    middle = belt.row(run)[2]
    keg.x, keg.y = middle.x, middle.y - 70
    game_engine.explode(run, keg.id, content)
    assert seen(run) == "GGGGG"


def test_pebble_leaves_its_nugget_under_the_belt():
    run = gus_run("CGRGC", upgrades={next(u.id for u in content.upgrades if u.effects.golem): 1})
    rock = belt.row(run)[2]
    y = rock.y
    [nugget] = game_engine.companion(run, "golem", rock.id, content).spawned
    assert nugget.behind is None and nugget.y > y + 60


def test_leaving_the_page_puts_what_was_hooked_under_the_belt():
    run = gus_run("CGRGC")
    piece = pull(run, 2)
    y = piece.y
    run = RunState.model_validate_json(run.model_dump_json())
    game_engine.resume(run, content)
    back = next(i for i in run.items if i.id == piece.id)
    assert not back.hooked and back.behind is None and back.y == y + belt.BELOW and seen(run) == "CGGC"


def test_what_lightning_pulls_off_leaves_a_gap_right_away_and_pays_when_it_arrives():
    run = gus_run("RGRGGC")
    pulled = belt.row(run)[2]
    game_engine.belt_unload(run, [pulled.id], boss_at=run.boss.belt.travelled + 5)
    assert seen(run) == "RGGGC"
    assert len(burst(run, 1).destroyed) == 3 and seen(run) == "RC"
    assert game_engine.collect_item(run, pulled.id, content).value > 0
    game_engine.belt_unload(run, [9999])  # something else was faster: never mind


def test_a_thunderbolts_treasure_leaves_a_gap_right_away_too():
    run = gus_run("RCGCCR", upgrades={"thunderbolt": 1})
    game_engine._start_level(run, content)
    run.items = [i for i in run.items if i.behind is None]
    for k, letter in enumerate("RCGCCR"):
        [piece] = belt.new_items(run, content, KINDS[letter], [(900, 600)], exact=True)
        piece.behind = k * SPEC.spacing
    gold = belt.row(run)[2]
    game_engine.use_active(run, "thunderbolt", content, item_ids=[gold.id], boss_at=run.boss.belt.travelled)
    assert seen(run) == "RCCCR" and gold in run.items


def test_there_is_nothing_to_burst_elsewhere():
    run = game_engine.new_practice_run("golem", 7, content, 5, build="none")
    with pytest.raises(game_engine.GameRuleError):
        game_engine.belt_burst(run, run.items[0].id, content)


@pytest.mark.parametrize(
    "change",
    [
        {"actions": ["stomp"]},
        {"expose_at": 24},
        {"belt": SPEC.model_dump() | {"coal": "rock_small"}},
        {"belt": SPEC.model_dump() | {"max_pieces": 10}},
        {"layers": [{"plate": "golem_plate", "plates": 4, "ring_radius": 80}]},
    ],
)
def test_a_furnace_that_makes_no_sense_is_refused(change):
    with pytest.raises(ValidationError):
        Boss.model_validate(GUS.model_dump() | change)


def test_only_a_furnace_has_a_lever():
    golem = next(b for b in content.bosses if b.id == "rock_golem")
    with pytest.raises(ValidationError):
        Boss.model_validate(golem.model_dump() | {"actions": ["lever"]})


def test_over_the_api():
    client = TestClient(app)
    run = client.post("/game/runs", json={"seed": 3, "practice": {"level": 25, "build": "none"}}).json()
    url, state = f"/game/runs/{run['run_id']}", run["boss"]["belt"]
    row = sorted((i for i in run["items"] if i["behind"] is not None), key=lambda i: i["behind"])
    at = {"boss_at": state["travelled"] + 5}
    assert client.post(f"{url}/burst", json={"item_id": row[0]["id"], **at}).json()["destroyed_ids"] == []
    # play it out: pull whatever makes the most burst
    rng = random.Random(1)
    total = 0
    for _ in range(20):
        kinds = [i["mineral_id"] for i in row]
        best = max(range(len(row)), key=lambda k: (score(kinds, k), rng.random()))
        piece = row.pop(best)
        assert client.post(f"{url}/grab", json={"item_id": piece["id"], **at}).status_code == 200
        while row:
            three = next((k for k in range(1, len(row) - 1) if row[k - 1]["mineral_id"] == row[k]["mineral_id"] == row[k + 1]["mineral_id"]), None)
            if three is None:
                break
            res = client.post(f"{url}/burst", json={"item_id": row[three]["id"], **at}).json()
            assert len(res["destroyed_ids"]) >= 3
            row = [i for i in row if i["id"] not in res["destroyed_ids"]]
            total += res["paid"]
        if len(row) <= run["boss"]["expose_at"]:
            break
    core = next(i for i in run["items"] if i["mineral_id"] == "gus_core")
    assert client.post(f"{url}/grab", json={"item_id": core["id"], **at}).status_code == 200
    assert client.post(f"{url}/haul", json={"item_ids": [core["id"]], **at}).json()["items"][0]["boss_defeated"]
    assert total > 0


def score(kinds: list[str], k: int) -> int:
    left = kinds[:k] + kinds[k + 1 :]
    if not 0 < k < len(left) or left[k - 1] != left[k]:
        return 0
    a = b = k
    while a > 0 and left[a - 1] == left[k]:
        a -= 1
    while b < len(left) and left[b] == left[k]:
        b += 1
    return b - a
