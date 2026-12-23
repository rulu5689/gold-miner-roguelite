"""The loop a boss snake slides along: how it's drawn, and where the snake is on it.

The path is a list of points at an even spacing around a closed loop. Anything riding on the snake sits
at a distance along that loop, so a position needs one number and no formula the frontend would have to
copy (it gets the points and interpolates the same way, see frontend game/snake.ts).
"""

import math
import random

from app.engine.level_engine import FIELD_AREA, HOOK_X, HOOK_Y, reachable

Point = tuple[float, float]

#: The snake weaves out along the upper field and back along the lower one. Each way it bends a few times
#: between an outer height (near the top or bottom of the field) and the middle: (bends, how deep).
UPPER, LOWER = 440.0, 955.0
WEAVES = ((3, 175.0), (5, 125.0))
#: The outermost bends and the two ends of the loop are this far left and right of the middle.
BENDS_X, ENDS_X = 490.0, 700.0
#: How far a waypoint may stray from its place (x, y).
STRAY = (35.0, 25.0)
#: Wanted distance between points, and the tightest turn the body can take without its stones overlapping.
POINT_SPACING = 24.0
TIGHTEST_TURN = 70.0
#: Room for the body on both sides of the path.
BODY_ROOM = 36.0
TRIES = 40


def make_path(rng: random.Random) -> tuple[list[Point], float]:
    """A winding loop through the field, going either way round. Returns its points and their spacing."""
    for _ in range(TRIES):
        path, step = _smooth_loop(_waypoints(rng, 1))
        if _fits(path, step):
            break
    else:
        path, step = _smooth_loop(_waypoints(rng, 0))  # nothing strayed: always fits
    if rng.random() < 0.5:
        path.reverse()
    turn = rng.randrange(len(path))  # start anywhere on it
    return path[turn:] + path[:turn], step


def point_at(path: list[Point], step: float, distance: float) -> Point:
    """The point `distance` px along the loop (it wraps around both ways)."""
    n = len(path)
    k = distance / step
    i = math.floor(k)
    f = k - i
    (ax, ay), (bx, by) = path[i % n], path[(i + 1) % n]
    return ax + (bx - ax) * f, ay + (by - ay) * f


def distance_to_path(path: list[Point], x: float, y: float) -> float:
    return min(math.hypot(px - x, py - y) for px, py in path)


def winch_side(path: list[Point], i: int, distance: float) -> Point:
    """A spot this far off path point `i`, on the side the hook comes from (the snake never covers it)."""
    n = len(path)
    (ax, ay), (bx, by) = path[i - 1], path[(i + 1) % n]
    x, y = path[i]
    length = math.hypot(bx - ax, by - ay)
    nx, ny = -(by - ay) / length, (bx - ax) / length
    side = 1 if nx * (HOOK_X - x) + ny * (HOOK_Y - y) >= 0 else -1
    return x + side * nx * distance, y + side * ny * distance


def _waypoints(rng: random.Random, stray: float) -> list[Point]:
    """The corners of the loop, clockwise from its left end."""

    def near(x: float, y: float) -> Point:
        return HOOK_X + x + stray * rng.uniform(-STRAY[0], STRAY[0]), y + stray * rng.uniform(-STRAY[1], STRAY[1])

    def weave(outer: float, inward: int) -> list[Point]:
        bends, depth = rng.choice(WEAVES)
        gap = 2 * BENDS_X / (bends - 1)
        return [near(-BENDS_X + k * gap, outer + inward * depth * (k % 2)) for k in range(bends)]

    middle = (UPPER + LOWER) / 2
    return [near(-ENDS_X, middle), *weave(UPPER, 1), near(ENDS_X, middle), *reversed(weave(LOWER, -1))]


def _smooth_loop(corners: list[Point]) -> tuple[list[Point], float]:
    """A smooth closed curve through the corners (Catmull-Rom), resampled at an even spacing."""
    n, per = len(corners), 60
    dense: list[Point] = []
    for i in range(n):
        p0, p1, p2, p3 = (corners[(i + d) % n] for d in (-1, 0, 1, 2))
        for j in range(per):
            t = j / per
            x, y = (
                0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3)
                for a, b, c, d in zip(p0, p1, p2, p3)
            )
            dense.append((x, y))
    lengths = [math.dist(a, dense[(i + 1) % len(dense)]) for i, a in enumerate(dense)]
    total = sum(lengths)
    count = round(total / POINT_SPACING)
    step = total / count
    path: list[Point] = []
    walked, i = 0.0, 0
    for k in range(count):
        want = k * step
        while walked + lengths[i] < want:
            walked += lengths[i]
            i += 1
        f = (want - walked) / lengths[i]
        (ax, ay), (bx, by) = dense[i], dense[(i + 1) % len(dense)]
        path.append((round(ax + (bx - ax) * f, 1), round(ay + (by - ay) * f, 1)))
    return path, step


def _fits(path: list[Point], step: float) -> bool:
    """In reach and inside the field with room for the body, and never turning too tightly."""
    for x, y in path:
        side = BODY_ROOM if x > HOOK_X else -BODY_ROOM
        if not reachable(x + side, y):
            return False
        if not FIELD_AREA.left + BODY_ROOM <= x <= FIELD_AREA.right - BODY_ROOM:
            return False
        if not FIELD_AREA.top + BODY_ROOM <= y <= FIELD_AREA.bottom - BODY_ROOM:
            return False
    n = len(path)
    span = 3  # over a few points, so rounding doesn't count as a bend
    for i in range(n):
        a, b, c = path[i - span], path[i], path[(i + span) % n]
        turn = math.atan2(c[1] - b[1], c[0] - b[0]) - math.atan2(b[1] - a[1], b[0] - a[0])
        turn = abs(math.atan2(math.sin(turn), math.cos(turn)))
        if turn > span * step / TIGHTEST_TURN:
            return False
    return True
