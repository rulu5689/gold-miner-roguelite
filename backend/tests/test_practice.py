"""Practice runs: play one chosen level."""

import pytest
from fastapi.testclient import TestClient

from app.engine import game_engine
from app.engine.game_engine import GameRuleError
from app.engine.level_engine import pick_archetype
from app.engine.typical import typical_upgrades
from app.main import app
from app.services.content import game_content

content = game_content()
plan = content.levels
client = TestClient(app)


def test_practice_starts_on_the_chosen_level_as_if_you_reached_it():
    run = game_engine.new_practice_run("p", 1, content, level=5)
    assert run.practice and run.level == 5 and run.status == "playing"
    assert run.target == plan.target(5) and run.money == plan.target(4)
    assert run.target - run.money == plan.quota(5)
    assert run.upgrades == typical_upgrades(5)


def test_practice_can_use_a_plain_hook():
    assert game_engine.new_practice_run("p", 1, content, level=5, build="none").upgrades == {}


def test_practice_uses_a_pre_tested_field_of_the_chosen_theme():
    for theme in ("rockfall", "gem_cave", "classic"):
        for seed in range(5):
            run = game_engine.new_practice_run("p", seed, content, level=6, archetype_id=theme)
            assert run.archetype == theme
    # With no theme chosen, the field is one from the pool
    run = game_engine.new_practice_run("p", 3, content, level=4)
    pool_items = [game_engine.new_field(s, 4, content, use_pool=False) for s in plan.seed_pool[4]]
    assert run.items in pool_items


def test_a_theme_the_pool_lacks_is_still_used():
    """Past the pool (or a theme it has no field for), the field is generated with that theme."""
    level = max(plan.seed_pool) + 2
    run = game_engine.new_practice_run("p", 9, content, level=level, archetype_id="powder_keg")
    assert run.archetype == "powder_keg"


def test_bad_themes_are_refused():
    with pytest.raises(GameRuleError, match="Unknown theme"):
        game_engine.new_practice_run("p", 1, content, level=3, archetype_id="lava_lake")
    with pytest.raises(GameRuleError, match="starts at level"):
        game_engine.new_practice_run("p", 1, content, level=1, archetype_id="powder_keg")


def test_practice_ends_after_one_level_pass_or_fail():
    run = game_engine.new_practice_run("p", 1, content, level=3)
    run.money = run.target
    end = game_engine.finish_level(run, content)
    assert end.passed and run.status == "game_over" and run.level == 3
    run = game_engine.new_practice_run("p", 1, content, level=3)
    assert not game_engine.finish_level(run, content).passed and run.status == "game_over"


def test_practice_through_the_api():
    res = client.post("/game/runs", json={"practice": {"level": 4, "archetype": "rockfall", "build": "none"}})
    assert res.status_code == 201
    body = res.json()
    assert body["practice"] and body["level"] == 4 and body["archetype"] == "rockfall" and body["upgrades"] == {}
    assert client.post("/game/runs", json={"practice": {"level": 1, "archetype": "powder_keg"}}).status_code == 400
    assert client.post("/game/runs", json={"practice": {"level": 0}}).status_code == 422
    themes = client.get("/config/themes").json()
    assert {t["id"] for t in themes} >= {"classic", "rockfall"}
    assert pick_archetype(1, 1, content.design.archetypes) is not None
