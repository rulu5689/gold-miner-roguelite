import math

import pytest

from app.core.rng import make_rng
from app.engine import game_engine
from app.engine.game_engine import GameRuleError
from app.schemas.run import TRINKET_SLOTS, FieldItem
from app.schemas.grade import GRADES
from app.services.content import game_content

content = game_content()
by_id = content.minerals_by_id


def fx(upgrade_id: str):
    """Effects of an enhancement, read from the register (so tuning doesn't break tests)."""
    return content.upgrades_by_id[upgrade_id].effects


def tfx(trinket_id: str):
    return content.trinkets_by_id[trinket_id].effects


def item(id: int, mineral_id: str, x: float, y: float, value: int | None = None) -> FieldItem:
    m = by_id[mineral_id]
    return FieldItem(id=id, mineral_id=mineral_id, x=x, y=y, radius=m.radius, weight=m.weight, value=value or m.value)


def make_run(items, upgrades=None, trinkets=None):
    run = game_engine.new_run("r", 1, content)
    run.items = items
    run.upgrades = upgrades or {}
    run.trinkets = trinkets or []
    run.equipped = list(run.trinkets)
    game_engine._recompute(run, content)
    game_engine._start_level(run, content)
    return run


def test_collect_adds_money_once():
    run = make_run([item(0, "gold_large", 100, 200)])
    assert game_engine.collect_item(run, 0, content).value == 400
    assert run.money == 400 and run.items == []
    with pytest.raises(GameRuleError):
        game_engine.collect_item(run, 0, content)


def test_explosion_destroys_only_nearby_rocks():
    run = make_run(
        [
            item(0, "tnt_barrel", 300, 300),
            item(1, "rock_small", 360, 300),  # near: destroyed
            item(2, "gold_small", 320, 340),  # near but gold: kept
            item(3, "rock_large", 800, 300),  # far: kept
        ]
    )
    assert game_engine.explode(run, 0, content).destroyed == [1]
    assert [i.id for i in run.items] == [2, 3]


def test_cannot_collect_barrel_or_explode_gold():
    run = make_run([item(0, "tnt_barrel", 300, 300), item(1, "gold_small", 500, 300)])
    with pytest.raises(GameRuleError):
        game_engine.collect_item(run, 0, content)
    assert len(run.items) == 2
    with pytest.raises(GameRuleError):
        game_engine.explode(run, 1, content)


def test_finish_level_pass_and_fail():
    run = make_run([])
    first_target = run.target
    run.money = first_target
    assert game_engine.finish_level(run, content).passed is True
    assert run.level == 2 and run.items
    assert run.target == first_target + content.levels.quota(2)  # cumulative
    assert run.status == "choosing_upgrade" and len(run.upgrade_choices) == 3
    with pytest.raises(GameRuleError):  # must pick an upgrade before playing on
        game_engine.finish_level(run, content)

    game_engine.choose_upgrade(run, run.upgrade_choices[0].id, content)
    assert game_engine.finish_level(run, content).passed is False
    assert run.status == "game_over"
    with pytest.raises(GameRuleError):
        game_engine.finish_level(run, content)


def test_ruby_raises_crit_chance_and_crits_double_value():
    run = make_run([item(i, "ruby", 100 + 10 * i, 300) for i in range(120)])
    results = [game_engine.collect_item(run, i, content) for i in range(120)]
    assert run.crit_chance == pytest.approx(0.3)  # as far as rubies go (tests/test_gems.py)
    assert (results[0].value, results[0].critical) == (500, False)  # first ruby: crit chance was still 0
    assert all(r.value == 1000 for r in results if r.critical)
    assert any(r.critical for r in results)


def test_crits_are_deterministic():
    def play():
        run = make_run([item(i, "gold_small", 50 + 40 * i, 300) for i in range(20)])
        run.crit_chance = 0.5
        return [game_engine.collect_item(run, i, content).value for i in range(20)]

    assert play() == play()


def test_huge_items_need_heavy_duty():
    run = make_run([item(0, "gold_giant", 300, 300)])
    with pytest.raises(GameRuleError):
        game_engine.collect_item(run, 0, content)
    run = make_run([item(0, "gold_giant", 300, 300)], upgrades={"heavy_duty": 1})
    assert game_engine.collect_item(run, 0, content).value == by_id["gold_giant"].value


