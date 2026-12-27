import { describe, expect, it } from "vitest";
import { Hook, type Grabbable } from "../src/entities/Hook";
import { matchesFor, matchNote, theBoss } from "../src/game/against";
import { Heist } from "../src/game/burglar";
import { neighbour } from "../src/game/boss";
import { DEFAULT_HOOK_PARAMS } from "../src/game/hookParams";
import { meetingSpot } from "../src/game/lead";
import { firstRockInLine, golemArms } from "../src/game/pickaxe";
import { buildsFor } from "../src/game/practice";
import { Slither } from "../src/game/snake";
import type { BossState, BurglarState, SnakeState } from "../src/game/types";

const golem = { x: 936, y: 640, snake: null, burglar: null, fossil: null } as unknown as BossState;

describe("Rock Hammer: cracked plates", () => {
  const plate = (y: number, brittle: boolean): Grabbable => ({ x: 480, y, radius: 26, weight: 5, small: false, magnetic: false, homingTarget: false, vacuumable: true, drillable: true, brittle, solid: true });
  const fire = (field: Grabbable[]) => {
    const hook = new Hook<Grabbable>(480, 80, { ...DEFAULT_HOOK_PARAMS, maxLiftWeight: 99 }, { width: 960, height: 900 });
    hook.fire();
    const crumbled: Grabbable[] = [];
    for (let t = 0; t < 10; t += 1 / 60) {
      const { drilled, delivered } = hook.update(1 / 60, field);
      crumbled.push(...drilled);
      field = field.filter((item) => !drilled.includes(item) && !hook.carried.includes(item));
      if (delivered.length > 0) return { crumbled, delivered };
    }
    return { crumbled, delivered: [] };
  };

  it("crumble at a touch, and the hook flies on to what's behind them", () => {
    const [cracked, behind] = [plate(300, true), plate(400, false)];
    expect(fire([cracked, behind])).toEqual({ crumbled: [cracked], delivered: [behind] });
  });

  it("whole ones stop the hook as ever", () => {
    const [front, behind] = [plate(300, false), plate(400, false)];
    expect(fire([front, behind])).toEqual({ crumbled: [], delivered: [front] });
  });
});

describe("Pickaxe Throw: the golem's shoulders", () => {
  const aimAt = (dx: number, dy: number) => Math.atan2(dx, golem.y + dy - 169);

  it("are in the way of a pickaxe thrown at them", () => {
    const arms = golemArms(golem, [0, 0]);
    expect(firstRockInLine(936, 169, aimAt(-168, -76), arms)).toMatchObject({ arm: "left" });
    expect(firstRockInLine(936, 169, aimAt(168, -76), arms)).toMatchObject({ arm: "right" });
    expect(firstRockInLine(936, 169, 0, arms)).toBeNull(); // that's his head, not an arm
  });

  it("an arm that hangs down already is no target, and only golems have them", () => {
    expect(golemArms(golem, [2, 0]).every((stone) => stone.arm === "right")).toBe(true);
    expect(golemArms(golem, [1, 3])).toEqual([]);
    expect(golemArms({ ...golem, burglar: {} as BurglarState }, [0, 0])).toEqual([]);
  });

  it("the nearest one counts: a rock in front of the shoulder is hit instead", () => {
    const [shoulder] = golemArms(golem, [0, 0]);
    const rock = { x: (936 + shoulder.x) / 2, y: (169 + shoulder.y) / 2, radius: 24 };
    expect(firstRockInLine(936, 169, aimAt(-168, -76), [rock, ...golemArms(golem, [0, 0])])).toBe(rock);
  });
});

