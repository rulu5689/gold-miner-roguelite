import math
from collections import Counter

import pytest
from pydantic import ValidationError

from app.engine import game_engine
from app.engine.difficulty_engine import liftable_value
from app.engine.level_engine import FIELD_AREA, build_level, generate_level
from app.schemas.level_plan import LevelPlan
from app.services.content import game_content, load_level_plan, load_minerals

minerals = load_minerals()
by_id = {m.id: m for m in minerals}
plan = load_level_plan()
content = game_content()


def test_same_seed_same_level():
    assert generate_level(42, 1, minerals) == generate_level(42, 1, minerals)
    assert generate_level(42, 1, minerals) != generate_level(43, 1, minerals)
    assert generate_level(42, 1, minerals) != generate_level(42, 2, minerals)


def test_items_inside_area_without_overlap():
    for seed in range(10):
        items = generate_level(seed, 4, minerals)
        for a in items:
            assert FIELD_AREA.left <= a.x - a.radius and a.x + a.radius <= FIELD_AREA.right
            assert FIELD_AREA.top <= a.y - a.radius and a.y + a.radius <= FIELD_AREA.bottom
            for b in items:
                if a is not b:
                    assert math.hypot(a.x - b.x, a.y - b.y) >= a.radius + b.radius


def test_every_field_fits_its_level_plan():
    """Same level, same target, and every seed's field holds about the same value for it."""
    for level in range(1, 21):
        for seed in range(6):
            items = game_engine.new_field(seed, level, content)
            value = liftable_value(items, by_id)
            assert abs(value / plan.field_value(level) - 1) <= plan.tolerance + 1e-9, (level, seed, value)
            assert [i.id for i in items] == list(range(len(items)))  # ids stay 0..n-1 after fitting


def test_every_map_of_a_level_holds_the_same_valuables():
    for level in range(1, 14):
        want = plan.valuables(level)
        for seed in range(25):  # any map, pre-tested or not
            counts = Counter(i.mineral_id for i in game_engine.new_field(seed, level, content, use_pool=False))
            assert {m: counts[m] for m in want} == want, (level, seed)


def test_every_theme_holds_the_same_valuables():
    want = plan.valuables(7)
    for theme in content.design.archetypes:
        for seed in range(10):
            lay = build_level(seed, 7, minerals, plan.field_value(7), plan.tolerance, design=content.design, archetype=theme, valuables=want)
            counts = Counter(i.mineral_id for i in lay.items)
            assert {m: counts[m] for m in want} == want, (theme.id, seed)


def test_valuables_are_the_items_worth_the_most():
    """Everything that can spawn and is worth more than large gold (or, for chests, can be) has a fixed count."""
    top = {m.id for m in minerals if m.spawns and (m.value_max or m.value) > by_id["gold_large"].value}
    assert set(plan.valuables(1)) == top


def test_valuables_never_get_fewer_and_hold_after_the_table():
    last = len(plan.levels)
    for level in range(1, last):
        now, then = plan.valuables(level), plan.valuables(level + 1)
        assert all(then[m] >= n for m, n in now.items()), level
    assert plan.valuables(last + 5) == plan.valuables(last)


def test_maps_keep_plenty_of_gold_around_the_valuables():
    for level in range(1, 11):
        fields = [game_engine.new_field(seed, level, content) for seed in range(16)]
        nuggets = [sum(by_id[i.mineral_id].category == "gold" and i.mineral_id != "gold_giant" for i in f) for f in fields]
        assert min(nuggets) >= 10, (level, nuggets)


def test_the_target_is_the_same_on_every_seed():
    targets = {game_engine.new_run("r", seed, content).target for seed in range(20)}
    assert targets == {plan.quota(1)}


def test_min_level_respected():
    for seed in range(20):
        ids = {i.mineral_id for i in generate_level(seed, 1, minerals)}
        assert "diamond" not in ids and "tnt_barrel" not in ids


def test_quotas_rise_every_level_including_after_the_table():
    quotas = [plan.quota(n) for n in range(1, 25)]
    assert quotas == sorted(quotas) and len(set(quotas)) == len(quotas)
    # After the table you must clear a bigger and bigger share of the field
    shares = [1 / plan.abundance(n) for n in range(len(plan.levels), 25)]
    assert shares == sorted(shares)
    assert plan.target(3) == plan.quota(1) + plan.quota(2) + plan.quota(3)


def test_the_level_plan_is_validated():
    good = {"levels": [{"level": 1, "quota": 100, "abundance": 4, "target_seconds": 30}, {"level": 2, "quota": 200, "abundance": 4, "target_seconds": 35}],
            "quota_growth": 1.05, "field_growth": 1.01, "tolerance": 0.05}
    LevelPlan(**good)
    with pytest.raises(ValidationError, match="in order"):
        LevelPlan(**(good | {"levels": [good["levels"][1]]}))
    with pytest.raises(ValidationError, match="rise"):
        LevelPlan(**(good | {"levels": [good["levels"][0], {"level": 2, "quota": 50, "abundance": 4, "target_seconds": 35}]}))
    with pytest.raises(ValidationError):
        LevelPlan(**(good | {"tolerance": 0.9}))


def test_creatures_and_crystals_count_less_toward_the_quota():
    by_id = {m.id: m for m in minerals}
    assert by_id["mole_diamond"].quota_weight == 0 and by_id["golden_scarab"].quota_weight == 0
    assert by_id["snake"].quota_weight == 0
    assert 0 < by_id["crystal_cluster"].quota_weight < 1


def test_valuable_items_are_deep():
    for seed in range(10):
        for i in generate_level(seed, 5, minerals):
            m = next(x for x in minerals if x.id == i.mineral_id)
            if m.category == "gem" or m.value >= 400:
                assert i.y - i.radius >= FIELD_AREA.top + (FIELD_AREA.bottom - FIELD_AREA.top) * 0.45 - 1e-9


def test_rocks_get_more_common():
    def rock_share(level):
        items = [i for seed in range(40) for i in generate_level(seed, level, minerals)]
        return sum(i.mineral_id.startswith("rock") or i.mineral_id == "boulder" for i in items) / len(items)

    assert rock_share(7) > rock_share(1)


def test_creatures_move_inside_the_field():
    moving = [i for seed in range(30) for i in generate_level(seed, 5, minerals) if i.motion]
    assert moving, "expected creatures by level 5"
    for i in moving:
        assert FIELD_AREA.left <= i.x - i.motion.sway - i.radius and i.x + i.motion.sway + i.radius <= FIELD_AREA.right
        assert FIELD_AREA.top <= i.y - i.motion.bob - i.radius and i.y + i.motion.bob + i.radius <= FIELD_AREA.bottom


def test_shards_never_spawn_on_their_own():
    for seed in range(20):
        assert all(i.mineral_id != "crystal_shard" for i in generate_level(seed, 6, minerals))


def test_creatures_wait_for_their_level():
    early = {i.mineral_id for seed in range(30) for i in generate_level(seed, 1, minerals)}
    assert not early & {"mole", "snake", "golden_scarab", "mole_diamond", "crystal_cluster"}
