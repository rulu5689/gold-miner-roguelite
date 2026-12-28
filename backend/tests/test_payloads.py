"""Grab payloads, haul triggers, mid-level spawns and transformations."""

import pytest
from fastapi.testclient import TestClient

from app.engine import game_engine
from app.engine.game_engine import GameRuleError
from app.engine.upgrade_engine import MAX_MAGNET_RADIUS
from app.main import app
from app.services import game_service
from tests.test_game_engine import content, fx, item, make_run


def ids(items):
    return sorted(i.id for i in items)


def first_id_where(predicate, mineral="gold_small", upgrades=None, tries=200):
    """Find an item id whose seeded roll triggers (rolls are seeded by item id)."""
    for i in range(tries):
        run = make_run([item(i, mineral, 500, 500)], upgrades)
        if predicate(game_engine.grab(run, i, content)):
            return i
    raise AssertionError("roll never triggered")


# --- On-grab payloads ----------------------------------------------------------------------------


def test_grab_rejects_items_with_their_own_rule():
    run = make_run([item(0, "tnt_barrel", 400, 400), item(1, "snake", 600, 400), item(2, "crystal_cluster", 800, 400)])
    for i in range(3):
        with pytest.raises(GameRuleError):
            game_engine.grab(run, i, content)


def test_plain_grab_changes_nothing():
    run = make_run([item(0, "gold_large", 400, 400)])
    result = game_engine.grab(run, 0, content)
    assert result.value == 400 and not result.spawned and not result.destroyed and result.time_bonus == 0


def test_blasting_cap_clears_rocks_around_the_grab_but_not_the_item():
    radius = fx("blasting_cap").blast_on_grab
    run = make_run(
        [
            item(0, "rock_small", 400, 400),  # the grabbed rock itself
            item(1, "rock_small", 400 + radius, 400),  # in range
            item(2, "gold_small", 410, 400),  # gold is safe
            item(3, "rock_small", 700, 400),  # far
        ],
        {"blasting_cap": 1},
    )
    result = game_engine.grab(run, 0, content)
    assert result.destroyed == [1]
    assert ids(run.items) == [0, 2, 3]


def test_alchemists_touch_triples_some_gold_deterministically():
    upgrades = {"alchemists_touch": 1}
    hits = 0
    for i in range(200):
        run = make_run([item(i, "gold_medium", 500, 500)], upgrades)
        r = game_engine.grab(run, i, content)
        if r.transmuted:
            hits += 1
            assert r.value == by_value("gold_medium") * 3 == run.items[0].value
    assert 0.07 < hits / 200 < 0.25  # ~15%
    i = first_id_where(lambda r: r.transmuted, "gold_medium", upgrades)
    again = make_run([item(i, "gold_medium", 500, 500)], upgrades)
    assert game_engine.grab(again, i, content).transmuted


def test_alchemists_touch_turns_as_many_nuggets_to_stone_as_to_gems():
    upgrades = {"alchemists_touch": 1}
    chance = fx("alchemists_touch").transmute_chance
    gems = stones = 0
    for i in range(400):
        run = make_run([item(i, "gold_large", 500, 500)], upgrades)
        r = game_engine.grab(run, i, content)
        assert not (r.transmuted and r.petrified)
        gems += r.transmuted
        if r.petrified:
            stones += 1
            assert r.value == game_engine.stone_value(content.minerals_by_id["gold_large"].weight) == run.items[0].value
            assert run.items[0].petrified
    assert abs(gems / 400 - chance) < 0.06 and abs(stones / 400 - chance) < 0.06


