import { describe, expect, it } from "vitest";
import { lightPath, stops } from "../src/components/luckyDraw";
import { canUseActive } from "../src/game/actives";

/** The same numbers every time. */
const dice = (seed: number) => {
  let n = seed * 7919 + 1;
  return () => (n = (n * 16807) % 2147483647) / 2147483647;
};

describe("Lucky Dip", () => {
  it("the light stops at the winner, and never twice in a row at the same thing", () => {
    const lots = ["rock", "gold", "gem", "chest"];
    const seen = new Set<string>();
    for (let seed = 0; seed < 50; seed++) {
      const path = lightPath(lots, "gem", 12, dice(seed));
      expect(path).toHaveLength(12);
      expect(path[11]).toBe("gem");
      path.forEach((lot, k) => k > 0 && expect(lot).not.toBe(path[k - 1]));
      path.slice(0, -1).forEach((lot) => seen.add(lot));
    }
    expect(seen).toEqual(new Set(lots));
  });

  it("with one thing left there's nowhere to jump", () => {
    expect(lightPath(["rock"], "rock", 12)).toEqual(["rock"]);
  });

  it("gets slower and slower, and is over soon", () => {
    const waits = stops(12, 55, 250);
    waits.forEach((ms, k) => k > 0 && expect(ms).toBeGreaterThan(waits[k - 1]));
    expect(waits[0]).toBe(55);
    expect(waits[11]).toBe(250);
    expect(waits.reduce((sum, ms) => sum + ms, 0)).toBeLessThan(1700);
  });

  it("works any time, but not in a photo", () => {
    for (const state of ["swinging", "shooting", "reeling"] as const) expect(canUseActive("random_pull", state, 1)).toBe(true);
    expect(canUseActive("random_pull", "reeling", 1, 0, true)).toBe(false);
  });
});
