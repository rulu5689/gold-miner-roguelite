"""Trinkets only work while they're in one of the slots: in the bag, every one of them does nothing at all."""

import pytest

from app.engine import boss_engine, boss_parts, game_engine
from app.services.game_service import game_content

CONTENT = game_content()
TRINKETS = [t.id for t in CONTENT.trinkets]
#: Enhancements that do something extra together with a trinket, or have uses a trinket adds to.
PARTNERS = {"snake_charmer": 1, "mimic_pup": 1, "dynamite": 1}
#: What a run says about its trinkets themselves.
OWNERSHIP = {"trinkets", "equipped"}


@pytest.fixture(autouse=True)
def no_new_trinkets(monkeypatch):
    """What drops, and how often, depends on what you own on purpose; and a new one goes straight to a free slot."""
    monkeypatch.setattr(game_engine, "chest_trinket_chance", lambda run: 0.0)
    monkeypatch.setattr(game_engine, "draw_trinket", lambda *args: None)


def level(number: int, owned=(), equipped=(), upgrades=PARTNERS):
    run = game_engine.new_practice_run("bag", 7, CONTENT, number, build="none")
    run.practice = False
    run.upgrades, run.trinkets, run.equipped = dict(upgrades), list(owned), list(equipped)
    game_engine._recompute(run, CONTENT)
    game_engine._start_level(run, CONTENT)
    return run


def play(run) -> list:
    """The same moves whatever you own: the boss attacks, things are thrown at and brought in, and time runs out."""
    story = [run.model_dump(exclude=OWNERSHIP)]
    for step in range(24):
        if run.status != "playing" or (run.boss and boss_engine.heart_exposed(run)):
            break
        if run.boss:
            story.append(vars(game_engine.boss_action(run, CONTENT)))
        item = run.items[step * 5 % len(run.items)]
        category = CONTENT.minerals_by_id[item.mineral_id].category
        try:
            if category == "explosive":
                story.append(vars(game_engine.explode(run, item.id, CONTENT)))
            elif category == "crystal":
                story.append(game_engine.shatter(run, item.id, CONTENT))
            else:
                story.append(vars(game_engine.grab(run, item.id, CONTENT)))
                game_engine.collect_haul(run, [item.id], CONTENT, on_paid=lambda _, paid: story.append(vars(paid)))
        except (game_engine.GameRuleError, boss_parts.BossRuleError) as refused:
            story.append(str(refused))
        story.append(run.model_dump(exclude=OWNERSHIP))
    if run.boss is None:
        run.money = run.target - 60  # a little short: the Insurance Policy's moment
        story.append(vars(game_engine.finish_level(run, CONTENT)))
    return story


@pytest.mark.parametrize("number", [3, 5, 10, 15, 20, 25])
def test_trinkets_in_the_bag_do_nothing_bosses_included(number):
    without = play(level(number))
    for trinket in TRINKETS:
        assert play(level(number, owned=[trinket])) == without, trinket


@pytest.mark.parametrize(("trinket", "boss_level"), [(t.id, {"rock_golem": 5, "rock_snake": 10, "nugget_burglar": 15, "king_rex": 20, "big_gus": 25}[t.against.boss]) for t in CONTENT.trinkets if t.against])
def test_what_a_trinket_does_to_its_boss_takes_a_slot(trinket, boss_level):
    without = play(level(boss_level))
    assert play(level(boss_level, owned=[trinket], equipped=[trinket])) != without


@pytest.mark.parametrize(("form", "trinket"), [(f, t) for f in CONTENT.transformations for t in f.members if t in TRINKETS], ids=lambda x: getattr(x, "id", x))
def test_a_set_lasts_as_long_as_its_trinket_is_in_a_slot(form, trinket):
    others = [m for m in form.members if m in CONTENT.upgrades_by_id][: form.needs - 1]
    upgrades = {uid: 1 for uid in others}
    run, plain = level(7, owned=[trinket], upgrades=upgrades), level(7, upgrades=upgrades)
    assert form.id not in run.transformations
    run.status = "choosing_upgrade"
    game_engine.equip_trinkets(run, [trinket], CONTENT)
    assert form.id in run.transformations
    game_engine.equip_trinkets(run, [], CONTENT)
    assert form.id not in run.transformations
    assert (run.effects, run.hook, run.time_limit) == (plain.effects, plain.hook, plain.time_limit)
