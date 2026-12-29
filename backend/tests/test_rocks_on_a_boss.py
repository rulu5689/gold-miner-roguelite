"""What works on rocks works on what a boss is made of: a golem's plates, a snake's stones, King Rex's bones."""

import math

import pytest

from app.engine import boss_engine, game_engine
from app.engine.boss_engine import BossRuleError
from app.engine.game_engine import NUGGET
from app.engine.level_engine import reachable
from tests.test_game_engine import content, fx
from tests.test_new_items import start

#: Boss level, and a piece of its boss.
PIECES = [
    (5, "golem_plate"),
    (5, "golem_core_plate"),
    (10, "snake_neck_stone"),
    (10, "snake_body_stone"),
    (10, "snake_tail_stone"),
    (20, "rex_tail_bone"),
    (20, "rex_rib"),
    (20, "rex_leg"),
    (20, "rex_arm"),
    (20, "rex_jaw"),
    (25, "belt_rock"),
    (25, "belt_coal"),
]
on_every_piece = pytest.mark.parametrize("level, piece", PIECES)
#: ... except the ones that TNT only shakes off.
on_what_breaks = pytest.mark.parametrize("level, piece", [p for p in PIECES if p[0] != 20])


def fight(level: int, upgrades: dict[str, int] | None = None, trinkets: tuple[str, ...] = ()):
    run = game_engine.new_practice_run("boss", 7, content, level, build="none")
    run.upgrades, run.trinkets, run.equipped = dict(upgrades or {}), list(trinkets), list(trinkets)
    game_engine._recompute(run, content)
    start(run)
    return run


def piece_of(run, mineral_id: str):
    return next(i for i in run.items if i.mineral_id == mineral_id)


def gold_in(piece: str) -> str:
    """A nugget; what lies on a belt stays as big as it is."""
    return "belt_gold" if piece.startswith("belt") else NUGGET


def there(run, piece) -> bool:
    return any(i.id == piece.id for i in run.items)


def bring_home(run, piece, **kwargs):
    game_engine.grab(run, piece.id, content, 0)
    return game_engine.collect_item(run, piece.id, content, **kwargs)


def test_every_piece_is_in_the_list():
    built = {layer.plate for boss in content.bosses for layer in boss.layers}
    built |= {slot.bone for boss in content.bosses if boss.fossil for slot in boss.fossil.bones}
    built |= {load for boss in content.bosses if boss.belt for load in boss.belt.loads}
    rocks = {m.id for m in content.minerals if m.id in built and m.category == "rock"}
    assert rocks == {piece for _, piece in PIECES} == {m.id for m in content.minerals if m.category == "rock" and not m.spawns}


# --- Broken where it is --------------------------------------------------------------------------


@on_what_breaks
def test_a_blast_breaks_it_pays_for_it_and_leaves_nuggets(level, piece):
    run = fight(level, {"demolition_expert": 1, "detonator": 1, "blasting_cap": 1})
    assert "demolitionist" in run.transformations
    it = piece_of(run, piece)
    blast = game_engine._blast(run, it.x, it.y, 10, content)
    assert it.id in blast.destroyed and blast.paid >= it.value
    assert [i.mineral_id for i in blast.spawned] == [NUGGET] * int(run.effects.blast_gold)


@on_every_piece
def test_the_drill_goes_through_it_and_a_phoenix_melts_it_into_gold(level, piece):
    run = fight(level, {"bore_drill": 1})
    it = piece_of(run, piece)
    assert game_engine.drill_item(run, it.id, content, 0).spawned == [] and not there(run, it)
    run = fight(level, {"phoenix": 1})
    it = piece_of(run, piece)
    gold = game_engine.drill_item(run, it.id, content, 0).spawned
    assert [i.mineral_id for i in gold] == [gold_in(piece)] and not there(run, it)
    assert reachable(gold[0].x, gold[0].y)


@on_every_piece
def test_the_pickaxe_and_the_little_golem_leave_a_nugget(level, piece):
    run = fight(level, {"pickaxe_throw": 1})
    it = piece_of(run, piece)
    hit = game_engine.use_active(run, "pickaxe_throw", content, [it.id], boss_at=0)
    assert hit.destroyed_ids == [it.id] and [i.mineral_id for i in hit.spawned] == [NUGGET]
    run = fight(level, {"rock_golem": 1})
    it = piece_of(run, piece)
    stomped = game_engine.companion(run, "golem", it.id, content, 0)
    assert stomped.destroyed == [it.id] and [i.mineral_id for i in stomped.spawned] == [NUGGET] and not there(run, it)


@on_every_piece
def test_a_thunderbolt_bursts_it_but_never_the_heart(level, piece):
    run = fight(level, {"thunderbolt": 1, "demolition_expert": 1})
    it, heart = piece_of(run, piece), next(i for i in run.items if boss_engine.is_heart(run, i))
    with pytest.raises(BossRuleError):
        game_engine.use_active(run, "thunderbolt", content, [heart.id], boss_at=0)
    bolt = game_engine.use_active(run, "thunderbolt", content, [it.id], boss_at=0)
    assert bolt.destroyed_ids == [it.id] and bolt.paid >= it.value and not there(run, it)


