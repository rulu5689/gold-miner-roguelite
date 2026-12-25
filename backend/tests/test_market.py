"""The market after a boss (app/engine/market.py and `game_engine.buy`)."""

from collections import Counter

import pytest
from fastapi.testclient import TestClient

from app.core.rng import make_rng
from app.engine import game_engine, market
from app.engine.game_engine import GameRuleError
from app.engine.upgrade_engine import goods_for_sale
from app.main import app
from app.services import game_service
from app.services.content import game_content

content = game_content()
RULES = content.market
#: The rules hold for more than one offer too (market.json decides how many there are).
THREE = RULES.model_copy(update={"offers": 3})
QUOTA_6 = content.levels.quota(6)


def beat_the_golem(seed: int = 1, spare: int = 5000, loot: int = 1900, upgrades: dict[str, int] | None = None):
    """A run that has just beaten the level 5 boss, `spare` above its target, with `loot` earned there."""
    run = game_engine.new_run("m", seed, content)
    run.level = 5
    run.boss = None
    run.upgrades = dict(upgrades or {})
    game_engine._add_boss(run, content)
    game_engine._recompute(run, content)
    run.target = content.levels.target(5)
    run.money = run.target + spare
    run.start_money = run.money - loot
    run.boss.defeated = True
    assert game_engine.finish_level(run, content).passed
    return run


def test_it_opens_after_a_boss_only_and_takes_the_place_of_the_free_cards():
    run = beat_the_golem()
    assert run.status == "choosing_upgrade" and len(run.market.offers) == RULES.offers == 1
    assert run.upgrade_choices == []
    run = game_engine.new_run("m", 1, content)
    run.money = run.target + 5000
    game_engine.finish_level(run, content)
    assert run.status == "choosing_upgrade" and run.market is None and len(run.upgrade_choices) == 3


def test_the_goods_are_different_from_each_other(monkeypatch):
    monkeypatch.setattr(content, "market", THREE)
    for seed in range(60):
        run = beat_the_golem(seed)
        on_sale = [o.upgrade.id for o in run.market.offers]
        assert len(set(on_sale)) == len(on_sale) == 3
        assert sum(o.upgrade.hook_form is not None for o in run.market.offers) <= 1


def test_the_same_run_finds_the_same_market():
    assert beat_the_golem(7).market == beat_the_golem(7).market
    assert len({tuple((o.upgrade.id, o.price) for o in beat_the_golem(s).market.offers) for s in range(20)}) > 15


def test_prices_run_from_a_steal_to_daylight_robbery_whatever_is_on_sale():
    prices: dict[str, list[int]] = {}
    for seed in range(1500):
        rng = make_rng(seed, "prices")
        goods = goods_for_sale(content.upgrades, RULES.offers, content.grades.upgrades, rng)
        for offer in market.open_market(goods, RULES, QUOTA_6, 0, rng).offers:
            prices.setdefault(offer.upgrade.id, []).append(offer.price)
    every = [p for ps in prices.values() for p in ps]
    assert min(every) == 50 and max(every) > 4000
    assert 0.2 < sum(p <= 200 for p in every) / len(every) < 0.4
    assert 0.2 < sum(p >= 2000 for p in every) / len(every) < 0.4
    for ps in prices.values():  # the best ones go for a song too, and the worst ones for a fortune
        if len(ps) >= 40:
            assert min(ps) <= 200 and max(ps) >= 2000


def test_never_more_steep_prices_than_there_are_in_the_deck():
    steep = next(card for card in RULES.prices if card.id == "steep")
    for seed in range(300):
        prices = market.draw_prices(THREE, QUOTA_6, make_rng(seed, "x"))
        assert len(prices) == 3 and sum(p >= steep.low * QUOTA_6 for p in prices) <= steep.cards


def cheapest(run):
    return min(run.market.offers, key=lambda o: o.price)


def test_buying_takes_the_money_and_works_at_once():
    run = beat_the_golem()
    offer = cheapest(run)
    money, purse, target = run.money, run.market.purse, run.target
    game_engine.buy(run, offer.upgrade.id, content)
    assert run.upgrades == {offer.upgrade.id: 1} and offer.sold
    assert (run.money, run.market.purse) == (money - offer.price, purse - offer.price)
    assert run.target == target  # paid from what you had to spare
    with pytest.raises(GameRuleError):
        game_engine.buy(run, offer.upgrade.id, content)  # there was only one
    game_engine.leave_market(run, content)
    assert run.status == "playing" and run.market is None and run.upgrades == {offer.upgrade.id: 1}


def test_you_can_only_spend_what_you_have_beyond_the_target():
    run = beat_the_golem(spare=2500, loot=1900)
    assert run.market.purse == 2500
    dear = next(r for r in (beat_the_golem(s, spare=0, loot=30) for s in range(50)) if cheapest(r).price > 30)
    with pytest.raises(GameRuleError, match="costs"):
        game_engine.buy(dear, cheapest(dear).upgrade.id, content)