describe("Snake Boots and Snake Charmer", () => {
  const snake = { path: [[0, 0], [400, 0], [400, 400], [0, 400]], path_step: 400, travelled: 0, speed: 100, dash_mult: 3, dash_seconds: 1, stagger_mult: 0.5, close_up: 2, head_gap: 60, eats: [] } as SnakeState;
  const run = (s: Slither, seconds: number) => {
    for (let t = 0; t < seconds - 1e-9; t += 1 / 60) s.update(1 / 60);
  };

  it("with its tail pinned it stays where it is, and then moves on without a dash", () => {
    const s = new Slither(snake);
    s.dash();
    s.pin(2);
    run(s, 1.9);
    expect(s.travelled).toBe(0);
    s.flinch(); // losing a stone doesn't set it free
    run(s, 0.2);
    expect(s.pinned).toBe(false);
    run(s, 1);
    expect(s.travelled).toBeGreaterThan(60);
    expect(s.travelled).toBeLessThan(110);
  });

  it("the charm confuses it every so often: it stops for a while, and moves on by itself", () => {
    const s = new Slither(snake, { every: 15, seconds: 3 });
    const stops: number[] = [];
    let still = 0;
    for (let t = 0; t < 60; t += 1 / 60) {
      const before = s.confused;
      if (s.update(1 / 60) === 0) still += 1 / 60;
      if (s.confused && !before) stops.push(t);
    }
    [15, 30, 45].forEach((at, i) => expect(stops[i]).toBeCloseTo(at, 1));
    expect(still).toBeCloseTo(9, 0);
  });

  it("confused, it can't dash", () => {
    const s = new Slither(snake, { every: 5, seconds: 2 });
    run(s, 4.9);
    s.dash();
    run(s, 0.2);
    expect(s.confused).toBe(true);
    s.dash();
    expect(s.dashing).toBe(false);
    run(s, 2);
    const from = s.travelled;
    run(s, 1);
    expect(s.travelled - from).toBeCloseTo(100, 0);
  });

  it("an earthquake stops it, even in the middle of a dash", () => {
    const s = new Slither(snake);
    s.dash();
    s.daze(5);
    run(s, 4.9);
    expect(s.travelled).toBe(0);
    expect(s.confused).toBe(true);
    run(s, 1.1);
    expect(s.travelled).toBeCloseTo(100, -1);
  });

  it("without the charm it never stops", () => {
    const s = new Slither(snake);
    run(s, 60);
    expect(s.travelled).toBeCloseTo(6000, 0);
  });
});

describe("caught off guard: one piece takes the next with it", () => {
  const stone = (id: number, behind: number | null, weight = 6) => ({ id, x: 100 + (behind ?? 900), y: 500, weight, behind, bone: null });
  const bone = (id: number, name: string | null, x: number, weight = 3) => ({ id, x, y: 500, weight, behind: null, bone: name });

  it("on the snake it's the stone next to it, never the head or one that's off already", () => {
    const [head, a, b, c, off] = [stone(1, 0), stone(2, 60), stone(3, 116), stone(4, 158), stone(5, null)];
    const field = [head, a, b, c, off];
    expect(neighbour(b, field, 99)).toBe(c);
    expect(neighbour(a, field, 99)).toBe(b);
    expect(neighbour(a, [head, a, off], 99)).toBeNull();
  });

  it("on King Rex it's the closest bone he still wears, but not his skull or what's in his belly", () => {
    const [rib, near, far, skull, belly, loose] = [bone(1, "rib1", 500), bone(2, "rib2", 540), bone(3, "leg1", 700, 8), bone(4, "skull", 505), bone(5, "belly", 510), bone(6, null, 515)];
    const field = [rib, near, far, skull, belly, loose];
    expect(neighbour(rib, field, 99)).toBe(near);
    expect(neighbour(rib, [rib, far, skull, belly, loose], 99)).toBe(far);
    expect(neighbour(rib, [rib, far], 5)).toBeNull(); // too heavy for this hook
    expect(neighbour(loose, field, 99)).toBeNull(); // it wasn't on him
  });
});

