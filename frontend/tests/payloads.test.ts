import { describe, expect, it } from "vitest";
import { Hook, type Grabbable } from "../src/entities/Hook";
import { DEFAULT_HOOK_PARAMS, type HookParams } from "../src/game/hookParams";
import { familyProgress } from "../src/game/transformations";
import type { Transformation, Upgrade } from "../src/game/types";

type Item = Grabbable & { name: string };
const bounds = { width: 960, height: 540 };
const makeHook = (params: Partial<HookParams> = {}) => new Hook<Item>(480, 80, { ...DEFAULT_HOOK_PARAMS, ...params }, bounds);
const item = (name: string, x: number, y: number, extra: Partial<Item> = {}): Item => ({
  name,
  x,
  y,
  radius: 12,
  weight: 1,
  small: false,
  magnetic: false,
  homingTarget: true,
  vacuumable: true,
  drillable: false,
  solid: false,
  ...extra,
});
const nugget = (name: string, x: number, y: number) => item(name, x, y, { small: true, magnetic: true });

/** Fires straight down and runs until the hook is back. Returns the names delivered. */
function throwDown(hook: Hook<Item>, items: Item[], onFrame?: (frame: number) => void): string[] {
  hook.fire();
  const delivered: Item[] = [];
  for (let frame = 0; frame < 1800; frame++) {
    onFrame?.(frame);
    delivered.push(...hook.update(1 / 60, items).delivered);
    if (hook.state === "swinging") break;
  }
  return delivered.map((i) => i.name).sort();
}

describe("Lodestone Core", () => {
  // A nugget 40 px beside the path: too far to grab on the way down.
  const field = () => [item("target", 480, 320), nugget("side", 520, 250)];

  it("is off by default", () => {
    expect(throwDown(makeHook(), field())).toEqual(["target"]);
  });

  it("the carried item pulls nearby nuggets on the way back", () => {
    expect(throwDown(makeHook({ lodestoneRadius: 50, stickCapacity: 1 }), field())).toEqual(["side", "target"]);
  });

  it("does nothing on an empty throw", () => {
    const items = [nugget("side", 520, 250)];
    expect(throwDown(makeHook({ lodestoneRadius: 50, stickCapacity: 1 }), items)).toEqual([]);
  });
});

describe("Magnetron (magnet on small and medium gold)", () => {
  const field = () => [
    item("target", 480, 420),
    item("gem", 520, 250), // treasure beside the path, but not gold
    item("gold", 520, 340, { metal: true, weight: 3 }), // medium gold beside the path
    item("rock", 440, 300, { homingTarget: false, solid: true }),
    item("anvil", 440, 200, { weight: 99, metal: true }), // gold, but too heavy
  ];

  it("a normal magnet only takes small gold", () => {
    expect(throwDown(makeHook({ magnetRadius: 50, stickCapacity: 2 }), field())).toEqual(["target"]);
  });

  it("pulls gold up to weight 3, never gems, rocks or things too heavy", () => {
    expect(throwDown(makeHook({ magnetRadius: 50, magnetAll: true, stickCapacity: 2 }), field())).toEqual(["gold", "target"]);
  });
});

describe("Hook.attach (Static Charge lightning)", () => {
  it("attaches items while the hook is out, and they are delivered", () => {
    const hook = makeHook();
    const bolt = [item("far1", 100, 400), item("far2", 800, 400)];
    let attached = false;
    const names = throwDown(hook, [item("target", 480, 300)], (frame) => {
      if (frame === 5) attached = hook.attach(bolt);
    });
    expect(attached).toBe(true);
    expect(names).toEqual(["far1", "far2", "target"]);
  });

  it("does nothing while swinging", () => {
    expect(makeHook().attach([item("x", 100, 100)])).toBe(false);
  });

  it("attached items don't use up capacity", () => {
    const hook = makeHook({ capacity: 1 });
    const names = throwDown(hook, [nugget("a", 480, 200)], (frame) => {
      if (frame === 2) hook.attach([item("bolt", 100, 400)]);
    });
    expect(names).toEqual(["a", "bolt"]);
  });
});

