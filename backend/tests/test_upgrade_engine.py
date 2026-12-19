import pytest

from app.engine.upgrade_engine import hook_modifiers, offer_upgrades, total_effects
from app.services.content import game_content

content = game_content()
upgrades = content.upgrades


def mods(owned, trinkets=()):
    return hook_modifiers(total_effects(owned, content.upgrades_by_id, trinkets, content.trinkets_by_id))


def test_offers_three_distinct_deterministic_choices():
    first = offer_upgrades(1, 2, {}, upgrades)
    assert len(first) == 3 and len({u.id for u in first}) == 3
    assert first == offer_upgrades(1, 2, {}, upgrades)
    seen = {tuple(u.id for u in offer_upgrades(seed, 2, {}, upgrades)) for seed in range(20)}
    assert len(seen) > 1


def test_pool_includes_actives():
    kinds = {u.kind for u in upgrades}
    assert kinds == {"passive", "active"}


def test_maxed_upgrades_are_not_offered():
    owned = {u.id: u.max_stacks for u in upgrades if u.id not in ("quick_reel", "magnetic_hook")}
    for seed in range(20):
        ids = {u.id for u in offer_upgrades(seed, 2, owned, upgrades)}
        assert ids == {"quick_reel", "magnetic_hook"}


def test_no_upgrades_owned_means_base_hook():
    m = mods({})
    assert (m.reel_speed_mult, m.capacity, m.max_lift_weight, m.magnet_radius) == (1.0, 1, 10, 0)


def test_upgrade_effects_stack():
    m = mods({"quick_reel": 2, "precision": 1, "double_hook": 1, "heavy_duty": 1, "magnetic_hook": 2})
    fx = {u.id: u.effects for u in upgrades}
    assert m.reel_speed_mult == pytest.approx(1 + 2 * fx["quick_reel"].reel_speed_mult)
    assert m.shoot_speed_mult == pytest.approx(1 + fx["precision"].shoot_speed_mult)
    assert m.grab_radius == fx["precision"].grab_radius
    assert m.capacity == 2
    assert m.max_lift_weight == 10 + fx["heavy_duty"].max_lift_weight
    assert m.magnet_radius == 2 * fx["magnetic_hook"].magnet_radius


def test_trinkets_count_once():
    m = mods({"magnetic_hook": 1}, ["magnet_ring"])
    expected = content.upgrades_by_id["magnetic_hook"].effects.magnet_radius + content.trinkets_by_id["magnet_ring"].effects.magnet_radius
    assert m.magnet_radius == expected


def test_hook_forms_need_min_level():
    for seed in range(50):
        assert all(u.id != "sandworm" for u in offer_upgrades(seed, 2, {}, upgrades))
    assert any(u.id == "sandworm" for seed in range(200) for u in offer_upgrades(seed, 3, {}, upgrades))


def test_hook_forms_are_rarer():
    count = sum(u.id == "sandworm" for seed in range(1000) for u in offer_upgrades(seed, 5, {}, upgrades))
    normal = sum(u.id == "quick_reel" for seed in range(1000) for u in offer_upgrades(seed, 5, {}, upgrades))
    assert 0 < count < normal


def test_only_one_hook_form_per_run():
    other_form = upgrades[0].model_copy(update={"id": "other_form", "hook_form": "other", "min_level": 1})
    pool = [*upgrades, other_form]
    for seed in range(100):
        ids = {u.id for u in offer_upgrades(seed, 5, {"sandworm": 1}, pool, hook_form="sandworm")}
        assert "other_form" not in ids
