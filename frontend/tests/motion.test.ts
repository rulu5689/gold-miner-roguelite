import { describe, expect, it } from "vitest";
import { motionAt } from "../src/game/motion";

describe("motionAt", () => {
  const motion = { sway: 100, bob: 10, speed: 1, phase: 0 };

  it("starts at home and sways within its range", () => {
    expect(motionAt(500, 400, motion, 0)).toMatchObject({ x: 500, y: 400 });
    for (let t = 0; t < 20; t += 0.1) {
      const p = motionAt(500, 400, motion, t);
      expect(Math.abs(p.x - 500)).toBeLessThanOrEqual(100 + 1e-9);
      expect(Math.abs(p.y - 400)).toBeLessThanOrEqual(10 + 1e-9);
    }
  });

  it("reports the direction it is heading", () => {
    expect(motionAt(500, 400, motion, 0).vx).toBeGreaterThan(0);
    expect(motionAt(500, 400, motion, Math.PI).vx).toBeLessThan(0);
  });
});
