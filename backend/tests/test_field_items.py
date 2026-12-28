"""Pact of Echoes, and the items that change what lies in the ground."""

import math

import pytest

from app.engine import game_engine, ground
from app.engine.game_engine import GameRuleError
from app.engine.level_engine import DEEP_Y, FIELD_AREA, HOOK_X, HOOK_Y, reachable
from tests.test_game_engine import content, item, make_run


@pytest.mark.parametrize("level", [1, 2, 6])
def test_the_pact_of_echoes_adds_a_card_to_the_ones_you_would_have_had(level):
    cards = []
    for upgrades in ({}, {"pact_of_echoes": 1}):
        run = make_run([], upgrades)
        run.level, run.money = level, 10**6
        game_engine.finish_level(run, content)
        cards.append([u.id for u in run.upgrade_choices if u.id != "pact_of_echoes"])
    without, with_pact = cards
    assert len(without) >= 2 and len(with_pact) == 4 and len(set(with_pact)) == 4


# --- Special Delivery ----------------------------------------------------------------------------


KEG = content.minerals_by_id["tnt_keg"]


def boss_run(level, upgrade):
    """Practice against the boss of this level, with one active."""
    run = game_engine.new_practice_run("boss", 7, content, level, build="none")
    assert run.boss is not None
    run.upgrades, run.active_charges = {upgrade: 1}, {upgrade: 1}
    return run


def apart(run, a, b):
    return math.hypot(a.x - b.x, a.y - b.y) - a.radius - b.radius


@pytest.mark.parametrize("seed", range(12))
@pytest.mark.parametrize("level", [2, 8, 14])
def test_three_kegs_land_beside_rocks_where_a_throw_can_reach_them(seed, level):
    run = make_run(game_engine.new_field(seed, level, content), {"special_delivery": 1})
    run.next_item_id = 1000
    before = list(run.items)
    kegs = game_engine.use_active(run, "special_delivery", content).spawned
    rocks = [i for i in before if ground.is_loose_rock(i, content.minerals_by_id)]
    assert 2 <= len(kegs) <= 3 or len(rocks) < 3
    for keg in kegs:
        assert keg.mineral_id == "tnt_keg" and reachable(keg.x, keg.y)
        assert all(apart(run, keg, other) > 0 for other in run.items if other is not keg)
        assert any(math.hypot(r.x - keg.x, r.y - keg.y) <= KEG.explosion_radius + r.radius for r in rocks)


def test_the_first_keg_goes_where_the_most_and_biggest_rocks_are():
    lonely, boulder = item(0, "rock_small", 400, 500), item(1, "boulder", 1300, 600)
    run = make_run([lonely, boulder, item(2, "rock_small", 1290, 700)], {"special_delivery": 1})
    first, second = game_engine.use_active(run, "special_delivery", content).spawned
    assert abs(first.x - boulder.x) < 200 and abs(second.x - lonely.x) < 200


def test_what_a_keg_blows_up_leaves_gold_and_a_barrel_leaves_nothing():
    for explosive, left in (("tnt_keg", ["gold_large", "gold_medium", "gold_small"]), ("tnt_barrel", [])):
        rocks = [item(1, "rock_small", 660, 500), item(2, "rock_large", 540, 500), item(3, "boulder", 600, 620), item(4, "rock_small", 1000, 500)]
        run = make_run([item(0, explosive, 600, 500), *rocks, item(5, "gold_small", 640, 540)])
        run.next_item_id = 100
        result = game_engine.explode(run, 0, content)
        assert result.destroyed == [1, 2, 3]
        assert sorted(i.mineral_id for i in result.spawned) == left
        assert {4, 5} <= {i.id for i in run.items}


def test_kegs_belong_to_demolitionist():
    assert "special_delivery" in next(t for t in content.transformations if t.id == "demolitionist").members
    run = make_run([item(0, "tnt_keg", 600, 500), item(1, "rock_small", 660, 500)])
    run.next_item_id = 100
    run.effects.blast_gold = 2
    assert [i.mineral_id for i in game_engine.explode(run, 0, content).spawned] == ["gold_small"] * 3