def test_choose_upgrade_rejects_unoffered():
    run = make_run([])
    run.money = 700
    game_engine.finish_level(run, content)
    not_offered = next(u.id for u in content.upgrades if u not in run.upgrade_choices)
    with pytest.raises(GameRuleError):
        game_engine.choose_upgrade(run, not_offered, content)


# --- New effects -------------------------------------------------------------


def test_value_mult_and_time_bonus_from_upgrades_and_trinkets():
    run = make_run(
        [item(0, "gold_medium", 300, 300)], upgrades={"midas_touch": 2, "overtime": 1}, trinkets=["hourglass"]
    )
    value_mult = 2 * fx("midas_touch").value_mult
    assert run.value_mult == pytest.approx(value_mult)
    assert run.time_limit == 60 + fx("overtime").time_bonus + tfx("hourglass").time_bonus
    assert game_engine.collect_item(run, 0, content).value == round(150 * (1 + value_mult))


def test_crit_chance_adds_up_from_all_sources():
    run = make_run([item(0, "ruby", 300, 300)], upgrades={"lucky_strike": 2}, trinkets=["lucky_charm"])
    expected = 2 * fx("lucky_strike").crit_chance + tfx("lucky_charm").crit_chance
    assert run.crit_chance == pytest.approx(expected)
    game_engine.collect_item(run, 0, content)
    assert run.crit_chance == pytest.approx(expected + 0.03)


def test_trinket_and_upgrade_hook_effects_stack():
    run = make_run([], upgrades={"heavy_duty": 1}, trinkets=["titan_winch", "leather_gloves"])
    hd, tw, lg = fx("heavy_duty"), tfx("titan_winch"), tfx("leather_gloves")
    assert run.hook.max_lift_weight == 10 + hd.max_lift_weight + tw.max_lift_weight
    assert run.hook.strength == hd.strength + tw.strength
    assert run.hook.reel_speed_mult == pytest.approx(1 + lg.reel_speed_mult)


# --- Golden chests -----------------------------------------------------------


def test_chests_drop_trinkets_or_gold_deterministically():
    def open_chests():
        run = make_run([item(i, "gold_chest", 40 + 30 * i, 300, value=300) for i in range(30)])
        return run, [game_engine.collect_item(run, i, content) for i in range(30)]

    run, results = open_chests()
    found = [r.trinket.id for r in results if r.trinket]
    assert found and any(r.value == 300 for r in results)  # some trinkets, some gold
    assert len(found) == len(set(found)) == len(run.trinkets)  # no duplicates, all kept
    key = found.index("skeleton_key") + 1 if "skeleton_key" in found else None  # from then on they hold both
    assert all(r.value == 0 for r in [r for r in results if r.trinket][:key])
    assert [r.trinket.id if r.trinket else r.value for r in open_chests()[1]] == [
        r.trinket.id if r.trinket else r.value for r in results
    ]


def test_chest_trinkets_fill_the_slots_then_the_bag():
    run = make_run([item(i, "gold_chest", 40 + 30 * i, 300) for i in range(30)])
    for i in range(30):
        game_engine.collect_item(run, i, content)
        # The first three work immediately; the rest wait in the bag
        assert run.equipped == run.trinkets[:TRINKET_SLOTS]
        assert run.effects == game_engine.total_effects(run.upgrades, content.upgrades_by_id, run.equipped, content.trinkets_by_id)
    assert len(run.trinkets) > TRINKET_SLOTS == 3


# --- Trinket slots -----------------------------------------------------------


def between_levels(trinkets, upgrades=None):
    """A run on the upgrade screen, with the first three of `trinkets` in use."""
    run = make_run([], upgrades=upgrades, trinkets=trinkets)
    run.equipped = trinkets[:TRINKET_SLOTS]
    game_engine._recompute(run, content)
    run.money = run.target
    game_engine.finish_level(run, content)
    assert run.status == "choosing_upgrade"
    return run


