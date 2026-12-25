import { describe, expect, it } from "vitest";
import { canUseActive } from "../src/game/actives";
import { firstRockInLine } from "../src/game/pickaxe";

describe("canUseActive", () => {
  it("Dynamite needs something on the hook while reeling", () => {
    expect(canUseActive("destroy_carried", "reeling", 1)).toBe(true);
    expect(canUseActive("destroy_carried", "reeling", 0)).toBe(false);
    expect(canUseActive("destroy_carried", "swinging", 0)).toBe(false);
  });

  it("Detonator needs the hook to be out", () => {
    expect(canUseActive("explode_at_hook", "shooting", 0)).toBe(true);
    expect(canUseActive("explode_at_hook", "reeling", 1)).toBe(true);
    expect(canUseActive("explode_at_hook", "swinging", 0)).toBe(false);
  });

  it("Smelter needs a rock on the hook", () => {
    expect(canUseActive("smelt_carried", "reeling", 2, 1)).toBe(true);
    expect(canUseActive("smelt_carried", "reeling", 2, 0)).toBe(false);
  });

  it.each(["smash_rock", "thunderbolt"] as const)("%s is aimed with the swinging hook", (action) => {
    expect(canUseActive(action, "swinging", 0)).toBe(true);
    expect(canUseActive(action, "shooting", 0)).toBe(false);
  });

  it("in a photo finish only what helps the hook home still works", () => {
    const usable = (["add_time", "boost_reel", "value_boost", "smelt_carried", "destroy_carried", "explode_at_hook"] as const).filter((a) => canUseActive(a, "reeling", 2, 1, true));
    expect(usable).toEqual(["boost_reel", "value_boost", "smelt_carried"]);
    for (const action of ["smash_rock", "thunderbolt"] as const) expect(canUseActive(action, "swinging", 0, 0, true)).toBe(false);
  });

  it("the others work any time", () => {
    for (const action of ["add_time", "boost_reel", "value_boost"] as const) {
      expect(canUseActive(action, "swinging", 0)).toBe(true);
    }
  });
});

describe("firstRockInLine", () => {
  const rock = (x: number, y: number, radius = 20) => ({ x, y, radius });

  it("hits the nearest rock on the way", () => {
    const [near, far] = [rock(100, 300), rock(100, 600)];
    expect(firstRockInLine(100, 100, 0, [far, near])).toBe(near);
  });

  it("a big rock further off can be in front of a small one", () => {
    const [small, big] = [rock(100, 400, 10), rock(120, 430, 80)];
    expect(firstRockInLine(100, 100, 0, [small, big])).toBe(big);
  });

  it("follows the aim, and never goes backwards", () => {
    const right = rock(400, 400);
    expect(firstRockInLine(100, 100, Math.PI / 4, [right])).toBe(right);
    expect(firstRockInLine(100, 100, -Math.PI / 4, [right])).toBeNull();
    expect(firstRockInLine(100, 500, 0, [rock(100, 300)])).toBeNull();
  });
});
