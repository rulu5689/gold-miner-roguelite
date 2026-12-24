/**
 * Lead Line: the spot to aim at. A throw leaves from `rest` px away from (x, y) and flies at `speed`; `spots` is
 * where the target will be every `step` seconds from now (null: out of reach). Returns the first of them that a
 * throw right now would reach in time, or null.
 */
export function meetingSpot<T extends { x: number; y: number }>(x: number, y: number, rest: number, speed: number, spots: readonly (T | null)[], step: number): T | null {
  return spots.find((spot, k) => spot !== null && Math.hypot(spot.x - x, spot.y - y) - rest <= speed * k * step) ?? null;
}
