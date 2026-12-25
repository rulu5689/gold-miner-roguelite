"""Every item has a grade (B, A, S, SS), and the stronger it is, the less often it turns up."""

import json
import random
from collections import Counter

import pytest
from pydantic import ValidationError

from app.engine import game_engine, grades
from app.engine.upgrade_engine import CHOICES_PER_LEVEL, goods_for_sale, offer_upgrades
from app.schemas.grade import GRADES, GradeOdds
from app.schemas.run import RunState
from app.schemas.trinket import Trinket
from app.schemas.upgrade import Enhancement
from app.services.content import RegisterError, check_enhancement, check_trinket, game_content, load_enhancements

content = game_content()
ODDS = content.grades.upgrades
#: From here on everything is on offer.
LATE = max(u.min_level for u in content.upgrades)


def shares(items):
    n = Counter(i.grade for i in items)
    return {g: n[g] / len(items) for g in GRADES}


def chances(odds):
    return {g: odds[g] / sum(odds.values()) for g in GRADES}


@pytest.mark.parametrize("items", [content.upgrades, content.trinkets], ids=["enhancements", "trinkets"])
def test_every_live_item_has_a_grade_and_every_grade_has_items(items):
    assert {i.grade for i in items} == set(GRADES)


def test_a_live_item_without_a_grade_is_an_error():
    enhancement = content.upgrades[0].model_copy(update={"grade": None})
    with pytest.raises(RegisterError):
        check_enhancement(enhancement)
    with pytest.raises(RegisterError):
        check_trinket(content.trinkets[0].model_copy(update={"grade": None}))
    check_enhancement(enhancement.model_copy(update={"status": "planned"}))  # an idea needs none yet


def test_any_stronger_item_is_rarer_than_any_weaker_one():
    """Not just the grades: every single item, with as many as share its grade."""
    found = [t for t in content.trinkets if t.dropped_by is None]
    for items, odds in ((content.upgrades, ODDS), (found, content.grades.trinkets)):
        count = Counter(i.grade for i in items)
        each = [odds[g] / count[g] for g in GRADES]
        assert all(weaker > 1.2 * stronger for weaker, stronger in zip(each, each[1:]))


def test_the_cards_after_a_level_follow_the_odds():
    cards = [u for seed in range(2000) for u in offer_upgrades(seed, LATE, {}, content.upgrades, ODDS)]
    assert len(cards) == 2000 * CHOICES_PER_LEVEL
    share, want = shares(cards), chances(ODDS)
    assert all(abs(share[g] - want[g]) < 0.02 for g in GRADES)


def test_the_market_follows_the_same_odds():
    goods = [goods_for_sale(content.upgrades, 1, ODDS, random.Random(seed))[0] for seed in range(5000)]
    share, want = shares(goods), chances(ODDS)
    assert all(abs(share[g] - want[g]) < 0.02 for g in GRADES)


def test_owning_weak_ones_does_not_make_strong_ones_likelier():
    weak = [u for u in content.upgrades if u.grade == "B"]
    owned = {u.id: u.max_stacks for u in weak[: len(weak) // 2]}
    cards = [u for seed in range(2000) for u in offer_upgrades(seed, LATE, owned, content.upgrades, ODDS)]
    assert abs(shares(cards)["SS"] - chances(ODDS)["SS"]) < 0.015


def test_when_a_grade_is_used_up_it_is_the_one_below():
    def trinket(name, grade):
        return Trinket(id=name, name=name, description="", status="live", grade=grade)

    pool = [trinket("b", "B"), trinket("s", "S")]
    only = {"B": 1e-9, "A": 1e-9, "S": 1e-9, "SS": 1}
    assert grades.draw(pool, only, random.Random(1)).id == "s"
    assert grades.draw(pool, only | {"SS": 1e-9, "A": 1}, random.Random(1)).id == "b"
    assert grades.draw(pool[1:], only | {"SS": 1e-9, "A": 1}, random.Random(1)).id == "s"  # nothing below: one above


def test_the_odds_are_checked():
    good = {"B": 4, "A": 3, "S": 2, "SS": 1}
    GradeOdds(upgrades=good, trinkets=good)
    for bad in ({"B": 4, "A": 3, "S": 2}, good | {"SS": 0}, good | {"SS": 3}):
        with pytest.raises(ValidationError):
            GradeOdds(upgrades=bad, trinkets=good)


def test_a_run_saved_before_there_were_grades_goes_on():
    run = game_engine.new_practice_run("old", 3, content, 6)
    run.status = "choosing_upgrade"
    run.upgrade_choices = [content.upgrades_by_id["bore_drill"]]
    saved = json.loads(run.model_dump_json())
    card = saved["upgrade_choices"][0]
    del card["grade"]
    card["offer_weight"], card["effects"]["an_effect_we_removed"] = 0.4, 1
    run = RunState.model_validate_json(json.dumps(saved))
    game_engine.resume(run, content)
    assert run.upgrade_choices == [content.upgrades_by_id["bore_drill"]]  # today's card, grade and all


def test_the_register_itself_is_still_strict():
    entry = load_enhancements()[0].model_dump()
    with pytest.raises(ValidationError):
        Enhancement.model_validate(entry | {"offer_weight": 1})