def test_stone_counts_as_a_rock_when_collected():
    upgrades = {"alchemists_touch": 1, "hot_streak": 1, "scrap_baron": 1}
    i = first_id_where(lambda r: r.petrified, "gold_large", upgrades)
    run = make_run([item(j, "gold_small", 300 + 30 * j, 600) for j in range(2)] + [item(i, "gold_large", 900, 700)], upgrades)
    game_engine.collect_item(run, 0, content)
    game_engine.collect_item(run, 1, content)
    assert run.streak == 2
    game_engine.grab(run, i, content)
    result = game_engine.collect_item(run, i, content)
    assert run.streak == 0 and run.scrap == 1  # broke the streak, fed the scrap pile
    assert result.value == game_engine.stone_value(content.minerals_by_id["gold_large"].weight)


def test_alchemists_touch_only_works_on_gold():
    upgrades = {"alchemists_touch": 1}
    for i in range(60):
        run = make_run([item(i, "diamond", 500, 500)], upgrades)
        assert not game_engine.grab(run, i, content).transmuted


def test_echo_grab_leaves_a_copy_with_a_new_id():
    upgrades = {"echo_grab": 1}
    i = first_id_where(lambda r: bool(r.spawned), "diamond", upgrades)
    run = make_run([item(i, "diamond", 500, 520)], upgrades)
    result = game_engine.grab(run, i, content)
    (copy,) = result.spawned
    assert result.echoed
    assert copy.id != i and copy.mineral_id == "diamond" and (copy.x, copy.y) == (500, 520)
    assert copy in run.items and run.next_item_id == copy.id + 1


def test_echo_grab_only_copies_precious_finds():
    def echoes(mineral_id: str) -> int:
        return sum(game_engine.grab(make_run([item(i, mineral_id, 500, 520)], {"echo_grab": 1}), i, content).echoed for i in range(120))

    for precious in ("diamond", "ruby", "crystal_shard", "gold_chest", "gold_giant", "golden_idol", "golden_scarab", "mole_diamond"):
        assert 15 <= echoes(precious) <= 45, precious  # one in four
    for plain in ("gold_small", "gold_medium", "gold_large", "rock_small", "boulder", "clay_pot", "mole"):
        assert echoes(plain) == 0, plain
    assert not any(game_engine.is_high_value(item(0, m.id, 0, 0), m) for m in content.minerals if m.category == "boss")


def test_echo_grab_goes_by_what_the_hook_turned_it_into():
    gold = content.minerals_by_id["gold_giant"]
    assert not game_engine.is_high_value(item(0, "gold_giant", 0, 0).model_copy(update={"petrified": True}), gold)
    small = content.minerals_by_id["gold_small"]
    assert game_engine.is_high_value(item(0, "gold_small", 0, 0).model_copy(update={"transmuted": True}), small)


def test_leech_line_adds_time_for_treasure_only():
    run = make_run([item(0, "gold_small", 400, 400), item(1, "rock_small", 600, 400)], {"leech_line": 2})
    assert game_engine.grab(run, 0, content).time_bonus == pytest.approx(fx("leech_line").time_per_grab * 2)
    assert game_engine.grab(run, 1, content).time_bonus == 0


def test_static_charge_fires_every_nth_grab():
    n = int(fx("static_charge").static_charges)
    run = make_run([item(0, "gold_small", 400, 400)], {"static_charge": 1})
    fired = [game_engine.grab(run, 0, content).lightning for _ in range(n * 2)]
    assert fired == ([False] * (n - 1) + [True]) * 2


def test_prism_claw_boosts_the_nearest_gold_when_grabbing_a_gem():
    boost = fx("prism_claw").prism_boost
    run = make_run(
        [item(0, "diamond", 500, 500)] + [item(i, "gold_small", 500 + 40 * i, 500) for i in range(1, 5)],
        {"prism_claw": 1},
    )
    result = game_engine.grab(run, 0, content)
    base = by_value("gold_small")
    assert result.boosted == {i: round(base * (1 + boost)) for i in (1, 2, 3)}
    assert next(o for o in run.items if o.id == 4).value == base


