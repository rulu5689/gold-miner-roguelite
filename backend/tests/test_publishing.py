"""What the published game needs: the backend serving the built frontend, and a run store that can't fill up."""

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.engine import game_engine
from app.frontend import serve_frontend
from app.services.content import game_content
from app.services.run_store import InMemoryRunStore, RunNotFoundError


@pytest.fixture
def client(tmp_path):
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text("<title>One More Rock</title>")
    (tmp_path / "assets" / "index-abc123.js").write_text("let a = 1;" * 500)
    app = FastAPI()

    @app.get("/health")
    def health():
        return {"status": "ok"}

    serve_frontend(app, tmp_path)
    return TestClient(app)


def test_the_game_is_served_next_to_the_api(client):
    assert "One More Rock" in client.get("/").text
    assert client.get("/health").json() == {"status": "ok"}
    assert client.get("/nope").status_code == 404


def test_new_versions_show_up_at_once_and_hashed_files_are_kept(client):
    assert client.get("/").headers["cache-control"] == "no-cache"
    script = client.get("/assets/index-abc123.js")
    assert "immutable" in script.headers["cache-control"]
    assert script.headers["content-encoding"] == "gzip"
    missing = client.get("/assets/old.js")
    assert missing.status_code == 404 and "immutable" not in missing.headers.get("cache-control", "")


def run(run_id):
    return game_engine.new_run(run_id, 1, game_content())


def test_the_store_drops_the_runs_left_alone_longest():
    store = InMemoryRunStore(max_runs=2)
    store.save(run("a"))
    store.save(run("b"))
    store.get("a")  # still being played
    store.save(run("c"))
    assert len(store) == 2
    assert store.get("a").run_id == "a" and store.get("c").run_id == "c"
    with pytest.raises(RunNotFoundError):
        store.get("b")


def test_the_store_drops_idle_runs():
    now = [0.0]
    store = InMemoryRunStore(idle_seconds=100, clock=lambda: now[0])
    store.save(run("old"))
    now[0] = 90
    store.save(run("new"))
    now[0] = 150
    store.save(run("newest"))
    with pytest.raises(RunNotFoundError):
        store.get("old")
    assert store.get("new").run_id == "new"
