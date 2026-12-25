import { describe, expect, it } from "vitest";
import { LANDS_AFTER, stompAt, strain, tugAt, WIND_UP, type StompPhase } from "../src/game/stomp";

const HOLD = 3.5;

describe("Snake Boots: the stomp", () => {
  it("goes from the hand to the tail and home again, every step in its turn", () => {
    const seen: StompPhase[] = [];
    for (let t = 0; t < 8; t += 1 / 60) {
      const { phase, k } = stompAt(t, HOLD);
      expect(k).toBeGreaterThanOrEqual(0);
      expect(k).toBeLessThanOrEqual(1);
      if (seen[seen.length - 1] !== phase) seen.push(phase);
    }
    expect(seen).toEqual(["hand", "flight", "hang", "slam", "stand", "loose", "home", "over"]);
  });

  it("stands on the tail exactly as long as it holds the snake", () => {
    expect(stompAt(WIND_UP + 0.001, HOLD).phase).toBe("flight");
    expect(stompAt(LANDS_AFTER - 0.001, HOLD).phase).toBe("slam");
    expect(stompAt(LANDS_AFTER + 0.001, HOLD).phase).toBe("stand");
    expect(stompAt(LANDS_AFTER + HOLD - 0.001, HOLD).phase).toBe("stand");
    expect(stompAt(LANDS_AFTER + HOLD + 0.001, HOLD).phase).toBe("loose");
  });

  it("is over before the boss's next attack", () => {
    expect(stompAt(7, HOLD).phase).toBe("over");
  });

  it("the snake is stunned at first, then pulls again and again, harder every time", () => {
    expect(strain(0.3, HOLD)).toBe(0);
    expect(tugAt(0.3)).toBe(-1);
    const peaks: number[] = [];
    for (let t = 0; t < HOLD; t += 1 / 60) {
      const pull = strain(t, HOLD);
      expect(pull).toBeGreaterThanOrEqual(0);
      expect(pull).toBeLessThanOrEqual(1);
      const n = tugAt(t);
      if (n >= 0) peaks[n] = Math.max(peaks[n] ?? 0, pull);
    }
    expect(peaks.length).toBeGreaterThanOrEqual(4);
    for (let n = 1; n < 4; n++) expect(peaks[n]).toBeGreaterThan(peaks[n - 1]);
    expect(strain(HOLD, HOLD)).toBe(0);
  });
});
