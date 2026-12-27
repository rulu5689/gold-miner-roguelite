"""What the published game needs: the backend serving the built frontend, and a run store that can't fill up."""

import struct
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.config import Settings, _database_url
from app.engine import game_engine
from app.frontend import serve_frontend
from app.main import create_app
from app.services.content import game_content
from app.services.run_store import RunNotFoundError, RunStore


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


def test_on_a_home_screen_it_opens_like_an_app():
    """Added to a phone's home screen, the game opens sideways without the browser's bars."""
    frontend = Path(__file__).parents[2] / "frontend"
    page = (frontend / "index.html").read_text()
    assert 'rel="apple-touch-icon" href="/icon-180.png"' in page and 'name="apple-mobile-web-app-capable" content="yes"' in page
    assert 'rel="manifest"' not in page  # Safari would read it before there's a save code to put in (ui/homeGuide.ts)
    app = FastAPI()
    serve_frontend(app, frontend / "public")  # Vite copies this folder as it is
    client = TestClient(app)
    manifest = client.get("/manifest.json")
    assert manifest.headers["content-type"].startswith("application/json")
    about = manifest.json()
    assert (about["orientation"], about["display"], about["display_override"][0]) == ("landscape", "standalone", "fullscreen")
    assert about["start_url"] == "/"
    for save, start in [("BCDF2345", "/?save=BCDF2345"), ("new", "/?save=new"), ("//evil.example", "/"), ("bcdf2345", "/"), ("BCDF2345&x=1", "/")]:
        assert client.get("/manifest.json", params={"save": save}).json() == about | {"start_url": start}
    for icon in [*about["icons"], {"src": "/icon-180.png", "sizes": "180x180"}]:
        png = client.get(icon["src"])
        assert png.status_code == 200 and png.headers["content-type"] == "image/png"
        assert "{}x{}".format(*struct.unpack(">II", png.content[16:24])) == icon["sizes"]


@pytest.mark.parametrize("published", [True, False])
def test_the_version_for_players_leaves_out_what_only_helps_development(tmp_path, published):
    (tmp_path / "index.html").write_text("<title>One More Rock</title>")
    client = TestClient(create_app(Settings(static_dir=str(tmp_path) if published else None)))
    for path in ("/docs", "/redoc", "/openapi.json", "/config/enhancements", "/config/themes"):
        assert client.get(path).status_code == (404 if published else 200), path
    practice = client.post("/game/runs", json={"seed": 1, "practice": {"level": 5}})
    assert practice.status_code == (403 if published else 201)
    # The game itself is complete in both
    for path in ("minerals", "upgrades", "trinkets?status=live", "transformations", "achievements?status=live", "levels", "bosses"):
        assert client.get(f"/config/{path}").status_code == 200, path
    run = client.post("/game/runs", json={"seed": 1})
    assert run.status_code == 201 and run.json()["level"] == 1


def run(run_id):
    return game_engine.new_run(run_id, 1, game_content())


def test_the_store_drops_the_runs_left_alone_longest():
    store = RunStore(max_runs=2)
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
    store = RunStore(idle_seconds=100, clock=lambda: now[0])
    store.save(run("old"))
    now[0] = 90
    store.save(run("new"))
    now[0] = 150
    store.save(run("newest"))
    with pytest.raises(RunNotFoundError):
        store.get("old")
    assert store.get("new").run_id == "new"


@pytest.mark.parametrize("pasted", ["{}", " {}\n", "'{}'", "psql '{}'", 'psql "{}"', "DATABASE_URL={}"])
def test_the_database_address_is_found_in_what_was_pasted(pasted):
    address = "postgresql://me:p%40ss@ep-a-pooler.us-west-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require"
    assert _database_url(pasted.format(address)) == address


def test_what_is_not_a_postgres_address():
    assert _database_url(" ") is None
    assert _database_url("sqlite:////my files/saves.db") == "sqlite:////my files/saves.db"
    with pytest.raises(ValueError) as error:
        _database_url("s3cret")
    assert "s3cret" not in str(error.value)