def test_swapping_trinkets_changes_what_takes_effect():
    run = between_levels(["lucky_charm", "leather_gloves", "copper_coin", "hourglass"])
    assert run.time_limit == 60 and run.crit_chance == pytest.approx(tfx("lucky_charm").crit_chance)
    game_engine.equip_trinkets(run, ["hourglass", "copper_coin"], content)
    assert run.time_limit == 60 + tfx("hourglass").time_bonus
    assert run.crit_chance == 0 and run.hook.reel_speed_mult == 1
    assert run.value_mult == pytest.approx(tfx("copper_coin").value_mult)
    assert len(run.trinkets) == 4  # nothing is lost
    # The choice holds through the upgrade pick and into the level
    game_engine.choose_upgrade(run, run.upgrade_choices[0].id, content)
    assert run.equipped == ["hourglass", "copper_coin"] and run.effects.time_bonus >= tfx("hourglass").time_bonus


@pytest.mark.parametrize(
    "ids, why",
    [
        (["lucky_charm", "leather_gloves", "copper_coin", "hourglass"], "Only 3"),
        (["lucky_charm", "lucky_charm"], "two slots"),
        (["midas_crown"], "not owned"),
    ],
)
def test_bad_trinket_choices_are_refused(ids, why):
    run = between_levels(["lucky_charm", "leather_gloves", "copper_coin", "hourglass"])
    with pytest.raises(GameRuleError, match=why):
        game_engine.equip_trinkets(run, ids, content)
    assert run.equipped == ["lucky_charm", "leather_gloves", "copper_coin"]


def test_trinkets_cant_be_swapped_during_a_level():
    run = make_run([], trinkets=["lucky_charm"])
    with pytest.raises(GameRuleError, match="between levels"):
        game_engine.equip_trinkets(run, [], content)


def test_only_trinkets_in_use_count_toward_transformations():
    trinkets = ["lucky_charm", "leather_gloves", "copper_coin", "magnet_ring"]
    run = between_levels(trinkets, upgrades={"magnetic_hook": 1, "lodestone_core": 1})
    assert "magnetron" not in run.transformations  # the ring is in the bag
    game_engine.equip_trinkets(run, ["magnet_ring", "copper_coin"], content)
    assert "magnetron" in run.transformations
    game_engine.equip_trinkets(run, ["copper_coin"], content)
    assert "magnetron" not in run.transformations


# --- Actives -----------------------------------------------------------------


def test_actives_refill_each_level_with_stacks():
    run = make_run([], upgrades={"dynamite": 2, "quick_reel": 1})
    assert run.active_charges == {"dynamite": 2}
    run = make_run([], upgrades={"turbo_reel": 1, "quick_reel": 1})
    assert run.active_charges == {"turbo_reel": 2}
    game_engine.use_active(run, "turbo_reel", content)
    assert run.active_charges["turbo_reel"] == 1
    game_engine.use_active(run, "turbo_reel", content)
    with pytest.raises(GameRuleError):
        game_engine.use_active(run, "turbo_reel", content)

    run.money = 10_000
    game_engine.finish_level(run, content)
    run.upgrade_choices = [content.upgrades_by_id["midas_touch"]]  # (another active would take its place)
    game_engine.choose_upgrade(run, "midas_touch", content)
    assert run.active_charges["turbo_reel"] == 2


def test_cannot_use_unowned_or_passive():
    run = make_run([], upgrades={"quick_reel": 1})
    with pytest.raises(GameRuleError):
        game_engine.use_active(run, "dynamite", content)
    with pytest.raises(GameRuleError):
        game_engine.use_active(run, "quick_reel", content)


def test_dynamite_destroys_carried_items_without_money():
    run = make_run([item(0, "rock_large", 300, 300), item(1, "gold_small", 600, 300)], upgrades={"dynamite": 1})
    result = game_engine.use_active(run, "dynamite", content, item_ids=[0])
    assert result.destroyed_ids == [0] and run.money == 0
    assert [i.id for i in run.items] == [1]
    with pytest.raises(GameRuleError):  # no charges left
        game_engine.use_active(run, "dynamite", content, item_ids=[1])


