"""Register 4 (achievements) and achievement-locked trinkets."""

import re
from collections import Counter
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.engine import game_engine
from app.main import app
from app.schemas.achievement import STATS, Achievement
from app.services.content import load_achievements, load_trinkets
from tests.test_game_engine import content, make_run

client = TestClient(app)
FRONTEND_TRACKER = Path(__file__).resolve().parents[2] / "frontend" / "src" / "game" / "achievements.ts"


def rule(**kw) -> dict:
    base = {"id": "x", "name": "X", "description": "d", "category": "fun", "status": "live", "stat": "snake_bites", "scope": "level", "goal": 3}
    return base | kw


def test_register_loads_and_every_stat_is_known():
    entries = load_achievements()
    assert entries
    assert all(a.stat in STATS for a in entries)


def test_rules_are_validated():
    Achievement(**rule())
    with pytest.raises(ValidationError, match="unknown stat"):
        Achievement(**rule(stat="dragons_slain"))
    with pytest.raises(ValidationError, match="per level"):
        Achievement(**rule(compare="at_most"))  # at_most must be checked when a level is passed
    with pytest.raises(ValidationError, match="per level"):
        Achievement(**rule(compare="at_most", when="level_passed", scope="run"))
    with pytest.raises(ValidationError, match="above 0"):
        Achievement(**rule(goal=0))
    Achievement(**rule(stat="rocks_collected", compare="at_most", when="level_passed", goal=0))


def test_locked_trinkets_name_real_live_achievements():
    live = {a.id for a in load_achievements() if a.status == "live"}
    locked = [t for t in load_trinkets() if t.unlocked_by]
    assert locked, "at least one trinket should be an achievement reward"
    for t in locked:
        assert t.unlocked_by in live


def test_locked_trinkets_only_drop_once_unlocked():
    locked = next(t for t in content.trinkets if t.unlocked_by)
    run = make_run([])
    assert locked not in game_engine.trinket_pool(run, content)
    run.unlocked = [locked.unlocked_by]
    assert locked in game_engine.trinket_pool(run, content)
    run.trinkets.append(locked.id)
    assert locked not in game_engine.trinket_pool(run, content)  # owned trinkets never drop twice


def test_create_run_takes_unlocked_achievements_and_ignores_unknown_ones():
    a = load_achievements()[0].id
    res = client.post("/game/runs", json={"seed": 3, "achievements": [a, "made_up", a]})
    assert res.status_code == 201
    assert res.json()["unlocked"] == [a]
    assert client.post("/game/runs", json={"seed": 3}).json()["unlocked"] == []


def test_config_endpoint_lists_achievements():
    res = client.get("/config/achievements?status=live")
    assert res.status_code == 200
    assert {a["id"] for a in res.json()} == {a.id for a in load_achievements() if a.status == "live"}


def test_frontend_tracker_knows_the_same_stats():
    """The frontend counts the stats; its list must match the backend's (names and kinds)."""
    source = FRONTEND_TRACKER.read_text(encoding="utf-8")
    block = re.search(r"export const STATS = \{(.*?)\n\}", source, re.S)
    assert block, "STATS table not found in frontend/src/game/achievements.ts"
    frontend = dict(re.findall(r"(\w+):\s*\"(sum|max|distinct)\"", block.group(1)))
    assert frontend == STATS


def test_forty_seven_live_achievements_in_every_category():
    live = [a for a in load_achievements() if a.status == "live"]
    assert len(live) == 47
    assert {a.category for a in live} == {"progress", "skill", "build", "boss", "fun"}


def test_every_category_fits_on_its_page():
    """The Achievements screen shows two columns of five."""
    per_category = Counter(a.category for a in load_achievements() if a.status == "live")
    assert max(per_category.values()) <= 10


def test_rewards_name_the_trinket_they_unlock():
    by_id = {a.id: a for a in load_achievements()}
    for t in load_trinkets():
        if t.unlocked_by:
            assert t.name in by_id[t.unlocked_by].reward, f"{t.unlocked_by} should say it unlocks {t.name}"
