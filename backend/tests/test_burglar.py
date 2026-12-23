"""Boss levels: the Nugget Burglar, a goblin who steals the gold on the field (app/engine/burglar.py)."""

import math

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.engine import boss_engine, burglar, game_engine
from app.engine.boss_engine import BossRuleError
from app.engine.level_engine import FIELD_AREA, item_reachable, reachable
from app.main import app
from app.schemas.boss import Boss
from app.services.content import game_content

content = game_content()
GOBLIN = next(b for b in content.bosses if b.id == "nugget_burglar")
SPEC = GOBLIN.burglar
TNT = content.minerals_by_id["tnt_barrel"]
SEEDS = range(12)


def goblin_run(seed: int = 7):
    return game_engine.new_practice_run("goblin", seed, content, GOBLIN.levels[0], build="none")


def him(run):
    return next(i for i in run.items if i.mineral_id == GOBLIN.heart)


def nuggets(run):
    return [i for i in run.items if content.minerals_by_id[i.mineral_id].category == "gold"]


def barrels(run):
    return [i for i in run.items if i.mineral_id == TNT.id]


def set_out(run):
    """Start a heist and return how far along the route the nugget he's after lies."""
    assert game_engine.boss_action(run, content).action == "heist"
    start, stop, _ = run.boss.burglar.route
    return math.dist(start, stop)


def test_the_lair_holds_only_him_his_burrows_some_nuggets_and_tnt():
    for seed in SEEDS:
        run = goblin_run(seed)
        assert len(nuggets(run)) == len(SPEC.nuggets)
        assert len(barrels(run)) == SPEC.barrels
        assert len(run.items) == 1 + len(SPEC.nuggets) + SPEC.barrels
        assert len(run.boss.burglar.holes) == len(burglar.BURROWS)
        assert run.boss.burglar.sack == SPEC.sack
        assert all(reachable(*hole) for hole in run.boss.burglar.holes)
        assert all(item_reachable(i) for i in nuggets(run) + barrels(run))


def test_every_barrel_stands_where_its_blast_reaches_him_at_a_nugget():
    reach = TNT.explosion_radius + content.minerals_by_id[GOBLIN.heart].radius
    for seed in SEEDS:
        run = goblin_run(seed)
        for b in barrels(run):
            assert min(math.hypot(b.x - n.x, b.y - n.y) for n in nuggets(run)) < reach


def test_heists_go_from_a_burrow_to_a_nugget_to_another_burrow():
    for seed in SEEDS:
        run = goblin_run(seed)
        for _ in range(12):
            set_out(run)
            state = run.boss.burglar
            start, stop, end = state.route
            assert start in state.holes and end in state.holes and start != end
            target = next(i for i in run.items if i.id == state.target)
            assert stop == (target.x, target.y)
            assert (him(run).x, him(run).y) == start
            assert len(barrels(run)) <= SPEC.max_barrels


def test_the_same_seed_gives_the_same_fight():
    a, b = goblin_run(5), goblin_run(5)
    for _ in range(4):
        set_out(a), set_out(b)
    assert a.items == b.items and a.boss == b.boss


def test_he_never_runs_out_of_heists():
    """Or he'd hide for good, and nobody could catch him."""
    run = goblin_run()
    for _ in range(200):
        assert game_engine.boss_action(run, content).action == "heist"


def test_he_steals_the_nugget_once_he_is_there():
    run = goblin_run()
    stop = set_out(run)
    target = run.boss.burglar.target
    with pytest.raises(BossRuleError, match="isn't there yet"):
        game_engine.burglar_steals(run, target, content, stop / 2)
    kind = next(i.mineral_id for i in run.items if i.id == target)
    assert game_engine.burglar_steals(run, target, content, stop).destroyed == [target]
    assert run.boss.burglar.sack == [*SPEC.sack, kind]
    assert target not in [i.id for i in run.items]
    assert game_engine.burglar_steals(run, target, content, stop).destroyed == []  # only once


def test_he_cannot_steal_what_you_took_first_or_what_he_was_not_after():
    run = goblin_run()
    stop = set_out(run)
    target = run.boss.burglar.target
    other = next(i for i in nuggets(run) if i.id != target)
    assert game_engine.burglar_steals(run, other.id, content, stop).destroyed == []
    game_engine.grab(run, target, content)
    assert game_engine.burglar_steals(run, target, content, stop).destroyed == []
    assert run.boss.burglar.sack == SPEC.sack
    for _ in range(20):  # nor does he set out after a nugget that's on your hook
        set_out(run)
        assert run.boss.burglar.target != target


def test_his_sack_only_holds_so_much():
    run = goblin_run()
    run.boss.burglar.sack = ["gold_small"] * SPEC.sack_max
    stop = set_out(run)
    assert game_engine.burglar_steals(run, run.boss.burglar.target, content, stop).destroyed == []
    assert len(run.boss.burglar.sack) == SPEC.sack_max


