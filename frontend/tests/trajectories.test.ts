import { describe, expect, it } from "vitest";
import { Hook, ORBIT_PAST_MAGNET, ORBIT_RADIUS, type Grabbable, type Point } from "../src/entities/Hook";
import { DEFAULT_HOOK_PARAMS, levelHook, type HookParams } from "../src/game/hookParams";
import type { HookModifiers } from "../src/game/types";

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
  const bumped: string[] = [];
  let bounced = 0;
  let field = [...items];
  for (let t = 0; t < 30 && (t === 0 || hook.state !== "swinging"); t += 1 / 60) {
    const ev = hook.update(1 / 60, field);
    field = field.filter((i) => !ev.grabbed.includes(i));
    if (hook.state !== "swinging") tips.push({ x: hook.tipX, y: hook.tipY });
    if (hook.state === "shooting") outbound.push({ x: hook.tipX, y: hook.tipY });
    delivered.push(...ev.delivered.map((i) => i.name));
    bounced += ev.bounced.length;
    bumped.push(...ev.bumped.map((i) => i.name));
  }
  return { tips, outbound, delivered, bounced, bumped, back: hook.state === "swinging" };
}

/** Distance of a point from the straight line the hook was aimed along. */
const offLine = (p: Point, angle: number) => Math.abs((p.x - ORIGIN.x) * Math.cos(angle) - (p.y - ORIGIN.y) * Math.sin(angle));

