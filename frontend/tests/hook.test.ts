import { describe, expect, it } from "vitest";
import { Hook, type Grabbable } from "../src/entities/Hook";
import { applyModifiers, DEFAULT_HOOK_PARAMS, harpoonShot, levelHook, steadySwing, type HookParams } from "../src/game/hookParams";
import type { HookModifiers } from "../src/game/types";

type Item = Grabbable & { name: string };
const bounds = { width: 960, height: 540 };
const makeHook = (params: Partial<HookParams> = {}) => new Hook<Item>(480, 80, { ...DEFAULT_HOOK_PARAMS, ...params }, bounds);
const item = (name: string, x: number, y: number, weight: number, radius = 12, extra: Partial<Item> = {}): Item => ({
  name,
  x,
  y,
  radius,
  weight,
  small: false,
  magnetic: false,
  homingTarget: true,
  vacuumable: true,
  drillable: false,
  solid: false,
  ...extra,
});
const smallGold = (name: string, x: number, y: number) => item(name, x, y, 1, 12, { small: true, magnetic: true });

/** Fires straight down (angle is 0 at t=0) and runs until delivery. Returns seconds taken. */
function fireAndDeliver(hook: Hook<Item>, items: Item[]): { seconds: number; delivered: Item[] } {
  hook.fire();
  let seconds = 0;
  const delivered: Item[] = [];
  while (seconds < 30) {
    const events = hook.update(1 / 60, items);
    seconds += 1 / 60;
    delivered.push(...events.delivered);
    if (hook.state === "swinging") break;
  }
  return { seconds, delivered };
}

describe("Hook", () => {
  it("swings within the max angle and passes through both sides", () => {
    const hook = makeHook();
    let min = 0;
    let max = 0;
    for (let i = 0; i < 600; i++) {
      hook.update(1 / 60, []);
      min = Math.min(min, hook.angle);
      max = Math.max(max, hook.angle);
    }
    expect(max).toBeLessThanOrEqual(DEFAULT_HOOK_PARAMS.maxAngle + 1e-9);
    expect(min).toBeGreaterThanOrEqual(-DEFAULT_HOOK_PARAMS.maxAngle - 1e-9);
    expect(max).toBeGreaterThan(DEFAULT_HOOK_PARAMS.maxAngle * 0.95);
    expect(min).toBeLessThan(-DEFAULT_HOOK_PARAMS.maxAngle * 0.95);
  });

  it("only fires while swinging", () => {
    const hook = makeHook();
    expect(hook.fire()).toBe(true);
    expect(hook.state).toBe("shooting");
    expect(hook.fire()).toBe(false);
  });

  it("grabs an item in its path and delivers it", () => {
    const hook = makeHook();
    const gold = item("gold", 480, 300, 1);
    const { delivered } = fireAndDeliver(hook, [gold]);
    expect(delivered).toEqual([gold]);
    expect(hook.carried).toEqual([]);
    expect(hook.length).toBe(DEFAULT_HOOK_PARAMS.restLength);
  });

  it("ignores items that are not in its path", () => {
    const hook = makeHook();
    const { delivered } = fireAndDeliver(hook, [item("side", 800, 300, 1)]);
    expect(delivered).toEqual([]);
    expect(hook.state).toBe("swinging");
  });

  it("reels heavy items back more slowly", () => {
    const light = fireAndDeliver(makeHook(), [item("light", 480, 400, 1)]);
    const heavy = fireAndDeliver(makeHook(), [item("heavy", 480, 400, 8)]);
    expect(heavy.seconds).toBeGreaterThan(light.seconds * 2);
  });

  it("does not skip small items even with a large time step", () => {
    const hook = makeHook();
    hook.fire();
    const events = hook.update(1, [item("tiny", 480, 250, 1, 4)]);
    expect(events.grabbed.map((i) => i.name)).toEqual(["tiny"]);
  });
});