def test_a_diamond_mole_is_a_gem_for_prism_claw_and_echo_grab():
    nuggets = [item(i, "gold_small", 500 + 40 * i, 500) for i in range(1, 4)]
    run = make_run([item(0, "mole_diamond", 500, 500), *nuggets], {"prism_claw": 1})
    assert set(game_engine.grab(run, 0, content).boosted) == {1, 2, 3}
    run = make_run([item(0, "mole", 500, 500), *nuggets], {"prism_claw": 1})
    assert game_engine.grab(run, 0, content).boosted == {}
    mole = content.minerals_by_id["mole_diamond"]
    assert game_engine.is_high_value(item(0, "mole_diamond", 0, 0), mole.model_copy(update={"value": 1}))


def test_lodestone_reaches_the_hook_modifiers():
    run = make_run([], {"lodestone_core": 1})
    assert run.hook.lodestone_radius == fx("lodestone_core").lodestone_radius


# --- Haul triggers -------------------------------------------------------------------------------


def test_coin_fountain_sprays_nuggets_every_nth_haul():
    e = fx("coin_fountain")
    run = make_run([item(i, "gold_small", 300 + 30 * i, 600) for i in range(10)], {"coin_fountain": 1})
    spawned = [game_engine.collect_item(run, i, content).spawned for i in range(int(e.fountain_every))]
    assert all(not s for s in spawned[:-1])
    assert len(spawned[-1]) == e.fountain_count and all(s.mineral_id == "gold_small" for s in spawned[-1])


def test_greedy_gut_grows_values_after_big_hauls():
    run = make_run([item(0, "gold_large", 400, 400), item(1, "gold_small", 600, 400)], {"greedy_gut": 1})
    before = run.value_mult
    game_engine.collect_item(run, 1, content)  # small haul: nothing
    assert run.value_mult == before
    game_engine.collect_item(run, 0, content)
    assert run.value_mult == pytest.approx(before + fx("greedy_gut").big_haul_bonus)


def test_hot_streak_after_three_treasures_and_rocks_reset_it():
    n = int(fx("hot_streak").hot_streak)
    run = make_run([item(i, "gold_small", 300 + 30 * i, 600) for i in range(8)] + [item(20, "rock_small", 900, 600)],
                   {"hot_streak": 1})
    hot = [game_engine.collect_item(run, i, content).hot for i in range(n)]
    assert hot == [False] * (n - 1) + [True]
    game_engine.collect_item(run, 3, content)
    game_engine.collect_item(run, 20, content)  # rock: streak resets
    assert run.streak == 0


def test_tithe_shrine_takes_a_share_and_pays_a_trinket():
    tithe = fx("tithe_shrine").tithe
    run = make_run([item(0, "gold_large", 400, 400)], {"tithe_shrine": 1})
    result = game_engine.collect_item(run, 0, content)
    assert run.shrine == round(400 * tithe) and result.value == 400 - run.shrine
    run.shrine = game_engine.SHRINE_PRICE + 5
    run.money = run.target
    end = game_engine.finish_level(run, content)
    assert end.shrine_trinket is not None and end.shrine_trinket.id in run.trinkets and run.shrine == 5


def test_crit_cascade_refills_an_active():
    run = make_run([item(0, "gold_small", 400, 400)], {"crit_cascade": 1, "dynamite": 1})
    run.crit_from_items = 1.0
    game_engine._recompute(run, content)
    charges = run.active_charges["dynamite"]
    result = game_engine.collect_item(run, 0, content)
    assert result.critical and result.refilled == "dynamite" and run.active_charges["dynamite"] == charges + 1


def test_knockout_coin_removes_the_rock_nearest_the_winch():
    run = make_run(
        [item(0, "gold_large", 400, 900), item(1, "rock_small", 936, 320), item(2, "rock_small", 200, 900)],
        {"knockout_coin": 1},
    )
    assert game_engine.collect_item(run, 0, content).destroyed == [1]
    assert ids(run.items) == [2]


