"""Anonymous play statistics: what's kept, what the page makes of it, and who may see it."""

import json
import time

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app
from app.play_page import ago, duration
from app.schemas.visit import LevelPlayed, Visit
from app.services import database as db
from app.services import visit_service
from app.services.database import Database
from app.services.play_report import summarise

ANN, BOB = "a" * 16, "b" * 16
NOW = 1_800_000_000.0
DAY = 24 * 3600


@pytest.fixture
def database(tmp_path, monkeypatch):
    database = Database(f"sqlite:///{tmp_path / 'saves.db'}")
    monkeypatch.setattr(visit_service, "database", database)
    return database


@pytest.fixture
def client():
    return TestClient(create_app(Settings(static_dir=None)))


def level(n, result=None, run=1, **more):
    return {"run": run, "level": n, "result": result, "seconds": 50, "reached": 80, "extra": None, "caved": False, **more}


def body(player=ANN, visit="01234567", levels=(), **more):
    return {"player": player, "visit": visit, "age": 120, "seconds": 100, "device": "touch", "language": "ja", "levels": list(levels), **more}


def visit(*levels, day=0, seconds=600):
    return Visit(started_at=NOW + day * DAY, seconds=seconds, device="desktop", language="en", levels=[LevelPlayed(**one) for one in levels])


# --- Keeping it -------------------------------------------------------------------------------------


def test_the_last_word_about_a_visit_counts(database, client):
    assert client.put("/play/visit", json=body(levels=[level(1)])).status_code == 204
    assert client.put("/play/visit", json=body(levels=[level(1, "passed"), level(2)], seconds=130)).status_code == 204
    assert client.put("/play/visit", json=body(player=BOB, visit="89abcdef", levels=[level(1)])).status_code == 204
    kept = visit_service.visits()
    assert {player: [v.seconds for v in visits] for player, visits in kept.items()} == {ANN: [130], BOB: [100]}
    assert [one.result for one in kept[ANN][0].levels] == ["passed", None]
    assert abs(kept[ANN][0].started_at - (time.time() - 120)) < 5


def test_nothing_about_who_it_is_is_kept(database, client):
    client.put("/play/visit", json=body(levels=[level(1, "lost", extra=2, caved=True)]), headers={"X-Forwarded-For": "203.0.113.9", "User-Agent": "Secret Browser"})
    ((player, data),) = database.load_visits()
    assert player == ANN
    assert set(json.loads(data)) == {"started_at", "seconds", "device", "language", "levels"}


def test_forgotten_means_gone(database, client):
    for player, number in ((ANN, "00000001"), (ANN, "00000002"), (BOB, "00000003")):
        client.put("/play/visit", json=body(player=player, visit=number, levels=[level(1)]))
    assert client.post("/play/forget", json={"player": ANN}).status_code == 204
    assert list(visit_service.visits()) == [BOB]


@pytest.mark.parametrize(
    "wrong",
    [{"player": "%"}, {"player": "<script>"}, {"visit": "1"}, {"device": "fridge"}, {"language": "<b>"}, {"seconds": -1}, {"levels": [level(0)]}, {"levels": [level(1)] * 301}],
)
def test_nonsense_stays_out(database, client, wrong):
    assert client.put("/play/visit", json=body(**wrong)).status_code == 422
    assert visit_service.visits() == {}


def test_it_cant_fill_up_the_database(database, monkeypatch):
    monkeypatch.setattr(db, "MAX_VISITS", 3)
    monkeypatch.setattr(db, "CLEAN_EVERY_SECONDS", 0)
    for i in range(8):
        database.save_visit(ANN, f"{i:08x}", "{}")
    assert len(database.load_visits()) == 3


def test_notes_from_another_version_are_skipped(database):
    database.save_visit(ANN, "00000001", '{"seconds": "many"}')
    assert visit_service.visits() == {}