@on_what_breaks
def test_a_powder_keg_leaves_gold_for_every_piece(level, piece):
    run = fight(level, {"special_delivery": 1})
    it = piece_of(run, piece)
    keg = game_engine._spawn(run, content, "tnt_keg", [(it.x, it.y)])[0]
    before = {i.id for i in run.items if content.minerals_by_id[i.mineral_id].category == "rock"}
    blast = game_engine.explode(run, keg.id, content, 0)
    broken = before & set(blast.destroyed)
    assert it.id in broken
    assert len([i for i in blast.spawned if i.mineral_id == gold_in(piece)]) == len(broken)


def test_king_rexs_bones_only_fall_off_in_a_blast():
    run = fight(20, {"special_delivery": 1})
    rib = piece_of(run, "rex_rib")
    keg = game_engine._spawn(run, content, "tnt_keg", [(rib.x, rib.y)])[0]
    spawned = game_engine.explode(run, keg.id, content, 0).spawned
    assert spawned and all(content.minerals_by_id[i.mineral_id].category == "rock" for i in spawned)


def test_gold_out_of_a_golems_plate_lands_beside_him():
    run = fight(5, {"phoenix": 1})
    boss = run.boss
    for plate in [i for i in run.items if i.mineral_id in ("golem_plate", "golem_core_plate")]:
        side = plate.x - boss.x
        (gold,) = game_engine.drill_item(run, plate.id, content).spawned
        assert abs(gold.x - boss.x) > boss.radius + 26 + gold.radius and gold.y > boss.y
        assert abs(side) < 1 or (gold.x > boss.x) == (side > 0)
        assert reachable(gold.x, gold.y)
        # Nothing of the golem is in the way of a straight throw at it
        dx, dy = gold.x - 936, gold.y - 169
        t = ((boss.x - 936) * dx + (boss.y - 169) * dy) / (dx * dx + dy * dy)
        assert math.hypot(936 + t * dx - boss.x, 169 + t * dy - boss.y) > boss.radius


# --- Brought home --------------------------------------------------------------------------------

#: A hook that lifts the stones behind the snake's head.
STRONG = {"heavy_duty": 1}


@on_every_piece
def test_it_is_a_rock_for_everything_that_is_fed_with_rocks(level, piece):
    plain = fight(level, STRONG)
    worth = bring_home(plain, piece_of(plain, piece)).value
    run = fight(level, STRONG | {"hourglass_sand": 1, "scrap_baron": 1, "mixed_bag": 1, "mimic_pup": 1})
    result = bring_home(run, piece_of(run, piece))
    assert result.time_bonus == run.effects.time_per_rock > 0
    assert run.scrap == 1 and run.kinds == ["rock"] and run.rocks_fed == 1
    hammer = fight(level, STRONG, trinkets=("rock_hammer",))
    assert bring_home(hammer, piece_of(hammer, piece)).value == pytest.approx(3 * worth, abs=2)


@on_every_piece
def test_it_can_be_smelted_turned_to_gold_and_powers_the_dynamo(level, piece):
    weight = content.minerals_by_id[piece].weight
    run = fight(level, STRONG | {"smelter": 1})
    it = piece_of(run, piece)
    game_engine.grab(run, it.id, content, 0)
    melted = game_engine.use_active(run, "smelter", content, [it.id])
    assert melted.revalued[it.id] > it.weight and it.smelted
    run = fight(level, STRONG | {"midas_claw": 1})
    assert bring_home(run, piece_of(run, piece)).value >= weight * run.rock_value_per_weight > 0
    run = fight(level, STRONG | {"dynamo": 1})
    bring_home(run, piece_of(run, piece))
    assert run.dynamo == pytest.approx(min(weight, run.effects.dynamo))


@on_every_piece
def test_the_knockout_coin_can_knock_it_out(level, piece):
    run = fight(level, {"knockout_coin": 1})
    it = piece_of(run, piece)
    big = game_engine._spawn(run, content, "gold_large", [(900, 500)], value=2000)[0]
    run.items = [it, big]
    assert game_engine.collect_item(run, big.id, content).destroyed == [it.id]


# --- Sandstone -----------------------------------------------------------------------------------


@on_every_piece
def test_sandstone_makes_it_half_as_heavy_but_no_smaller(level, piece):
    run, mineral = fight(level, {"sandstone": 1}), content.minerals_by_id[piece]
    for it in (i for i in run.items if i.mineral_id == piece):
        assert it.weight == pytest.approx(mineral.weight * (1 - fx("sandstone").rock_lighten))
        assert (it.radius, it.value) == (mineral.radius, mineral.value)
    heart = next(i for i in run.items if boss_engine.is_heart(run, i))
    assert heart.weight == content.minerals_by_id[heart.mineral_id].weight


def test_sandstone_softens_what_comes_later_too():
    run = fight(5, {"sandstone": 1})
    golem = next(b for b in content.bosses if b.id == "rock_golem")
    run.items.remove(piece_of(run, "golem_plate"))
    spawned = []
    for _ in golem.actions:
        spawned += game_engine.boss_action(run, content).spawned
    plate = next(i for i in spawned if i.mineral_id == "golem_plate")
    rock = next(i for i in spawned if i.mineral_id == "rock_large")
    large = content.minerals_by_id["rock_large"]
    assert (plate.weight, plate.radius) == (2.5, 26)
    assert (rock.weight, rock.radius) == (pytest.approx(large.weight / 2), pytest.approx(large.radius * 0.75))
