"""Difficulty curve: how full each level is.

Quotas are fixed per level (app/data/levels.json, see app/schemas/level_plan.py) and the field is
generated to fit them. Targets are cumulative: target(level) = target(level - 1) + quota(level),
so surplus carries over.
"""

from collections.abc import Iterable, Mapping

from app.schemas.mineral import Mineral
from app.schemas.run import FieldItem

LEVEL_DURATION_SECONDS = 60

#: Items heavier than a hook without upgrades can lift don't count toward the quota.
BASE_MAX_LIFT = 10


def liftable_value(items: Iterable[FieldItem], minerals: Mapping[str, Mineral]) -> float:
    """Value on the field that counts toward the quota: liftable items, weighted by each mineral's quota_weight."""
    return sum(i.value * minerals[i.mineral_id].quota_weight for i in items if i.weight <= BASE_MAX_LIFT)


def item_count(level: int) -> int:
    """Fields keep growing until level 9 (107 items), so later quotas mean more work, not just a bigger share."""
    return min(44 + 7 * level, 107)


def rock_weight_mult(level: int) -> float:
    """Rocks get more common every level (+15% spawn weight per level)."""
    return 1 + 0.15 * (level - 1)
