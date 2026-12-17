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
    assert check_registers() == 0
    assert {e.id for e in load_enhancements() if e.kind == "active"}  # examples logged
    assert load_trinkets()


def test_upgrade_pool_is_live_passive_only():
    pool = {u.id for u in load_upgrades()}
    assert pool == {"quick_reel", "magnetic_hook", "heavy_duty", "double_hook", "precision"}
    planned = {e.id for e in load_enhancements() if e.status == "planned"}
    assert not pool & planned


def test_unknown_effect_key_is_rejected():
    with pytest.raises(ValidationError):
        passive(effects={"reel_sped_mult": 0.2})


def test_active_needs_action_and_charges():
    with pytest.raises(ValidationError):
        Enhancement(id="a", name="A", description="d", kind="active", status="planned")
    with pytest.raises(ValidationError):
        passive(action="add_time", charges=1)


def test_live_entries_must_be_supported():
    check_enhancement(passive(effects={"reel_speed_mult": 0.2}))  # fine
    with pytest.raises(RegisterError):
        check_enhancement(passive(effects={"crit_chance": 0.05}))
    with pytest.raises(RegisterError):
        check_enhancement(
            Enhancement(id="a", name="A", description="d", kind="active", status="live", action="add_time", charges=1)
        )
    with pytest.raises(RegisterError):
        check_trinket(Trinket(id="t", name="T", description="d", rarity="common", status="live"))


def test_register_endpoints():
    active = client.get("/config/enhancements", params={"kind": "active"}).json()
    assert active and all(e["kind"] == "active" for e in active)
    assert len(client.get("/config/enhancements").json()) == len(load_enhancements())
    assert len(client.get("/config/trinkets").json()) == len(load_trinkets())
    assert {u["id"] for u in client.get("/config/upgrades").json()} == {u.id for u in load_upgrades()}
