import { describe, expect, it } from "vitest";
import { bestAround, boltPath, DYNAMO_REACH, isGem, leapFrom, nearestFirst, underCloud } from "../src/game/lightning";

const thing = (name: string, x: number, y: number, radius = 20) => ({ name, x, y, radius });
type Thing = ReturnType<typeof thing>;

describe("the storm cloud", () => {
  it("strikes the first thing below it, or else the nearest to the side", () => {
    const field = [{ x: 900, y: 700, name: "deep" }, { x: 1010, y: 400, name: "high" }, { x: 1400, y: 300, name: "aside" }];
    expect(underCloud(920, field)?.name).toBe("high");
    expect(underCloud(1700, field)?.name).toBe("aside");
    expect(underCloud(600, field)?.name).toBe("deep");
    expect(underCloud(600, [])).toBeNull();
  });
});

it("a mole carrying a gem is a gem too; other moles and golden finds aren't", () => {
  expect(isGem({ category: "gem", holds_gem: false })).toBe(true);
  expect(isGem({ category: "creature", holds_gem: true })).toBe(true);
  expect(isGem({ category: "creature", holds_gem: false })).toBe(false);
  expect(isGem({ category: "gold", holds_gem: false })).toBe(false);
});

it("a full Dynamo pulls in the most valuable thing around the hook", () => {
  const field = [{ x: 550, y: 500, value: 100 }, { x: 600, y: 600, value: 400 }, { x: 500 + DYNAMO_REACH + 1, y: 500, value: 800 }];
  expect(bestAround({ x: 500, y: 500 }, field)?.value).toBe(400);
  expect(bestAround({ x: 500, y: 100 }, field)).toBeNull();
});

it("a Superconductor's bolt leaps on to the nearest other thing, not too far", () => {
  const field = [thing("struck", 500, 500), thing("far", 640, 500), thing("near", 500, 400)];
  expect(leapFrom(field[0], field, 150)?.name).toBe("near");
  expect(leapFrom(field[1], field, 139)).toBeNull();
});

it("a bolt jumps to the nearest first", () => {
  const field = [thing("far", 900, 0), thing("near", 100, 0), thing("no", 10, 0)];
  expect(nearestFirst({ x: 0, y: 0 }, field, (t) => t.name !== "no").map((t) => t.name)).toEqual(["near", "far"]);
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
