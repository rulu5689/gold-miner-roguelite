import { describe, expect, it } from "vitest";
import transformations from "../../backend/app/data/transformations.json";
import { clockRate } from "../src/game/clock";

const gold = { homingTarget: true, solid: false };
const rock = { homingTarget: false, solid: true };
/** Something that stands in the hook's way never counts, whatever else it is. */
const armour = { homingTarget: true, solid: true };

describe("Chronomancer's clock", () => {
  const slower = transformations.find((form) => form.id === "chronomancer")!.effects.reel_pauses_timer!;

  it("runs at half speed while treasure is on its way up", () => {
    expect(clockRate(slower, "reeling", [gold])).toBe(0.5);
    expect(clockRate(slower, "reeling", [rock, gold])).toBe(0.5);
  });

  it("runs as usual while you aim or shoot, and with nothing but rocks on the hook", () => {
    expect(clockRate(slower, "swinging", [])).toBe(1);
    expect(clockRate(slower, "shooting", [gold])).toBe(1);
    expect(clockRate(slower, "reeling", [])).toBe(1);
    expect(clockRate(slower, "reeling", [rock, armour])).toBe(1);
  });

  it("does nothing without the transformation, and never runs backwards", () => {
    expect(clockRate(0, "reeling", [gold])).toBe(1);
    expect(clockRate(2, "reeling", [gold])).toBe(0);
  });
});