def test_jackpot_bell_pays_half_again_for_big_throws():
    mult = 1 + fx("jackpot_bell").jackpot_mult
    assert mult == 1.5
    run = make_run([item(0, "gold_large", 400, 400), item(1, "gold_large", 500, 400)], {"jackpot_bell": 1})
    assert game_engine.collect_item(run, 0, content, haul_size=2).value == 400
    assert game_engine.collect_item(run, 1, content, haul_size=3).value == round(400 * mult)


def test_scrap_baron_pays_for_every_fifth_rock():
    run = make_run([item(i, "rock_small", 300 + 40 * i, 600) for i in range(5)], {"scrap_baron": 1})
    bonuses = [game_engine.collect_item(run, i, content).bonus for i in range(5)]
    assert bonuses == [0, 0, 0, 0, game_engine.SCRAP_PAYOUT]
    assert run.value_mult == pytest.approx(game_engine.SCRAP_VALUE)


def test_mimic_pup_rolls_a_chest_every_few_rocks():
    n = int(fx("mimic_pup").mimic_rocks)
    run = make_run([item(i, "rock_small", 300 + 40 * i, 600) for i in range(n)], {"mimic_pup": 1})
    results = [game_engine.collect_item(run, i, content) for i in range(n)]
    assert all(r.trinket is None and r.bonus == 0 for r in results[:-1])
    assert results[-1].trinket is not None or results[-1].bonus >= 100


def test_skeleton_key_opens_the_mimic_pups_chests_too():
    n = int(fx("mimic_pup").mimic_rocks)

    def feed(seed, *in_use):
        run = make_run([item(i, "rock_small", 300 + 40 * i, 600) for i in range(n)], {"mimic_pup": 1})
        run.seed, run.trinkets, run.equipped = seed, ["skeleton_key"], list(in_use)  # in the bag or in use: held either way
        game_engine._recompute(run, content)
        return [game_engine.collect_item(run, i, content) for i in range(n)][-1]

    pairs = [(feed(seed), feed(seed, "skeleton_key")) for seed in range(80)]
    assert {plain.trinket is None for plain, _ in pairs} == {True, False}
    for plain, keyed in pairs:
        assert (plain.trinket is None) == (keyed.trinket is None)  # the key changes nothing about that
        if plain.trinket:
            assert plain.bonus == 0 and 150 <= keyed.bonus <= 1050 and keyed.bonus_reason == "Mimic Pup"
        else:
            assert keyed.bonus == round(plain.bonus * 1.5)


def test_family_heirloom_rewards_levels_without_actives():
    bonus = fx("family_heirloom").heirloom_bonus
    run = make_run([], {"family_heirloom": 1, "time_freeze": 1})
    run.money = run.target
    assert game_engine.finish_level(run, content).heirloom == bonus
    assert run.value_mult == pytest.approx(bonus)
    if run.status == "choosing_upgrade":  # anything but another active, which would take its place
        game_engine.choose_upgrade(run, next(u.id for u in run.upgrade_choices if u.kind != "active"), content)
    game_engine.use_active(run, "time_freeze", content)
    run.money = run.target
    assert game_engine.finish_level(run, content).heirloom == 0


# --- Mid-level spawns ----------------------------------------------------------------------------


def test_gold_rain_spawns_nuggets_three_times_a_level():
    run = make_run([], {"gold_rain_totem": 1})
    for _ in range(game_engine.GOLD_RAINS_PER_LEVEL):
        drops = game_engine.gold_rain(run, content)
        assert len(drops) == fx("gold_rain_totem").gold_rain
    with pytest.raises(GameRuleError):
        game_engine.gold_rain(run, content)
    assert len(run.items) == game_engine.GOLD_RAINS_PER_LEVEL * fx("gold_rain_totem").gold_rain


def test_gold_rain_needs_the_totem():
    with pytest.raises(GameRuleError):
        game_engine.gold_rain(make_run([]), content)