def test_detonator_destroys_rocks_around_the_hook():
    run = make_run(
        [item(0, "rock_small", 300, 300), item(1, "gold_small", 320, 300), item(2, "rock_small", 700, 300)],
        upgrades={"detonator": 1},
    )
    result = game_engine.use_active(run, "detonator", content, x=310, y=300)
    assert result.destroyed_ids == [0]
    assert [i.id for i in run.items] == [1, 2]


def test_gold_rush_doubles_next_items_and_stacks_with_crit():
    run = make_run([item(i, "gold_small", 50 + 40 * i, 300) for i in range(5)], upgrades={"gold_rush": 1})
    game_engine.use_active(run, "gold_rush", content)
    values = [game_engine.collect_item(run, i, content).value for i in range(5)]
    assert values == [100, 100, 100, 50, 50]

    run = make_run([item(0, "gold_small", 50, 300)], upgrades={"gold_rush": 1})
    run.crit_chance = 1.0
    game_engine.use_active(run, "gold_rush", content)
    assert game_engine.collect_item(run, 0, content).value == 200  # 50 x2 crit x2 rush


def test_gold_rush_ends_with_the_level():
    run = make_run([], upgrades={"gold_rush": 1})
    game_engine.use_active(run, "gold_rush", content)
    run.money = 10_000
    game_engine.finish_level(run, content)
    game_engine.choose_upgrade(run, run.upgrade_choices[0].id, content)
    assert run.gold_rush_items == 0


# --- Hook forms --------------------------------------------------------------


def test_sandworm_eats_part_of_the_loot():
    run = make_run([item(0, "gold_large", 300, 300)], upgrades={"sandworm": 1})
    eat = fx("sandworm").loot_eaten
    assert run.hook_form == "sandworm" and run.loot_eaten == eat
    assert run.hook.shoot_speed_mult > 2 and run.hook.reel_speed_mult > 1 and run.hook.homing > 0
    result = game_engine.collect_item(run, 0, content)
    assert (result.value, result.eaten) == (400 - round(400 * eat), round(400 * eat))
    assert run.money == result.value


def test_sandworm_eats_after_crit_and_gold_rush():
    run = make_run([item(0, "gold_small", 300, 300)], upgrades={"sandworm": 1, "gold_rush": 1})
    run.crit_chance = 1.0
    game_engine.use_active(run, "gold_rush", content)
    result = game_engine.collect_item(run, 0, content)
    eaten = round(200 * fx("sandworm").loot_eaten)  # 50 x2 crit x2 rush = 200, then the worm eats its share
    assert (result.value, result.eaten) == (200 - eaten, eaten)


def _worm_throw(seed: int, items=None, **kwargs):
    """One throw with the Sandworm that brings back everything on the field."""
    run = make_run(items or [item(0, "gold_large", 300, 300), item(1, "gold_small", 500, 300)], upgrades={"sandworm": 1}, **kwargs)
    run.seed = seed
    paid = []
    game_engine.collect_haul(run, [i.id for i in run.items], content, on_paid=lambda item_id, result: paid.append(result))
    return run, paid


def test_sandworm_sometimes_swallows_the_whole_throw():
    throws = [_worm_throw(seed) for seed in range(600)]
    swallowed = [(run, paid) for run, paid in throws if any(r.swallowed for r in paid)]
    chance = fx("sandworm").swallow_chance
    assert 0 < chance <= 0.15
    assert len(swallowed) / len(throws) == pytest.approx(chance, abs=0.04)
    for run, paid in swallowed:
        assert all(r.swallowed for r in paid)  # all of it or none of it
        assert run.items == [] and run.money == 0 and run.hauls == 0
        assert [(r.value, r.eaten) for r in paid] == [(0, 400), (0, 50)]
    fine = next(run for run, paid in throws if not paid[0].swallowed)
    assert fine.money > 0 and fine.hauls == 2


def test_a_swallowed_throw_is_the_same_every_time():
    for seed in range(30):
        assert [r.swallowed for r in _worm_throw(seed)[1]] == [r.swallowed for r in _worm_throw(seed)[1]]


