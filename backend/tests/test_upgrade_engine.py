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
    assert m.reel_speed_mult == pytest.approx(1.4)
    assert m.shoot_speed_mult == pytest.approx(0.85)
    assert m.grab_radius == 12
    assert m.capacity == 2
    assert m.max_lift_weight == 30
    assert m.magnet_radius == 100


def test_trinkets_count_once():
    m = mods({"magnetic_hook": 1}, ["magnet_ring"])
    assert m.magnet_radius == 80
