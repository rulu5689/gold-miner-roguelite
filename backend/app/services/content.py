"""Loads data-driven game content (JSON files in app/data).

The registers:
  enhancements.json     active / passive enhancements (live ones are the upgrade pool)
  trinkets.json         trinkets (equipment from golden chests)
  transformations.json  transformations (own enough of a family and you transform)
  achievements.json     achievements (goals that persist between runs; some unlock trinkets)
Plus grades.json (how often each grade of item turns up), gems.json (what gems do for the rest of the run), cave_in.json (the extra throws after a level), levels.json (the fixed quota and field richness of every level) and setpieces.json (set
pieces and level themes).
Entries with status "planned" are logged ideas only; the game uses "live" entries.
"""

import json
from functools import lru_cache
from pathlib import Path

from pydantic import TypeAdapter

from app.engine.game_content import GameContent
from app.engine.upgrade_engine import SUPPORTED_ACTIONS, SUPPORTED_EFFECTS, SUPPORTED_HOOK_FORMS
from app.schemas.achievement import Achievement
from app.schemas.boss import Boss, BossFile
from app.schemas.cave_in import CaveInRules
from app.schemas.gem import GemBonus, GemFile
from app.schemas.grade import GradeOdds
from app.schemas.level_design import LevelDesign
from app.schemas.level_plan import LevelPlan
from app.schemas.market import MarketRules
from app.schemas.mineral import Mineral
from app.schemas.transformation import Transformation
from app.schemas.trinket import Trinket
from app.schemas.upgrade import Enhancement

DATA_DIR = Path(__file__).resolve().parent.parent / "data"


class RegisterError(ValueError):
    """A register file contains an entry the game cannot use."""


def _load(filename: str, model):
    raw = json.loads((DATA_DIR / filename).read_text(encoding="utf-8"))
    entries = TypeAdapter(list[model]).validate_python(raw)
    ids = [e.id for e in entries]
    duplicates = sorted({i for i in ids if ids.count(i) > 1})
    if duplicates:
        raise RegisterError(f"Duplicate ids in {filename}: {duplicates}")
    return tuple(entries)


#: Balance rule: one pick adds at most one item to a throw, so no single one takes over the game...
MAX_EXTRA_ITEMS = 1
#: ...apart from the Black Hole, which shoots and reels so slowly that it may bring back one more.
EXTRA_ITEMS_EXCEPTIONS = {"black_hole": 2}


def check_extra_items(entry: Enhancement | Trinket | Transformation) -> None:
    most = EXTRA_ITEMS_EXCEPTIONS.get(entry.id, MAX_EXTRA_ITEMS)
    if entry.effects.extra_items > most:
        raise RegisterError(f"{entry.id}: adds {entry.effects.extra_items:g} items to a throw; one pick may add {most} at most")


def check_enhancement(e: Enhancement) -> None:
    """Live entries must only use what the game supports today."""
    if e.status != "live":
        return
    if e.kind == "charm":
        raise RegisterError(f"{e.id}: charms cannot be live yet (no charm system)")
    if e.kind == "active":
        if e.action not in SUPPORTED_ACTIONS:
            raise RegisterError(f"{e.id}: action {e.action!r} is not implemented yet; keep it planned")
        missing = SUPPORTED_ACTIONS[e.action] - e.params.keys()
        if missing:
            raise RegisterError(f"{e.id}: action {e.action!r} needs params {sorted(missing)}")
    unsupported = e.effects.used_fields() - SUPPORTED_EFFECTS
    if unsupported:
        raise RegisterError(f"{e.id}: effects {sorted(unsupported)} are not supported yet; keep it planned")
    if e.hook_form is not None and e.hook_form not in SUPPORTED_HOOK_FORMS:
        raise RegisterError(f"{e.id}: hook form {e.hook_form!r} is not implemented yet; keep it planned")
    check_extra_items(e)
    check_grade(e)


def check_grade(entry: Enhancement | Trinket) -> None:
    if entry.grade is None:
        raise RegisterError(f"{entry.id}: a live item needs a grade (B, A, S or SS): it decides how often it turns up")


def check_trinket(t: Trinket) -> None:
    if t.status != "live":
        return
    unsupported = t.effects.used_fields() - SUPPORTED_EFFECTS
    if unsupported:
        raise RegisterError(f"{t.id}: effects {sorted(unsupported)} are not supported yet; keep it planned")
    if not t.effects.used_fields():
        raise RegisterError(f"{t.id}: a live trinket needs at least one effect")
    check_extra_items(t)
    check_grade(t)


@lru_cache
def load_minerals() -> tuple[Mineral, ...]:
    return _load("minerals.json", Mineral)


