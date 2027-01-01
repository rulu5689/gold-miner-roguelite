import { describe, expect, it } from "vitest";
import { Hook, type Grabbable } from "../src/entities/Hook";
import { DEFAULT_HOOK_PARAMS } from "../src/game/hookParams";
import { Ring, ringOffsets } from "../src/game/ring";

const LAYER = { plate: "golem_core_plate", plates: 8, ring_radius: 68, spacing: 0 };
const WINCH = { x: 936, y: 169 };
const rad = (a: number) => (a * Math.PI) / 180;
const deg = (a: number) => (a * 180) / Math.PI;

/** The same table is in backend/tests/test_boss.py: slots, degrees now, opened, degrees they go to. */
const CASES: [number, number[], boolean, number[]][] = [
  [7, [-154, -103, -51, 0, 51, 103, 154], false, [-154.29, -102.86, -51.43, 0, 51.43, 102.86, 154.29]],
  [7, [-154, -103, 51, 103, 154], false, [-102.86, -51.43, 0, 51.43, 102.86]],
  [7, [-103, -51, 0, 51], true, [-154.29, -102.86, 102.86, 154.29]],
  [7, [-51, 0, 51, 103], true, [-154.29, -102.86, 102.86, 154.29]],
  [7, [-77, -26, 26, 77], true, [-154.29, -102.86, 102.86, 154.29]],
  [7, [-154, -103, 103], true, [-154.29, -102.86, 154.29]],
  [7, [51, 103, 154], true, [-154.29, 102.86, 154.29]],
  [7, [103, 154], true, [102.86, 154.29]],
  [7, [0], true, [154.29]],
  [7, [], true, []],
  [8, [-158, -112, -68, -22, 22, 68, 112, 158], false, [-157.5, -112.5, -67.5, -22.5, 22.5, 67.5, 112.5, 157.5]],
  [8, [-158, -112, -68, 22, 68, 112, 158], false, [-135, -90, -45, 0, 45, 90, 135]],
  [8, [-68, -22, 22, 68], true, [-157.5, -112.5, 112.5, 157.5]],
  [8, [-112, -68, 112], true, [-157.5, -112.5, 157.5]],
];

const item = (id: number, x: number, y: number, over: Partial<Grabbable> = {}): Grabbable & { id: number } => ({
  id, x, y, radius: 26, weight: 5, small: false, magnetic: false, homingTarget: false, vacuumable: true, drillable: true, solid: true, ...over,
});

/** Plates evenly round the heart, the first one `first` steps from the side that faces the winch. */
const ringOf = (heart: { x: number; y: number }, plates: number, radius: number, id: number, first = 0) => {
  const facing = Math.atan2(WINCH.y - heart.y, WINCH.x - heart.x);
  return Array.from({ length: plates }, (_, i) => {
    const a = facing + ((first + i) * 2 * Math.PI) / plates;
    return item(id + i, heart.x + Math.cos(a) * radius, heart.y + Math.sin(a) * radius);
  });
};

/** The whole inner ring, as a fight starts: as many on either side of the line to the winch. */
const innerOf = (heart: { x: number; y: number }) => ringOf(heart, LAYER.plates, LAYER.ring_radius, 0, -(LAYER.plates - 1) / 2);

const settle = (ring: Ring<Grabbable & { id: number }>, plates: (Grabbable & { id: number })[], opened: boolean) => {
  for (let i = 0; i < 90; i++) ring.update(1 / 60, plates, opened);
};

describe("the golem's inner ring", () => {
  it.each(CASES)("with %i slots sends plates at %j (opened: %s) to %j", (slots, now, opened, then) => {
    ringOffsets(slots, now.map(rad), opened).forEach((a, i) => expect(deg(a)).toBeCloseTo(then[i], 1));
  });

  it("slides, and says so once when it sets off", () => {
    const heart = { x: 900, y: 850 };
    const plates = innerOf(heart);
    const ring = new Ring(heart, LAYER, WINCH);
    expect(ring.update(1 / 60, plates, false)).toBe(false); // they already stand where they belong
    const left = plates.filter(({ id }) => id !== 3); // one of the two in front was hooked
    const before = left.map(({ x, y }) => ({ x, y }));
    expect(ring.update(1 / 60, left, false)).toBe(true);
    const moved = left.map((p, i) => Math.hypot(p.x - before[i].x, p.y - before[i].y));
    expect(Math.max(...moved)).toBeLessThan(10); // no jump
    expect(ring.update(1 / 60, left, false)).toBe(false);
    settle(ring, left, false);
    for (const p of left) expect(Math.hypot(p.x - heart.x, p.y - heart.y)).toBeCloseTo(LAYER.ring_radius);
    for (const [i, a] of left.entries()) for (const b of left.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(a.radius + b.radius);
  });

  it("always has a plate in front of the heart for a hook that comes through one hole in the outer ring", () => {
    for (const x of [606, 780, 936, 1100, 1266]) {
      const heart = { x, y: 863 };
      const outer = ringOf(heart, 12, 123, 100).slice(1); // the hole faces the winch
      let inner = innerOf(heart);
      const core = item(99, x, 863, { radius: 30, weight: 999, drillable: false });
      const ring = new Ring(heart, LAYER, WINCH);
      const throwOne = () => {
        const field = [...outer, ...inner, core];
        const hook = new Hook<Grabbable & { id: number }>(WINCH.x, WINCH.y, DEFAULT_HOOK_PARAMS, { width: 1872, height: 1053 });
        hook.angle = Math.atan2(heart.x - WINCH.x, heart.y - WINCH.y);
        hook.fire();
        for (let i = 0; i < 1200 && hook.state !== "swinging"; i++) {
          const [caught] = hook.update(1 / 60, field).grabbed;
          if (caught) return caught.id;
        }
        return null;
      };
      settle(ring, inner, false);
      for (let taken = 0; taken < 4; taken++) {
        const id = throwOne();
        expect(id).not.toBeNull();
        expect(id).toBeLessThan(LAYER.plates);
        inner = inner.filter((p) => p.id !== id);
        settle(ring, inner, taken === 3);
      }
      core.weight = 6;
      expect(throwOne()).toBe(99); // four are gone: nothing is left in the heart's way
    }
  });
});
