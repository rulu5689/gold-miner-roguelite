import { describe, expect, it } from "vitest";
import { forTouch, tapStep, TOUCH } from "../src/ui/touch";

describe("touch", () => {
  it("steps back on the left of a value button, forward on the right, and presses in the middle", () => {
    expect([0, 90, 150, 210, 300].map((x) => tapStep(x, 300))).toEqual([-1, -1, 0, 1, 1]);
  });

  it("falls back to keyboard and mouse wording where there is no touch screen", () => {
    expect(TOUCH).toBe(false);
    expect(forTouch("tap", "click")).toBe("click");
  });
});
