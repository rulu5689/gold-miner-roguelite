"""Drawing an item: the stronger, the rarer."""

import random
from collections.abc import Sequence
from typing import Protocol, TypeVar

from app.schemas.grade import GRADES, Grade, Odds


class Graded(Protocol):
    grade: Grade | None


T = TypeVar("T", bound=Graded)


def draw(pool: Sequence[T], odds: Odds, rng: random.Random) -> T:
    """One item of `pool`: first how strong it is, then any item of that grade. So how many items share a grade
    doesn't matter, and strong ones don't get likelier as you use up the others. When there's nothing left of a
    grade, it's one from below (from above only when there's nothing below either)."""
    rank = GRADES.index(rng.choices(GRADES, weights=[odds[g] for g in GRADES], k=1)[0])
    order = [*reversed(GRADES[: rank + 1]), *GRADES[rank + 1 :]]
    grade = next(g for g in order if any(item.grade == g for item in pool))
    return rng.choice([item for item in pool if item.grade == grade])