describe("Hook.dropAll", () => {
  it("lets go of carried items but keeps reeling", () => {
    const hook = makeHook();
    hook.fire();
    hook.update(0.3, [item("barrel", 480, 250, 1)]);
    expect(hook.carried).toHaveLength(1);
    hook.dropAll();
    expect(hook.carried).toEqual([]);
    expect(hook.state).toBe("reeling");
  });
});

describe("Hook upgrades", () => {
  it("cannot lift items heavier than maxLiftWeight (Heavy Duty raises it)", () => {
    const giant = () => item("giant", 480, 300, 16, 40);
    const weak = makeHook();
    const { delivered } = fireAndDeliver(weak, [giant()]);
    expect(delivered).toEqual([]);

    const strong = makeHook({ maxLiftWeight: 30 });
    expect(fireAndDeliver(strong, [giant()]).delivered.map((i) => i.name)).toEqual(["giant"]);
  });

  it("reports too-heavy items", () => {
    const hook = makeHook();
    hook.fire();
    const events = hook.update(0.3, [item("giant", 480, 300, 16, 40)]);
    expect(events.tooHeavy.map((i) => i.name)).toEqual(["giant"]);
    expect(hook.state).toBe("reeling");
  });

  it("Magnetic Hook pulls in small gold that is off the hook's path", () => {
    const off = () => smallGold("off", 520, 300); // 40px to the side of a straight-down throw
    expect(fireAndDeliver(makeHook(), [off()]).delivered).toEqual([]);
    expect(fireAndDeliver(makeHook({ magnetRadius: 50, stickCapacity: 2 }), [off()]).delivered.map((i) => i.name)).toEqual(["off"]);
  });

  it("Double Hook grabs two small items in one throw", () => {
    const items = () => [smallGold("a", 480, 200), smallGold("b", 480, 350)];
    expect(fireAndDeliver(makeHook(), items()).delivered.map((i) => i.name)).toEqual(["a"]);
    expect(fireAndDeliver(makeHook({ capacity: 2 }), items()).delivered.map((i) => i.name)).toEqual(["a", "b"]);
  });

  it("Double Hook stops at a big item instead of grabbing it", () => {
    const items = [smallGold("a", 480, 200), item("big", 480, 350, 8, 40)];
    const { delivered } = fireAndDeliver(makeHook({ capacity: 2 }), items);
    expect(delivered.map((i) => i.name)).toEqual(["a"]);
  });

  it("Precision grabs from further away", () => {
    const near = () => item("near", 500, 300, 1, 10); // 20px off the path
    expect(fireAndDeliver(makeHook(), [near()]).delivered).toEqual([]);
    expect(fireAndDeliver(makeHook({ grabRadius: 18 }), [near()]).delivered.map((i) => i.name)).toEqual(["near"]);
  });

  it("applies backend modifiers to the base params", () => {
    const params = applyModifiers(DEFAULT_HOOK_PARAMS, {
      reel_speed_mult: 1.2,
      shoot_speed_mult: 0.85,
      grab_radius: 12,
      magnet_radius: 50,
      stick_capacity: 2,
      capacity: 2,
      max_lift_weight: 30,
      strength: 3,
      homing: 0.5,
      vacuum_radius: 80,
      drill: 1,
      grab_any_size: 1,
      curve_radius: 0,
      wave: 0,
      wall_bounces: 0,
      plain_bounces: 0,
      obstacle_bounces: 0,
      gravity: 0,
      chain_radius: 0,
      chain_chance: 0,
      orbiters: 0,
      phase: 0,
      lodestone_radius: 40,
      magnet_all: 1,
      reach: 28,
      aim_line: 1,
      squirm: 0.5,
      steady: 0,
      empty_reel: 2,
    });
    expect([params.lodestoneRadius, params.magnetAll, params.reach, params.aimLine]).toEqual([40, true, 28, true]);
    expect(params.emptyReel).toBe(2);
    expect(params.reelSpeed).toBeCloseTo(DEFAULT_HOOK_PARAMS.reelSpeed * 1.2);
    expect(params.shootSpeed).toBeCloseTo(DEFAULT_HOOK_PARAMS.shootSpeed * 0.85);
    expect(params.grabRadius).toBe(DEFAULT_HOOK_PARAMS.grabRadius + 12);
    expect(params.strength).toBe(DEFAULT_HOOK_PARAMS.strength + 3);
    expect([params.magnetRadius, params.capacity, params.maxLiftWeight]).toEqual([50, 2, 30]);
  });
});

