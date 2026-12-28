"""Saved runs and save codes. Runs on SQLite; set TEST_DATABASE_URL to try another (empty!) database too."""

import json
import os
import time
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

from app.engine import boss_engine, burglar, game_engine
from app.main import app
from app.schemas.run import RunState
from app.services import database as db
from app.services import game_service, player_service
from app.services.content import game_content
from app.services.database import Database, StorageError
from app.services.run_store import RunNotFoundError, RunStore

client = TestClient(app)


@pytest.fixture(params=["sqlite", "other"])
def url(request, tmp_path):
    if request.param == "sqlite":
        return f"sqlite:///{tmp_path / 'saves.db'}"
    other = os.getenv("TEST_DATABASE_URL")
    if not other:
        pytest.skip("no TEST_DATABASE_URL")
    with create_engine(other.replace("postgresql://", "postgresql+psycopg://")).begin() as c:
        c.execute(text("DROP TABLE IF EXISTS runs"))
        c.execute(text("DROP TABLE IF EXISTS saves"))
    return other


def broken() -> Database:
    return Database("postgresql://nobody@127.0.0.1:1/none")


def new_run(level=None, seed=1):
    content = game_content()
    run = game_engine.new_practice_run(f"{seed:032x}", seed, content, level) if level else game_engine.new_run(f"{seed:032x}", seed, content)
    run.practice = False  # practice runs aren't saved
    return run


# --- Runs ------------------------------------------------------------------------------------------


@pytest.mark.parametrize("level", [None, 5, 10, 15])  # a normal level and every boss
def test_a_run_survives_a_restart(url, level):
    run = new_run(level)
    RunStore(Database(url)).save(run)
    again = RunStore(Database(url)).get(run.run_id)
    assert again == run and again is not run
    with pytest.raises(RunNotFoundError):
        RunStore(Database(url)).get("f" * 32)


@pytest.mark.parametrize("level", [5, 10, 15])
def test_a_boss_fight_survives_a_restart_at_any_point(tmp_path, level):
    """Attacks, blasts and grabs until the boss is beaten, saved and loaded after each."""
    content = game_content()
    database = Database(f"sqlite:///{tmp_path / 'saves.db'}")
    run = new_run(level, seed=3)

    def restart():
        nonlocal run
        RunStore(database).save(run)
        again = RunStore(database).get(run.run_id)
        assert again == run
        run = again

    boss = run.boss
    at = 0.0
    for _ in range(40):
        if boss_engine.heart_exposed(run):
            break
        if len(run.items) < 60:  # it would pile up rocks forever
            game_engine.boss_action(run, content, at)
        at = burglar.length(run.boss.burglar) / 2 if boss.burglar else at + 200
        if boss.burglar:
            game_engine.burglar_hit(run, content, at)
        else:
            guards = [i for i in run.items if i.mineral_id == boss.layers[-1].plate or i.behind]
            run.hook.max_lift_weight = 99
            game_engine.grab(run, guards[0].id, content, at)
            restart()
            game_engine.collect_item(run, guards[0].id, content, boss_at=at)
        restart()
    assert boss_engine.heart_exposed(run)
    heart = next(i for i in run.items if i.mineral_id == boss.heart)
    game_engine.grab(run, heart.id, content, at)
    restart()
    game_engine.collect_item(run, heart.id, content, boss_at=at)
    assert run.boss.defeated
    restart()
    assert game_engine.finish_level(run, content).passed
    restart()