describe("Loose Change and Lead Line", () => {
  const state = (over: Partial<BurglarState> = {}): BurglarState => ({
    speed: 100, tired_mult: 0.5, flee_mult: 1.4, peek_seconds: 1, stuff_seconds: 2, sack: ["gold_small"], sack_max: 6, holes: [],
    route: [[0, 500], [300, 500], [300, 900]], target: 7, travelled: 0, linger: 1.5, ...over,
  });
  const heist = (over: Partial<BurglarState> = {}, tired = false) => {
    const h = new Heist(state(over));
    h.begin(state(over));
    h.tired = tired;
    return h;
  };
  /** Seconds he spends at the stop, and how he left it. */
  const stay = (h: Heist) => {
    let seconds = 0;
    for (let t = 0; t < 30; t += 1 / 60) {
      const event = h.update(1 / 60, true);
      if (h.phase === "stuffing" || h.phase === "resting") seconds += 1 / 60;
      else if (seconds > 0) return { seconds, event };
    }
    return { seconds, event: null };
  };

  it("he takes his time over your coins, and even out of breath he can't leave them", () => {
    expect(stay(heist({ linger: 1 })).seconds).toBeCloseTo(2, 1);
    expect(stay(heist()).seconds).toBeCloseTo(3, 1);
    const tired = stay(heist({}, true));
    expect(tired.seconds).toBeCloseTo(3, 1);
    expect(tired.event).toBe("stole");
    expect(stay(heist({ linger: 1 }, true)).event).toBeNull(); // an ordinary nugget he leaves
  });

  it("the forecast is what he then really does", () => {
    const h = heist();
    const ahead = h.forecast(9, 1 / 60);
    expect(h.travelled).toBe(0); // only looking
    ahead.forEach((spot) => {
      expect(spot).toEqual(h.hidden ? null : h.position);
      h.update(1 / 60, true);
    });
    expect(ahead[0]).toBeNull(); // still peeking out
    expect(ahead[500]).toMatchObject({ x: 300 });
    expect(new Heist(state()).forecast(3, 1 / 60)).toEqual([]); // nobody knows where he goes next
  });

  it("leads by as long as the throw takes", () => {
    const spots = Array.from({ length: 91 }, (_, k) => ({ x: k * 10, y: 0 })); // 300 px/s to the right
    const spot = meetingSpot(0, -400, 20, 600, spots, 1 / 30)!;
    const seconds = spot.x / 300;
    expect(Math.hypot(spot.x, 400) - 20).toBeCloseTo(600 * seconds, -2);
    expect(meetingSpot(0, -5000, 20, 600, spots, 1 / 30)).toBeNull();
    expect(meetingSpot(0, 0, 20, 600, [null, null], 1 / 30)).toBeNull();
  });
});

describe("what the game says about them", () => {
  const bosses = [{ id: "rock_golem", name: "Rock Golem" }, { id: "king_rex", name: "King Rex" }];
  const item = (id: string, boss: string | null) => ({ id, name: id, against: boss ? { boss, effect: "something happens" } : null });

  it("names the boss", () => {
    expect(matchNote(item("a", "rock_golem"), bosses)).toBe("Against the Rock Golem: something happens.");
    expect(matchNote(item("a", "king_rex"), bosses)).toBe("Against King Rex: something happens.");
    expect(matchNote(item("a", null), bosses)).toBe("");
    expect(matchNote(undefined, bosses)).toBe("");
    expect(theBoss("Nugget Burglar")).toBe("the Nugget Burglar");
  });

  it("finds the matches for one boss", () => {
    const items = [item("a", "rock_golem"), item("b", null), item("c", "king_rex")];
    expect(matchesFor(items, "rock_golem").map((i) => i.id)).toEqual(["a"]);
    expect(matchesFor(items, undefined)).toEqual([]);
  });

  it("practice offers them only on boss levels", () => {
    expect(buildsFor(true)).toContain("matched");
    expect(buildsFor(false)).not.toContain("matched");
  });
});

describe("Special Delivery: powder kegs", () => {
  const thing = (y: number, over: Partial<Grabbable> = {}): Grabbable => ({ x: 480, y, radius: 16, weight: 3, small: false, magnetic: false, homingTarget: false, vacuumable: true, drillable: false, solid: false, ...over });

  it("the hook flies through a keg and takes what lies behind it, once the caller has cleared the rock away", () => {
    const hook = new Hook<Grabbable>(480, 90, { ...DEFAULT_HOOK_PARAMS }, { width: 960, height: 1053 });
    const keg = thing(300, { brittle: true, bursts: true, solid: true });
    const rock = thing(336, { drillable: true, solid: true });
    const gold = thing(420, { homingTarget: true });
    let field = [keg, rock, gold];
    hook.angle = 0;
    hook.fire();
    const drilled: Grabbable[] = [];
    let grabbed: Grabbable[] = [];
    // One slow frame after another: far enough to reach the rock in the same frame as the keg
    for (let k = 0; k < 60 && grabbed.length === 0; k++) {
      const events = hook.update(0.12, field);
      grabbed = events.grabbed;
      drilled.push(...events.drilled);
      if (events.drilled.length > 0) field = [gold]; // the blast
    }
    expect(drilled).toEqual([keg]);
    expect(grabbed).toEqual([gold]);
  });
});