describe("Hook active support", () => {
  it("reelBoost speeds up reeling (Turbo Reel)", () => {
    const normal = fireAndDeliver(makeHook(), [item("gold", 480, 400, 8, 30)]);
    const boosted = makeHook();
    boosted.reelBoost = 2;
    const fast = fireAndDeliver(boosted, [item("gold", 480, 400, 8, 30)]);
    expect(fast.seconds).toBeLessThan(normal.seconds * 0.8);
  });

  it("drop() removes only the given carried items", () => {
    const hook = makeHook({ capacity: 2 });
    hook.fire();
    const a = smallGold("a", 480, 200);
    const b = smallGold("b", 480, 260);
    hook.update(0.25, [a, b]);
    expect(hook.carried).toEqual([a, b]);
    hook.drop([a]);
    expect(hook.carried).toEqual([b]);
  });
});

describe("Hooks with help", () => {
  /** Seconds from the farthest point back to the winch. */
  const wayBack = (hook: Hook<Item>, items: Item[], onTurn = () => {}) => {
    hook.fire();
    while (hook.state === "shooting") hook.update(1 / 60, items);
    onTurn();
    let seconds = 0;
    for (; hook.state === "reeling" && seconds < 30; seconds += 1 / 60) hook.update(1 / 60, items);
    return seconds;
  };

  it("Safety Net: an empty hook is three times as fast, a full one isn't", () => {
    const gold = () => [item("gold", 480, 400, 3, 22)];
    expect(wayBack(makeHook({ emptyReel: 2 }), [])).toBeCloseTo(wayBack(makeHook(), []) / 3, 1);
    expect(wayBack(makeHook({ emptyReel: 2 }), gold())).toBe(wayBack(makeHook(), gold()));
  });

  it("Pack Mule: a load that's hauled weighs nothing, on this throw only", () => {
    const hook = makeHook();
    const heavy = () => [item("large", 480, 400, 8, 40)];
    const alone = wayBack(makeHook(), heavy());
    const helped = wayBack(hook, heavy(), () => (hook.hauled = true));
    expect(helped).toBeLessThan(alone * 0.6);
    expect(wayBack(hook, heavy())).toBeCloseTo(alone, 1);
  });

  it("Handbrake: the swing crawls, and goes on from where it is", () => {
    const [free, braked] = [makeHook(), makeHook()];
    for (const hook of [free, braked]) hook.update(0.2, []);
    const from = braked.angle;
    braked.swingPace = 0.25;
    for (const hook of [free, braked]) hook.update(0.1, []);
    expect((braked.angle - from) / (free.angle - from)).toBeCloseTo(0.25, 1);
  });
});