def test_without_a_database_the_game_just_plays_on(client, monkeypatch):
    monkeypatch.setattr(visit_service, "database", None)
    assert client.put("/play/visit", json=body()).status_code == 503
    assert client.get("/play/report").status_code == 503


# --- Making sense of it ------------------------------------------------------------------------------


def test_every_player_in_one_line():
    report = summarise({
        ANN: [visit(level(1, "passed"), level(2, "lost"), level(1, "lost", run=2)), visit(level(1, "passed", run=1), level(2), day=3, seconds=900)],
        BOB: [visit(level(1, "lost"), seconds=60)],
    })
    ann, bob = report.players  # the one seen last comes first
    assert (ann.visits, ann.days, ann.seconds, ann.runs, ann.best_level, ann.came_back) == (2, 2, 1500, 3, 2, True)
    assert (ann.losses, ann.went_again) == (2, 1)  # the second loss ended the visit
    assert (ann.last.level, ann.last.result) == (2, None)
    assert (bob.losses, bob.went_again, bob.came_back) == (1, 0, False)
    assert (report.came_back, report.losses, report.went_again, report.median_seconds) == (1, 3, 1, 780)


def test_a_run_from_an_earlier_visit_isnt_a_new_one():
    ((ann),) = summarise({ANN: [visit(level(1, "passed")), visit(level(2, "passed", run=0), level(3, run=0))]}).players
    assert (ann.runs, ann.best_level) == (1, 3)


def test_where_people_stop():
    report = summarise({
        ANN: [visit(level(1, "passed"), level(2, "lost"), level(1, "passed", run=2), level(2, "lost", run=2))],
        BOB: [visit(level(1, "passed"), level(2, "passed"), level(3))],
    })
    assert [(row.level, row.players, row.passed, row.lost, row.last_here) for row in report.levels] == [(1, 2, 3, 0, 0), (2, 2, 1, 2, 1), (3, 1, 0, 0, 1)]


def test_one_more_rock():
    rock = summarise({ANN: [visit(level(1, "passed", extra=0), level(2, "passed", extra=3), level(3, "passed", extra=1, caved=True), level(5, "passed"))]}).rock
    assert (rock.asked, rock.risked, rock.throws, rock.caved) == (3, 2, 4, 1)


def test_words_for_times():
    assert [duration(s) for s in (12, 90, 3540, 7500)] == ["12 s", "2 min", "59 min", "2 h 5 min"]
    assert [ago(NOW - hours * 3600, NOW) for hours in (0, 5, 30, 72)] == ["in the last hour", "5 h ago", "yesterday", "3 days ago"]


# --- The page ------------------------------------------------------------------------------------------


def test_the_page_shows_it(database, client):
    assert "Nobody yet" in client.get("/play/report").text
    client.put("/play/visit", json=body(levels=[level(1, "passed", extra=1), level(2, "lost", reached=64)]))
    shown = client.get("/play/report?days=7")
    assert shown.headers["cache-control"] == "no-store"
    assert "Lost level 2 with 64% of the target" in shown.text
    assert "Risked one more rock 1 of 1 times" in shown.text
    assert "aaaaaa" in shown.text and ANN not in shown.text
    assert client.get("/play/report?days=8").status_code == 422


def test_online_only_with_the_password(database, tmp_path):
    (tmp_path / "index.html").write_text("game")
    online = lambda password: TestClient(create_app(Settings(static_dir=str(tmp_path), report_password=password)))  # noqa: E731
    assert online(None).get("/play/report").status_code == 404
    client = online("long and secret")
    assert client.put("/play/visit", json=body(levels=[level(1)])).status_code == 204  # players need none
    for auth in (None, ("me", "wrong"), ("me", "")):
        refused = client.get("/play/report", auth=auth)
        assert refused.status_code == 401 and "WWW-Authenticate" in refused.headers
    assert client.get("/play/report", auth=("me", "long and secret")).status_code == 200


def test_the_password_isnt_printed():
    assert "hush" not in repr(Settings(report_password="hush"))