describe("familyProgress", () => {
  const magnetron = {
    id: "magnetron",
    name: "Magnetron",
    family: "magnet",
    members: ["magnetic_hook", "lodestone_core", "orbiting_pebbles", "magnet_ring"],
    needs: 3,
    description: "",
    status: "live",
  } as Transformation;
  const planned = { ...magnetron, id: "beast", name: "Beastmaster", status: "planned" } as Transformation;
  const card = (id: string) => ({ id }) as Upgrade;

  it("counts upgrades owned and trinkets in use", () => {
    expect(familyProgress(card("lodestone_core"), { upgrades: {}, equipped: [] }, [magnetron])).toEqual([{ text: "Magnetron 0 → 1/3", ready: false }]);
    const run = { upgrades: { magnetic_hook: 1 }, equipped: ["magnet_ring"] };
    expect(familyProgress(card("lodestone_core"), run, [magnetron])).toEqual([{ text: "Magnetron 2 → 3/3  TRANSFORM!", ready: true }]);
  });

  it("ignores owned cards, other families, planned and finished transformations", () => {
    const run = { upgrades: { magnetic_hook: 1 }, equipped: [] };
    expect(familyProgress(card("magnetic_hook"), run, [magnetron])).toEqual([]);
    expect(familyProgress(card("quick_reel"), run, [magnetron])).toEqual([]);
    expect(familyProgress(card("lodestone_core"), run, [planned])).toEqual([]);
    const done = { upgrades: { magnetic_hook: 1, lodestone_core: 1, orbiting_pebbles: 1 }, equipped: [] };
    expect(familyProgress(card("magnet_ring"), done, [magnetron])).toEqual([]);
  });
});

describe("Kraken reach (tentacle lash)", () => {
  const kraken = (extra: Partial<HookParams> = {}) => makeHook({ grabAnySize: true, capacity: 3, strength: 3, reach: 28, ...extra });
  // Target straight down. "near" and "big" are 20 px (edge to path) away: inside reach, but only small
  // loot is lashed. "far" is 48 px away, and rocks are never lashed.
  const field = () => [
    item("target", 480, 400),
    nugget("near", 512, 250),
    item("big", 448, 300, { radius: 12 }),
    item("rock", 512, 330, { small: true, solid: true, homingTarget: false }),
    nugget("far", 540, 200),
  ];

  it("lashes small loot close to the path that the hook would otherwise miss", () => {
    expect(throwDown(kraken({ reach: 0 }), field())).toEqual(["target"]);
    expect(throwDown(kraken(), field())).toEqual(["near", "target"]);
  });

  it("reports lashed items so the scene can animate them", () => {
    const hook = kraken();
    const items = field();
    hook.fire();
    const reached: string[] = [];
    for (let f = 0; f < 600 && hook.state !== "swinging"; f++) reached.push(...hook.update(1 / 60, items).reached.map((i) => i.name));
    expect(reached).toEqual(["near"]);
  });

  it("lashes once per throw, and the lash counts toward capacity", () => {
    const items = () => [nugget("a", 505, 150), nugget("b", 455, 200), item("target", 480, 400)];
    expect(throwDown(kraken(), items())).toEqual(["a", "target"]);
    expect(throwDown(kraken({ capacity: 1 }), items())).toEqual(["a"]);
  });
});

describe("magnet limits", () => {
  // Five small nuggets in a row just beside a straight-down throw
  const row = () => [0, 1, 2, 3, 4].map((k) => nugget(`n${k}`, 515, 140 + k * 40));

  it("magnets stick at most stickCapacity items per throw", () => {
    const got = (cap: number) => throwDown(makeHook({ magnetRadius: 50, stickCapacity: cap }), row()).length;
    expect(got(2)).toBe(2);
    expect(got(4)).toBe(4);
    expect(got(0)).toBe(0);
  });

  it("the lodestone pulls one item per throw, and only if the limit has room", () => {
    const field = () => [item("target", 480, 320), nugget("a", 515, 260), nugget("b", 445, 230)];
    expect(throwDown(makeHook({ lodestoneRadius: 30, stickCapacity: 3 }), field())).toHaveLength(2);
    expect(throwDown(makeHook({ lodestoneRadius: 30, stickCapacity: 0 }), field())).toEqual(["target"]);
  });

  it("Magnetron never pulls big gold", () => {
    const field = () => [
      item("target", 480, 420),
      item("big", 520, 250, { weight: 8, radius: 20, metal: true }),
      item("medium", 440, 300, { weight: 3, metal: true }),
    ];
    const names = throwDown(makeHook({ magnetRadius: 50, magnetAll: true, stickCapacity: 4, maxLiftWeight: 30 }), field());
    expect(names).toContain("medium");
    expect(names).not.toContain("big");
  });
});