def play(monkeypatch, fresh_store):
    """Two levels, grabbing what comes; `fresh_store()` is the store for each next call."""

    def call(fn, *args):
        monkeypatch.setattr(game_service, "store", fresh_store())
        return fn(*args)

    run = new_run(level=4, seed=7)
    game_service_store = fresh_store()
    game_service_store.save(run)
    seen = []
    for _ in range(2):
        content = game_content()
        for item in [i.model_copy() for i in call(game_service.get_run, run.run_id).items]:
            state = call(game_service.get_run, run.run_id)
            category = content.minerals_by_id[item.mineral_id].category
            if all(i.id != item.id for i in state.items) or item.weight > state.hook.max_lift_weight:
                continue
            if category == "explosive":
                seen.append(call(game_service.explode, run.run_id, item.id))
            elif category == "crystal":
                seen.append(call(game_service.shatter, run.run_id, item.id))
            elif category != "hazard":
                seen.append(call(game_service.grab, run.run_id, item.id))
                seen.append(call(game_service.collect, run.run_id, item.id))
        end = call(game_service.finish_level, run.run_id)
        assert end.passed  # everything on the field is worth more than the target
        seen.append(end.model_copy(deep=True))
        seen.append(call(game_service.choose_upgrade, run.run_id, end.run.upgrade_choices[0].id).model_copy(deep=True))
        if seen[-1].boss:
            break
    return [s.model_dump() for s in seen]


def test_restarting_after_every_action_changes_nothing(url, monkeypatch):
    store = RunStore()
    without = play(monkeypatch, lambda: store)
    database = Database(url)
    with_restarts = play(monkeypatch, lambda: RunStore(database))
    assert len(without) > 20 and with_restarts == without


def test_many_first_players_at_once(url):
    databases = [Database(url), Database(url)]  # two servers, as while a new version replaces the old one
    with ThreadPoolExecutor(20) as pool:
        list(pool.map(lambda i: databases[i % 2].save_run(f"r{i}", "{}"), range(60)))
    assert all(databases[0].load_run(f"r{i}") for i in range(60))


def test_finished_and_practice_runs_are_not_kept(url):
    store = RunStore(Database(url))
    run = new_run()
    store.save(run)
    run.status = "game_over"
    store.save(run)
    practice = new_run(seed=2)
    practice.practice = True
    store.save(practice)
    for r in (run, practice):
        assert store.get(r.run_id) is r  # still there until the restart
        with pytest.raises(RunNotFoundError):
            RunStore(Database(url)).get(r.run_id)


def test_old_runs_are_cleaned_up(url, monkeypatch):
    now = [1000.0]
    database = Database(url, clock=lambda: now[0])
    database.save_run("old", "{}")
    now[0] += db.KEEP_RUNS_SECONDS + 1
    database.save_run("new", "{}")
    assert database.load_run("old") is None and database.load_run("new") == "{}"
    monkeypatch.setattr(db, "MAX_RUNS", 2)
    for i in range(4):
        now[0] += db.CLEAN_EVERY_SECONDS
        database.save_run(f"r{i}", "{}")
    assert [database.load_run(k) is not None for k in ("new", "r0", "r1", "r2", "r3")] == [False, False, False, True, True]


def test_there_is_a_limit_to_the_save_codes(url, monkeypatch):
    now = [1000.0]
    database = Database(url, clock=lambda: now[0])
    monkeypatch.setattr(db, "MAX_SAVES", 2)
    for code in ("A", "B", "A", "C"):  # A is used again, so B is the oldest
        now[0] += db.CLEAN_EVERY_SECONDS
        database.save_player(code, "{}")
    assert [code for code in "ABC" if database.load_player(code)] == ["A", "C"]


def test_a_run_from_a_very_different_version_is_gone(url):
    database = Database(url)
    database.save_run("a" * 32, '{"level": "what"}')
    with pytest.raises(RunNotFoundError):
        RunStore(database).get("a" * 32)


def test_the_game_goes_on_without_the_database(monkeypatch):
    database = broken()
    store = RunStore(database)
    run = new_run()
    store.save(run)
    assert store.get(run.run_id) is run
    with pytest.raises(StorageError):  # not "not found": the run may well be there
        RunStore(database).get("f" * 32)
    monkeypatch.setattr(game_service, "store", RunStore(database))
    assert client.get(f"/game/runs/{'f' * 32}").status_code == 503


def forms(run: RunState) -> tuple[list[str], list[str]]:
    return run.transformations, list(run.upgrades)


