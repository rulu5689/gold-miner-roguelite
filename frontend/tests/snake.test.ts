import { describe, expect, it } from "vitest";
import { Hook, type Grabbable } from "../src/entities/Hook";
import { bossWords, guardsHeart, isFood, stripProgress } from "../src/game/boss";
import { DEFAULT_HOOK_PARAMS } from "../src/game/hookParams";
import { closeUp, Slither } from "../src/game/snake";
import type { BossState, SnakeState } from "../src/game/types";

/** A square loop, 400 px a side, with a point every 20 px. */
const side = (x: number, y: number, dx: number, dy: number) => Array.from({ length: 20 }, (_, i) => [x + dx * i * 20, y + dy * i * 20] as [number, number]);
const snake: SnakeState = {
  path: [...side(300, 400, 1, 0), ...side(700, 400, 0, 1), ...side(700, 800, -1, 0), ...side(300, 800, 0, -1)],
  path_step: 20,
  travelled: 0,
  speed: 100,
  head_gap: 60,
  dash_mult: 3,
  dash_seconds: 1,
  stagger_mult: 0.5,
  close_up: 2.5,
  eats: ["rock_large"],
};
const boss: BossState = {
  id: "rock_snake",
  name: "Rock Snake",
  x: 300,
  y: 400,
  heart: "snake_head",
  layers: [
    { plate: "neck", plates: 8, ring_radius: 0, spacing: 56 },
    { plate: "tail", plates: 6, ring_radius: 0, spacing: 42 },
  ],
  expose_at: 4,
  snake,
  burglar: null,
  fossil: null,
  belt: null,
  action_every: 6,
  actions_done: 0,
  arms_out: [0, 0],
  defeated: false,
};
const run = (s: Slither, seconds: number) => {
  for (let t = 0; t < seconds - 1e-9; t += 1 / 60) s.update(1 / 60);
};

describe("Slither", () => {
  it("interpolates along the loop and wraps around both ways", () => {
    const s = new Slither({ ...snake, travelled: 50 });
    expect(s.at(0)).toMatchObject({ x: 350, y: 400 });
    expect(s.at(0).heading).toBeCloseTo(0);
    expect(s.at(150)).toMatchObject({ x: 300, y: 500 }); // behind the start: up the left side
    expect(s.at(150).heading).toBeCloseTo(-Math.PI / 2);
    s.travelled = 1600 * 3 + 450; // three laps later
    expect(s.at(0).x).toBeCloseTo(700);
    expect(s.at(0).y).toBeCloseTo(450);
  });

  it("slides at its speed, faster in a dash and slower when stunned", () => {
    const s = new Slither(snake);
    run(s, 1);
    expect(s.travelled).toBeCloseTo(100, 0);
    s.dash();
    run(s, 2); // one second of dash, one of normal speed
    expect(s.travelled).toBeGreaterThan(490);
    expect(s.travelled).toBeLessThan(510);
    s.staggered = true;
    s.dash(); // too stunned to dash
    expect(s.speed).toBe(50);
  });

  it("recoils for a moment when it loses a stone", () => {
    const s = new Slither(snake);
    s.flinch();
    expect(s.speed).toBeLessThan(50);
    run(s, 0.6);
    expect(s.speed).toBe(100);
  });
});

describe("closing up", () => {
  const row = () => [
    { id: 1, mineral_id: "neck", behind: 60 },
    { id: 2, mineral_id: "neck", behind: 116 },
    { id: 5, mineral_id: "tail", behind: 340 }, // three stones are gone in front of this one
    { id: 6, mineral_id: "tail", behind: 382 },
  ];

  it("slides the stones behind a gap forward until they are back in line", () => {
    const stones = row();
    closeUp(boss, stones, 20); // 50 px
    expect(stones.map((s) => s.behind)).toEqual([60, 116, 290, 332]);
    closeUp(boss, stones, 1000);
    expect(stones.map((s) => s.behind)).toEqual([60, 116, 172, 214]);
  });

  it("comes out the same frame by frame as in one go (the backend does it in one go)", () => {
    const [a, b] = [row(), row()];
    for (let i = 0; i < 50; i++) closeUp(boss, a, 0.7);
    closeUp(boss, b, 35);
    a.forEach((s, i) => expect(s.behind).toBeCloseTo(b[i].behind, 6));
  });
});

describe("snake armour", () => {
  it("knows its food", () => {
    expect(isFood(boss, { mineral_id: "rock_large" })).toBe(true);
    expect(isFood(boss, { mineral_id: "rock_small" })).toBe(false);
    expect(isFood(null, { mineral_id: "rock_large" })).toBe(false);
  });

  it("counts every stone still riding on it, but not the one on the hook", () => {
    expect(guardsHeart(boss, { mineral_id: "neck", behind: 60 })).toBe(true);
    expect(guardsHeart(boss, { mineral_id: "tail", behind: 500 })).toBe(true);
    expect(guardsHeart(boss, { mineral_id: "neck", behind: null })).toBe(false);
    expect(guardsHeart(boss, { mineral_id: "snake_head", behind: 0 })).toBe(false);
    expect(stripProgress(boss, 14)).toEqual({ stripped: 0, toStrip: 10 });
    expect(stripProgress(boss, 4)).toEqual({ stripped: 10, toStrip: 10 });
  });

  it("has its own words", () => {
    expect(bossWords(boss).take).toContain("head");
    expect(bossWords({ ...boss, snake: null }).take).toContain("Heart");
  });
});

describe("throwing at a moving snake", () => {
  it("hits a stone when aimed where it will be, and misses when aimed where it is", () => {
    const shoot = (lead: boolean) => {
      const s = new Slither({ ...snake, travelled: 200 });
      const stone: Grabbable = { ...s.at(0), radius: 27, weight: 6, small: false, magnetic: false, homingTarget: false, vacuumable: true, drillable: true, solid: true };
      const hook = new Hook<Grabbable>(500, 100, DEFAULT_HOOK_PARAMS, { width: 1000, height: 1000 });
      const flight = 300 / DEFAULT_HOOK_PARAMS.shootSpeed;
      const aim = s.at(lead ? -flight * s.speed : 0);
      hook.angle = Math.atan2(aim.x - 500, aim.y - 100);
      hook.fire();
      for (let i = 0; i < 40; i++) {
        s.update(1 / 60);
        Object.assign(stone, { x: s.at(0).x, y: s.at(0).y });
        if (hook.update(1 / 60, [stone]).grabbed.length) return true;
      }
      return false;
    };
    expect(shoot(true)).toBe(true);
    expect(shoot(false)).toBe(false);
  });
});
