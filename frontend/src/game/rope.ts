/** The rope as a line through points, from the winch to the hook. */
export interface Point {
  x: number;
  y: number;
}

export interface Nearest extends Point {
  /** How far it is from the spot asked about. */
  far: number;
  /** It lies between this point of the rope and the one before it. */
  before: number;
}

const mix = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** Where the rope comes closest to a spot. */
export function nearestOn(rope: readonly Point[], spot: Point): Nearest {
  let best: Nearest = { ...(rope[0] ?? spot), far: Infinity, before: 1 };
  for (let i = 1; i < rope.length; i++) {
    const [a, b] = [rope[i - 1], rope[i]];
    const length = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
    const t = length > 0 ? ((spot.x - a.x) * (b.x - a.x) + (spot.y - a.y) * (b.y - a.y)) / length : 0;
    const p = mix(a, b, Math.min(1, Math.max(0, t)));
    const far = Math.hypot(spot.x - p.x, spot.y - p.y);
    if (far < best.far) best = { ...p, far, before: i };
  }
  return best;
}

/** The rope when something pulls it over to `to` (0 = not at all, 1 = all the way): tight from the winch to there, and on to the hook. */
export function pulledAside(rope: readonly Point[], to: Point, amount: number): Point[] {
  if (rope.length < 2 || amount <= 0) return [...rope];
  const { x, y, before } = nearestOn(rope, to);
  const points = [...rope.slice(0, before), { x, y }, ...rope.slice(before)];
  const held = before;
  const last = points.length - 1;
  return points.map((p, i) => {
    const tight = i <= held ? mix(points[0], to, i / Math.max(1, held)) : mix(to, points[last], (i - held) / Math.max(1, last - held));
    return mix(p, tight, amount);
  });
}