def test_no_delivery_without_rocks_and_it_costs_nothing():
    run = make_run([item(0, "gold_small", 600, 500)], {"special_delivery": 1})
    with pytest.raises(GameRuleError):
        game_engine.use_active(run, "special_delivery", content)
    assert run.active_charges["special_delivery"] == 1


@pytest.mark.parametrize("level", [5, 10, 15, 20])
def test_in_a_boss_fight_the_kegs_land_near_the_boss(level):
    run = boss_run(level, "special_delivery")
    kegs = game_engine.use_active(run, "special_delivery", content, boss_at=0).spawned
    assert len(kegs) == 2 and all(reachable(k.x, k.y) for k in kegs)
    if level == 5:  # both take some of his plates with them
        for keg in kegs:
            assert len(game_engine.explode(run, keg.id, content).destroyed) >= 2


# --- Seismograph ---------------------------------------------------------------------------------


def test_a_quake_lifts_treasure_and_sinks_rocks():
    things = [item(0, "gold_large", 600, 700), item(1, "rock_large", 900, 500), item(2, "diamond", 1200, 900), item(3, "tnt_barrel", 300, 600)]
    run = make_run(things, {"seismograph": 1})
    p = content.upgrades_by_id["seismograph"].params
    moved = game_engine.use_active(run, "seismograph", content).moved
    assert moved == {0: (600, 700 - p["rise"]), 1: (900, 500 + p["sink"]), 2: (1200, 900 - p["rise"])}
    assert [i.y for i in run.items] == [700 - p["rise"], 500 + p["sink"], 900 - p["rise"], 600]


@pytest.mark.parametrize("seed", range(12))
@pytest.mark.parametrize("level", [3, 9, 17])
def test_after_a_quake_nothing_lies_on_top_of_anything_and_all_of_it_can_be_reached(seed, level):
    run = make_run(game_engine.new_field(seed, level, content), {"seismograph": 2})
    before = {i.id: (i.x, i.y) for i in run.items}
    for _ in range(2):
        moved = game_engine.use_active(run, "seismograph", content).moved
        assert len(moved) >= len(run.items) / 3
    lying = [i for i in run.items if i.motion is None]
    for k, a in enumerate(lying):
        assert reachable(a.x, a.y) and FIELD_AREA.top <= a.y <= FIELD_AREA.bottom
        for b in lying[k + 1 :]:
            assert apart(run, a, b) >= -0.01 or (before[a.id], before[b.id]) == ((a.x, a.y), (b.x, b.y))
    for i in run.items:
        x, y = before[i.id]
        assert i.x == x and (i.motion is None or i.y == y)
        assert i.y >= y if content.minerals_by_id[i.mineral_id].category == "rock" else i.y <= y


def test_what_is_on_the_hook_stays_there():
    caught = item(0, "gold_large", 600, 700)
    caught.hooked = True
    run = make_run([caught], {"seismograph": 1})
    assert game_engine.use_active(run, "seismograph", content).moved == {}


@pytest.mark.parametrize("level", [5, 10, 15, 20])
def test_a_quake_moves_nothing_in_a_boss_fight(level):
    run = boss_run(level, "seismograph")
    before = [(i.x, i.y) for i in run.items]
    assert game_engine.use_active(run, "seismograph", content, boss_at=0).moved == {}
    assert [(i.x, i.y) for i in run.items] == before and run.active_charges["seismograph"] == 0


# --- Mole Sapper ---------------------------------------------------------------------------------


def dig(run, item_id):
    return game_engine.companion(run, "sapper", item_id, content).moved


def from_the_winch(x, y):
    return math.hypot(x - HOOK_X, y - HOOK_Y), math.atan2(x - HOOK_X, y - HOOK_Y)


