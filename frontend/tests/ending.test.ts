import { describe, expect, it } from "vitest";
import { GameApi } from "../src/api/game";
import { build, figures, levelsAfterWin, rows, runsWon, sampleEnding } from "../src/game/ending";
import type { RunState } from "../src/game/types";

describe("the run in numbers", () => {
  it("comes from the run and what was counted along the way", () => {
    expect(figures({ money: 91200 }, { values: { haul_value: 4800, throws: 400.0, treasure_collected: 90 }, sets: {} })).toEqual({ money: 91200, biggestHaul: 4800, throws: 400, treasure: 90 });
    expect(figures({ money: 5 }, { values: {}, sets: {} })).toEqual({ money: 5, biggestHaul: 0, throws: 0, treasure: 0 });
  });

  it("shows everything it was played with, the biggest things first", () => {
    expect(build({ transformations: ["tycoon"], trinkets: ["old_camera"], upgrades: { precision: 3, magnet: 1 } } as unknown as RunState)).toEqual(["tycoon", "old_camera", "precision", "magnet"]);
  });

  it("lays the signs out in even rows", () => {
    const sizes = (n: number) => rows(Array.from({ length: n }, (_, i) => i), 22).map((r) => r.length);
    expect([0, 5, 22, 23, 44, 50].map(sizes)).toEqual([[], [5], [22], [12, 11], [22, 22], [17, 17, 16]]);
  });
});

describe("after the win", () => {
  it("counts the levels passed beyond the last boss", () => {
    const plan = { ending_after: 25 };
    expect([26, 30, 25].map((level) => levelsAfterWin(level, plan))).toEqual([1, 5, 0]);
    expect(levelsAfterWin(30, { ending_after: null })).toBe(0);
    expect(levelsAfterWin(30, undefined)).toBe(0);
  });

  it("knows how many runs were won", () => {
    expect(([{}, { gus_beaten: 2 }] as Record<string, number>[]).map((lifetime) => runsWon({ lifetime }))).toEqual([0, 2]);
  });

  it("asks the backend to end the run, or to go on with it", async () => {
    const urls: string[] = [];
    const api = new GameApi("", (async (url: string, init?: RequestInit) => {
      urls.push(`${init?.method} ${url}`);
      return { ok: true, json: async () => ({}) } as Response;
    }) as typeof fetch);
    await api.goHome("a");
    await api.keepDigging("b");
    expect(urls).toEqual(["POST /game/runs/a/go-home", "POST /game/runs/b/keep-digging"]);
  });
});

it("has a made-up run to look at the ending with", () => {
  const all = Array.from({ length: 80 }, (_, i) => ({ id: `item${i}` }));
  const run = sampleEnding(all, all.slice(0, 28), all.slice(0, 7), { ending_after: 25 });
  expect(run).toMatchObject({ status: "won", won: true, level: 26 });
  expect(Object.keys(run.upgrades)).toHaveLength(20);
  expect(run.trinkets).toHaveLength(7);
});
