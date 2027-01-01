"""One more rock: the clock has run out, the target is reached, and the winch keeps going. What the extra throws
bring back goes into a pot and pays more each time, but each one can bring the roof down, and the pot with it.
The money from before, the level and the run are never at stake."""

from collections.abc import Callable
from dataclasses import dataclass
from functools import wraps
from typing import Concatenate, ParamSpec, TypeVar

from app.core.rng import make_rng
from app.schemas.cave_in import CaveInRules, RoofState
from app.schemas.run import RunState


class RoofRuleError(ValueError):
    """Not now: the level isn't at that point, or the roof has fallen in already."""


@dataclass
class RoofThrow:
    risk: float
    holds: bool
    at: float = 1


def start(run: RunState, rules: CaveInRules | None) -> RoofState:
    """Time is up, and the player has a choice. (Asked again after a reload: it goes on where it was.)"""
    if run.status != "playing" or rules is None:
        raise RoofRuleError("There's no level to go on with")
    if run.roof is None:
        if run.boss:
            raise RoofRuleError("A boss level ends with the boss")
        if run.money < run.target:
            raise RoofRuleError("The target isn't reached")
        run.roof = RoofState(next_pay=rules.pay_first, next_risk=rules.risk_first)
    return run.roof


def throw(run: RunState, item_ids: list[int], rules: CaveInRules) -> RoofThrow:
    """The hook turned around: does the roof hold until it's home? Whatever it carries, or if it carries nothing."""
    roof = run.roof
    if run.status != "playing" or roof is None:
        raise RoofRuleError("The level isn't over yet")
    if roof.fallen:
        raise RoofRuleError("The roof has fallen in")
    load = sum(item.weight for item in run.items if item.id in item_ids)
    risk = min(rules.risk_most, roof.next_risk + heavier(load, rules))
    rng = make_rng(run.seed, run.level, "roof", roof.throws)
    holds = rng.random() >= risk
    roof.throws += 1
    roof.pay = roof.next_pay
    roof.next_pay += rules.pay_step
    roof.next_risk = round(min(rules.risk_most, roof.next_risk + rules.risk_step), 4)
    if holds:
        return RoofThrow(risk, True)
    roof.fallen, roof.lost, roof.pot = True, roof.pot, 0
    return RoofThrow(risk, False, rng.uniform(*rules.falls))


def heavier(load: float, rules: CaveInRules) -> float:
    """How much more a load this heavy shakes the roof."""
    return min(rules.heavy_most, max(0.0, load - rules.heavy_from) * rules.heavy_risk)


def settle(run: RunState) -> tuple[int, int]:
    """The level ends: the pot is yours (or it's under the rubble). Returns what was in it and what was lost."""
    roof, run.roof = run.roof, None
    if roof is None:
        return 0, 0
    run.money += roof.pot
    return roof.pot, roof.lost


P = ParamSpec("P")
R = TypeVar("R")


def into_the_pot(rule: Callable[Concatenate[RunState, P], R]) -> Callable[Concatenate[RunState, P], R]:
    """For everything that can pay during a level: on extra throws, the money goes into the pot, multiplied."""

    @wraps(rule)
    def paying(run: RunState, *args: P.args, **kwargs: P.kwargs) -> R:
        before = run.money
        result = rule(run, *args, **kwargs)
        if run.roof:
            if not run.roof.fallen:
                run.roof.pot += (run.money - before) * run.roof.pay
            run.money = before
        return result

    return paying
