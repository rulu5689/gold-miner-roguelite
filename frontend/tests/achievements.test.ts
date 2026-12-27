import { describe, expect, it } from "vitest";
import register from "../../backend/app/data/achievements.json";
import bosses from "../../backend/app/data/bosses.json";
import { AchievementTracker, BEATEN } from "../src/game/achievements";
import { DEFAULT_SETTINGS, loadProfile, newProfile, PROFILE_KEY, saveProfile, type KeyValueStore } from "../src/game/profile";
import type { Achievement } from "../src/game/types";

const def = (id: string, extra: Partial<Achievement>): Achievement => ({
  id,
  name: id,
  description: "",
  category: "fun",
  status: "live",
  stat: "snake_bites",
  scope: "level",
  goal: 1,
  compare: "at_least",
  when: "any",
  hidden: false,
  reward: "",
  ...extra,
});

function setup(defs: Achievement[]) {
  const unlocked: string[] = [];
  let saves = 0;
  const tracker = new AchievementTracker(defs, newProfile(), () => saves++, (a) => unlocked.push(a.id));
  return { tracker, unlocked, saves: () => saves };
}

/** The achievements players really get, with nothing unlocked yet. */
const real = () => {
  const s = setup(register.map((a) => def(a.id, a as Partial<Achievement>)));
  s.tracker.startRun();
  s.tracker.startLevel();
  return s;
};

describe("Beating a boss", () => {
  it.each(bosses.bosses.filter((b) => b.status === "live").map((b) => b.id))("%s has an achievement of its own", (id) => {
    const { tracker, unlocked } = real();
    tracker.bossBeaten(id, 5, false);
    const own = register.find((a) => a.stat === BEATEN[id]);
    expect(own?.category).toBe("boss");
    expect(unlocked.filter((a) => a !== "crash_diet")).toEqual([own?.id]);
  });

  it("quickly, or with something made for it, counts as that too", () => {
    const { tracker, unlocked } = real();
    tracker.bossBeaten("rock_golem", 19.9, false);
    expect(unlocked).toEqual(["heart_of_gold"]);
    tracker.bossBeaten("rock_golem", 20, true);
    expect(unlocked).toEqual(["heart_of_gold", "quick_work", "right_tool"]);
  });

  it("the snake on an empty stomach: only if it ate nothing on this level, also after a break", () => {
    const fed = real();
    fed.tracker.add("snake_meals");
    const { level_tally, run_tally } = fed.tracker.tallies();
    const later = real();
    later.tracker.continueRun({ level_tally, run_tally });
    later.tracker.bossBeaten("rock_snake", 5, false);
    expect(later.unlocked).toEqual(["off_with_its_head"]);
    later.tracker.startLevel();
    later.tracker.bossBeaten("rock_snake", 5, false);
    expect(later.unlocked).toEqual(["off_with_its_head", "crash_diet"]);
  });

  it("ten times, over many runs", () => {
    const { tracker, unlocked } = real();
    for (let i = 0; i < 9; i++) tracker.bossBeaten("rock_golem", 5, false);
    tracker.startRun();
    expect(unlocked).not.toContain("boss_hunter");
    tracker.bossBeaten("rock_golem", 5, false);
    expect(unlocked).toContain("boss_hunter");
  });

  it("in Practice counts for nothing", () => {
    const { tracker, unlocked } = real();
    tracker.paused = true;
    tracker.bossBeaten("king_rex", 40, true);
    expect(unlocked).toEqual([]);
  });
});

