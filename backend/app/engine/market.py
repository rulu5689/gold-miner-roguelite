"""The market after a boss: random enhancements at prices that have nothing to do with them."""

import random

from app.schemas.market import Market, MarketOffer, MarketRules
from app.schemas.upgrade import Enhancement

PRICE_STEP = 10


def draw_prices(rules: MarketRules, quota: int, rng: random.Random) -> list[int]:
    """One price per offer, drawn from the deck without putting them back."""
    deck = [card for card in rules.prices for _ in range(card.cards)]
    prices = []
    for card in rng.sample(deck, rules.offers):
        price = rng.uniform(card.low, card.high) * (quota if card.of_quota else 1)
        prices.append(max(PRICE_STEP, round(price / PRICE_STEP) * PRICE_STEP))
    return prices


def open_market(goods: list[Enhancement], rules: MarketRules, quota: int, purse: int, rng: random.Random) -> Market | None:
    if not goods:
        return None
    offers = [MarketOffer(upgrade=u, price=p) for u, p in zip(goods, draw_prices(rules, quota, rng))]
    return Market(offers=offers, purse=max(0, purse), quota=quota)
