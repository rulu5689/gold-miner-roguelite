"""Loads data-driven game content (JSON files in app/data).

The two registers:
  enhancements.json  active / passive enhancements (passive live ones are the upgrade pool)
  trinkets.json      trinkets (equipment from golden chests)
Entries with status "planned" are logged ideas only; the game uses "live" entries.
"""

import json
from functools import lru_cache
from pathlib import Path

from pydantic import TypeAdapter

from app.engine.upgrade_engine import SUPPORTED_EFFECTS
from app.schemas.mineral import Mineral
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


def check_enhancement(e: Enhancement) -> None:
    """Live entries must only use what the game supports today."""
    if e.status != "live":
        return
    if e.kind == "active":
        raise RegisterError(f"{e.id}: active enhancements cannot be live yet (no active-ability system)")
    unsupported = e.effects.used_fields() - SUPPORTED_EFFECTS
    if unsupported:
        raise RegisterError(f"{e.id}: effects {sorted(unsupported)} are not supported yet; keep it planned")


def check_trinket(t: Trinket) -> None:
    if t.status == "live":
        raise RegisterError(f"{t.id}: trinkets cannot be live yet (no equipment system)")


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
    for e in entries:
        check_enhancement(e)
    return entries


@lru_cache
def load_trinkets() -> tuple[Trinket, ...]:
    """Register 2: every trinket, planned or live."""
    entries = _load("trinkets.json", Trinket)
    for t in entries:
        check_trinket(t)
    return entries


@lru_cache
def load_upgrades() -> tuple[Enhancement, ...]:
    """The pool offered after each level: live passive enhancements."""
    return tuple(e for e in load_enhancements() if e.status == "live" and e.kind == "passive")


@lru_cache
def upgrades_by_id() -> dict[str, Enhancement]:
    return {u.id: u for u in load_upgrades()}
