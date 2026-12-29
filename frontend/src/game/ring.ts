import type { PlateLayer } from "./types";

const TURN = 2 * Math.PI;
/** A golem's armour gives way: a plate this close to the front (radians) may go to the other side of the heart. */
const FRONT = Math.PI / 3;
/** How fast the plates slide to their places: this share of the way that's left, per second. */
const SLIDE = 9;

type Spot = { x: number; y: number };

/**
 * Where the plates of a golem's inner ring go. `offsets`: where they are now, sorted: how far round the heart
 * from the side that faces the winch (radians, -pi to pi); the answer is in the same order. They stand shoulder
 * to shoulder in the middle of that side, or, once the ring is `opened`, behind the heart, as many on the left
 * as on the right. They never pass each other. The backend (engine/boss_engine.py ring_offsets) does exactly
 * the same, so both agree on what a blast hits.
 */
export function ringOffsets(slots: number, offsets: readonly number[], opened: boolean): number[] {
  const step = TURN / slots;
  const n = offsets.length;
  if (!opened) return offsets.map((_, i) => (i - (n - 1) / 2) * step);
  let left = offsets.filter((a) => a < -1e-6).length;
  while (left - (n - left) > 1 && -offsets[left - 1] < FRONT) left--;
  while (n - left - left > 1 && offsets[left] < FRONT) left++;
  const back = Math.PI - step / 2;
  return offsets.map((_, i) => (i < left ? -back + i * step : back - (n - 1 - i) * step));
}

/** A golem's inner plates close ranks between its heart and the winch: when one is lost, the others slide up. */
export class Ring<T extends Spot & { id: number }> {
  /** Where each plate is, and where it's going: how far round from the side that faces the winch. */
  private readonly plates = new Map<number, { at: number; goal: number }>();
  private readonly facing: number;
  private opened: boolean | null = null;

  constructor(
    private readonly heart: Spot,
    private readonly layer: PlateLayer,
    winch: Spot,
  ) {
    this.facing = Math.atan2(winch.y - heart.y, winch.x - heart.x);
  }

  /** Slide on. `plates`: the ones on the field. Returns whether they've just set off for new places. */
  update(dt: number, plates: readonly T[], opened: boolean): boolean {
    const changed = opened !== this.opened || plates.length !== this.plates.size || plates.some((p) => !this.plates.has(p.id));
    if (changed) this.send(plates, opened);
    for (const plate of plates) {
      const on = this.plates.get(plate.id)!;
      on.at += (on.goal - on.at) * (1 - Math.exp(-SLIDE * dt));
      if (Math.abs(on.goal - on.at) < 0.002) on.at = on.goal;
      plate.x = this.heart.x + Math.cos(this.facing + on.at) * this.layer.ring_radius;
      plate.y = this.heart.y + Math.sin(this.facing + on.at) * this.layer.ring_radius;
    }
    return changed && plates.some((plate) => Math.abs(this.plates.get(plate.id)!.goal - this.plates.get(plate.id)!.at) > 0.01);
  }

  private send(plates: readonly T[], opened: boolean): void {
    const known = new Map(this.plates);
    const row = plates.map((plate) => known.get(plate.id) ?? this.found(plate)).map((on, i) => ({ id: plates[i].id, ...on }));
    row.sort((a, b) => a.goal - b.goal);
    const goals = ringOffsets(this.layer.plates, row.map((on) => on.goal), opened);
    this.plates.clear();
    row.forEach((on, i) => this.plates.set(on.id, { at: on.at, goal: goals[i] }));
    this.opened = opened;
  }

  /** A plate that wasn't there before: it is where the backend put it. */
  private found(plate: T): { at: number; goal: number } {
    const a = Math.atan2(plate.y - this.heart.y, plate.x - this.heart.x) - this.facing;
    const at = Math.atan2(Math.sin(a), Math.cos(a));
    return { at, goal: at };
  }
}
