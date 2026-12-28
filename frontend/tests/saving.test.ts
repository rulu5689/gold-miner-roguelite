import { describe, expect, it } from "vitest";
import { ApiError } from "../src/api/client";
import type { PlayerApi, PlayerSave } from "../src/api/player";
import { AchievementTracker } from "../src/game/achievements";
import { mergeProfile, newProfile, type KeyValueStore } from "../src/game/profile";
import { loadCode, newerRun, SaveCodes, showCode, storeCode, tidyCode } from "../src/game/saveCode";
import { continueWith, loadSavedRun, RUN_KEY, storeSavedRun, type SavedRun } from "../src/game/savedRun";
import type { Achievement, RunState } from "../src/game/types";

const memory = (): KeyValueStore & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
};
const none = { values: {}, sets: {} };
const saved = (over: Partial<SavedRun> = {}): SavedRun => ({ run_id: "a", level: 4, time_left: 21.5, start_money: 5000, boss_clock: 2, rain_clock: 1, soil_clock: 6, salted: false, mule_loads: 1, streak: 3, primed: true, level_tally: none, run_tally: none, saved_at: 100, ...over });

describe("the saved run", () => {
  it("comes back from storage as it went in", () => {
    const store = memory();
    expect(loadSavedRun(store)).toBeNull();
    const run = saved({ run_tally: { values: { throws: 3 }, sets: { hook_forms: ["kraken"] } } });
    storeSavedRun(run, store);
    expect(loadSavedRun(store)).toEqual(run);
    storeSavedRun(null, store);
    expect(loadSavedRun(store)).toBeNull();
  });

  it("survives broken storage", () => {
    const store = memory();
    for (const bad of ["{", "[]", '{"level":3}', '"x"']) {
      store.setItem(RUN_KEY, bad);
      expect(loadSavedRun(store)).toBeNull();
    }
    store.setItem(RUN_KEY, '{"run_id":"a","time_left":-5,"level_tally":7}');
    expect(loadSavedRun(store)).toMatchObject({ time_left: 0, mule_loads: 0, streak: 0, primed: false, level_tally: none });
    const blocked = { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("no"); }, removeItem: () => {} };
    expect(loadSavedRun(blocked)).toBeNull();
    expect(() => storeSavedRun(saved(), blocked)).not.toThrow();
  });

  it("goes on with its clocks only in the middle of the same level", () => {
    const run = (over: Partial<RunState>) => ({ run_id: "a", level: 4, status: "playing", ...over }) as RunState;
    expect(continueWith(run({}), saved()).saved?.time_left).toBe(21.5);
    expect(continueWith(run({ level: 5 }), saved()).saved).toBeUndefined();
    expect(continueWith(run({ status: "choosing_upgrade" }), saved()).saved).toBeUndefined();
  });
});

describe("achievement counts of a continued run", () => {
  const def = (over: Partial<Achievement>) => ({ id: "x", name: "X", status: "live", stat: "throws", scope: "run", compare: "at_least", goal: 5, when: "any", ...over }) as Achievement;

  it("go on where they were", () => {
    const defs = [def({ id: "run5" }), def({ id: "few", scope: "level", compare: "at_most", goal: 2, when: "level_passed" })];
    const first = new AchievementTracker(defs, newProfile(), () => {});
    first.startRun();
    first.startLevel();
    first.add("throws", 3);
    first.see("hook_forms", "kraken");
    const left = JSON.parse(JSON.stringify(first.tallies())) as ReturnType<typeof first.tallies>;

    const second = new AchievementTracker(defs, newProfile(), () => {});
    second.continueRun(left);
    second.levelPassed(); // 3 throws already: not "at most 2"
    expect(second.isUnlocked("few")).toBe(false);
    second.add("throws", 2);
    expect(second.isUnlocked("run5")).toBe(true);
    expect(second.tallies().run_tally).toEqual({ values: { runs_started: 1, throws: 5 }, sets: { hook_forms: ["kraken"] } });
  });
});

describe("merging progress", () => {
  it("loses nothing and counts shared history once", () => {
    const mine = { ...newProfile(), achievements: { a: 5, b: 9 }, lifetime: { throws: 110 }, seen: { hook_forms: ["kraken"] }, discovered: ["dynamite"] };
    mine.settings.musicVolume = 0.1;
    const theirs = { ...newProfile(), achievements: { a: 3, c: 1 }, lifetime: { throws: 100, crits: 4 }, seen: { hook_forms: ["sandworm", "kraken"], other: ["x"] }, records: { "run:throws": 8 }, discovered: ["dynamite", "tnt"] };
    expect(mergeProfile(mine, theirs)).toEqual({
      version: 1,
      achievements: { a: 3, b: 9, c: 1 },
      lifetime: { throws: 110, crits: 4 },
      seen: { hook_forms: ["kraken", "sandworm"], other: ["x"] },
      records: { "run:throws": 8 },
      discovered: ["dynamite", "tnt"],
      settings: mine.settings,
    });
  });
});