def test_a_hit_knocks_loot_out_of_his_sack():
    for seed in SEEDS:
        run = goblin_run(seed)
        stop = set_out(run)
        spilled = game_engine.burglar_hit(run, content, stop * 0.6).spawned
        assert len(spilled) == SPEC.hook_spills
        assert len(run.boss.burglar.sack) == len(SPEC.sack) - SPEC.hook_spills
        assert run.boss.burglar.target is None  # he forgets the nugget and runs
        for n in spilled:
            assert n in run.items
            assert item_reachable(n)
            assert FIELD_AREA.left <= n.x <= FIELD_AREA.right and FIELD_AREA.top <= n.y <= FIELD_AREA.bottom


def test_he_is_safe_in_a_burrow():
    run = goblin_run()
    assert game_engine.burglar_hit(run, content).spawned == []  # before his first heist
    set_out(run)
    assert game_engine.burglar_hit(run, content, 0).spawned == []
    assert game_engine.burglar_hit(run, content, burglar.length(run.boss.burglar)).spawned == []
    assert run.boss.burglar.sack == SPEC.sack


def test_a_blast_next_to_him_costs_him_more_and_one_far_away_nothing():
    run = goblin_run()
    stop = set_out(run)
    barrel = barrels(run)[0]
    barrel.x, barrel.y = run.boss.burglar.route[1][0] + 90, run.boss.burglar.route[1][1]
    far = barrels(run)[1]
    far.x, far.y = barrel.x, barrel.y - 400 if barrel.y > 650 else barrel.y + 400
    assert run.boss.burglar.sack == SPEC.sack
    game_engine.explode(run, far.id, content, stop)
    assert run.boss.burglar.sack == SPEC.sack
    game_engine.explode(run, barrel.id, content, stop)
    assert len(run.boss.burglar.sack) == len(SPEC.sack) - SPEC.blast_spills
    assert him(run)  # a blast never destroys him


def test_with_an_empty_sack_he_can_be_caught_and_steals_no_more():
    run = goblin_run()
    stop = set_out(run)
    with pytest.raises(BossRuleError, match="can't be taken yet"):
        game_engine.grab(run, him(run).id, content, stop)
    while run.boss.burglar.sack:
        assert game_engine.burglar_hit(run, content, stop).spawned
    assert boss_engine.heart_exposed(run)
    set_out(run)
    assert run.boss.burglar.target is None
    game_engine.grab(run, him(run).id, content, 100)
    res = game_engine.collect_item(run, him(run).id, content)
    assert res.boss_defeated and run.boss.defeated


def test_no_seed_can_dead_end():
    """Hits alone always empty his sack, however often he steals in between."""
    for seed in SEEDS:
        run = goblin_run(seed)
        heists = 0
        while not boss_engine.heart_exposed(run):
            stop = set_out(run)
            heists += 1
            if heists % 3 == 0 and run.boss.burglar.target is not None:
                game_engine.burglar_steals(run, run.boss.burglar.target, content, stop)
            else:
                game_engine.burglar_hit(run, content, stop * 0.7)
            assert heists < 30


def test_only_burglar_levels_have_a_burglar():
    run = game_engine.new_practice_run("golem", 1, content, 5, build="none")
    with pytest.raises(game_engine.GameRuleError, match="no burglar"):
        game_engine.burglar_hit(run, content)


@pytest.mark.parametrize("change", [{"burglar": None}, {"actions": ["rocks"]}])
def test_the_schema_catches_half_a_burglar(change):
    with pytest.raises(ValidationError):
        Boss(**{**GOBLIN.model_dump(), **change})


def test_the_endpoints():
    client = TestClient(app)
    run = client.post("/game/runs", json={"seed": 4, "practice": {"level": GOBLIN.levels[0], "build": "none"}}).json()
    url = f"/game/runs/{run['run_id']}"
    res = client.post(f"{url}/boss", json={}).json()
    assert res["action"] == "heist"
    start, stop, _ = res["burglar"]["route"]
    at = math.dist(start, stop)
    target = res["burglar"]["target"]
    assert client.post(f"{url}/steal", json={"item_id": target, "boss_at": 0}).status_code == 400
    stolen = client.post(f"{url}/steal", json={"item_id": target, "boss_at": at}).json()
    assert stolen["destroyed_ids"] == [target]
    assert len(stolen["burglar"]["sack"]) == len(SPEC.sack) + 1
    hit = client.post(f"{url}/hit", json={"boss_at": at + 5}).json()
    assert len(hit["spawned"]) == SPEC.hook_spills
    assert len(hit["burglar"]["sack"]) == len(SPEC.sack) + 1 - SPEC.hook_spills
