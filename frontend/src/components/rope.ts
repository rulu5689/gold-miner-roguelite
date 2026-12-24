/** Where the hook and its rope are, and points along the rope to draw things at. */

export interface Point {
  x: number;
  y: number;
}

export interface HookPose {
  tipX: number;
  tipY: number;
  /** Direction the tip is facing (the swing angle, or the travel heading while out). */
  angle: number;
  /** The rope from the winch to the tip. */
  path: Point[];
  /** Claw: 0 = wide open (flying out), 1 = shut on a load. */
  grip: number;
  /** Hanging from the winch while the player aims. */
  aiming: boolean;
}

export interface Sample extends Point {
  /** Normal of the rope here (unit vector). */
  nx: number;
  ny: number;
  /** Direction along the rope, radians (0 = right). */
  heading: number;
  /** Distance from the winch, and the same as a share of the rope's length. */
  d: number;
  t: number;
}

export function ropeLength(points: readonly Point[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) len += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  return len;
}

/** Points every `step` px along the rope, measured from the tip, so what's drawn there travels with the hook. */
export function samples(points: readonly Point[], step: number, short = 0): Sample[] {
  const total = ropeLength(points);
  const out: Sample[] = [];
  const end = total - short;
  if (end < 0) return out;
  let seg = 1;
  let segStart = 0;
  let segLength = points.length > 1 ? Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y) : 0;
  for (let d = end % step; d <= end + 0.001; d += step) {
    while (seg < points.length - 1 && segStart + segLength < d) {
      segStart += segLength;
      seg++;
      segLength = Math.hypot(points[seg].x - points[seg - 1].x, points[seg].y - points[seg - 1].y);
    }
    const a = points[seg - 1];
    const b = points[seg];
    const dx = (b.x - a.x) / (segLength || 1);
    const dy = (b.y - a.y) / (segLength || 1);
    const k = Math.min(1, Math.max(0, (d - segStart) / (segLength || 1)));
    out.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, nx: -dy, ny: dx, heading: Math.atan2(dy, dx), d, t: total > 0 ? d / total : 1 });
  }
  return out;
}
