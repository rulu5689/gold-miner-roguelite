"""Difficulty curve: how full each level is and how much of it you must collect.

A level's quota is a share of the liftable value actually on its field, so difficulty means
"how much of this field you must clear" whatever the field rolled. The share rises each level.
Targets are cumulative: target(level) = target(level - 1) + quota(level), so surplus carries over.
"""

from collections.abc import Iterable, Mapping

from app.schemas.mineral import Mineral
from app.schemas.run import FieldItem

LEVEL_DURATION_SECONDS = 60

#: Share of the field's liftable value needed to pass: level 1 needs 33%, +2.5 points a level, at most 60%.
QUOTA_SHARE_START = 0.23
QUOTA_SHARE_STEP = 0.008
QUOTA_SHARE_MAX = 0.32

#: Items heavier than a hook without upgrades can lift don't count toward the quota.
BASE_MAX_LIFT = 10


def quota_share(level: int) -> float:
    return min(QUOTA_SHARE_MAX, QUOTA_SHARE_START + QUOTA_SHARE_STEP * (level - 1))


def liftable_value(items: Iterable[FieldItem], minerals: Mapping[str, Mineral]) -> float:
    """Value on the field that counts toward the quota: liftable items, weighted by each mineral's quota_weight."""
    return sum(i.value * minerals[i.mineral_id].quota_weight for i in items if i.weight <= BASE_MAX_LIFT)


def level_quota(items: Iterable[FieldItem], level: int, minerals: Mapping[str, Mineral]) -> int:
    """Money that must be earned on this field, rounded to $10."""
    return int(round(liftable_value(items, minerals) * quota_share(level) / 10) * 10)


def min_field_value(level: int) -> int:
    """A field is topped up with gold until its liftable value reaches this, so quotas keep growing."""
    return 2700 + 1200 * level


def item_count(level: int) -> int:
    """Fields keep growing until level 9 (107 items), so later quotas mean more work, not just a bigger share."""
    return min(44 + 7 * level, 107)


def rock_weight_mult(level: int) -> float:
    """Rocks get more common every level (+15% spawn weight per level)."""
    return 1 + 0.15 * (level - 1)
