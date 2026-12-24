from fastapi.testclient import TestClient

from app.main import app
from app.services.content import minerals_by_id

client = TestClient(app)


def test_full_run_flow():
    run = client.post("/game/runs", json={"seed": 123}).json()
    assert run["level"] == 1 and run["money"] == 0 and run["target"] > 0 and run["items"]
    assert client.post("/game/runs", json={"seed": 123}).json()["items"] == run["items"]

    by_id = minerals_by_id()
    treasure = next(i for i in run["items"] if by_id[i["mineral_id"]].category != "explosive")
    res = client.post(f"/game/runs/{run['run_id']}/collect", json={"item_id": treasure["id"]})
    assert res.status_code == 200
    assert res.json()["value"] == treasure["value"] and res.json()["critical"] is False

    again = client.post(f"/game/runs/{run['run_id']}/collect", json={"item_id": treasure["id"]})
    assert again.status_code == 400

    result = client.post(f"/game/runs/{run['run_id']}/finish-level").json()
    assert result["passed"] is (treasure["value"] >= run["target"])


def test_equip_trinkets_endpoint():
    from app.services import game_service

    run = client.post("/game/runs", json={"seed": 5}).json()
    assert run["equipped"] == [] and run["trinket_slots"] == 3
    url = f"/game/runs/{run['run_id']}/trinkets"
    state = game_service.store.get(run["run_id"])
    state.trinkets, state.money = ["lucky_charm", "copper_coin"], state.target
    game_service.store.save(state)
    assert client.post(url, json={"trinket_ids": ["copper_coin"]}).status_code == 400  # mid-level
    client.post(f"/game/runs/{run['run_id']}/finish-level")
    after = client.post(url, json={"trinket_ids": ["copper_coin"]}).json()
    assert after["equipped"] == ["copper_coin"] and after["value_mult"] > 0
    assert client.post(url, json={"trinket_ids": ["hourglass"]}).status_code == 400  # not owned
    assert client.post("/game/runs/nope/trinkets", json={"trinket_ids": []}).status_code == 404


def test_boss_level_flow():
    run = client.post("/game/runs", json={"seed": 4, "practice": {"level": 5, "build": "none"}}).json()
    assert run["boss"]["name"] == "Rock Golem"
    inner = run["boss"]["layers"][-1]
    plates = [i for i in run["items"] if i["mineral_id"] == inner["plate"]]
    heart = next(i for i in run["items"] if i["mineral_id"] == "golem_heart")
    rid = run["run_id"]
    assert client.post(f"/game/runs/{rid}/collect", json={"item_id": heart["id"]}).status_code == 400  # covered
    attack = client.post(f"/game/runs/{rid}/boss").json()
    assert attack["action"] in ("throw", "slam", "regrow")
    for plate in plates[: inner["plates"] - run["boss"]["expose_at"]]:
        assert client.post(f"/game/runs/{rid}/collect", json={"item_id": plate["id"]}).status_code == 200
    res = client.post(f"/game/runs/{rid}/collect", json={"item_id": heart["id"]}).json()
    assert res["boss_defeated"] is True
    end = client.post(f"/game/runs/{rid}/finish-level").json()
    assert end["passed"] and end["boss_defeated"] and end["boss_name"] == "Rock Golem"
    assert client.get("/config/bosses").json()[0]["levels"] == [5]


def test_unknown_run_returns_404():
    assert client.get("/game/runs/nope").status_code == 404
    assert client.post("/game/runs/nope/collect", json={"item_id": 0}).status_code == 404


def test_create_run_without_body():
    assert client.post("/game/runs").status_code == 201


def test_upgrade_flow():
    run = client.post("/game/runs", json={"seed": 5}).json()
    rid = run["run_id"]
    for it in run["items"]:
        client.post(f"/game/runs/{rid}/collect", json={"item_id": it["id"]})
    result = client.post(f"/game/runs/{rid}/finish-level").json()
    assert result["passed"] is True
    assert result["run"]["status"] == "choosing_upgrade"
    choice = result["run"]["upgrade_choices"][0]["id"]

    after = client.post(f"/game/runs/{rid}/upgrades", json={"upgrade_id": choice}).json()
    assert after["status"] == "playing" and after["upgrades"] == {choice: 1} and after["upgrade_choices"] == []
    assert client.post(f"/game/runs/{rid}/upgrades", json={"upgrade_id": choice}).status_code == 400


def test_get_upgrades_endpoint():
    ids = {u["id"] for u in client.get("/config/upgrades").json()}
    assert {"quick_reel", "dynamite", "gold_rush"} <= ids