def test_a_swallowed_chest_drops_no_trinket():
    chest = [item(0, "gold_chest", 300, 300)]
    throws = [_worm_throw(seed, [i.model_copy() for i in chest]) for seed in range(300)]
    swallowed = [(run, paid[0]) for run, paid in throws if paid[0].swallowed]
    assert swallowed
    for run, result in swallowed:
        assert result.trinket is None and run.trinkets == [] and result.eaten > 0


def test_only_the_sandworm_swallows():
    for seed in range(200):
        run = make_run([item(0, "gold_large", 300, 300)], upgrades={"kraken": 1})
        run.seed = seed
        game_engine.collect_haul(run, [0], content, on_paid=lambda item_id, result: None)
        assert run.money == 400


def test_sandworm_and_kraken_squirm_while_you_aim():
    for form in ("sandworm", "kraken"):
        assert 0 < make_run([], upgrades={form: 1}).hook.squirm <= 1
    assert make_run([], upgrades={"bore_drill": 1}).hook.squirm == 0


def test_normal_hook_has_no_form():
    run = make_run([], upgrades={"quick_reel": 1})
    assert run.hook_form is None and run.loot_eaten == 0


def test_black_hole_modifiers():
    run = make_run([], upgrades={"black_hole": 1, "double_hook": 1})
    assert run.hook_form == "black_hole"
    bh = fx("black_hole")
    assert run.hook.vacuum_radius == bh.vacuum_radius > 0
    assert run.hook.capacity == 1 + bh.capacity + 1  # base + black hole + double hook
    assert run.hook.shoot_speed_mult < 1
    assert run.loot_eaten == 0


def test_bore_drill_shreds_rocks_only():
    run = make_run(
        [item(0, "rock_small", 300, 300), item(1, "boulder", 500, 300), item(2, "gold_small", 700, 300)],
        upgrades={"bore_drill": 1},
    )
    assert run.hook.drill == 1 and run.hook.shoot_speed_mult == pytest.approx(1 + fx("bore_drill").shoot_speed_mult)
    assert game_engine.drill_item(run, 0, content).destroyed == [0]
    assert game_engine.drill_item(run, 1, content).destroyed == [1]  # boulders too
    assert run.money == 0
    with pytest.raises(GameRuleError):
        game_engine.drill_item(run, 2, content)  # not a rock
    assert [i.id for i in run.items] == [2]


def test_cannot_drill_without_the_drill():
    run = make_run([item(0, "rock_small", 300, 300)], upgrades={"quick_reel": 1})
    with pytest.raises(GameRuleError):
        game_engine.drill_item(run, 0, content)


def test_kraken_modifiers():
    run = make_run([], upgrades={"kraken": 1, "double_hook": 1})
    assert run.hook_form == "kraken"
    assert run.hook.grab_any_size == 1
    assert run.hook.capacity == 1 + fx("kraken").capacity + 1  # base + kraken + double hook
    assert run.hook.capacity == 3
    assert run.hook.reach == fx("kraken").reach > 0
    # It takes its time, on the way out and on the way back
    plain = make_run([]).hook
    assert run.hook.shoot_speed_mult < plain.shoot_speed_mult and run.hook.reel_speed_mult < plain.reel_speed_mult


def test_midas_claw_prices_rocks_like_gold():
    run = make_run(
        [item(0, "rock_small", 100, 300), item(1, "rock_large", 300, 300), item(2, "gold_small", 500, 300)],
        upgrades={"midas_claw": 1},
    )
    assert run.hook_form == "midas_claw"
    per_weight = fx("midas_claw").rock_value_per_weight
    assert game_engine.collect_item(run, 0, content).value == round(per_weight * 3)  # small rock, weight 3
    assert game_engine.collect_item(run, 1, content).value == round(per_weight * 9)  # large rock, weight 9
    assert game_engine.collect_item(run, 2, content).value == 50  # gold unchanged


def test_midas_claw_disables_crits():
    run = make_run([item(0, "ruby", 100, 300), item(1, "gold_small", 300, 300)],
                   upgrades={"midas_claw": 1, "lucky_strike": 3}, trinkets=["lucky_charm"])
    assert run.crits_disabled and run.crit_chance == 0
    game_engine.collect_item(run, 0, content)  # ruby still pays, but adds no crit
    assert run.crit_chance == 0
    assert game_engine.collect_item(run, 1, content).critical is False


