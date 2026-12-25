import { describe, expect, it } from "vitest";
import { boltPath, boltsFor, canCharge, nearestFirst, underCloud } from "../src/game/lightning";

const thing = (name: string, x: number, y: number, radius = 20) => ({ name, x, y, radius });
type Thing = ReturnType<typeof thing>;

describe("what lightning can charge", () => {
  const gold = { value: 400, weight: 8 };

  it("loose treasure worth $100 or more that the hook can lift", () => {
    expect(canCharge(gold, "gold", 10)).toBe(true);
    expect(canCharge({ value: 500, weight: 1 }, "gem", 10)).toBe(true);
    expect(canCharge({ value: 50, weight: 1 }, "gold", 10)).toBe(false);
    expect(canCharge({ value: 650, weight: 16 }, "gold", 10)).toBe(false);
    for (const category of ["rock", "chest", "crystal", "pot", "explosive", "boss"] as const) expect(canCharge(gold, category, 10)).toBe(false);
  });

  it("once, and nothing that a boss wears", () => {
    expect(canCharge({ ...gold, charged: true }, "gold", 10)).toBe(false);
    expect(canCharge({ ...gold, petrified: true }, "gold", 10)).toBe(false);
    expect(canCharge({ ...gold, bone: "belly" }, "gem", 10)).toBe(false);
    expect(canCharge({ ...gold, behind: 0 }, "gem", 10)).toBe(false);
  });
});

describe("the storm cloud", () => {
  it("strikes the best thing below it, or else the nearest to the side", () => {
    const field = [{ x: 900, value: 150 }, { x: 1010, value: 800 }, { x: 1400, value: 900 }];
    expect(underCloud(920, field)?.value).toBe(800);
    expect(underCloud(1700, field)?.value).toBe(900);
    expect(underCloud(600, field)?.value).toBe(150);
    expect(underCloud(600, [])).toBeNull();
  });
});

it("a bolt jumps to the nearest first", () => {
  const field = [thing("far", 900, 0), thing("near", 100, 0), thing("no", 10, 0)];
  expect(nearestFirst({ x: 0, y: 0 }, field, (t) => t.name !== "no").map((t) => t.name)).toEqual(["near", "far"]);
});

it("tells which of a Superconductor's bolts hit what", () => {
  const at = (name: string, x: number, value: number) => ({ name, x, y: 0, value });
  const struck = [at("ruby", 500, 750), at("gold", 1300, 600), at("diamond", 460, 1200), at("ruby 2", 1200, 750)];
  const names = (leaps: number) => boltsFor(struck, leaps).map((bolt) => bolt.map((t) => t.name));
  expect(names(1)).toEqual([["diamond", "ruby"], ["ruby 2", "gold"]]);
  expect(names(0)).toEqual([["diamond"], ["ruby"], ["ruby 2"], ["gold"]]);
  expect(boltsFor([], 1)).toEqual([]);
});

describe("Thunderbolt", () => {
  const WORLD = { width: 1872, height: 1053 };
  const from = { x: 936, y: 169 };
  const kind = ({ name }: Thing) => (name.startsWith("rock") ? "rock" : name.startsWith("gold") ? "treasure" : name.startsWith("plate") ? "wall" : null);
  const down = (field: Thing[], angle = 0) => {
    const { rocks, treasure, end } = boltPath(from, angle, field, kind, WORLD);
    return { rocks: rocks.map((r) => r.name), treasure: treasure?.name ?? null, end };
  };

  it("bursts the rocks in front of the first treasure, and stops there", () => {
    const field = [thing("rock behind", 936, 900), thing("gold", 940, 700), thing("rock 2", 950, 500), thing("rock 1", 920, 300), thing("rock beside", 1000, 400)];
    expect(down(field)).toEqual({ rocks: ["rock 1", "rock 2"], treasure: "gold", end: { x: 940, y: 700 } });
  });

  it("passes over what's neither, and ends at the edge of the world", () => {
    expect(down([thing("tnt", 936, 400), thing("rock 1", 936, 600)])).toEqual({ rocks: ["rock 1"], treasure: null, end: { x: 936, y: 1053 } });
    const { end } = down([], 1.2);
    expect(end.x).toBeCloseTo(1872);
    expect(end.y).toBeCloseTo(169 + 936 / Math.tan(1.2));
  });

  it("runs off a boss's armour", () => {
    expect(down([thing("plate", 936, 500), thing("gold", 936, 700)])).toEqual({ rocks: [], treasure: null, end: { x: 936, y: 471 } });
  });

  it("goes where the hook points, not back over it", () => {
    expect(down([thing("rock left", 600, 500), thing("rock right", 1272, 505), thing("rock up", 800, 34)], Math.PI / 4).rocks).toEqual(["rock right"]);
  });
});
