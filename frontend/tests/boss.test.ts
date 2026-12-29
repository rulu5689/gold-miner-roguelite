import { describe, expect, it } from "vitest";
import { Hook, type Grabbable } from "../src/entities/Hook";
import { bossRadius, guardsHeart, innerLayer, isPlate, isSolid, stripProgress } from "../src/game/boss";
import { DEFAULT_HOOK_PARAMS } from "../src/game/hookParams";
import type { BossState } from "../src/game/types";

const boss: BossState = {
  id: "rock_golem",
  name: "Rock Golem",
  x: 900,
  y: 800,
  heart: "golem_heart",
  layers: [
    { plate: "golem_plate", plates: 12, ring_radius: 123, spacing: 0 },
    { plate: "golem_core_plate", plates: 7, ring_radius: 68, spacing: 0 },
  ],
  expose_at: 3,
  snake: null,
  burglar: null,
  fossil: null,
  belt: null,
  action_every: 7,
  actions_done: 0,
  arms_out: [0, 0],
  defeated: false,
};

describe("boss armour", () => {
  it("knows its layers and plates", () => {
    expect(innerLayer(boss).plate).toBe("golem_core_plate");
    expect(bossRadius(boss)).toBe(123);
    expect(isPlate(boss, { mineral_id: "golem_plate" })).toBe(true);
    expect(isPlate(boss, { mineral_id: "golem_core_plate" })).toBe(true);
    expect(isPlate(boss, { mineral_id: "rock_large" })).toBe(false);
    expect(isPlate(null, { mineral_id: "golem_plate" })).toBe(false);
  });

  it("counts only the inner plates toward the goal", () => {
    expect(stripProgress(boss, 7)).toEqual({ stripped: 0, toStrip: 4 });
    expect(stripProgress(boss, 5)).toEqual({ stripped: 2, toStrip: 4 });
    expect(stripProgress(boss, 0)).toEqual({ stripped: 4, toStrip: 4 });
    expect(guardsHeart(boss, { mineral_id: "golem_core_plate" })).toBe(true);
    expect(guardsHeart(boss, { mineral_id: "golem_plate" })).toBe(false);
  });
});

describe("Phase Hook against a boss", () => {
  const below = (category: string, mineral_id: string, on: BossState | null): Grabbable => ({
    x: 500, y: 400, radius: 26, weight: 5, small: false, magnetic: false, homingTarget: false, vacuumable: true, drillable: true,
    solid: isSolid(category, { mineral_id }, on, true),
  });
  const throwAt = (item: Grabbable) => {
    const hook = new Hook<Grabbable>(500, 100, { ...DEFAULT_HOOK_PARAMS, phase: true }, { width: 1000, height: 1000 });
    hook.fire();
    const field = [item];
    for (let i = 0; i < 600 && hook.state !== "swinging"; i++) if (hook.update(1 / 60, field).grabbed.length) return true;
    return false;
  };

  it("catches plates but still passes through ordinary rocks", () => {
    expect(throwAt(below("rock", "golem_plate", boss))).toBe(true);
    expect(throwAt(below("rock", "rock_small", boss))).toBe(false);
  });

  it("sets off TNT in a boss fight, and passes through it elsewhere", () => {
    expect(throwAt(below("explosive", "tnt_barrel", boss))).toBe(true);
    expect(throwAt(below("explosive", "tnt_barrel", null))).toBe(false);
  });

  it("leaves plates and barrels solid for every other hook", () => {
    expect(isSolid("rock", { mineral_id: "golem_plate" }, boss, false)).toBe(true);
    expect(isSolid("explosive", { mineral_id: "tnt_barrel" }, boss, false)).toBe(true);
    expect(isSolid("gold", { mineral_id: "gold_small" }, boss, false)).toBe(false);
  });
});
