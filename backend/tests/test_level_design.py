"""Set pieces, level themes, reachability and the pre-tested seed pool."""

import math
import re
from collections import Counter
from pathlib import Path

from app.engine import game_engine
from app.engine.level_engine import (
    DEEP_Y,
    FIELD_AREA,
    HOOK_MAX_ANGLE,
    HOOK_X,
    HOOK_Y,
    build_level,
    into_reach,
    item_reachable,
    pick_archetype,
    reachable,
    set_piece_count,
)
from app.services.content import game_content, load_level_design
from tests.test_game_engine import item, make_run

content = game_content()
design = load_level_design()
FRONTEND = Path(__file__).resolve().parents[2] / "frontend" / "src"


def layout(seed: int, level: int):
    return game_engine.new_level(seed, level, content, use_pool=False)


# --- Reachability ---------------------------------------------------------------------------------


def test_every_item_can_be_reached_by_some_swing_angle():
    for level in range(1, 13):
        for seed in range(15):
            for i in layout(seed, level).items:
                assert item_reachable(i), (level, seed, i.mineral_id, round(i.x), round(i.y))


def test_creature_paths_stay_within_the_swing():
    creatures = [i for level in range(2, 10) for seed in range(10) for i in layout(seed, level).items if i.motion]
    assert creatures
    for c in creatures:
        for sx in (-1, 1):
            assert reachable(c.x + sx * c.motion.sway, c.y)


def test_the_corners_beside_the_winch_are_out_of_reach():
    assert not reachable(60, 300)  # top-left corner of the field
    assert not reachable(1810, 300)
    assert reachable(HOOK_X, 900)
    x, y = into_reach(60, 300)
    assert reachable(x, y) and y == 300 and x > 60


def test_mid_level_spawns_land_within_reach():
    run = make_run([], {"gold_rain_totem": 1, "coin_fountain": 1})
    for _ in range(3):
        for nugget in game_engine.gold_rain(run, content):
            assert item_reachable(nugget)
    run.items = [item(i, "gold_small", 900 + 3 * i, 700) for i in range(5)]
    spawned = [s for i in range(5) for s in game_engine.collect_item(run, i, content).spawned]
    assert spawned and all(item_reachable(s) for s in spawned)
    run.items = [item(50, "crystal_cluster", 120, 300)]  # a crystal hard against the corner
    assert all(item_reachable(s) for s in game_engine.shatter(run, 50, content))


def test_swing_matches_the_frontend():
    hook = (FRONTEND / "game" / "hookParams.ts").read_text()
    layout_ts = (FRONTEND / "game" / "layout.ts").read_text()
    deg = float(re.search(r"maxAngle: \((\d+(?:\.\d+)?) \* Math\.PI\) / 180", hook).group(1))
    assert math.isclose(math.radians(deg), HOOK_MAX_ANGLE)
    assert f"y: {HOOK_Y} " in layout_ts or f"y: {HOOK_Y}}}" in layout_ts


def test_the_deep_starts_at_the_same_depth_in_the_frontend():
    assert DEEP_Y == round(FIELD_AREA.top + (FIELD_AREA.bottom - FIELD_AREA.top) * 2 / 3)
    assert f"DEEP_Y = {DEEP_Y};" in (FRONTEND / "game" / "layout.ts").read_text()


# --- Set pieces and themes ------------------------------------------------------------------------


def test_levels_get_their_set_pieces_and_never_repeat_one():
    for level in range(1, 12):
        for seed in range(8):
            pieces = layout(seed, level).pieces
            assert len(pieces) == set_piece_count(level), (level, seed)
            assert len(set(pieces)) == len(pieces)


def test_set_pieces_only_use_items_allowed_on_the_level():
    minerals = content.minerals_by_id
    by_piece = {p.id: p for p in design.set_pieces}
    for seed in range(30):
        for piece in layout(seed, 1).pieces:
            assert all(minerals[s.mineral].min_level <= 1 for s in by_piece[piece].slots)


def test_set_pieces_survive_fitting_the_field_value():
    """A rich field gets thinned out, but never by taking pieces of a set piece."""
    vault = next(p for p in design.set_pieces if p.id == "tnt_vault")
    for seed in range(40):
        lay = layout(seed, 6)
        if "tnt_vault" in lay.pieces:
            counts = Counter(i.mineral_id for i in lay.items)
            assert counts["diamond"] >= 1 and counts["tnt_barrel"] >= 1
            assert counts["rock_small"] >= sum(s.mineral == "rock_small" for s in vault.slots)
            return
    raise AssertionError("no TNT vault in 40 seeds")


def test_themes_are_seeded_and_respect_min_level():
    assert pick_archetype(5, 4, design.archetypes) == pick_archetype(5, 4, design.archetypes)
    for seed in range(60):
        assert pick_archetype(seed, 1, design.archetypes).min_level == 1
    seen = {pick_archetype(seed, 6, design.archetypes).id for seed in range(200)}
    assert seen == {a.id for a in design.archetypes}