def test_crystal_garden_regrows_each_crystal_once():
    run = make_run([item(0, "crystal_cluster", 900, 700)], {"crystal_garden": 1})
    shards = game_engine.shatter(run, 0, content)
    assert all(s.parent_id == 0 for s in shards)
    results = [game_engine.collect_item(run, s.id, content) for s in shards]
    assert all(not r.spawned for r in results[:-1])
    (grown,) = results[-1].spawned
    assert grown.mineral_id == "crystal_cluster"
    # The new cluster does not regrow again
    for s in game_engine.shatter(run, grown.id, content):
        assert not game_engine.collect_item(run, s.id, content).spawned


def test_spawns_are_deterministic():
    def rain():
        run = make_run([], {"gold_rain_totem": 1})
        return [(d.x, d.y) for d in game_engine.gold_rain(run, content)]

    assert rain() == rain()


# --- Transformations -----------------------------------------------------------------------------


def test_three_family_members_transform():
    run = make_run([], {"magnetic_hook": 1, "lodestone_core": 1})
    assert run.transformations == [] and run.hook.magnet_all == 0
    run.upgrades["orbiting_pebbles"] = 1
    game_engine._recompute(run, content)
    assert "magnetron" in run.transformations
    magnetron = next(t for t in content.transformations if t.id == "magnetron")
    assert run.hook.magnet_all == 1
    assert run.hook.magnet_radius == min(fx("magnetic_hook").magnet_radius + magnetron.effects.magnet_radius, MAX_MAGNET_RADIUS)


def test_demolitionist_blasts_bigger_and_leaves_gold():
    upgrades = {"dynamite": 1, "detonator": 1, "blasting_cap": 1}
    radius = content.minerals_by_id["tnt_barrel"].explosion_radius
    rock_r = content.minerals_by_id["rock_small"].radius
    run = make_run([item(0, "tnt_barrel", 600, 600), item(1, "rock_small", 600 + radius + rock_r + 20, 600)], upgrades)
    assert "demolitionist" in run.transformations
    blast = game_engine.explode(run, 0, content)
    assert blast.destroyed == [1]
    assert len(blast.spawned) == run.effects.blast_gold and all(s.mineral_id == "gold_small" for s in blast.spawned)


def test_demolitionist_empty_blasts_leave_no_gold():
    run = make_run([item(0, "gold_small", 600, 600)], {"dynamite": 1, "detonator": 1, "blasting_cap": 1})
    assert "demolitionist" in run.transformations
    result = game_engine.grab(run, 0, content)  # Blasting Cap goes off, but there is no rock nearby
    assert result.destroyed == [] and result.spawned == []


def test_the_transformations_in_the_game():
    assert {t.id for t in content.transformations} == {"magnetron", "demolitionist", "beastmaster", "tycoon", "chronomancer", "wanderer", "superconductor"}


# --- API -----------------------------------------------------------------------------------------


client = TestClient(app)


def test_grab_collect_and_gold_rain_endpoints():
    rid = client.post("/game/runs", json={"seed": 7}).json()["run_id"]
    state = game_service.store.get(rid)
    state.upgrades.update({"gold_rain_totem": 1, "leech_line": 1})
    game_engine._recompute(state, content)
    gold = next(i for i in state.items if content.minerals_by_id[i.mineral_id].category == "gold")

    res = client.post(f"/game/runs/{rid}/grab", json={"item_id": gold.id})
    assert res.status_code == 200 and res.json()["time_bonus"] == fx("leech_line").time_per_grab
    res = client.post(f"/game/runs/{rid}/collect", json={"item_id": gold.id, "haul_size": 2})
    assert res.status_code == 200 and "effects" in res.json()
    res = client.post(f"/game/runs/{rid}/gold-rain")
    assert res.status_code == 200 and len(res.json()["spawned"]) == fx("gold_rain_totem").gold_rain
    assert client.post(f"/game/runs/{rid}/collect", json={"item_id": gold.id, "haul_size": 0}).status_code == 422


def by_value(mineral_id: str) -> int:
    return content.minerals_by_id[mineral_id].value


