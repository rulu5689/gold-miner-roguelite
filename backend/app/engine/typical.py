"""A plausible build: what a typical run owns on each level (one upgrade per level cleared; after a boss, the one it bought).

The balance simulator measures difficulty with it, and practice runs can start with it.
"""

#: Pick order for a run that gains one upgrade after every level it clears.
TYPICAL_PICKS = [
    "quick_reel", "midas_touch", "magnetic_hook", "lucky_strike", "quick_reel",
    "heavy_duty", "midas_touch", "overtime", "quick_reel", "lucky_strike",
]


def typical_upgrades(level: int) -> dict[str, int]:
    """Upgrades a typical run owns when it reaches `level`."""
    owned: dict[str, int] = {}
    for pick in TYPICAL_PICKS[: level - 1]:
        owned[pick] = owned.get(pick, 0) + 1
    return owned
