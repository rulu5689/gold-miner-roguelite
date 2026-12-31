"""The ways a fossil goes once it has turned into something else: a frog, a crab or a dragon.

Every form follows a closed loop of points, and how far it has come along it says where it is, so the backend and the
frontend (game/fossilForms.ts, the same rules) only have to agree on one number.
"""

import math
import random

from app.engine.level_engine import HOOK_X
from app.engine.snake_path import smooth_loop
from app.schemas.boss import FormState, FossilForm

Point = tuple[float, float]

#: A frog and a crab go round this many stops.
STOPS = 10
TRIES = 60
#: A dragon winds along a lazy figure of eight around this height, this wide and high (each way), with this many
#: little waves on it, this deep.
EIGHT_Y, EIGHT_WIDE, EIGHT_HIGH = 650.0, 560.0, 160.0
WAVES, WAVE_DEPTH = (8, 9, 10), 46.0
CORNERS = 120


def make_path(form: FossilForm, x: float, y: float, rng: random.Random) -> list[Point]:
    """The way it will go. It begins where its skull is now, or as close to there as this form gets."""
    if form.kind == "dragon":
        return _figure_of_eight(x, y, rng)
    return [(round(stop, 1), form.height) for stop in _stops(form, x, rng)]


def _stops(form: FossilForm, x: float, rng: random.Random) -> list[float]:
    """Stops along the ground, each a `hop` away from the one before, and the last one a hop from the first."""
    (left, right), (short, far) = form.between, form.hop
    first = min(max(x, left), right)
    for _ in range(TRIES):
        stops = [first]
        while len(stops) < STOPS:
            at = stops[-1]
            side = rng.choice([side for side in (-1, 1) if left <= at + side * short <= right])
            room = right - at if side > 0 else at - left
            stops.append(at + side * rng.uniform(short, min(far, room)))
        if short <= abs(stops[-1] - first) <= far:
            return stops
    return [first, first + (short if first < (left + right) / 2 else -short)]  # to and fro


def _figure_of_eight(x: float, y: float, rng: random.Random) -> list[Point]:
    waves, phase = rng.choice(WAVES), rng.uniform(0, 2 * math.pi)
    corners = []
    for k in range(CORNERS):
        a = 2 * math.pi * k / CORNERS
        dx, dy = EIGHT_WIDE * math.cos(a), 2 * EIGHT_HIGH * math.cos(2 * a)  # which way it's going there
        length = math.hypot(dx, dy)
        off = WAVE_DEPTH * math.sin(waves * a + phase)
        corners.append((HOOK_X + EIGHT_WIDE * math.sin(a) - dy / length * off, EIGHT_Y + EIGHT_HIGH * math.sin(2 * a) + dx / length * off))
    path, _ = smooth_loop(corners)
    if rng.random() < 0.5:
        path.reverse()
    first = min(range(len(path)), key=lambda i: math.dist(path[i], (x, y)))
    return path[first:] + path[:first]


def along(form: FormState, distance: float) -> tuple[float, float, int]:
    """Where it is after this many px along its path (before the start: on the last stretch), and which way it faces
    (1 = right). At a stop it already looks to where it goes next."""
    path = form.path
    lengths = [math.dist(a, path[(i + 1) % len(path)]) for i, a in enumerate(path)]
    left = distance % sum(lengths)
    i = 0
    while i < len(path) - 1 and left >= lengths[i]:
        left -= lengths[i]
        i += 1
    (ax, ay), (bx, by) = path[i], path[(i + 1) % len(path)]
    f = left / lengths[i]
    facing = form.facing if form.kind == "crab" else 1 if bx >= ax else -1
    return ax + (bx - ax) * f, ay + (by - ay) * f - form.leap * lengths[i] * 4 * f * (1 - f), facing