def test_the_sapper_pushes_a_treasure_straight_toward_the_winch():
    run = make_run([item(0, "gold_large", 1400, 800), item(1, "rock_large", 700, 500)], {"mole_sapper": 1})
    far, aim = from_the_winch(1400, 800)
    moved = dig(run, 0)
    assert (run.items[0].x, run.items[0].y) == moved
    assert from_the_winch(*moved) == pytest.approx((far - content.upgrades_by_id["mole_sapper"].effects.sapper, aim))


def test_it_stops_before_what_is_in_the_way_and_then_goes_past_it():
    def lying_behind_a_rock(gap):
        rock = item(1, "rock_small", HOOK_X, 500)
        return make_run([item(0, "ruby", HOOK_X, 500 + rock.radius + 11 + gap), rock], {"mole_sapper": 1})

    run = lying_behind_a_rock(90)
    assert 500 < dig(run, 0)[1] and apart(run, *run.items) >= 3
    run = lying_behind_a_rock(20)
    assert dig(run, 0)[1] < 500 and apart(run, *run.items) >= 3


def test_it_leaves_alone_what_lies_close_and_whatever_is_not_treasure():
    things = [item(0, "gold_small", HOOK_X, HOOK_Y + 240), item(1, "rock_small", 700, 700), item(2, "mole", 1200, 700), item(3, "tnt_barrel", 500, 800)]
    run = make_run(things, {"mole_sapper": 1})
    assert dig(run, 0) is None
    for other in (1, 2, 3):
        with pytest.raises(GameRuleError):
            dig(run, other)


@pytest.mark.parametrize("seed", range(8))
@pytest.mark.parametrize("level", [4, 11, 18])
def test_wherever_it_pushes_things_they_can_be_reached_and_touch_nothing(seed, level):
    run = make_run(game_engine.new_field(seed, level, content), {"mole_sapper": 1})
    gold = sorted((i for i in run.items if i.motion is None and content.minerals_by_id[i.mineral_id].category in ground.SAPPED), key=lambda i: -i.value)
    pushed = 0
    for treasure in gold[:9]:
        before = (treasure.x, treasure.y)
        if dig(run, treasure.id) is None:
            assert (treasure.x, treasure.y) == before
            continue
        pushed += 1
        assert reachable(treasure.x, treasure.y)
        assert all(apart(run, treasure, other) >= 3 for other in run.items if other is not treasure)
    assert pushed >= 5


# --- Mine Elevator (with a Deep Diver) -----------------------------------------------------------


@pytest.mark.parametrize("digger", ["mole_sapper", "seismograph"])
def test_treasure_lifted_out_of_the_deep_keeps_its_bonus(digger):
    def paid(y, *upgrades):
        run = make_run([item(0, "gold_medium", HOOK_X, y)], {u: 1 for u in upgrades})
        run.active_charges = {"seismograph": 1}
        game_engine.use_active(run, "seismograph", content) if digger == "seismograph" else dig(run, 0)
        assert run.items[0].y < DEEP_Y
        return game_engine.collect_item(run, 0, content).value

    plain, bonus = content.minerals_by_id["gold_medium"].value, content.upgrades_by_id["deep_diver"].effects.deep_value
    assert paid(DEEP_Y + 20, digger) == paid(DEEP_Y - 20, digger, "deep_diver") == plain
    assert paid(DEEP_Y + 20, digger, "deep_diver") == round(plain * (1 + bonus))


def test_the_shards_of_a_lifted_crystal_keep_the_bonus_too():
    run = make_run([item(0, "crystal_cluster", HOOK_X, DEEP_Y + 30)], {"mole_sapper": 1, "deep_diver": 1})
    run.next_item_id = 1
    dig(run, 0)
    shards = game_engine.shatter(run, 0, content)
    assert shards and all(s.from_deep and s.y < DEEP_Y for s in shards)


def test_the_sapper_rests_in_a_boss_fight_and_counts_as_a_beast():
    run = boss_run(15, "seismograph")
    run.effects.sapper = 120
    loot = next(i for i in run.items if content.minerals_by_id[i.mineral_id].category == "gold")
    with pytest.raises(GameRuleError):
        dig(run, loot.id)
    assert "mole_sapper" in next(t for t in content.transformations if t.id == "beastmaster").members