describe("Steady Hands", () => {
  const { maxAngle, swingSpeed } = DEFAULT_HOOK_PARAMS;
  /** The hook with this many levels of it: how fast it passes the middle (1 = as usual), how long a swing takes (1 = as usual), and how far it goes. */
  const swing = (levels: number) => {
    const calm = steadySwing(levels * 0.15);
    const hook = makeHook({ evenness: calm.evenness, swingSpeed: swingSpeed * calm.beat });
    const dt = 1 / 960;
    const angles = Array.from({ length: 960 * 8 }, () => (hook.update(dt, []), hook.angle));
    const crossings = angles.flatMap((a, i) => (i > 0 && angles[i - 1] < 0 && a >= 0 ? [i] : []));
    return { middle: angles[0] / dt / (maxAngle * swingSpeed), beat: ((crossings[1] - crossings[0]) * dt * swingSpeed) / (2 * Math.PI), far: Math.max(...angles) / maxAngle };
  };

  it.each([[1, 0.85], [2, 0.7]])("level %i: slower through the middle, as far to the sides as ever", (levels, middle) => {
    const it = swing(levels);
    expect(it.middle).toBeCloseTo(middle, 2);
    expect(it.far).toBeCloseTo(1, 3);
  });

  it("costs no waiting: a swing takes as long as ever (45% slower would have to make it longer)", () => {
    expect(swing(1).beat).toBeCloseTo(1, 2);
    expect(swing(2).beat).toBeLessThan(1.03);
    expect(swing(3).beat).toBeGreaterThan(1.2);
  });

  it("without it the swing is what it always was", () => {
    expect(steadySwing(0)).toEqual({ evenness: 0, beat: 1 });
  });
});

describe("Harpoon Gun", () => {
  const shot = (over: Partial<HookParams> = {}) => harpoonShot({ ...DEFAULT_HOOK_PARAMS, ...over });
  const rock = (name: string, x: number, y: number, extra: Partial<Item> = {}) => item(name, x, y, 6, 25, { drillable: true, solid: false, phased: true, homingTarget: false, ...extra });
  /** Aims the hook and shoots. */
  const shoot = (angle: number, items: Item[], params = shot()) => {
    const hook = makeHook(params);
    hook.point(angle);
    return { hook, ...fireAndDeliver(hook, items) };
  };

  it("stops the swing and points where it's told, but no further than the hook swings", () => {
    const hook = makeHook();
    hook.update(0.3, []);
    hook.point(0.4);
    hook.update(2, []);
    expect(hook.angle).toBe(0.4);
    hook.point(-3);
    expect(hook.angle).toBe(-DEFAULT_HOOK_PARAMS.maxAngle);
  });

  it.each([0, 0.55])("the swing goes on from where it points (squirm %f)", (squirm) => {
    for (const angle of [-1.1, -0.3, 0, 0.7, 1.2]) {
      const hook = makeHook({ squirm });
      hook.update(0.9, []);
      hook.point(angle);
      hook.letSwing();
      hook.update(1 / 480, []);
      expect(Math.abs(hook.angle - angle)).toBeLessThan(0.03);
      const before = hook.angle;
      hook.update(0.4, []);
      expect(hook.angle).not.toBeCloseTo(before, 2);
    }
  });

  it("flies through rocks to what's behind them, at twice the speed", () => {
    const items = () => [rock("rock", 480, 250), item("gold", 480, 420, 2)];
    expect(shoot(0, items()).delivered.map((i) => i.name)).toEqual(["gold"]);
    expect(shoot(0, items(), DEFAULT_HOOK_PARAMS).delivered.map((i) => i.name)).toEqual(["rock"]);
    expect(shot().shootSpeed).toBe(DEFAULT_HOOK_PARAMS.shootSpeed * 2);
    expect(shot({ shootSpeed: 3000 }).shootSpeed).toBe(3000);
  });

  it("still catches what a boss is made of", () => {
    expect(shoot(0, [rock("plate", 480, 250, { solid: true, phased: false })]).delivered.map((i) => i.name)).toEqual(["plate"]);
  });

  it("flies dead straight, whatever the hook does otherwise", () => {
    const wild = shot({ wave: 1, homing: 1, gravity: 1, curveRadius: 300 });
    const lure = item("diamond", 600, 300, 1);
    const hook = makeHook(wild);
    hook.point(0);
    for (const { x } of hook.previewPath([lure])) expect(x).toBeCloseTo(480, 6);
  });

  it("lifts no more than the hook does", () => {
    const { delivered } = shoot(0, [item("giant", 480, 300, 99)]);
    expect(delivered).toEqual([]);
  });
});