def test_whoever_was_behind_can_spend_what_the_boss_paid(monkeypatch):
    monkeypatch.setattr(content, "market", THREE)
    for seed in range(40):
        run = beat_the_golem(seed, spare=-1200, loot=1900)
        assert run.market.purse == 1900
        for offer in run.market.offers:
            if offer.price <= run.market.purse:
                game_engine.buy(run, offer.upgrade.id, content)
        # ...and the next level still asks its own quota, not a dollar more
        assert run.target - run.money == QUOTA_6


def test_the_next_level_never_asks_more_than_its_quota(monkeypatch):
    monkeypatch.setattr(content, "market", THREE)
    for seed in range(60):
        run = beat_the_golem(seed, spare=1000, loot=1900)
        for offer in run.market.offers:
            if offer.price <= run.market.purse:
                game_engine.buy(run, offer.upgrade.id, content)
        assert 0 <= run.target - run.money <= QUOTA_6 and run.money >= 0


def test_goods_never_spoil_each_other():
    seen = Counter()
    for seed in range(400):
        goods = goods_for_sale(content.upgrades, 3, content.grades.upgrades, make_rng(seed, "goods"))
        seen.update(u.id for u in goods)
        assert sum(u.hook_form is not None for u in goods) <= 1
        if any(u.effects.no_crit > 0 for u in goods):
            assert not any("crit_chance" in u.effects.used_fields() for u in goods)
    assert len(seen) > 40


def test_owning_everything_the_game_goes_on():
    everything = {u.id: u.max_stacks for u in content.upgrades}
    run = beat_the_golem(upgrades=everything)
    assert run.status == "playing" and run.market is None and run.level == 6


def test_you_can_leave_without_buying():
    run = beat_the_golem()
    money = run.money
    game_engine.leave_market(run, content)
    assert run.status == "playing" and run.market is None and run.upgrades == {} and run.money == money == run.start_money
    before = run.model_copy(deep=True)
    game_engine.leave_market(run, content)  # once more, because the answer got lost
    assert run == before


def test_there_is_no_market_to_leave_after_other_levels():
    run = game_engine.new_run("m", 1, content)
    run.money = run.target
    game_engine.finish_level(run, content)
    with pytest.raises(GameRuleError, match="isn't open"):
        game_engine.leave_market(run, content)


def test_trinkets_can_be_swapped_at_the_market():
    run = beat_the_golem()
    run.trinkets = ["copper_coin", "lucky_charm"]
    game_engine.equip_trinkets(run, ["lucky_charm"], content)
    assert run.equipped == ["lucky_charm"] and run.market is not None
    game_engine.leave_market(run, content)
    assert run.equipped == ["lucky_charm"]


def test_the_endpoint():
    client = TestClient(app)
    run = beat_the_golem()
    game_service.store.save(run)
    offer = cheapest(run)
    res = client.post(f"/game/runs/{run.run_id}/market", json={"upgrade_id": offer.upgrade.id})
    assert res.status_code == 200
    assert res.json()["upgrades"] == {offer.upgrade.id: 1}
    assert [o["sold"] for o in res.json()["market"]["offers"]].count(True) == 1
    assert client.post(f"/game/runs/{run.run_id}/market", json={"upgrade_id": offer.upgrade.id}).status_code == 400
    assert client.post(f"/game/runs/{run.run_id}/market", json={"upgrade_id": "nope"}).status_code == 400
    left = client.post(f"/game/runs/{run.run_id}/market/leave")
    assert left.status_code == 200 and left.json()["status"] == "playing" and left.json()["market"] is None
    assert client.post("/game/runs/nobody/market/leave").status_code == 404


def test_practice_has_no_market():
    run = game_engine.new_practice_run("p", 1, content, 5, build="none")
    run.boss.defeated = True
    assert game_engine.finish_level(run, content).passed
    assert run.market is None


def test_a_saved_run_comes_back_to_the_same_market():
    run = beat_the_golem()
    game_engine.buy(run, cheapest(run).upgrade.id, content)
    again = type(run).model_validate_json(run.model_dump_json())
    game_engine.resume(again, content)
    assert again.market == run.market
    # ...without anything that has left the game since
    again.market.offers[0].upgrade = again.market.offers[0].upgrade.model_copy(update={"id": "an_upgrade_we_removed"})
    game_engine.resume(again, content)
    assert len(again.market.offers) == RULES.offers - 1
    assert game_engine.can_continue(again, content)  # nothing on sale, but the way out is there


def test_a_run_saved_when_free_cards_followed_the_market_has_none_now():
    run = beat_the_golem()
    run.upgrade_choices = content.upgrades[:3]
    game_engine.resume(run, content)
    assert run.upgrade_choices == [] and run.market is not None


def test_a_run_saved_before_there_were_markets_goes_on():
    run = beat_the_golem()
    old = run.model_dump(mode="json")
    del old["market"], old["start_money"]
    old["upgrade_choices"] = [u.model_dump(mode="json") for u in content.upgrades[:3]]
    again = type(run).model_validate(old)
    game_engine.choose_upgrade(again, again.upgrade_choices[0].id, content)
    assert again.status == "playing" and again.start_money == again.money