describe("trajectories", () => {
  it("a plain hook flies straight", () => {
    const { tips } = throwAt(makeHook(), 0.3, []);
    expect(Math.max(...tips.map((p) => offLine(p, 0.3)))).toBeLessThan(1);
  });

  it("a photo finish turns the hook around with what it holds, and it catches nothing more", () => {
    const hook = makeHook({ capacity: 2 });
    hook.angle = 0;
    hook.fire();
    const [first, second] = [item("first", ORIGIN.x, 200), item("second", ORIGIN.x, 400)];
    while (hook.carried.length === 0) hook.update(1 / 60, [first, second]);
    expect(hook.state).toBe("shooting"); // there's room for one more
    hook.comeHome();
    expect(hook.state).toBe("reeling");
    const home: string[] = [];
    for (let t = 0; t < 10 && home.length === 0; t += 1 / 60) home.push(...hook.update(1 / 60, []).delivered.map((i) => i.name));
    expect(home).toEqual(["first"]);
    hook.comeHome(); // nothing to turn around any more
    expect(hook.state).toBe("swinging");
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

  it("Serpentine Line flies almost straight at a boss, so it can thread the hole in a golem's armour", () => {
    const mods = { reel_speed_mult: 1, shoot_speed_mult: 1.25, grab_radius: 0, capacity: 1, max_lift_weight: 10, strength: 0, homing: 0, wave: 1 } as HookModifiers;
    /** Throws straight at a golem's heart, through a hole one plate wide, from different distances: what each one hits. */
    const throws = (boss: boolean) =>
      Array.from({ length: 20 }, (_, k) => {
        const golem = { x: 900, y: 500 + k * 14 };
        const ring = Array.from({ length: 11 }, (_, i) => {
          const a = -Math.PI / 2 + ((i + 1) / 12) * Math.PI * 2;
          return item("plate", golem.x + Math.cos(a) * 123, golem.y + Math.sin(a) * 123, { radius: 26, weight: 5, small: false, drillable: true, solid: true });
        });
        const hook = new Hook<Item>(golem.x, 0, levelHook(mods, boss), { width: 1800, height: 1053 });
        return throwAt(hook, 0, [...ring, item("heart", golem.x, golem.y, { radius: 30, weight: 6, small: false })]).delivered[0];
      });
    expect(levelHook(mods, false).wave).toBe(1);
    expect(throws(true).every((hit) => hit === "heart")).toBe(true);
    expect(throws(false).some((hit) => hit === "plate")).toBe(true);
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

  it("Wanderer's bounce takes no aim and flies on dead straight; Ricochet's turns toward treasure", () => {
    const path = throwAt(makeHook({ plainBounces: 1 }), 1.0, []).outbound;
    const wall = path.reduce((best, p, i) => (p.x > path[best].x ? i : best), 0);
    const off = path.slice(wall + 1);
    const heading = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.atan2(b.x - a.x, b.y - a.y);
    // A treasure well off the mirrored course, but within the angle in which Ricochet Hook would snap at it
    const from = off[0];
    const course = heading(from, off[3]);
    const beside = () => item("beside", from.x + Math.sin(course - 0.5) * 200, from.y + Math.cos(course - 0.5) * 200, { small: false });
    expect(throwAt(makeHook({ plainBounces: 1 }), 1.0, [beside()]).delivered).toEqual([]);
    expect(throwAt(makeHook({ wallBounces: 1 }), 1.0, [beside()]).delivered).toEqual(["beside"]);
    // Nothing steers it after the bounce, whatever else the hook can do
    const steered = throwAt(makeHook({ plainBounces: 1, wave: 0.6, gravity: 1 }), 1.0, [beside()]);
    expect(steered.bounced).toBe(1);
    const out = steered.outbound;
    const edge = out.reduce((best, p, i) => (p.x > out[best].x ? i : best), 0);
    const after = out.slice(edge + 1);
    expect(after.length).toBeGreaterThan(6);
    expect(heading(after[0], after[2])).toBeCloseTo(heading(after[2], after[after.length - 1]), 2);
  });

  it("with both, Ricochet's aimed bounce comes first and Wanderer's plain one second", () => {
    expect(throwAt(makeHook({ wallBounces: 1, plainBounces: 1 }), 1.0, []).bounced).toBe(2);
  });

  it("Pinball Claw bounces off barrels and snakes, and grabs rocks as usual", () => {
    const barrel = () => item("tnt", 480, 250, { radius: 16, small: false, homingTarget: false, solid: true });
    const result = throwAt(makeHook({ obstacleBounces: 3 }), 0, [barrel()]);
    expect(result.bounced).toBe(1);
    expect(result.bumped).toEqual(["tnt"]); // reported, so the scene can set it off
    expect(result.delivered).toEqual([]);
    expect(throwAt(makeHook(), 0, [barrel()]).delivered).toEqual(["tnt"]);
    const onRock = throwAt(makeHook({ obstacleBounces: 3 }), 0, [rock("r", 480, 250)]);
    expect(onRock.bounced).toBe(0);
    expect(onRock.delivered).toEqual(["r"]);
  });

  it("Pinball Claw bumps each barrel only once, even in a tight cluster", () => {
    const barrel = (name: string, x: number, y: number) => item(name, x, y, { radius: 16, small: false, homingTarget: false, solid: true });
    const { bumped, back } = throwAt(makeHook({ obstacleBounces: 3 }), 0, [barrel("a", 480, 250), barrel("b", 470, 205), barrel("c", 492, 205)]);
    expect(new Set(bumped).size).toBe(bumped.length);
    expect(back).toBe(true);
  });

  it("Phase Hook passes through rocks to the gold behind", () => {
    const items = () => [rock("r", 480, 220), item("gold", 480, 380)];
    expect(throwAt(makeHook({ phase: true }), 0, items()).delivered).toEqual(["gold"]);
    expect(throwAt(makeHook(), 0, items()).delivered).toEqual(["r"]);
  });

  it("Chain Hook leaps to a nearby item after a grab", () => {
    const items = () => [item("first", 480, 300, { small: false }), item("next", 545, 330, { small: false })];
    expect(throwAt(makeHook({ chainRadius: 90, chainChance: 1 }), 0, items()).delivered.sort()).toEqual(["first", "next"]);
    expect(throwAt(makeHook(), 0, items()).delivered).toEqual(["first"]);
  });

  it("Chain Hook only leaps when it's lucky", () => {
    const items = () => [item("first", 480, 300, { small: false }), item("next", 545, 330, { small: false })];
    const params = { ...DEFAULT_HOOK_PARAMS, chainRadius: 90, chainChance: 0.5 };
    const delivered = (roll: number) => throwAt(new Hook<Item>(ORIGIN.x, ORIGIN.y, params, bounds, () => roll), 0, items()).delivered.length;
    expect(delivered(0.49)).toBe(2);
    expect(delivered(0.5)).toBe(1);
  });

  describe("Chain Hook never hangs in the air when what it leaps to is gone", () => {
    const first = () => item("first", 480, 300, { small: false });
    /** Seconds from the first grab until the hook starts reeling in, and what it brings home. `lose` takes the next item away. */
    const leap = (params: Partial<HookParams>, next: Item, lose = false) => {
      const hook = makeHook({ chainRadius: 90, chainChance: 1, ...params });
      let field = [first(), next];
      hook.angle = 0;
      hook.fire();
      let out = 0;
      const home: string[] = [];
      for (let t = 0; t < 20 && (t === 0 || hook.state !== "swinging"); t += 1 / 60) {
        const ev = hook.update(1 / 60, field);
        field = field.filter((i) => !ev.grabbed.includes(i) && !ev.drilled.includes(i));
        if (lose && ev.grabbed.some((i) => i.name === "first")) field = field.filter((i) => i !== next);
        if (hook.state === "shooting" && hook.carried.length > 0) out += 1 / 60;
        home.push(...ev.delivered.map((i) => i.name));
      }
      return { out, home: home.sort() };
    };

    it("when it was blown up or fetched on the way", () => {
      const { out, home } = leap({}, item("next", 545, 330, { small: false }), true);
      expect(out).toBeLessThan(0.2);
      expect(home).toEqual(["first"]);
    });

    it("when a magnet got it first", () => {
      const { out, home } = leap({ magnetRadius: 45, stickCapacity: 1 }, item("next", 540, 330, { magnetic: true }));
      expect(out).toBeLessThan(0.2);
      expect(home).toEqual(["first", "next"]);
    });

    it("when a pebble got it first", () => {
      // From every side: where the pebbles are by then decides which of them get there before the hook
      for (let a = 0; a < Math.PI * 2; a += 0.1) {
        const { out, home } = leap({ orbiters: 2, stickCapacity: 1 }, item("next", 480 + Math.sin(a) * 75, 300 + Math.cos(a) * 75));
        expect(out).toBeLessThan(0.2);
        if (home.includes("first")) expect(home).toEqual(["first", "next"]);
      }
    });

    it("when the drill shredded it", () => {
      const { out, home } = leap({ drill: true }, rock("next", 545, 330));
      expect(out).toBeLessThan(0.2);
      expect(home).toEqual(["first"]);
    });
  });

  describe("Orbiting Pebbles", () => {
    const ring = (extra: Partial<HookParams> = {}) => makeHook({ orbiters: 3, stickCapacity: 1, ...extra });
    /** Items this far beside a throw straight down. */
    const beside = (name: string, aside: number, y: number, extra = {}) => item(name, 480 + aside, y, extra);

    it("bring back one small item from beside the path, on top of what the hook grabs", () => {
      const field = () => [beside("ruby", 30, 260), beside("nugget", -30, 330), item("target", 480, 400, { small: false })];
      expect(throwAt(ring(), 0, field()).delivered).toEqual(["ruby", "target"]);
      expect(throwAt(makeHook(), 0, field()).delivered).toEqual(["target"]);
    });

    it("leave what the hook is about to hit to the hook, and big things and rocks alone", () => {
      const hook = ring();
      hook.fire();
      const items = [item("aimed", 480, 330), beside("big", 32, 240, { small: false }), beside("rock", -32, 240, { solid: true })];
      const snagged: string[] = [];
      const home: string[] = [];
      for (let f = 0; f < 600 && hook.state !== "swinging"; f++) {
        const ev = hook.update(1 / 60, items);
        snagged.push(...ev.snagged.map((i) => i.name));
        home.push(...ev.delivered.map((i) => i.name));
      }
      expect(snagged).toEqual([]);
      expect(home).toEqual(["aimed"]);
    });

    it("have a slot of their own: a magnet can't use it, a Magnetron can", () => {
      // Both within the magnet's 65 px, but too far out for the pebbles
      const field = () => [beside("one", 66, 250, { magnetic: true }), beside("two", -66, 300, { magnetic: true })];
      const magnet = { magnetRadius: 65, stickCapacity: 2 };
      expect(throwAt(ring(magnet), 0, field()).delivered).toHaveLength(1);
      expect(throwAt(ring({ ...magnet, magnetAll: true }), 0, field()).delivered).toHaveLength(2);
    });

    it("circle just past a magnet's reach: it takes the gold inside, they get what's outside", () => {
      const magnet = { magnetRadius: 65, stickCapacity: 2 };
      const field = () => [beside("near", 40, 250, { magnetic: true }), ...Array.from({ length: 30 }, (_, k) => beside("far", -78, 220 + k * 9, { magnetic: true }))];
      expect(throwAt(ring(magnet), 0, field()).delivered.sort()).toEqual(["far", "near"]);
      expect(throwAt(makeHook(magnet), 0, field()).delivered).toEqual(["near"]);
      const hook = ring(magnet);
      hook.fire();
      for (let f = 0; f < 22; f++) hook.update(1 / 60, []);
      const [pebble] = hook.pebbles;
      expect(Math.hypot(pebble.x - hook.tipX, pebble.y - hook.tipY)).toBeCloseTo(65 + ORBIT_PAST_MAGNET, 0);
    });

    it("the find goes round in the place of the pebble that broke, until the hook is home", () => {
      const hook = ring();
      const ruby = beside("ruby", 30, 260);
      expect(hook.pebbles).toHaveLength(3);
      hook.fire();
      for (let f = 0; f < 60 && !hook.carried.includes(ruby); f++) hook.update(1 / 60, [ruby]);
      for (let f = 0; f < 10; f++) hook.update(1 / 60, []);
      expect(hook.pebbles).toHaveLength(2);
      expect(Math.hypot(ruby.x - hook.tipX, ruby.y - hook.tipY)).toBeCloseTo(ORBIT_RADIUS, 0);
      for (const p of hook.pebbles) expect(Math.hypot(ruby.x - p.x, ruby.y - p.y)).toBeCloseTo(ORBIT_RADIUS * Math.sqrt(3), 0); // evenly spread
      while (hook.state !== "swinging") hook.update(1 / 60, []);
      expect(hook.pebbles).toHaveLength(3);
    });
  });

  it("Gravity Well bends gently toward heavy treasure nearby", () => {
    // A little off the aim line (24 px): the well finds it, a plain hook (reach 20 px) misses
    const slightly = () => [item("heavy", 480 + Math.tan(0.08) * 300, 380, { weight: 8, radius: 14, small: false })];
    expect(throwAt(makeHook({ gravity: 1.0 }), 0, slightly()).delivered).toEqual(["heavy"]);
    expect(throwAt(makeHook(), 0, slightly()).delivered).toEqual([]);
    // Far off the line (17 degrees): too far for the gentler well
    const far = () => [item("heavy", 480 + Math.tan(0.3) * 300, 380, { weight: 8, radius: 14, small: false })];
    expect(throwAt(makeHook({ gravity: 1.0 }), 0, far()).delivered).toEqual([]);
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

describe("aiming: you catch what you aim at", () => {
  const shoot = (m: number) => DEFAULT_HOOK_PARAMS.shootSpeed * m;
  const STRAIGHT_AIM: Record<string, Partial<HookParams>> = {
    plain: {},
    serpentine: { wave: 1.0, shootSpeed: shoot(1.25) },
    ricochet: { wallBounces: 1 },
    pinball: { obstacleBounces: 3 },
    gravity: { gravity: 2.0 },
    chain: { chainRadius: 90, chainChance: 1 },
    pebbles: { orbiters: 3, stickCapacity: 1 },
    phase: { phase: true },
  };
  const angles = [-64, -48, -32, -16, 0, 16, 32, 48, 64].map((d) => (d * Math.PI) / 180);

  it("a small nugget right on the aim line is caught, at every angle and depth", () => {
    for (const [name, params] of Object.entries(STRAIGHT_AIM)) {
      for (const a of angles) {
        for (const dist of [100, 170, 240, 310]) {
          const tip = { x: ORIGIN.x + Math.sin(a) * DEFAULT_HOOK_PARAMS.restLength, y: ORIGIN.y + Math.cos(a) * DEFAULT_HOOK_PARAMS.restLength };
          const x = tip.x + Math.sin(a) * dist;
          const y = tip.y + Math.cos(a) * dist;
          if (x < 20 || x > bounds.width - 20 || y > bounds.height - 20) continue;
          const { delivered } = throwAt(makeHook(params), a, [item("aimed", x, y)]);
          expect(delivered, `${name} at ${Math.round((a * 180) / Math.PI)} deg, ${dist} px`).toContain("aimed");
        }
      }
    }
  });

  it("Serpentine's first weave turns toward the middle, so wide throws never pop back up", () => {
    for (const deg of [-68, -62, 62, 68]) {
      const { outbound } = throwAt(makeHook({ wave: 1.0 }), (deg * Math.PI) / 180, []);
      expect(Math.min(...outbound.map((p) => p.y)), `${deg} deg`).toBeGreaterThan(ORIGIN.y);
      expect(outbound.length, `${deg} deg`).toBeGreaterThan(10);
    }
  });

  it("Lead Line: a straight aim runs to the wall, a Ricochet aim shows what comes after the bounce", () => {
    for (const a of [-1.1, 0, 0.5]) {
      const straight = Object.assign(makeHook(), { angle: a }).previewPath();
      const bank = Object.assign(makeHook({ wallBounces: 1 }), { angle: a }).previewPath();
      const end = straight[straight.length - 1];
      expect(Math.min(end.x, bounds.width - end.x, bounds.height - end.y), `aim ${a}`).toBeLessThan(20);
      expect(bank.length, `aim ${a}`).toBeGreaterThan(straight.length + 10); // at least 160 px past the wall
    }
  });

  it("the preview traces the real flight on an empty field", () => {
    for (const params of [{}, { wave: 1 }, { curveRadius: 340 }, { wallBounces: 1 }]) {
      for (const a of [-0.9, 0.4, 1.1]) {
        const preview = Object.assign(makeHook(params), { angle: a }).previewPath();
        // Fly the same throw for real, recording every sub-step
        const real = Object.assign(makeHook(params), { angle: a });
        real.fire();
        const flight: Point[] = [];
        for (let i = 0; i < 4000 && real.state === "shooting"; i++) {
          flight.push({ x: real.tipX, y: real.tipY });
          real.update(1 / 480, []);
        }
        expect(preview.length).toBeGreaterThan(5);
        for (const p of preview) expect(Math.min(...flight.map((f) => Math.hypot(f.x - p.x, f.y - p.y)))).toBeLessThan(4); // within one preview step (3 px)
      }
    }
  });

  it("the preview steers like the throw: bank shots, gravity and homing", () => {
    const cases: [Partial<HookParams>, number, Item][] = [
      [{ wallBounces: 1 }, 0.5, item("bank", 880, 420)],
      [{ gravity: 1 }, 0.3, item("heavy", 619, 440, { weight: 8 })],
      [{ homing: 0.5 }, -0.4, item("prey", 302, 420)],
    ];
    for (const [params, angle, target] of cases) {
      const hook = Object.assign(makeHook(params), { angle });
      const nearest = (path: Point[]) => Math.min(...path.map((p) => Math.hypot(p.x - target.x, p.y - target.y)));
      const before = structuredClone(target);
      expect(nearest(hook.previewPath()), target.name).toBeGreaterThan(target.radius + 6); // out of grab range without steering
      expect(nearest(hook.previewPath([target])), target.name).toBeLessThan(target.radius + 6);
      expect(target).toEqual(before); // looking changes nothing
      expect(hook.state).toBe("swinging");
      expect(throwAt(makeHook(params), angle, [target]).delivered).toEqual([target.name]);
    }
  });

  it("Boomerang: aim so the preview crosses a nugget, and the throw catches it", () => {
    for (const a of [-1.0, -0.5, 0.3, 0.9]) {
      const hook = makeHook({ curveRadius: 340, grabAnySize: true, capacity: 2 });
      hook.angle = a;
      const spot = hook.previewPath([], 600)[15];
      const { delivered } = throwAt(makeHook({ curveRadius: 340, grabAnySize: true, capacity: 2 }), a, [item("seen", spot.x, spot.y)]);
      expect(delivered, `aim ${a}`).toContain("seen");
    }
  });
});
