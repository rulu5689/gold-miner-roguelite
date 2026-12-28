import { describe, expect, it } from "vitest";
import { Momentum } from "../src/game/momentum";

const after = (hauls: number) => {
  const momentum = new Momentum(0.1, 1);
  for (let i = 0; i < hauls; i++) momentum.end("haul");
  return momentum;
};

describe("Momentum", () => {
  it("adds up with every haul in a row, up to its limit", () => {
    expect([0, 1, 4, 10, 25].map((n) => after(n).boost)).toEqual([0, 0.1, 0.4, 1, 1]);
  });

  it("is gone after an empty hook, and starts over", () => {
    const momentum = after(4);
    expect(momentum.end("empty")).toBe("lost");
    expect(momentum.boost).toBe(0);
    expect(momentum.end("empty")).toBeNull(); // nothing left to lose
    momentum.end("haul");
    expect(momentum.boost).toBeCloseTo(0.1);
  });

  it("neither grows nor ends with a throw that only did some damage", () => {
    const momentum = after(3);
    expect(momentum.end("hit")).toBeNull();
    expect(momentum.streak).toBe(3);
  });

  it("says once when it's full", () => {
    const momentum = after(9);
    expect(momentum.full).toBe(false);
    expect(momentum.end("haul")).toBe("full");
    expect(momentum.end("haul")).toBeNull();
    expect(momentum.full).toBe(true);
  });

  it("does nothing for a player who doesn't have it", () => {
    const none = new Momentum(0, 0);
    expect([none.end("haul"), none.end("haul"), none.end("empty"), none.boost, none.full]).toEqual([null, null, null, 0, false]);
  });
});
