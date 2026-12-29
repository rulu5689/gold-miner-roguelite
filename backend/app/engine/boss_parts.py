"""What every kind of boss uses: its error, the result of an attack, and putting items on the field."""

from dataclasses import dataclass, field

from app.engine.game_content import GameContent
from app.engine.ground import soften
from app.engine.level_engine import FIELD_AREA, into_reach
from app.schemas.run import FieldItem, RunState

TNT = "tnt_barrel"


class BossRuleError(ValueError):
    """A request the boss rules don't allow."""


@dataclass
class BossActionResult:
    action: str
    spawned: list[FieldItem] = field(default_factory=list)


def new_items(
    run: RunState, content: GameContent, mineral_id: str, spots: list[tuple[float, float]], exact: bool = False
) -> list[FieldItem]:
    """Put items on the field: inside it, and (unless `exact`) where a throw can reach them."""
    m = content.minerals_by_id[mineral_id]
    out = []
    for sx, sy in spots:
        sx = min(max(sx, FIELD_AREA.left + 10), FIELD_AREA.right - 10)
        sy = min(max(sy, FIELD_AREA.top + 10), FIELD_AREA.bottom - 10)
        x, y = (sx, sy) if exact else into_reach(sx, sy)
        out.append(FieldItem(id=run.next_item_id, mineral_id=m.id, x=x, y=y, radius=m.radius, weight=m.weight, value=m.value))
        if run.status == "playing":  # (what's there from the start gets its turn when the level starts)
            soften(run, out[-1], m)
        run.next_item_id += 1
    run.items.extend(out)
    return out