describe("Squirming hooks (Sandworm, Kraken)", () => {
  const swing = (squirm: number, seconds = 30) => {
    const hook = makeHook({ squirm });
    return Array.from({ length: seconds * 60 }, () => {
      hook.update(1 / 60, []);
      return hook.angle;
    });
  };
  const max = DEFAULT_HOOK_PARAMS.maxAngle;
  /** How fast the swing goes through its cycle, frame by frame (1 = a steady swing), away from the turning points. */
  const pace = (angles: number[]) =>
    angles.slice(1).flatMap((angle, i) => {
      const [from, to] = [Math.asin(angles[i] / max), Math.asin(angle / max)];
      return Math.max(Math.abs(from), Math.abs(to)) < 1.2 ? [(Math.abs(to - from) * 60) / DEFAULT_HOOK_PARAMS.swingSpeed] : [];
    });

  it("a normal hook swings steadily", () => {
    for (const p of pace(swing(0))) expect(p).toBeCloseTo(1, 5);
  });

  it("surges and slackens, a bit faster overall, but never stops or turns back early", () => {
    const paces = pace(swing(0.55));
    expect(Math.max(...paces)).toBeGreaterThan(1.35);
    expect(Math.min(...paces)).toBeLessThan(0.9);
    expect(Math.min(...paces)).toBeGreaterThan(0.6);
    const average = paces.reduce((sum, p) => sum + p, 0) / paces.length;
    expect(average).toBeGreaterThan(1.05);
    expect(average).toBeLessThan(1.3);
  });

  it("keeps to the usual arc, so everything can still be reached", () => {
    const angles = swing(0.55);
    expect(Math.max(...angles)).toBeLessThanOrEqual(max + 1e-9);
    expect(Math.max(...angles)).toBeGreaterThan(max * 0.99);
    expect(Math.min(...angles)).toBeLessThan(-max * 0.99);
  });

  it("calms down in a boss fight", () => {
    const mods = { squirm: 0.55, wave: 0 } as HookModifiers;
    expect(levelHook(mods, false).squirm).toBe(0.55);
    expect(levelHook(mods, true).squirm).toBeLessThan(0.3);
  });

  it("goes where angleIn says", () => {
    const hook = makeHook({ squirm: 0.55 });
    const soon = hook.angleIn(0.5);
    for (let i = 0; i < 30; i++) hook.update(1 / 60, []);
    expect(hook.angle).toBeCloseTo(soon, 6);
  });
});

describe("Hook homing (Sandworm)", () => {
  // 0.1 rad off a straight-down throw at 300 px depth is ~30 px to the side: a normal hook misses it.
  const offTarget = (extra: Partial<Item> = {}) => item("gold", 480 + Math.tan(0.1) * 300, 380, 1, 12, extra);
  const fast = { shootSpeed: 950 };

  it("misses an item slightly off the path without homing", () => {
    expect(fireAndDeliver(makeHook(fast), [offTarget()]).delivered).toEqual([]);
  });

  it("steers onto treasure slightly off the path", () => {
    expect(fireAndDeliver(makeHook({ ...fast, homing: 0.5 }), [offTarget()]).delivered.map((i) => i.name)).toEqual(["gold"]);
  });

  it("ignores things that are not treasure", () => {
    const rock = offTarget({ homingTarget: false });
    expect(fireAndDeliver(makeHook({ ...fast, homing: 0.5 }), [rock]).delivered).toEqual([]);
  });

  it("only homes on treasure within the cone", () => {
    const far = item("far", 480 + Math.tan(0.6) * 300, 380, 1);
    expect(fireAndDeliver(makeHook({ ...fast, homing: 0.5 }), [far]).delivered).toEqual([]);
  });
});

