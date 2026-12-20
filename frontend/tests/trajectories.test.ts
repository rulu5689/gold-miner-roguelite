import { describe, expect, it } from "vitest";
import { Hook, type Grabbable, type Point } from "../src/entities/Hook";
import { DEFAULT_HOOK_PARAMS, type HookParams } from "../src/game/hookParams";

type Item = Grabbable & { name: string };
const bounds = { width: 960, height: 540 };
const ORIGIN = { x: 480, y: 80 };

const makeHook = (params: Partial<HookParams> = {}) => new Hook<Item>(ORIGIN.x, ORIGIN.y, { ...DEFAULT_HOOK_PARAMS, ...params }, bounds);
const item = (name: string, x: number, y: number, extra: Partial<Item> = {}): Item => ({
  name, x, y, radius: 12, weight: 1, small: true, magnetic: false, homingTarget: true,
  vacuumable: true, drillable: false, solid: false, ...extra,
});
const rock = (name: string, x: number, y: number) => item(name, x, y, { radius: 16, weight: 3, small: false, homingTarget: false, drillable: true, solid: true });

/** Fire at `angle` (swinging until then) and play the throw out. */
function throwAt(hook: Hook<Item>, angle: number, items: Item[]) {
  hook.angle = angle;
  hook.fire();
  const tips: Point[] = [];
  const outbound: Point[] = [];
  const delivered: string[] = [];
  let bounced = 0;
  let field = [...items];
  for (let t = 0; t < 30 && (t === 0 || hook.state !== "swinging"); t += 1 / 60) {
    const ev = hook.update(1 / 60, field);
    field = field.filter((i) => !ev.grabbed.includes(i));
    if (hook.state !== "swinging") tips.push({ x: hook.tipX, y: hook.tipY });
    if (hook.state === "shooting") outbound.push({ x: hook.tipX, y: hook.tipY });
    delivered.push(...ev.delivered.map((i) => i.name));
    bounced += ev.bounced.length;
  }
  return { tips, outbound, delivered, bounced, back: hook.state === "swinging" };
}

/** Distance of a point from the straight line the hook was aimed along. */
const offLine = (p: Point, angle: number) => Math.abs((p.x - ORIGIN.x) * Math.cos(angle) - (p.y - ORIGIN.y) * Math.sin(angle));