def test_midas_claw_stops_offering_crit_upgrades():
    run = make_run([], upgrades={"midas_claw": 1})
    for level in range(2, 30):
        run.money = 10**9
        if run.boss:  # boss levels pass by beating the boss
            run.boss.defeated = True
        game_engine.finish_level(run, content)
        on_offer = [*run.upgrade_choices, *(o.upgrade for o in run.market.offers)] if run.market else run.upgrade_choices
        assert not any("crit_chance" in u.effects.used_fields() for u in on_offer)
        if run.market:
            game_engine.leave_market(run, content)
        elif run.upgrade_choices:
            game_engine.choose_upgrade(run, run.upgrade_choices[0].id, content)


def test_black_hole_stops_offering_chain_hook():
    offers = []
    for seed in range(60):
        run = make_run([], upgrades={"black_hole": 1})
        run.seed = seed
        run.money = 10**9
        game_engine.finish_level(run, content)
        offers += [u.id for u in run.upgrade_choices]
    assert offers and "chain_hook" not in offers


# --- Creatures, hazards, crystals --------------------------------------------


def test_snakes_and_crystals_cannot_be_collected():
    run = make_run([item(0, "snake", 300, 300), item(1, "crystal_cluster", 500, 300)])
    for i in (0, 1):
        with pytest.raises(GameRuleError):
            game_engine.collect_item(run, i, content)
    assert len(run.items) == 2


def test_creatures_pay_like_treasure():
    run = make_run([item(0, "mole", 300, 300), item(1, "mole_diamond", 500, 300)])
    assert game_engine.collect_item(run, 0, content).value == by_id["mole"].value
    assert game_engine.collect_item(run, 1, content).value == by_id["mole_diamond"].value


def test_crystal_shatters_into_collectable_shards():
    crystal = by_id["crystal_cluster"]
    run = make_run([item(0, "crystal_cluster", 600, 500)])
    run.next_item_id = 50
    shards = game_engine.shatter(run, 0, content)
    assert len(shards) == crystal.shatter_count
    assert [s.id for s in shards] == [50, 51, 52] and run.next_item_id == 53
    assert all(s.mineral_id == crystal.shatter_into for s in shards)
    assert sum(s.value for s in shards) == crystal.value  # the cluster's value is what its shards pay
    assert all(40 <= ((s.x - 600) ** 2 + (s.y - 500) ** 2) ** 0.5 <= 85 for s in shards)
    for s in shards:
        assert game_engine.collect_item(run, s.id, content).value == s.value
    with pytest.raises(GameRuleError):
        game_engine.shatter(run, 0, content)  # already gone


def test_shatter_is_deterministic():
    def shards():
        run = make_run([item(0, "crystal_cluster", 600, 500)])
        return [(s.x, s.y) for s in game_engine.shatter(run, 0, content)]

    assert shards() == shards()


@pytest.mark.parametrize("seed", range(12))
def test_shards_land_clear_of_everything_nearby(seed):
    ring = [item(i, "rock_small", round(600 + 62 * math.cos(i * math.tau / 7)), round(600 + 62 * math.sin(i * math.tau / 7))) for i in range(1, 6)]
    run = make_run([item(0, "crystal_cluster", 600, 600), *ring])  # a ring of rocks with a gap in it
    run.seed = seed
    for shard in game_engine.shatter(run, 0, content):
        others = [o for o in run.items if o is not shard]
        assert min(math.hypot(o.x - shard.x, o.y - shard.y) - o.radius - shard.radius for o in others) > 0
        assert math.hypot(shard.x - 600, shard.y - 600) < 150