def one_short_of_a_magnetron() -> RunState:
    run = new_run()
    for uid in ("magnetic_hook", "lodestone_core"):
        game_engine._gain_upgrade(run, uid, game_content())
    return run


class Moody:
    """A database that can be out of reach for a while."""

    def __init__(self, url: str) -> None:
        self.real, self.away = Database(url), False

    def __getattr__(self, name: str):
        if self.away and name in ("save_run", "delete_run", "load_run"):
            raise StorageError("away")
        return getattr(self.real, name)


def soon(true, seconds=5.0) -> bool:
    end = time.monotonic() + seconds
    while not true():
        if time.monotonic() > end:
            return False
        time.sleep(0.01)
    return True


def test_what_could_not_be_saved_is_saved_when_the_database_is_back(url):
    """Otherwise a restart of the server took back the enhancement you had just picked, and with it the transformation."""
    moody = Moody(url)
    store = RunStore(moody, retry_seconds=0.02)
    run = one_short_of_a_magnetron()
    store.save(run)
    moody.away = True
    game_engine._gain_upgrade(run, "orbiting_pebbles", game_content())
    store.save(run)
    assert "magnetron" in run.transformations and forms(RunStore(Database(url)).get(run.run_id)) != forms(run)
    moody.away = False  # nobody does anything, and still:
    assert soon(lambda: forms(RunStore(Database(url)).get(run.run_id)) == forms(run))


def test_a_server_that_shuts_down_saves_what_is_left(url, monkeypatch):
    moody = Moody(url)
    store = RunStore(moody, retry_seconds=3600)
    run, over = one_short_of_a_magnetron(), new_run(seed=2)
    store.save(run)
    store.save(over)
    moody.away = True
    game_engine._gain_upgrade(run, "orbiting_pebbles", game_content())
    over.status = "game_over"
    store.save(run)
    store.save(over)
    monkeypatch.setattr(game_service, "store", store)
    with TestClient(app):  # leaving this shuts the app down
        moody.away = False
    assert forms(RunStore(Database(url)).get(run.run_id)) == forms(run)
    with pytest.raises(RunNotFoundError):
        RunStore(Database(url)).get(over.run_id)


def test_shutting_down_without_a_database_does_not_take_forever(url):
    moody = Moody(url)
    moody.away = True
    store = RunStore(moody, retry_seconds=3600)
    store.save(new_run())
    store.close(pause=0)
    RunStore().close()


def test_an_old_state_never_replaces_a_newer_one(url):
    moody = Moody(url)
    store = RunStore(moody, retry_seconds=3600)
    run = new_run()
    moody.away = True
    store.save(run)
    stale = dict(store._unsaved)
    moody.away = False
    run.money = 777
    store.save(run)
    for run_id, data in stale.items():  # the retry was already on its way
        store._write(run_id, data, again=True)
    assert RunStore(Database(url)).get(run.run_id).money == 777


def test_the_database_is_tried_again_after_a_rest(url):
    now = [0.0]
    database = Database(url, clock=lambda: now[0])
    database.save_run("a", "1")
    good, database._engine = database._engine, broken()._engine
    with pytest.raises(StorageError):
        database.save_run("a", "2")
    database._engine = good
    with pytest.raises(StorageError):  # resting: fails without trying
        database.save_run("a", "3")
    now[0] += db.REST_SECONDS
    database.save_run("a", "4")
    assert database.load_run("a") == "4"


# --- Coming back to a run --------------------------------------------------------------------------


def test_resume_empties_the_hook():
    run = client.post("/game/runs", json={"seed": 9}).json()
    url = f"/game/runs/{run['run_id']}"
    gold = next(i for i in run["items"] if i["mineral_id"].startswith("gold"))
    client.post(f"{url}/grab", json={"item_id": gold["id"]})
    back = client.post(f"{url}/resume").json()
    assert not any(i["hooked"] for i in back["items"]) and any(i["id"] == gold["id"] for i in back["items"])
    assert client.post(f"{url}/collect", json={"item_id": gold["id"]}).status_code == 200


