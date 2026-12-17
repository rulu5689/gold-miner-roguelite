import { describe, expect, it } from "vitest";
import { canUseActive } from "../src/game/actives";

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

  it("the others work any time", () => {
    for (const action of ["add_time", "boost_reel", "value_boost"] as const) {
      expect(canUseActive(action, "swinging", 0)).toBe(true);
    }
  });
});
