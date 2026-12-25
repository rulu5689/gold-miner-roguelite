"""Lightning. A bolt that comes down in the ground charges the treasure it hits: it crackles, and it's worth more
from then on. With Superconductor every bolt leaps on to one more treasure.

(The other kind of bolt, the one that pulls treasure onto the hook, is the frontend's: Static Charge, Chain
Lightning.)
"""

import math

from app.engine.game_content import GameContent
from app.schemas.run import FieldItem, RunState

#: Charged treasure is worth this much more.
CHARGE_BOOST = 0.5
#: A bolt doesn't bother with anything worth less (small nuggets, moles).
WORTH_A_BOLT = 100
#: What it can charge. A chest may hold a trinket, and a crystal would only break.
CONDUCTS = frozenset({"gold", "gem", "creature"})


def can_charge(run: RunState, item: FieldItem, content: GameContent) -> bool:
    """Loose treasure that's worth something and that this run's hook can lift. Each one is charged once."""
    return (
        content.minerals_by_id[item.mineral_id].category in CONDUCTS
        and item.value >= WORTH_A_BOLT
        and item.weight <= run.hook.max_lift_weight
        and not (item.charged or item.hooked or item.petrified)
        and item.behind is None
        and item.bone is None
    )


def strike(run: RunState, item: FieldItem, content: GameContent) -> list[FieldItem]:
    """A bolt hits `item`. Returns everything it charged, in the order it got there."""
    _charge(item)
    return [item, *leap(run, item.x, item.y, content)]


def leap(run: RunState, x: float, y: float, content: GameContent) -> list[FieldItem]:
    """Superconductor: from (x, y) the bolt goes on to the nearest treasure that isn't charged yet."""
    struck: list[FieldItem] = []
    for _ in range(int(run.effects.conduct)):
        near = min(_targets(run, content), key=lambda i: math.hypot(i.x - x, i.y - y), default=None)
        if near is None:
            break
        _charge(near)
        struck.append(near)
        x, y = near.x, near.y
    return struck


def strike_best(run: RunState, content: GameContent) -> list[FieldItem]:
    """A bolt hits the most valuable treasure it can charge (nothing, if there is none)."""
    best = max(_targets(run, content), key=lambda i: i.value, default=None)
    return strike(run, best, content) if best else []


def _charge(item: FieldItem) -> None:
    item.charged = True
    item.value = round(item.value * (1 + CHARGE_BOOST))


def _targets(run: RunState, content: GameContent) -> list[FieldItem]:
    return [item for item in run.items if can_charge(run, item, content)]
