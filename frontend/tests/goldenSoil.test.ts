import { describe, expect, it } from "vitest";
import { nextToGrow } from "../src/game/goldenSoil";
import { offeredOnce } from "../src/game/offers";
import type { FieldItem, Mineral, Upgrade } from "../src/game/types";

const MINERALS: Record<string, Partial<Mineral>> = {
  gold_small: { radius: 12, grows_into: "gold_medium" },
  gold_medium: { radius: 22, grows_into: "gold_large" },
  gold_large: { radius: 40 },
  rock_large: { radius: 34 },
};
const at = (id: number, mineral_id: string, x: number, y: number, over: Partial<FieldItem> = {}): FieldItem => ({ id, mineral_id, x, y, radius: MINERALS[mineral_id].radius!, weight: 1, value: 50, motion: null, ...over });
const pick = (...field: FieldItem[]) => nextToGrow(field, (id) => MINERALS[id] as Mineral, "gold_small")?.id ?? null;

describe("Golden Soil", () => {
  it("works on the small nugget nearest the surface", () => {
    expect(pick(at(1, "gold_small", 200, 700), at(2, "gold_small", 900, 420), at(3, "gold_medium", 400, 250), at(4, "rock_large", 700, 260))).toBe(2);
    expect(pick(at(3, "gold_medium", 400, 250))).toBeNull();
    expect(pick()).toBeNull();
  });

  it("goes on with one it has grown, until it's as large as it gets", () => {
    const field = [at(1, "gold_small", 200, 700), at(2, "gold_medium", 900, 420, { grown: true })];
    expect(pick(...field)).toBe(2);
    expect(pick(field[0], at(2, "gold_large", 900, 420, { grown: true }))).toBe(1);
  });

  it("passes over a nugget without room, and one that isn't gold any more", () => {
    const deep = at(9, "gold_small", 1500, 900);
    expect(pick(at(1, "gold_small", 400, 300), at(2, "rock_large", 456, 300), deep)).toBe(9);
    expect(pick(at(1, "gold_small", 400, 300), at(2, "rock_large", 459, 300), deep)).toBe(1);
    const mole = at(2, "rock_large", 420, 300, { motion: { sway: 1, bob: 0, speed: 1, phase: 0 } });
    expect(pick(at(1, "gold_small", 400, 300), mole, deep)).toBe(1); // it walks on
    expect(pick(at(1, "gold_small", 400, 300, { petrified: true }), at(2, "gold_small", 800, 350, { transmuted: true }), deep)).toBe(9);
  });
});

describe("cards that come only once", () => {
  const card = (grade: Upgrade["grade"]) => ({ id: "x", grade }) as Upgrade;
  it("are the S and SS ones you don't have", () => {
    expect((["SS", "S", "A", "B"] as const).map((grade) => offeredOnce(card(grade), {}))).toEqual([true, true, false, false]);
    expect(offeredOnce(card("S"), { x: 1 })).toBe(false);
  });
});