def test_resume_puts_the_burglar_in_his_burrow():
    run = new_run(level=15)
    him = next(i for i in run.items if i.mineral_id == run.boss.heart)
    game_engine.boss_action(run, game_content())
    game_engine.grab(run, next(i.id for i in run.items if burglar._is_nugget(i, game_content())), game_content(), burglar.length(run.boss.burglar) / 2)
    assert not burglar.hidden(run.boss.burglar)
    game_engine.resume(run, game_content())
    assert burglar.hidden(run.boss.burglar) and run.boss.burglar.target is None
    assert (him.x, him.y) == tuple(run.boss.burglar.route[2])


def test_what_left_the_game_leaves_saved_runs_too():
    run = client.post("/game/runs", json={"seed": 9}).json()
    state = game_service.store.get(run["run_id"])
    state.upgrades = {"an_upgrade_we_removed": 1, "lead_line": 1}
    state.trinkets, state.equipped = ["a_trinket_we_removed", "iron_winch"], ["a_trinket_we_removed", "iron_winch"]
    back = client.post(f"/game/runs/{run['run_id']}/resume")
    assert back.status_code == 200
    back = back.json()
    assert back["upgrades"] == {"lead_line": 1} and back["trinkets"] == back["equipped"] == ["iron_winch"]
    assert back["hook"]["aim_line"] == 1 and back["money"] == run["money"] and len(back["items"]) == len(run["items"])


def test_a_run_saved_with_an_effect_that_left_the_game_still_loads():
    from app.engine import game_engine
    from app.schemas.run import RunState

    run = game_engine.new_run("old", 9, game_content())
    run.money = run.target
    game_engine.finish_level(run, game_content())  # the cards on offer list every effect too
    data = run.model_dump(mode="json")
    assert data["upgrade_choices"]
    for effects in (data["effects"], *(card["effects"] for card in data["upgrade_choices"])):
        effects["feed_barrels"] = 1
    assert RunState.model_validate(data) == run
    data["effects"]["a_typo"] = 1
    with pytest.raises(ValueError):
        RunState.model_validate(data)


def test_a_saved_run_plays_by_todays_rules():
    run = new_run(level=6)
    run.upgrades = {"storm_cloud": 1}
    run.effects.storm_cloud = 1  # what it was when the run was saved
    saved = json.loads(run.model_dump_json())
    saved["items"][0]["charged"] = True  # lightning used to do that
    run = RunState.model_validate_json(json.dumps(saved))
    game_engine.resume(run, game_content())
    assert run.effects.storm_cloud == game_content().upgrades_by_id["storm_cloud"].effects.storm_cloud > 1


def test_a_removed_card_is_not_offered_any_more():
    run = client.post("/game/runs", json={"seed": 9}).json()
    state = game_service.store.get(run["run_id"])
    state.money = state.target
    offered = client.post(f"/game/runs/{run['run_id']}/finish-level").json()["run"]["upgrade_choices"]
    state.upgrade_choices[0] = state.upgrade_choices[0].model_copy(update={"id": "an_upgrade_we_removed"})
    back = client.post(f"/game/runs/{run['run_id']}/resume").json()
    assert [u["id"] for u in back["upgrade_choices"]] == [u["id"] for u in offered[1:]]


def test_boomerang_line_is_set_aside_and_wanderer_still_works():
    assert "boomerang_line" not in game_content().upgrades_by_id
    wanderer = next(t for t in game_content().transformations if t.id == "wanderer")
    assert len([m for m in wanderer.members if m in game_content().upgrades_by_id]) >= 2 * wanderer.needs