describe("AchievementTracker", () => {
  it("level counters reset each level; run counters each run; lifetime never", () => {
    const { tracker, unlocked } = setup([
      def("level3", { goal: 3 }),
      def("run4", { scope: "run", goal: 4 }),
      def("life6", { scope: "lifetime", goal: 6 }),
    ]);
    tracker.startRun();
    tracker.startLevel();
    tracker.add("snake_bites", 2);
    tracker.startLevel();
    tracker.add("snake_bites", 2); // 2 this level, 4 this run
    expect(unlocked).toEqual(["run4"]);
    tracker.startRun();
    tracker.startLevel();
    tracker.add("snake_bites", 2); // lifetime 6
    expect(unlocked).toEqual(["run4", "life6"]);
    tracker.add("snake_bites"); // 3 this level
    expect(unlocked).toEqual(["run4", "life6", "level3"]);
  });

  it("unlocks only once, and saves on unlock", () => {
    const { tracker, unlocked, saves } = setup([def("once", {})]);
    const before = saves();
    tracker.add("snake_bites");
    tracker.add("snake_bites");
    expect(unlocked).toEqual(["once"]);
    expect(saves()).toBe(before + 1);
    expect(tracker.isUnlocked("once")).toBe(true);
  });

  it("max stats keep the best value; distinct stats count different ids", () => {
    const { tracker, unlocked } = setup([
      def("big", { stat: "haul_value", goal: 1000 }),
      def("forms", { stat: "hook_forms", scope: "lifetime", goal: 2 }),
    ]);
    tracker.best("haul_value", 600);
    tracker.best("haul_value", 300);
    tracker.see("hook_forms", "kraken");
    tracker.see("hook_forms", "kraken");
    expect(unlocked).toEqual([]);
    tracker.best("haul_value", 1200);
    tracker.see("hook_forms", "sandworm");
    expect(unlocked).toEqual(["big", "forms"]);
  });

  it("at_most and level_passed achievements are checked when a level is passed", () => {
    const { tracker, unlocked } = setup([
      def("bullseye", { stat: "throws", goal: 5, compare: "at_most", when: "level_passed" }),
      def("clean", { stat: "rocks_collected", goal: 0, compare: "at_most", when: "level_passed" }),
    ]);
    tracker.startLevel();
    tracker.add("throws", 6);
    tracker.levelPassed();
    expect(unlocked).toEqual(["clean"]);
    tracker.startLevel();
    tracker.add("throws", 4);
    tracker.add("rocks_collected");
    tracker.levelPassed();
    expect(unlocked).toEqual(["clean", "bullseye"]);
  });

  it("ignores planned achievements", () => {
    const { tracker, unlocked } = setup([def("idea", { status: "planned" })]);
    tracker.add("snake_bites", 5);
    expect(unlocked).toEqual([]);
    expect(tracker.definitions).toEqual([]);
  });

  it("progress shows lifetime values, or the best single level / run", () => {
    const life = def("life", { scope: "lifetime", stat: "chests", goal: 25 });
    const lvl = def("lvl", { stat: "snake_bites", goal: 3 });
    const { tracker } = setup([life, lvl]);
    tracker.startLevel();
    tracker.add("chests", 2);
    tracker.add("snake_bites", 2);
    tracker.startLevel();
    tracker.add("chests", 3);
    tracker.add("snake_bites");
    expect(tracker.progress(life)).toEqual({ value: 5, goal: 25, unlocked: false });
    expect(tracker.progress(lvl)).toEqual({ value: 2, goal: 3, unlocked: false });
  });
});

describe("profile storage", () => {
  const memory = (): KeyValueStore & { data: Map<string, string> } => {
    const data = new Map<string, string>();
    return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
  };

  it("round-trips through storage", () => {
    const store = memory();
    const p = newProfile();
    p.achievements.first = 123;
    p.lifetime.chests = 4;
    p.seen.hook_forms = ["kraken"];
    p.discovered.push("quick_reel");
    p.settings.screenShake = false;
    expect(saveProfile(p, store)).toBe(true);
    expect(loadProfile(store)).toEqual(p);
  });

  it("falls back to defaults on missing, corrupt or foreign data", () => {
    const store = memory();
    expect(loadProfile(store)).toEqual(newProfile());
    store.data.set(PROFILE_KEY, "{not json");
    expect(loadProfile(store)).toEqual(newProfile());
    store.data.set(PROFILE_KEY, JSON.stringify({ version: 1, achievements: { a: "x", b: 5 }, settings: { effects: "weird" } }));
    const p = loadProfile(store);
    expect(p.achievements).toEqual({ b: 5 });
    expect(p.settings).toEqual(DEFAULT_SETTINGS);
  });

  it("works without storage, and when storage throws", () => {
    expect(loadProfile(null)).toEqual(newProfile());
    expect(saveProfile(newProfile(), null)).toBe(false);
    const broken: KeyValueStore = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {},
    };
    expect(loadProfile(broken)).toEqual(newProfile());
    expect(saveProfile(newProfile(), broken)).toBe(false);
  });
});