def test_themes_change_what_spawns():
    def share(theme: str, categories: set[str]) -> float:
        hits = total = 0
        for seed in range(400):
            lay = layout(seed, 6)
            if lay.archetype.id != theme:
                continue
            cats = [content.minerals_by_id[i.mineral_id].category for i in lay.items]
            hits += sum(c in categories for c in cats)
            total += len(cats)
        return hits / total

    assert share("rockfall", {"rock"}) > share("gold_rush", {"rock"}) * 1.4
    assert share("critter_den", {"creature", "hazard"}) > share("classic", {"creature", "hazard"}) * 1.5


def test_the_run_knows_its_theme():
    run = game_engine.new_run("r", 9, content)
    a = layout(9, 1).archetype
    assert (run.archetype, run.archetype_name, run.archetype_blurb) == (a.id, a.name, a.blurb)


def test_build_level_is_deterministic():
    a = build_level(3, 5, content.minerals, 9000, 0.06, design=design)
    b = build_level(3, 5, content.minerals, 9000, 0.06, design=design)
    assert a.items == b.items and a.pieces == b.pieces


# --- Seed pool ------------------------------------------------------------------------------------


def test_runs_play_pre_tested_fields_from_the_pool():
    plan = content.levels
    assert plan.seed_pool, "levels.json should have a seed pool (python -m app.level_pool)"
    for level, seeds in plan.seed_pool.items():
        assert seeds and len(set(seeds)) == len(seeds)
        for run_seed in range(10):
            fs = game_engine.field_seed(run_seed, level, content)
            assert fs in seeds
            assert game_engine.new_field(run_seed, level, content) == game_engine.new_field(fs, level, content, use_pool=False)


def test_levels_without_a_pool_use_the_run_seed():
    beyond = max(content.levels.seed_pool) + 1
    assert game_engine.field_seed(1234, beyond, content) == 1234


def test_pool_selection_keeps_the_closest_and_mixes_themes():
    from app.level_pool import select_pool

    results = [{"build": "typical", "level": 1, "seed": s, "seconds": t} for s, t in
               [(1, 30), (2, 31), (3, 29), (4, 45), (5, None), (6, 30.5), (7, 33)]]
    results.append({"build": "baseline", "level": 1, "seed": 1, "seconds": 80})
    themes = {1: "a", 2: "a", 3: "a", 4: "b", 5: "b", 6: "a", 7: "b"}
    pool = select_pool(results, {1: 30}, lambda seed, level: themes[seed], keep=3)
    # Closest are 1, 6, 3 (all theme a), but theme b's best close candidate (7, 3 s off) gets a turn
    assert pool[1] == sorted([1, 6, 7])
    # Too few close candidates: fill with the next best rather than come up short
    assert len(select_pool(results, {1: 30}, lambda s, l: "a", keep=7)[1]) == 7


# --- Blockers -------------------------------------------------------------------------------------


def test_no_field_hides_more_than_the_cap_behind_unliftable_items():
    from app.engine.level_engine import SHADOW_CAP, shadowed_share

    for level in range(1, 16):
        for seed in range(12):
            lay = layout(seed, level)
            gates = {id(lay.items[i]) for i in lay.gate_ids}
            assert shadowed_share(lay.items, content.minerals_by_id, gates) <= SHADOW_CAP + 1e-9, (level, seed)


def test_deliberate_blocks_stay_put_and_dont_count():
    """Boulder Gate's boulder still sits right above its gold."""
    for seed in range(60):
        lay = layout(seed, 5)
        if "boulder_gate" in lay.pieces:
            assert lay.gate_ids and all(lay.items[i].mineral_id == "boulder" for i in lay.gate_ids)
            boulder = lay.items[lay.gate_ids[0]]
            assert any(i.mineral_id == "gold_large" and abs(i.x - boulder.x) < 20 and 80 < i.y - boulder.y < 120 for i in lay.items)
            return
    raise AssertionError("no Boulder Gate in 60 seeds")


def test_shadow_measure():
    from app.engine.level_engine import shadowed_share

    gold = item(1, "gold_large", HOOK_X, 800)
    boulder = item(2, "boulder", HOOK_X, 500)
    by = content.minerals_by_id
    assert shadowed_share([gold], by) == 0
    assert shadowed_share([gold, boulder], by) == 1  # straight under a boulder: every throw stops on it
    assert shadowed_share([gold, boulder], by, {id(boulder)}) == 0  # unless it's a deliberate block
    assert shadowed_share([gold, item(2, "boulder", HOOK_X + 300, 500)], by) == 0  # off to the side: fine


def test_the_random_fill_places_few_unliftable_items():
    from app.engine.level_engine import MAX_UNLIFTABLE

    for seed in range(15):
        lay = layout(seed, 12)
        heavy_in_pieces = sum(1 for i in lay.gate_ids)
        assert sum(i.weight > 10 for i in lay.items) <= MAX_UNLIFTABLE + heavy_in_pieces + 1