describe("Hook vacuum (Black Hole)", () => {
  const blackHole = { vacuumRadius: 80, capacity: 4 };

  it("sucks in nearby items of any size, rocks included", () => {
    const items = [item("rock", 540, 250, 3, 16), item("gold", 430, 330, 3, 22), item("big", 480, 420, 8, 40)];
    const names = fireAndDeliver(makeHook(blackHole), items).delivered.map((i) => i.name);
    expect(names.sort()).toEqual(["big", "gold", "rock"]);
  });

  it("stops at capacity", () => {
    const items = [0, 1, 2, 3, 4, 5].map((i) => item(`g${i}`, 480 + (i % 2 ? 30 : -30), 160 + i * 60, 1, 10));
    expect(fireAndDeliver(makeHook(blackHole), items).delivered).toHaveLength(4);
  });

  it("does not pull explosives or too-heavy items", () => {
    const items = [item("barrel", 540, 250, 1, 16, { vacuumable: false }), item("giant", 420, 330, 16, 40)];
    expect(fireAndDeliver(makeHook(blackHole), items).delivered).toEqual([]);
  });

  it("a normal hook does not pull anything", () => {
    expect(fireAndDeliver(makeHook(), [item("rock", 540, 250, 3, 16)]).delivered).toEqual([]);
  });
});

describe("Hook drill (Bore Drill)", () => {
  const rock = (name: string, y: number, weight = 3, radius = 16) => item(name, 480, y, weight, radius, { drillable: true });

  it("shreds rocks in the way and grabs the gold behind them", () => {
    const hook = makeHook({ drill: true });
    const items = [rock("r1", 200), rock("boulder", 300, 20, 40), item("gold", 480, 420, 1)];
    hook.fire();
    const drilled: string[] = [];
    let delivered: string[] = [];
    for (let i = 0; i < 600 && delivered.length === 0; i++) {
      const events = hook.update(1 / 60, items.filter((it) => !drilled.includes(it.name)));
      drilled.push(...events.drilled.map((it) => it.name));
      delivered = events.delivered.map((it) => it.name);
    }
    expect(drilled).toEqual(["r1", "boulder"]);
    expect(delivered).toEqual(["gold"]);
  });

  it("a normal hook grabs the first rock instead", () => {
    const { delivered } = fireAndDeliver(makeHook(), [rock("r1", 200), item("gold", 480, 420, 1)]);
    expect(delivered.map((i) => i.name)).toEqual(["r1"]);
  });
});

describe("Hook any-size grabs (Kraken)", () => {
  const kraken = { grabAnySize: true, capacity: 3 };
  const line = () => [item("big", 480, 200, 8, 30), item("mid", 480, 300, 3, 20), item("gold", 480, 380, 1, 12), item("extra", 480, 460, 1, 12)];

  it("keeps going after big items until it holds 3", () => {
    const names = fireAndDeliver(makeHook(kraken), line()).delivered.map((i) => i.name);
    expect(names).toEqual(["big", "mid", "gold"]);
  });

  it("a normal hook stops at the first big item", () => {
    expect(fireAndDeliver(makeHook(), line()).delivered.map((i) => i.name)).toEqual(["big"]);
  });
});

describe("Magnet pickups", () => {
  it("ride along and the hook still reaches what it was aimed at", () => {
    const items = [smallGold("side", 515, 200), item("big", 480, 400, 8, 30)];
    const names = fireAndDeliver(makeHook({ magnetRadius: 50, stickCapacity: 4 }), items).delivered.map((i) => i.name);
    expect(names.sort()).toEqual(["big", "side"]);
  });

  it("don't use up Double Hook capacity", () => {
    const items = [smallGold("side", 515, 180), smallGold("a", 480, 280), smallGold("b", 480, 380)];
    const names = fireAndDeliver(makeHook({ magnetRadius: 50, capacity: 2, stickCapacity: 4 }), items).delivered.map((i) => i.name);
    expect(names.sort()).toEqual(["a", "b", "side"]);
  });
});