@lru_cache
def minerals_by_id() -> dict[str, Mineral]:
    return {m.id: m for m in load_minerals()}


@lru_cache
def load_enhancements() -> tuple[Enhancement, ...]:
    """Register 1: every enhancement, planned or live."""
    entries = _load("enhancements.json", Enhancement)
    forms = {e.hook_form for e in entries if e.hook_form}
    for e in entries:
        check_enhancement(e)
        unknown = sorted(set(e.useless_with) - forms)
        if unknown:
            raise RegisterError(f"{e.id}: useless_with {unknown} are not hook forms")
    return entries


@lru_cache
def load_trinkets() -> tuple[Trinket, ...]:
    """Register 2: every trinket, planned or live."""
    entries = _load("trinkets.json", Trinket)
    for t in entries:
        check_trinket(t)
    return entries


@lru_cache
def load_transformations() -> tuple[Transformation, ...]:
    """Register 3: transformations. Members and synergy partners must name real items."""
    entries = _load("transformations.json", Transformation)
    items = (*load_enhancements(), *load_trinkets())
    known = {i.id for i in items}
    live = {i.id for i in items if i.status == "live"}
    for t in entries:
        missing = sorted(set(t.members) - known)
        if missing:
            raise RegisterError(f"{t.id}: unknown members {missing}")
        unsupported = t.effects.used_fields() - SUPPORTED_EFFECTS
        if t.status == "live" and unsupported:
            raise RegisterError(f"{t.id}: effects {sorted(unsupported)} are not supported yet; keep it planned")
        if t.status == "live":
            check_extra_items(t)
    for e in load_enhancements():
        for syn in e.synergies:
            if syn.partner not in known:
                raise RegisterError(f"{e.id}: synergy partner {syn.partner!r} is not a known item")
            if syn.partner == e.id:
                raise RegisterError(f"{e.id}: an item cannot synergize with itself")
            if syn.live and not {e.id, syn.partner} <= live:
                raise RegisterError(f"{e.id}: the synergy with {syn.partner} can't be live before both items are")
    return entries


@lru_cache
def load_achievements() -> tuple[Achievement, ...]:
    """Register 4: achievements. Trinkets they unlock must name a real achievement."""
    entries = _load("achievements.json", Achievement)
    by_id = {a.id: a for a in entries}
    for t in load_trinkets():
        if t.unlocked_by is None:
            continue
        a = by_id.get(t.unlocked_by)
        if a is None:
            raise RegisterError(f"{t.id}: unlocked_by {t.unlocked_by!r} is not a known achievement")
        if t.status == "live" and a.status != "live":
            raise RegisterError(f"{t.id}: unlocked by {a.id!r}, which is still planned, so it could never drop")
    return entries


@lru_cache
def load_level_plan() -> LevelPlan:
    """Fixed quotas, field richness and valuables per level. Valuables must be able to spawn there."""
    plan = LevelPlan.model_validate_json((DATA_DIR / "levels.json").read_text(encoding="utf-8"))
    by_id = minerals_by_id()
    for spec in plan.levels:
        for mineral_id, count in spec.valuables.items():
            m = by_id.get(mineral_id)
            if m is None:
                raise RegisterError(f"level {spec.level}: unknown mineral {mineral_id!r}")
            if count and (not m.spawns or m.min_level > spec.level):
                raise RegisterError(f"level {spec.level}: {mineral_id} can't appear there")
    return plan


@lru_cache
def load_level_design() -> LevelDesign:
    """Set pieces and level themes. Every item a set piece uses must exist."""
    design = LevelDesign.model_validate_json((DATA_DIR / "setpieces.json").read_text(encoding="utf-8"))
    known = {m.id for m in load_minerals()}
    for kind, entries in (("set piece", design.set_pieces), ("theme", design.archetypes)):
        ids = [e.id for e in entries]
        duplicates = sorted({i for i in ids if ids.count(i) > 1})
        if duplicates:
            raise RegisterError(f"Duplicate {kind} ids: {duplicates}")
    for piece in design.set_pieces:
        missing = sorted({s.mineral for s in piece.slots} - known)
        if missing:
            raise RegisterError(f"set piece {piece.id}: unknown minerals {missing}")
    return design


@lru_cache
def load_market() -> MarketRules:
    """The market after a boss: how many offers, and the deck of prices."""
    return MarketRules.model_validate_json((DATA_DIR / "market.json").read_text(encoding="utf-8"))


@lru_cache
def load_grades() -> GradeOdds:
    """How often each grade of item turns up."""
    return GradeOdds.model_validate_json((DATA_DIR / "grades.json").read_text(encoding="utf-8"))