/** A server that keeps saves in a map. */
class FakeServer {
  saves = new Map<string, PlayerSave>();
  down = false;
  private count = 0;
  private check(code?: string): void {
    if (this.down) throw new TypeError("network");
    if (code !== undefined && !this.saves.has(code)) throw new ApiError("no", 404);
  }
  async available() { return true; }
  async create(save: PlayerSave) { this.check(); const code = `BCDF234${++this.count}`; this.saves.set(code, structuredClone(save)); return code; }
  async load(code: string) { this.check(code); return structuredClone(this.saves.get(code)!); }
  async update(code: string, save: PlayerSave) { this.check(code); this.saves.set(code, structuredClone(save)); }
}

describe("save codes", () => {
  const device = (server: FakeServer) => {
    const store = memory();
    const profile = newProfile();
    return { store, profile, codes: new SaveCodes(server as unknown as PlayerApi, profile, () => {}, store) };
  };

  it("reads codes however they're typed", () => {
    expect(tidyCode(" bcdf-2345 ")).toBe("BCDF2345");
    expect(tidyCode("BCDF 234")).toBeNull();
    expect(showCode("BCDF2345")).toBe("BCDF-2345");
  });

  it("carry progress and the run to another device, and back", async () => {
    const server = new FakeServer();
    const [laptop, phone] = [device(server), device(server)];
    laptop.profile.achievements.first = 1;
    laptop.profile.settings.musicVolume = 0;
    storeSavedRun(saved(), laptop.store);
    const code = await laptop.codes.save();
    expect(laptop.codes.code).toBe(code);
    expect("settings" in server.saves.get(code)!.profile).toBe(false);

    await phone.codes.load(code);
    expect(phone.profile.achievements).toEqual({ first: 1 });
    expect(phone.profile.settings.musicVolume).toBe(0.5);
    expect(loadSavedRun(phone.store)).toEqual(saved());

    phone.profile.achievements.second = 2;
    storeSavedRun(saved({ level: 6, saved_at: 200 }), phone.store);
    await phone.codes.save();
    laptop.profile.achievements.third = 3;
    expect(await laptop.codes.save()).toBe(code); // no new code, and the phone's progress isn't lost
    expect(server.saves.get(code)!.profile.achievements).toEqual({ first: 1, second: 2, third: 3 });

    storeSavedRun(saved({ level: 7, saved_at: 300 }), phone.store);
    await phone.codes.save();
    await laptop.codes.catchUp(); // opening the page on the laptop again
    expect(loadSavedRun(laptop.store)?.level).toBe(7);
    server.down = true;
    await laptop.codes.catchUp();
    expect(loadSavedRun(laptop.store)?.level).toBe(7);
  });

  it("the run played last wins", () => {
    const [a, b] = [saved(), saved({ run_id: "b", saved_at: 200 })];
    expect(newerRun(a, b)).toBe(b);
    expect(newerRun(b, a)).toBe(b);
    expect(newerRun(null, a)).toBe(a);
    expect(newerRun(a, null)).toBe(a);
  });

  it("saving on a device that's behind keeps the newer run", async () => {
    const server = new FakeServer();
    const [laptop, phone] = [device(server), device(server)];
    storeSavedRun(saved(), laptop.store);
    const code = await laptop.codes.save();
    await phone.codes.load(code);
    storeSavedRun(saved({ level: 6, saved_at: 200 }), phone.store);
    await phone.codes.save();
    await laptop.codes.save();
    expect(server.saves.get(code)!.run).toMatchObject({ level: 6 });
    storeSavedRun(null, phone.store); // game over
    await phone.codes.save();
    expect(server.saves.get(code)!.run).toBeNull();
  });

  it("erased progress doesn't come back", async () => {
    const server = new FakeServer();
    const { store, profile, codes } = device(server);
    profile.achievements.first = 1;
    const code = await codes.save();
    const underWay = codes.save();
    await Promise.resolve();
    profile.achievements = {}; // what "Reset all progress" does
    storeCode(null, store);
    await underWay;
    codes.refresh();
    await codes.catchUp();
    expect([loadCode(store), profile.achievements]).toEqual([null, {}]);
    expect(server.saves.get(code)!.profile.achievements).toEqual({ first: 1 }); // still there for whoever kept the code
  });

  it("a wrong code changes nothing, and trouble with the server keeps the code", async () => {
    const server = new FakeServer();
    const { store, profile, codes } = device(server);
    await expect(codes.load("XXXX2222")).rejects.toMatchObject({ status: 404 });
    expect([loadCode(store), profile]).toEqual([null, newProfile()]);
    codes.refresh(); // no code: nothing to do
    const code = await codes.save();
    server.down = true;
    await expect(codes.save()).rejects.toThrow("network");
    expect(codes.code).toBe(code);
    server.down = false;
    server.saves.clear(); // the server forgot it: a new code
    expect(await codes.save()).not.toBe(code);
    storeCode(null, store);
    expect(codes.code).toBeNull();
  });
});