describe("trajectories", () => {
  it("a plain hook flies straight", () => {
    const { tips } = throwAt(makeHook(), 0.3, []);
    expect(Math.max(...tips.map((p) => offLine(p, 0.3)))).toBeLessThan(1);
  });

  it("Boomerang Line curves back up and comes home", () => {
    const { tips, back } = throwAt(makeHook({ curveRadius: 220 }), 0.3, []);
    expect(Math.max(...tips.map((p) => offLine(p, 0.3)))).toBeGreaterThan(80);
    expect(back).toBe(true);
  });

  it("Boomerang Line grabs along its loop, any size, up to capacity", () => {
    const params = { curveRadius: 220, capacity: 2, grabAnySize: true };
    const loop = throwAt(makeHook(params), 0.3, []).tips;
    const a = loop[Math.floor(loop.length * 0.2)];
    const b = loop[Math.floor(loop.length * 0.35)];
    const result = throwAt(makeHook(params), 0.3, [item("a", a.x, a.y, { small: false, weight: 3 }), item("b", b.x, b.y)]);
    expect(result.delivered.sort()).toEqual(["a", "b"]);
  });

  it("Serpentine Line sweeps to both sides of the aim line", () => {
    const { tips } = throwAt(makeHook({ wave: 1.0 }), 0, []);
    const xs = tips.map((p) => p.x - ORIGIN.x);
    expect(Math.max(...xs)).toBeGreaterThan(30);
    expect(Math.min(...xs)).toBeLessThan(-30);
  });

  it("Ricochet bounces off a wall once and keeps flying", () => {
    const hook = makeHook({ wallBounces: 1 });
    const { tips, bounced } = throwAt(hook, 1.0, []);
    expect(bounced).toBe(1);
    const rightmost = Math.max(...tips.map((p) => p.x));
    expect(rightmost).toBeGreaterThan(bounds.width - 5);
    const afterBounce = tips.slice(tips.findIndex((p) => p.x === rightmost));
    expect(Math.min(...afterBounce.map((p) => p.x))).toBeLessThan(rightmost - 50); // it came back from the wall
  });

  it("Ricochet can grab something only reachable off the wall", () => {
    const path = throwAt(makeHook({ wallBounces: 1 }), 1.0, []).outbound;
    const bounceAt = path.findIndex((p, i) => i > 0 && p.x < path[i - 1].x);
    const target = path[bounceAt + 4];
    expect(throwAt(makeHook({ wallBounces: 1 }), 1.0, [item("banked", target.x, target.y)]).delivered).toEqual(["banked"]);
    expect(throwAt(makeHook(), 1.0, [item("banked", target.x, target.y)]).delivered).toEqual([]);
  });

  it("Pinball Claw bounces off rocks instead of grabbing them", () => {
    const result = throwAt(makeHook({ obstacleBounces: 3 }), 0, [rock("r", 480, 250)]);
    expect(result.bounced).toBe(1);
    expect(result.delivered).toEqual([]);
    expect(throwAt(makeHook(), 0, [rock("r", 480, 250)]).delivered).toEqual(["r"]);
  });

  it("Phase Hook passes through rocks to the gold behind", () => {
    const items = () => [rock("r", 480, 220), item("gold", 480, 380)];
    expect(throwAt(makeHook({ phase: true }), 0, items()).delivered).toEqual(["gold"]);
    expect(throwAt(makeHook(), 0, items()).delivered).toEqual(["r"]);
  });

  it("Chain Hook leaps to a nearby item after a grab", () => {
    const items = () => [item("first", 480, 300, { small: false }), item("next", 545, 330, { small: false })];
    expect(throwAt(makeHook({ chainRadius: 90 }), 0, items()).delivered.sort()).toEqual(["first", "next"]);
    expect(throwAt(makeHook(), 0, items()).delivered).toEqual(["first"]);
  });

  it("Orbiting Pebbles snag small items beside the path", () => {
    const items = () => [item("beside", 505, 300)];
    expect(throwAt(makeHook({ orbiters: 2 }), 0, items()).delivered).toEqual(["beside"]);
    expect(throwAt(makeHook(), 0, items()).delivered).toEqual([]);
  });

  it("Gravity Well bends toward heavy treasure", () => {
    const heavy = () => [item("heavy", 480 + Math.tan(0.3) * 300, 380, { weight: 8, radius: 14, small: false })];
    expect(throwAt(makeHook({ gravity: 2.0 }), 0, heavy()).delivered).toEqual(["heavy"]);
    expect(throwAt(makeHook(), 0, heavy()).delivered).toEqual([]);
  });

  it("trajectories stack: a serpentine boomerang still comes home", () => {
    const { tips, back } = throwAt(makeHook({ curveRadius: 220, wave: 0.4 }), 0.2, []);
    expect(back).toBe(true);
    expect(tips.length).toBeGreaterThan(30);
  });

  it("the rope follows a bounced path, and reeling brings the tip back along it", () => {
    const hook = makeHook({ wallBounces: 1 });
    hook.angle = 1.0;
    hook.fire();
    let outward = hook.path;
    while (hook.state === "shooting") {
      outward = hook.path.map((p) => ({ ...p }));
      hook.update(1 / 60, []);
    }
    expect(outward.length).toBeGreaterThan(5);
    for (let i = 0; i < 20 && hook.state === "reeling"; i++) {
      hook.update(1 / 60, []);
      const nearest = Math.min(...outward.map((p) => Math.hypot(p.x - hook.tipX, p.y - hook.tipY)));
      expect(nearest).toBeLessThan(12);
    }
  });
});

it("waves and curves reel straight home (the rope pulls taut)", () => {
  const hook = makeHook({ wave: 1.0 });
  hook.fire();
  for (let i = 0; i < 30; i++) hook.update(1 / 60, []);
  while (hook.state === "shooting") hook.update(1 / 60, []);
  const start = { x: hook.tipX, y: hook.tipY };
  hook.update(1 / 60, []);
  // The tip moves straight toward the launch point under the winch.
  const launch = { x: ORIGIN.x, y: ORIGIN.y + DEFAULT_HOOK_PARAMS.restLength };
  const before = Math.hypot(start.x - launch.x, start.y - launch.y);
  const after = Math.hypot(hook.tipX - launch.x, hook.tipY - launch.y);
  expect(before - after).toBeGreaterThan(DEFAULT_HOOK_PARAMS.reelSpeed / 60 - 1);
});
