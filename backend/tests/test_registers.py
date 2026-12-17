import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.main import app
from app.registers import main as check_registers
from app.schemas.trinket import Trinket
from app.schemas.upgrade import Enhancement
from app.services.content import (
    RegisterError,
    check_enhancement,
    check_trinket,
    load_enhancements,
    load_trinkets,
    load_upgrades,
)

client = TestClient(app)


def passive(**kw):
    return Enhancement(id="x", name="X", description="d", kind="passive", status="live", **kw)


def test_register_files_are_valid():
    assert check_registers([]) == 0
    assert {e.id for e in load_enhancements() if e.kind == "active"}  # examples logged
    assert load_trinkets()


def test_upgrade_pool_is_live_only():
    pool = {u.id for u in load_upgrades()}
    assert {"quick_reel", "dynamite", "gold_rush"} <= pool
    planned = {e.id for e in load_enhancements() if e.status == "planned"}
    assert planned and not pool & planned


def test_unknown_effect_key_is_rejected():
    with pytest.raises(ValidationError):
        passive(effects={"reel_sped_mult": 0.2})


def test_active_needs_action_and_charges():
    with pytest.raises(ValidationError):
        Enhancement(id="a", name="A", description="d", kind="active", status="planned")
    with pytest.raises(ValidationError):
        passive(action="add_time", charges=1)


def active(action, params=None):
    return Enhancement(
        id="a", name="A", description="d", kind="active", status="live", action=action, params=params or {}, charges=1
    )


def test_live_entries_must_be_supported():
    check_enhancement(passive(effects={"reel_speed_mult": 0.2, "crit_chance": 0.05}))  # fine
    check_enhancement(active("add_time", {"seconds": 10}))  # fine
    with pytest.raises(RegisterError):  # action not implemented
        check_enhancement(active("magnet_pulse", {"radius": 150}))
    with pytest.raises(RegisterError):  # missing params
        check_enhancement(active("add_time"))

    check_trinket(Trinket(id="t", name="T", description="d", rarity="common", status="live", effects={"grab_radius": 4}))
    with pytest.raises(RegisterError):  # a live trinket must do something
        check_trinket(Trinket(id="t", name="T", description="d", rarity="common", status="live"))


def test_tags_filter():
    changers = client.get("/config/enhancements", params={"tag": "game_changer"}).json()
    assert len(changers) >= 20 and all("game_changer" in e["tags"] for e in changers)
    assert check_registers(["--tag", "game_changer"]) == 0


def test_unknown_tag_is_rejected():
    with pytest.raises(ValidationError):
        passive(tags=["not_a_tag"])


def test_register_endpoints():
    active = client.get("/config/enhancements", params={"kind": "active"}).json()
    assert active and all(e["kind"] == "active" for e in active)
    assert len(client.get("/config/enhancements").json()) == len(load_enhancements())
    assert len(client.get("/config/trinkets").json()) == len(load_trinkets())
    assert {u["id"] for u in client.get("/config/upgrades").json()} == {u.id for u in load_upgrades()}


def test_live_hook_form_must_be_implemented():
    check_enhancement(passive(hook_form="sandworm"))
    check_enhancement(passive(hook_form="black_hole"))
    check_enhancement(passive(hook_form="bore_drill"))
    check_enhancement(passive(hook_form="kraken"))
    check_enhancement(passive(hook_form="midas_claw"))
    with pytest.raises(RegisterError):
        check_enhancement(passive(hook_form="not_a_form"))


def test_markdown_catalog(tmp_path):
    out = tmp_path / "catalog.md"
    assert check_registers(["--markdown", str(out)]) == 0
    text = out.read_text(encoding="utf-8")
    assert "## Game changers" in text and "Sandworm" in text and "Lucky Charm" in text
    for e in load_enhancements():
        assert f"| {e.name} |" in text