@lru_cache
def load_cave_in() -> CaveInRules:
    """One more rock: what the extra throws pay, and how soon the roof falls in."""
    return CaveInRules.model_validate_json((DATA_DIR / "cave_in.json").read_text(encoding="utf-8"))


@lru_cache
def load_gems() -> tuple[GemBonus, ...]:
    """What every gem does for the rest of the run. Every kind of gem counts toward exactly one bonus."""
    bonuses = GemFile.model_validate_json((DATA_DIR / "gems.json").read_text(encoding="utf-8")).bonuses
    counted = sorted(gem for b in bonuses for gem in b.gems)
    gems = sorted(m.id for m in load_minerals() if m.is_gem)
    if counted != gems:
        raise RegisterError(f"gems.json counts {counted}, but the gems are {gems}")
    return tuple(bonuses)


@lru_cache
def load_bosses() -> tuple[Boss, ...]:
    """Boss levels. Their plates, heart and thrown rocks must be known minerals; one boss per level."""
    bosses = BossFile.model_validate_json((DATA_DIR / "bosses.json").read_text(encoding="utf-8")).bosses
    by_id = minerals_by_id()
    seen_levels: dict[int, str] = {}
    for b in bosses:
        plates = [layer.plate for layer in b.layers]
        for mineral_id in [*plates, b.heart, *b.throw_rocks]:
            if mineral_id not in by_id:
                raise RegisterError(f"boss {b.id}: unknown mineral {mineral_id!r}")
        if any(by_id[plate].category != "rock" for plate in plates):
            raise RegisterError(f"boss {b.id}: plates must be rocks (so blasts and drills work on them)")
        for mineral_id in b.snake.eats if b.snake else []:
            if mineral_id not in by_id or by_id[mineral_id].category != "rock":
                raise RegisterError(f"boss {b.id}: a snake eats rocks, not {mineral_id!r}")
        for mineral_id in [*b.burglar.sack, *b.burglar.nuggets] if b.burglar else []:
            if mineral_id not in by_id or by_id[mineral_id].category != "gold":
                raise RegisterError(f"boss {b.id}: a burglar steals nuggets, not {mineral_id!r}")
        for slot in b.fossil.bones if b.fossil else []:
            if slot.bone not in by_id or by_id[slot.bone].category != "rock":
                raise RegisterError(f"boss {b.id}: bones must be rocks (so drills work on them), not {slot.bone!r}")
        if b.fossil and (b.fossil.treasure not in by_id or by_id[b.fossil.treasure].category != "gem"):
            raise RegisterError(f"boss {b.id}: its treasure must be a gem, not {b.fossil.treasure!r}")
        for mineral_id in b.belt.loads if b.belt else []:
            if mineral_id not in by_id or by_id[mineral_id].category not in ("gold", "rock"):
                raise RegisterError(f"boss {b.id}: a belt carries gold and rocks, not {mineral_id!r}")
        if by_id[b.heart].category != "boss":
            raise RegisterError(f"boss {b.id}: the heart must have category 'boss'")
        if b.status != "live":
            continue
        for level in b.levels:
            if level in seen_levels:
                raise RegisterError(f"level {level} has two bosses: {seen_levels[level]} and {b.id}")
            seen_levels[level] = b.id
    live = {b.id for b in bosses if b.status == "live"}
    for t in load_trinkets():
        if t.dropped_by is not None and t.status == "live" and t.dropped_by not in live:
            raise RegisterError(f"{t.id}: dropped by {t.dropped_by!r}, which isn't a live boss, so it could never drop")
        if t.dropped_by is not None and t.unlocked_by is not None:
            raise RegisterError(f"{t.id}: a boss's own trinket needs no achievement")
    for item in (*load_enhancements(), *load_trinkets()):
        if item.against is not None and item.against.boss not in live:
            raise RegisterError(f"{item.id}: is a match for {item.against.boss!r}, which isn't a live boss")
    return tuple(b for b in bosses if b.status == "live")


@lru_cache
def load_upgrades() -> tuple[Enhancement, ...]:
    """The pool offered after each level: live enhancements (passive and active)."""
    return tuple(e for e in load_enhancements() if e.status == "live")


@lru_cache
def load_live_trinkets() -> tuple[Trinket, ...]:
    return tuple(t for t in load_trinkets() if t.status == "live")


@lru_cache
def game_content() -> GameContent:
    load_achievements()  # validates trinket unlocks
    live = tuple(t for t in load_transformations() if t.status == "live")
    return GameContent(
        load_minerals(),
        load_upgrades(),
        load_live_trinkets(),
        live,
        load_level_plan(),
        load_level_design(),
        load_bosses(),
        load_market(),
        load_grades(),
        load_gems(),
        load_cave_in(),
    )