def test_greedy_gut_and_heirloom_stop_growing():
    run = make_run([item(i, "gold_large", 300 + 50 * i, 600) for i in range(40)], {"greedy_gut": 1})
    for i in range(40):
        game_engine.collect_item(run, i, content)
    assert run.greedy_total == pytest.approx(game_engine.GREEDY_MAX)
    assert run.value_mult == pytest.approx(game_engine.GREEDY_MAX)

    run = make_run([], {"family_heirloom": 1})
    for _ in range(12):
        run.money = run.target
        if run.boss:  # boss levels pass by beating the boss
            run.boss.defeated = True
        game_engine.finish_level(run, content)
        if run.market:
            game_engine.leave_market(run, content)
        elif run.status == "choosing_upgrade":
            game_engine.choose_upgrade(run, run.upgrade_choices[0].id, content)
    assert run.heirloom_total == pytest.approx(game_engine.HEIRLOOM_MAX)


# --- Trinkets with their own rules ---------------------------------------------------------------


def test_gem_pouch_raises_gems_and_whatever_holds_one():
    gems = ["diamond", "ruby", "crystal_shard", "mole_diamond"]
    others = ["gold_large", "golden_scarab", "mole"]
    values = {}
    for trinkets in ([], ["gem_pouch"]):
        run = make_run([item(i, m, 100 * i + 100, 400) for i, m in enumerate(gems + others)], trinkets=trinkets)
        run.crits_disabled = True
        for i, m in enumerate(gems + others):
            run.crit_chance = 0  # a ruby adds some
            values[m, bool(trinkets)] = game_engine.collect_item(run, i, content).value
    bonus = content.trinkets_by_id["gem_pouch"].effects.gem_value
    for m in gems:
        assert values[m, True] == round(values[m, False] * (1 + bonus)), m
    for m in others:
        assert values[m, True] == values[m, False], m


def test_gem_pouch_counts_gold_turned_into_a_gem():
    upgrades = {"alchemists_touch": 1}
    i = first_id_where(lambda r: r.transmuted, upgrades=upgrades)
    run = make_run([item(i, "gold_small", 500, 500)], upgrades, ["gem_pouch"])
    grabbed = game_engine.grab(run, i, content).value
    bonus = content.trinkets_by_id["gem_pouch"].effects.gem_value
    assert game_engine.collect_item(run, i, content).value == round(grabbed * (1 + bonus))


def test_ruby_amulet_makes_crits_pay_triple():
    for trinkets, times in (([], 2), (["ruby_amulet"], 3)):
        run = make_run([item(0, "gold_large", 400, 400)], trinkets=trinkets)
        run.crit_chance = 1.0
        result = game_engine.collect_item(run, 0, content)
        assert result.critical and result.value == 400 * times


def test_dynamite_belt_adds_one_use_whatever_the_level():
    upgrades = {"dynamite": 2, "quick_reel": 1}
    assert make_run([], upgrades).active_charges == {"dynamite": 2}
    assert make_run([], upgrades, ["dynamite_belt"]).active_charges == {"dynamite": 3}


@pytest.mark.parametrize("held, gained", [([], 1), (["lucky_charm", "copper_coin", "iron_winch"], 0)])
def test_dynamite_belt_found_mid_level_works_at_once_unless_bagged(held, gained):
    belt = content.trinkets_by_id["dynamite_belt"]
    run = make_run([], {"turbo_reel": 1}, held)
    left = run.active_charges["turbo_reel"] - 1
    game_engine.use_active(run, "turbo_reel", content)
    assert game_engine._gain_trinket(run, belt) == gained
    assert run.active_charges == {"turbo_reel": left + gained} and (belt.id in run.equipped) == bool(gained)


def test_only_lead_line_shows_the_aim():
    assert make_run([], {"lead_line": 1}).hook.aim_line == 1
    bent = {"ricochet_hook": 1, "gravity_well": 1, "serpentine_line": 1}
    run = make_run([], bent)
    assert "wanderer" in run.transformations and run.hook.aim_line == 0