@pytest.mark.parametrize("effect, use", [("gold_rain_totem", "gold_rain"), ("coin_fountain", "fountain")])
def test_nuggets_from_nowhere_land_clear_too(effect, use):
    field = [item(i, "rock_large", 120 + 95 * (i % 18), 330 + 110 * (i // 18)) for i in range(108)]
    run = make_run(field, {effect: 1})
    if use == "gold_rain":
        new = game_engine.gold_rain(run, content)
    else:
        run.hauls = int(run.effects.fountain_every) - 1
        new = game_engine.collect_item(run, 0, content).spawned
    assert new
    for nugget in new:
        assert min(math.hypot(o.x - nugget.x, o.y - nugget.y) - o.radius - nugget.radius for o in run.items if o is not nugget) > 0


def test_only_crystals_shatter():
    run = make_run([item(0, "gold_small", 300, 300)])
    with pytest.raises(GameRuleError):
        game_engine.shatter(run, 0, content)


def test_chests_give_trinkets_less_often_the_more_you_own():
    run = make_run([])
    chances = []
    for t in ["lucky_charm", "leather_gloves", "miners_lamp", "copper_coin", "iron_winch"]:
        chances.append(game_engine.chest_trinket_chance(run))
        run.trinkets.append(t)
    assert chances[0] == game_engine.CHEST_TRINKET_CHANCE
    assert chances == sorted(chances, reverse=True) and chances[-1] < chances[0] / 2


UNLOCKS = tuple(t.unlocked_by for t in content.trinkets if t.unlocked_by)


def drops(owned=(), unlocked=UNLOCKS, n=4000):
    """How often a drawn trinket is of each grade."""
    run = make_run([])
    run.trinkets, run.unlocked = list(owned), list(unlocked)
    run.max_trinkets = 99
    found = [game_engine.draw_trinket(run, content, make_rng(seed, "draw")) for seed in range(n)]
    assert not {t.id for t in found} & set(owned)
    return {g: sum(t.grade == g for t in found) / n for g in GRADES}


def of_grade(*grades):
    return [t.id for t in content.trinkets if t.grade in grades and t.dropped_by is None]


def test_good_trinkets_are_hard_to_find():
    share = drops()
    assert 0.17 < share["A"] < 0.25
    assert 0.02 < share["S"] < 0.06
    assert 0.003 < share["SS"] < 0.02


def test_owning_the_weak_ones_does_not_make_good_ones_likelier():
    fresh, late = drops(), drops(owned=of_grade("B")[:6])
    assert all(abs(fresh[g] - late[g]) < 0.03 for g in GRADES)


def test_a_grade_you_own_all_of_turns_into_the_one_below():
    share = drops(owned=of_grade("A", "SS"))
    assert share["A"] == share["SS"] == 0 and share["B"] > 0.9
    # nothing below either: then it's one from above, and nothing once you own them all
    assert drops(owned=of_grade("B"))["A"] > 0.9
    run = make_run([])
    run.trinkets, run.unlocked, run.max_trinkets = of_grade(*GRADES), list(UNLOCKS), 99
    assert game_engine.draw_trinket(run, content, make_rng(1)) is None


def test_a_run_holds_ten_trinkets_at_most(monkeypatch):
    monkeypatch.setattr(game_engine, "chest_trinket_chance", lambda run: 1.0)
    ids = [t.id for t in content.trinkets if t.dropped_by is None]

    def run_with(owned, level=1):
        run = game_engine.new_practice_run("ten", 5, content, level, build="none")
        run.trinkets, run.equipped = ids[:owned], ids[: run.trinket_slots]
        return run

    def open_chest(run):
        run.items.append(item(900, "gold_chest", 936, 600, value=300))
        return game_engine.collect_item(run, 900, content)

    run = run_with(9)
    assert run.max_trinkets == 10
    assert open_chest(run).trinket is not None and len(run.trinkets) == 10
    full = open_chest(run)
    assert full.trinket is None and full.value > 0 and len(run.trinkets) == 10  # gold instead

    # a boss pays, but drops nothing: not even the one only King Rex has
    for level in (5, 20):
        run = run_with(10, level)
        heart = next(i for i in run.items if i.mineral_id == run.boss.heart)
        run.boss.expose_at = 99
        if run.boss.fossil:
            run.items = [i for i in run.items if i.bone in (None, "skull", "leg1", "leg2")]
            game_engine.fossil_changes(run, content)
        game_engine.grab(run, heart.id, content, 0)
        won = game_engine.collect_item(run, heart.id, content)
        assert won.boss_defeated and won.trinket is None and won.value > 0 and len(run.trinkets) == 10

