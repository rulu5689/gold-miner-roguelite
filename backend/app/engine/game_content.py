"""Everything the engine needs from the data files, bundled so engine functions take one argument."""

from collections.abc import Iterable

from app.schemas.boss import Boss
from app.schemas.cave_in import CaveInRules
from app.schemas.gem import GemBonus
from app.schemas.grade import GradeOdds
from app.schemas.level_design import LevelDesign
from app.schemas.level_plan import LevelPlan
from app.schemas.market import MarketRules
from app.schemas.mineral import Mineral
from app.schemas.transformation import Transformation
from app.schemas.trinket import Trinket
from app.schemas.upgrade import Enhancement


class GameContent:
    def __init__(
        self,
        minerals: Iterable[Mineral],
        upgrades: Iterable[Enhancement],
        trinkets: Iterable[Trinket],
        transformations: Iterable[Transformation] = (),
        levels: LevelPlan | None = None,
        design: LevelDesign | None = None,
        bosses: Iterable[Boss] = (),
        market: MarketRules | None = None,
        grades: GradeOdds | None = None,
        gems: Iterable[GemBonus] = (),
        cave_in: CaveInRules | None = None,
    ):
        self.minerals = tuple(minerals)
        #: The upgrade pool: live enhancements, passive and active.
        self.upgrades = tuple(upgrades)
        #: Live trinkets that golden chests can drop.
        self.trinkets = tuple(trinkets)
        #: Live transformations.
        self.transformations = tuple(transformations)
        #: Fixed quotas and field richness per level (app/data/levels.json).
        self.levels = levels
        #: Set pieces and level themes (app/data/setpieces.json).
        self.design = design
        #: Live bosses and the levels they appear on (app/data/bosses.json).
        self.bosses = tuple(bosses)
        #: The market after a boss (app/data/market.json); None = there is none.
        self.market = market
        #: How often each grade of item turns up (app/data/grades.json).
        self.grades = grades
        #: What gems do for the rest of the run (app/data/gems.json).
        self.gems = tuple(gems)
        #: One more rock: the extra throws after the clock has run out (app/data/cave_in.json); None = there are none.
        self.cave_in = cave_in
        self.minerals_by_id = {m.id: m for m in self.minerals}
        self.upgrades_by_id = {u.id: u for u in self.upgrades}
        self.trinkets_by_id = {t.id: t for t in self.trinkets}