def test_runs_that_cannot_go_on_are_not_resumed():
    run = client.post("/game/runs", json={"seed": 9}).json()
    state = game_service.store.get(run["run_id"])
    state.items[0].mineral_id = "a_mineral_we_removed"
    assert client.post(f"/game/runs/{run['run_id']}/resume").status_code == 404
    state.items.pop(0)
    state.money = 0
    client.post(f"/game/runs/{run['run_id']}/finish-level")
    assert client.post(f"/game/runs/{run['run_id']}/resume").status_code == 404
    assert client.post("/game/runs/nope/resume").status_code == 404


# --- Save codes ------------------------------------------------------------------------------------

TALLY = {"values": {"throws": 3}, "sets": {"hook_forms": ["kraken"]}}
SAVE = {
    "profile": {"version": 1, "achievements": {"first_gold": 1766500000000}, "lifetime": {"throws": 12}, "seen": {"hook_forms": ["kraken"]}, "records": {"run:throws": 12}, "discovered": ["dynamite"]},
    "run": {"run_id": "a" * 32, "level": 4, "time_left": 31.5, "start_money": 5200, "boss_clock": 0, "rain_clock": 1.5, "level_tally": TALLY, "run_tally": TALLY, "saved_at": 1766500000000},
}


@pytest.fixture
def saves(tmp_path, monkeypatch):
    monkeypatch.setattr(player_service, "database", Database(f"sqlite:///{tmp_path / 'saves.db'}"))


def test_save_codes(saves):
    assert client.get("/player/saves").json() == {"available": True}
    code = client.post("/player/saves", json=SAVE).json()["code"]
    assert len(code) == player_service.CODE_LENGTH and set(code) <= set(player_service.ALPHABET)
    assert client.get(f"/player/saves/{code}").json() == SAVE
    typed = f"{code[:4].lower()}-{code[4:].lower()}"
    assert client.put(f"/player/saves/{typed}", json={**SAVE, "run": None}).status_code == 204
    assert client.get(f"/player/saves/{typed}").json() == {**SAVE, "run": None}
    assert client.post("/player/saves", json=SAVE).json()["code"] != code


def test_only_codes_we_gave_out_work(saves):
    assert client.get("/player/saves/BCDFGHJK").status_code == 404
    assert client.put("/player/saves/BCDFGHJK", json=SAVE).status_code == 404


def test_odd_saves_are_refused(saves):
    profile = SAVE["profile"]
    for bad in (
        {**SAVE, "profile": {**profile, "lifetime": {f"s{i}": 1 for i in range(501)}}},
        {**SAVE, "profile": {**profile, "discovered": ["x" * 65]}},
        {**SAVE, "profile": {**profile, "version": 2}},
        {**SAVE, "run": {**SAVE["run"], "run_id": "../etc"}},
        {**SAVE, "run": {**SAVE["run"], "time_left": -1}},
        {**SAVE, "profile": {**profile, "discovered": ["x" * 64] * 500}},  # each part fits, all of it is too much
    ):
        assert client.post("/player/saves", json=bad).status_code == 422


def test_a_save_with_everything_in_it_fits(saves):
    content = game_content()
    found = [x.id for x in (*content.upgrades, *content.trinkets, *content.transformations)]
    unlocked = {a["id"]: 1766500000000 for a in client.get("/config/achievements").json()}
    stats = {f"some_statistic_{i}": 123456789 for i in range(60)}
    tally = {"values": stats, "sets": {"hook_forms": found[-20:]}}
    profile = {"version": 1, "achievements": unlocked, "lifetime": stats, "seen": tally["sets"], "records": stats, "discovered": found}
    full = {"profile": profile, "run": {**SAVE["run"], "level_tally": tally, "run_tally": tally}}
    assert len(found) > 50 and len(unlocked) >= 30
    assert client.post("/player/saves", json=full).status_code == 201


def test_without_a_database_there_are_no_save_codes(monkeypatch):
    assert client.get("/player/saves").json() == {"available": False}
    assert client.post("/player/saves", json=SAVE).status_code == 503
    monkeypatch.setattr(player_service, "database", broken())
    assert client.post("/player/saves", json=SAVE).status_code == 503
