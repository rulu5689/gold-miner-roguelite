import { describe, expect, it } from "vitest";
import { GameApi } from "../src/api/game";
import { AchievementTracker } from "../src/game/achievements";
import { newProfile } from "../src/game/profile";
import type { Achievement, LevelPlan, Theme } from "../src/game/types";
import { levelQuota, themesFor } from "../src/game/practice";

const plan: LevelPlan = {
  ending_after: null,
  levels: [
    { level: 1, quota: 1350, abundance: 5, target_seconds: 26 },
    { level: 2, quota: 1750, abundance: 5, target_seconds: 30 },
  ],
  quota_growth: 1.06,
  field_growth: 1.015,
  tolerance: 0.06,
};
const theme = (id: string, min_level: number): Theme => ({ id, name: id, blurb: "", min_level });

describe("practice helpers", () => {
  it("reads quotas from the plan and extends them like the backend", () => {
    expect(levelQuota(plan, 1)).toBe(1350);
    expect(levelQuota(plan, 2)).toBe(1750);
    expect(levelQuota(plan, 3)).toBe(Math.round((1750 * 1.06) / 10) * 10);
    expect(levelQuota(plan, 4)).toBe(Math.round((1750 * 1.06 ** 2) / 10) * 10);
  });

  it("only offers themes allowed on the level, plus Any", () => {
    const themes = [theme("classic", 1), theme("rockfall", 3), theme("powder_keg", 4)];
    expect(themesFor(themes, 1)).toEqual(["", "classic"]);
    expect(themesFor(themes, 4)).toEqual(["", "classic", "rockfall", "powder_keg"]);
  });
});

describe("practice runs don't count toward achievements", () => {
  it("a paused tracker counts and unlocks nothing", () => {
    const def: Achievement = {
      id: "bite", name: "", description: "", category: "fun", status: "live", stat: "snake_bites",
      scope: "lifetime", goal: 1, compare: "at_least", when: "any", hidden: false, reward: "",
    };
    const unlocked: string[] = [];
    const t = new AchievementTracker([def], newProfile(), () => {}, (a) => unlocked.push(a.id));
    t.paused = true;
    t.add("snake_bites", 5);
    t.see("hook_forms", "kraken");
    t.discover(["quick_reel"]);
    t.levelPassed();
    expect(unlocked).toEqual([]);
    expect(t.profile.lifetime).toEqual({});
    expect(t.profile.discovered).toEqual([]);
    t.startRun(); // a real run turns counting back on
    t.add("snake_bites");
    expect(unlocked).toEqual(["bite"]);
  });
});

describe("GameApi.createRun", () => {
  it("sends the practice request", async () => {
    const bodies: unknown[] = [];
    const fakeFetch = (async (_url: string, init?: RequestInit) => {
      bodies.push(JSON.parse(init?.body as string));
      return { ok: true, json: async () => ({}) } as Response;
    }) as typeof fetch;
    const api = new GameApi("http://api.test", fakeFetch);
    await api.createRun(undefined, ["a"], { level: 5, archetype: "rockfall", build: "none" });
    await api.createRun(7);
    expect(bodies).toEqual([
      { achievements: ["a"], practice: { level: 5, archetype: "rockfall", build: "none" } },
      { achievements: [], seed: 7 },
    ]);
  });
});
