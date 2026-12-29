import { describe, expect, it } from "vitest";
import { Blasts } from "../src/game/blasts";

const rock = (id: number, x: number, radius = 10) => ({ id, x, y: 0, radius });

describe("blasts that are still waiting for the backend's answer", () => {
  it("keep the hook off every rock they can reach, until the answer is here", () => {
    const blasts = new Blasts();
    const rocks = [rock(1, 0), rock(2, 55), rock(3, 61)];
    const over = blasts.start({ x: 0, y: 0 }, 45, rocks);
    expect(rocks.map(blasts.has)).toEqual([true, true, false]);
    expect(over([1, 2])).toEqual([]);
    expect(rocks.some(blasts.has)).toBe(false);
  });

  it("a rock caught in the same instant is reported only if it survives", () => {
    const blasts = new Blasts();
    const [gone, spared] = [rock(1, 0), rock(2, 20)];
    const over = blasts.start({ x: 0, y: 0 }, 45, [gone, spared]);
    expect([blasts.caught(gone), blasts.caught(spared)]).toEqual([false, false]);
    expect(over([1])).toEqual([spared]);
    expect(blasts.caught(spared)).toBe(true);
  });

  it("what the hook had before the blast has been reported already", () => {
    const blasts = new Blasts();
    const held = rock(1, 0);
    expect(blasts.caught(held)).toBe(true);
    blasts.start({ x: 0, y: 0 }, 45, [held]);
    expect(blasts.has(held)).toBe(false);
  });

  it("two at once: a rock is free again when both are over", () => {
    const blasts = new Blasts();
    const between = rock(1, 30);
    const first = blasts.start({ x: 0, y: 0 }, 45, [between]);
    const second = blasts.start({ x: 60, y: 0 }, 45, [between]);
    blasts.caught(between);
    expect(first([])).toEqual([]);
    expect(blasts.has(between)).toBe(true);
    expect(second([])).toEqual([between]);
    expect(blasts.has(between)).toBe(false);
  });

  it("start afresh on every level", () => {
    const blasts = new Blasts();
    blasts.start({ x: 0, y: 0 }, 45, [rock(1, 0)]);
    blasts.clear();
    expect(blasts.has(rock(1, 0))).toBe(false);
  });
});