def test_use_active_endpoint():
    from app.services import game_service

    run = client.post("/game/runs", json={"seed": 5}).json()
    rid = run["run_id"]
    assert client.post(f"/game/runs/{rid}/actives", json={"enhancement_id": "time_freeze"}).status_code == 400

    # Give the run Time Freeze directly, as if it had been picked.
    state = game_service.store.get(rid)
    state.upgrades["time_freeze"] = 1
    state.active_charges["time_freeze"] = 1
    res = client.post(f"/game/runs/{rid}/actives", json={"enhancement_id": "time_freeze"})
    assert res.status_code == 200
    assert res.json()["action"] == "add_time" and res.json()["params"] == {"seconds": 10} and res.json()["charges_left"] == 0
    assert client.post(f"/game/runs/{rid}/actives", json={"enhancement_id": "time_freeze"}).status_code == 400


def test_drill_endpoint():
    from app.engine import game_engine
    from app.services import game_service
    from app.services.content import game_content

    run = client.post("/game/runs", json={"seed": 11}).json()
    rid = run["run_id"]
    rock = next(i for i in run["items"] if i["mineral_id"].startswith("rock"))
    assert client.post(f"/game/runs/{rid}/drill", json={"item_id": rock["id"]}).status_code == 400  # no drill yet

    state = game_service.store.get(rid)
    state.upgrades["bore_drill"] = 1
    game_engine._recompute(state, game_content())
    res = client.post(f"/game/runs/{rid}/drill", json={"item_id": rock["id"]})
    assert res.status_code == 200 and res.json() == {"destroyed_ids": [rock["id"]], "spawned": [], "burglar": None}


def test_shatter_endpoint():
    from app.schemas.run import FieldItem
    from app.services import game_service

    run = client.post("/game/runs", json={"seed": 3}).json()
    rid = run["run_id"]
    state = game_service.store.get(rid)
    state.items.append(FieldItem(id=999, mineral_id="crystal_cluster", x=700, y=500, radius=20, weight=5, value=540))
    state.next_item_id = 1000
    res = client.post(f"/game/runs/{rid}/shatter", json={"item_id": 999})
    assert res.status_code == 200
    assert [s["id"] for s in res.json()["shards"]] == [1000, 1001, 1002]
    assert client.post(f"/game/runs/{rid}/collect", json={"item_id": 1000}).status_code == 200


def _field_of(rid, *items):
    from app.schemas.run import FieldItem
    from app.services import game_service

    state = game_service.store.get(rid)
    state.items = [FieldItem(id=i, mineral_id=m, x=700 + 40 * i, y=500, radius=14, weight=w, value=v) for i, m, w, v in items]
    return state


def test_a_haul_is_paid_out_in_one_go():
    rid = client.post("/game/runs", json={"seed": 7}).json()["run_id"]
    state = _field_of(rid, (0, "gold_small", 1, 50), (1, "rock_small", 2, 11), (2, "gold_medium", 3, 200))
    res = client.post(f"/game/runs/{rid}/haul", json={"item_ids": [2, 0, 1]})
    assert res.status_code == 200
    items = res.json()["items"]
    assert [(i["item_id"], i["value"], i["money"]) for i in items] == [(2, 200, 200), (0, 50, 250), (1, 11, 261)]
    assert state.items == []


def test_a_haul_counts_as_a_whole_or_not_at_all():
    rid = client.post("/game/runs", json={"seed": 7}).json()["run_id"]
    state = _field_of(rid, (0, "gold_small", 1, 50), (1, "tnt_barrel", 2, 0))
    url = f"/game/runs/{rid}/haul"
    for bad in ([0, 1], [0, 0], [0, 99]):
        assert client.post(url, json={"item_ids": bad}).status_code == 400
    assert client.post(url, json={"item_ids": []}).status_code == 422
    assert client.post(url, json={"item_ids": list(range(51))}).status_code == 422
    assert state.money == 0 and len(state.items) == 2


def test_a_haul_leaves_out_what_its_own_knockout_coin_hit():
    from app.engine import game_engine
    from app.services.content import game_content

    rid = client.post("/game/runs", json={"seed": 7}).json()["run_id"]
    state = _field_of(rid, (0, "gold_large", 5, 600), (1, "rock_small", 2, 11), (2, "gold_small", 1, 50))
    state.upgrades["knockout_coin"] = state.upgrades["jackpot_bell"] = 1
    game_engine._recompute(state, game_content())
    items = client.post(f"/game/runs/{rid}/haul", json={"item_ids": [0, 1, 2]}).json()["items"]
    assert [i["item_id"] for i in items] == [0, 2] and items[0]["destroyed_ids"] == [1]
    assert [i["value"] for i in items] == [1200, 100]  # still a haul of 3 for the Jackpot Bell
