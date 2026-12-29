import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.main import app
from app.registers import main as check_registers
from app.schemas.trinket import Trinket
from app.schemas.upgrade import Enhancement, Synergy
from app.services.content import (
    RegisterError,
    check_enhancement,
    check_trinket,
    game_content,
    load_enhancements,
    load_trinkets,
    load_upgrades,
)

client = TestClient(app)


def passive(**kw):
    return Enhancement(id="x", name="X", description="d", kind="passive", status="live", grade="B", **kw)


def test_one_pick_adds_at_most_one_item_to_a_throw():
    """The balance rule that keeps any single pick from taking over the game."""
    content = game_content()
    for entry in (*content.upgrades, *content.trinkets, *content.transformations):
        assert entry.effects.extra_items <= (2 if entry.id == "black_hole" else 1), entry.id
    assert content.upgrades_by_id["black_hole"].effects.extra_items == 2  # it pays for that with its speed
    check_enhancement(passive(effects={"capacity": 1}))
    for greedy in ({"capacity": 1, "stick_capacity": 1}, {"stick_capacity": 2}, {"capacity": 1, "chain_radius": 90}):
        with pytest.raises(RegisterError, match="1 at most"):
            check_enhancement(passive(effects=greedy))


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
        id="a", name="A", description="d", kind="active", status="live", grade="B", action=action, params=params or {}, charges=1
    )


def test_live_entries_must_be_supported():
    check_enhancement(passive(effects={"reel_speed_mult": 0.2, "crit_chance": 0.05}))  # fine
    check_enhancement(active("add_time", {"seconds": 10}))  # fine
    with pytest.raises(RegisterError):  # action not implemented
        check_enhancement(active("magnet_pulse", {"radius": 150}))
    with pytest.raises(RegisterError):  # missing params
        check_enhancement(active("add_time"))

    check_trinket(Trinket(id="t", name="T", description="d", grade="B", status="live", effects={"grab_radius": 4}))
    with pytest.raises(RegisterError):  # a live trinket must do something
        check_trinket(Trinket(id="t", name="T", description="d", grade="B", status="live"))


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


# --- Synergies, charms, transformations ---------------------------------------

from app.schemas.transformation import Transformation  # noqa: E402
from app.services.content import load_transformations  # noqa: E402


def test_transformations_name_real_items():
    known = {e.id for e in load_enhancements()} | {t.id for t in load_trinkets()}
    transformations = load_transformations()
    assert len(transformations) >= 5
    for t in transformations:
        assert set(t.members) <= known and t.needs <= len(t.members)


def test_synergy_partners_exist():
    known = {e.id for e in load_enhancements()} | {t.id for t in load_trinkets()}
    combos = [(e.id, s.partner) for e in load_enhancements() for s in e.synergies]
    assert len(combos) >= 30
    assert all(partner in known and partner != item for item, partner in combos)


def test_a_live_synergy_needs_two_live_items(monkeypatch):
    live = {frozenset((e.id, s.partner)) for e in load_enhancements() for s in e.synergies if s.live}
    assert live == {frozenset(p) for p in (("mimic_pup", "skeleton_key"), ("mole_sapper", "deep_diver"), ("seismograph", "deep_diver"), ("snake_charmer", "snake_boots"), ("bounty_board", "treasure_map"), ("buzzer_beater", "old_camera"), ("golden_soil", "gold_rain_totem"), ("golden_soil", "coin_fountain"))}
    all_of_them = load_enhancements()
    planned = next(e for e in all_of_them if e.status == "planned")
    broken = all_of_them[0].model_copy(update={"synergies": [Synergy(partner=planned.id, name="?", effect="?", live=True)]})
    monkeypatch.setattr("app.services.content.load_enhancements", lambda: (broken, *all_of_them[1:]))
    with pytest.raises(RegisterError, match="can't be live"):
        load_transformations.__wrapped__()


def test_transformation_needs_cannot_exceed_members():
    with pytest.raises(ValidationError):
        Transformation(id="x", name="X", family="f", members=["a", "b"], needs=3, description="d", status="planned")


def test_charms_need_an_action_and_cannot_be_live_yet():
    with pytest.raises(ValidationError):
        Enhancement(id="c", name="C", description="d", kind="charm", status="planned")
    charm = Enhancement(id="c", name="C", description="d", kind="charm", status="live", action="reroll_choices")
    with pytest.raises(RegisterError):
        check_enhancement(charm)


def test_catalog_lists_synergies_and_transformations(tmp_path):
    out = tmp_path / "catalog.md"
    assert check_registers(["--markdown", str(out)]) == 0
    text = out.read_text(encoding="utf-8")
    assert "## Transformations" in text and "Magnetron" in text
    assert "## Named synergies" in text and "Golden Shrapnel" in text


def test_transformations_endpoint():
    assert {t["id"] for t in client.get("/config/transformations").json()} >= {"magnetron", "wanderer"}
