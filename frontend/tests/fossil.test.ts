import { describe, expect, it } from "vitest";
import { bossWords, guardsHeart, isPlate, isSolid, stripProgress } from "../src/game/boss";
import { closeUpTail, countOn, hasRoomFor, isLooseBone, isOn, isTucked, Prowl } from "../src/game/fossil";
import { nearestOn, pulledAside } from "../src/game/rope";
import type { BoneSlot, BossState, FossilState } from "../src/game/types";

const slot = (id: string, part: BoneSlot["part"], bone: string): BoneSlot => ({ id, part, bone, x: 0, y: 0, turn: 0, scale: 1 });

/** Walks from x = 100 to x = 700 and back: 60 px/s, stopping for a second every 120 px. */
const state = (over: Partial<FossilState> = {}): FossilState => ({
  speed: 60,
  limp_mult: 0.5,
  stride: 120,
  rest_seconds: 1,
  left: 100,
  right: 700,
  hip_y: 700,
  sit_drop: 100,
  bones: [slot("tail1", "tail", "tail_bone"), slot("tail2", "tail", "tail_bone"), slot("tail3", "tail", "tail_bone"), slot("rib1", "rib", "rib"), slot("rib2", "rib", "rib"), slot("leg1", "leg", "leg"), slot("jaw", "jaw", "jaw")],
  skull: [0, 0],
  treasure: "amber",
  treasure_at: [0, 0],
  treasure_ribs: 1,
  rebuild_reach: 300,
  tear_seconds: 0.5,
  warning_seconds: 1,
  sweep_reach: 100,
  bite_reach: 100,
  bite_patience: 1,
  bite_seconds: 1,
  start: 0,
  travelled: 0,
  ...over,
});

const boss = (fossil = state()): BossState => ({ id: "rex", name: "Rex", x: 0, y: 0, heart: "skull", layers: [], expose_at: 2, snake: null, burglar: null, fossil, belt: null, action_every: 5, actions_done: 0, arms_out: [0, 0], defeated: false });

const on = (...places: string[]) => places.map((bone) => ({ mineral_id: state().bones.find((s) => s.id === bone)?.bone ?? bone, bone }));

/** Walk for this many seconds, counting how often it stopped. */
function walk(prowl: Prowl, seconds: number): number {
  let stops = 0;
  for (let i = 0; i < Math.round(seconds * 60); i++) if (prowl.update(1 / 60)) stops++;
  return stops;
}

describe("how King Rex walks", () => {
  it("takes a few steps, then stops to sniff around", () => {
    const prowl = new Prowl(state());
    expect(prowl.position).toEqual({ x: 100, facing: 1 });
    expect(walk(prowl, 2.1)).toBe(1);
    expect(prowl.travelled).toBeCloseTo(120, 0);
    expect(prowl.resting).toBe(true);
    walk(prowl, 0.8);
    expect(prowl.travelled).toBeCloseTo(120, 0); // still sniffing
    walk(prowl, 1.2);
    expect(prowl.travelled).toBeGreaterThan(160);
  });

  it("turns around at the ends, where the backend expects it", () => {
    const prowl = new Prowl(state({ stride: 10000 }));
    walk(prowl, 9);
    expect(prowl.position.facing).toBe(1);
    walk(prowl, 1.2); // 600 px is the end
    expect(prowl.position.facing).toBe(-1);
    expect(prowl.position.x).toBeCloseTo(700, 0);
    walk(prowl, 4);
    expect(prowl.position.x).toBeLessThan(600);
    // The same formula as backend engine/fossil.py hip()
    const back = new Prowl(state({ start: 500, travelled: 300 }));
    expect(back.position).toEqual({ x: 500, facing: -1 });
  });

  it("limps on one leg, sits without legs, and only wobbles once it falls apart", () => {
    const prowl = new Prowl(state({ stride: 10000 }));
    prowl.legs = 1;
    walk(prowl, 1);
    expect(prowl.travelled).toBeCloseTo(30, 0);
    prowl.legs = 0;
    expect(walk(prowl, 2.5)).toBeGreaterThanOrEqual(2); // it can still look for its bones
    expect(prowl.travelled).toBeCloseTo(30, 0);
    prowl.legs = 2;
    prowl.fallingApart = true;
    walk(prowl, 3);
    expect(prowl.travelled).toBeCloseTo(30, 0);
  });

  it("stands still while it roars", () => {
    const prowl = new Prowl(state());
    prowl.pause(1);
    walk(prowl, 0.9);
    expect(prowl.travelled).toBe(0);
    walk(prowl, 0.5);
    expect(prowl.travelled).toBeGreaterThan(0);
  });
});

describe("King Rex's bones", () => {
  it("guard his skull while they're on him, not on the ground", () => {
    const rib = { mineral_id: "rib", bone: "rib1" };
    const loose = { mineral_id: "rib", bone: null };
    expect(guardsHeart(boss(), rib)).toBe(true);
    expect(guardsHeart(boss(), loose)).toBe(false);
    expect(isOn({ bone: "skull" })).toBe(false);
    expect(isOn({ bone: "belly" })).toBe(false);
    expect(isPlate(boss(), loose)).toBe(true);
    expect(isLooseBone(state(), loose)).toBe(true);
    expect(isLooseBone(state(), rib)).toBe(false);
    expect(isSolid("rock", rib, boss(), true)).toBe(false); // Phase Hook can catch them
    expect(stripProgress(boss(), 7)).toEqual({ stripped: 0, toStrip: 5 });
    expect(stripProgress(boss(), 2)).toEqual({ stripped: 5, toStrip: 5 });
    expect(bossWords(boss()).strip).toContain("bones");
  });

  it("hide the amber until enough ribs are off", () => {
    const amber = { bone: "belly" };
    expect(isTucked(boss(), amber, on("rib1", "rib2"))).toBe(true);
    expect(isTucked(boss(), amber, on("rib1"))).toBe(false);
    expect(isTucked(boss(), { bone: "jaw" }, on("rib1", "rib2"))).toBe(false);
    expect(isTucked(null, amber, on("rib1", "rib2"))).toBe(false);
  });

  it("only go back where there's room", () => {
    expect(hasRoomFor(state(), "rib", on("rib1"))).toBe(true);
    expect(hasRoomFor(state(), "rib", on("rib1", "rib2"))).toBe(false);
    expect(countOn(state(), on("rib1", "rib2", "leg1"), "rib")).toBe(2);
  });

  it("close up the tail when one is pulled out of the middle", () => {
    const items = on("tail3", "rib1", "tail1");
    closeUpTail(state(), items);
    expect(items.map((i) => i.bone)).toEqual(["tail2", "rib1", "tail1"]);
  });
});

describe("the rope", () => {
  const rope = [{ x: 0, y: 0 }, { x: 0, y: 100 }];

  it("knows where it comes closest", () => {
    expect(nearestOn(rope, { x: 30, y: 40 })).toEqual({ x: 0, y: 40, far: 30, before: 1 });
    expect(nearestOn(rope, { x: 0, y: 130 }).far).toBe(30); // past the hook
  });

  it("is pulled over into his mouth, and still ends at the hook", () => {
    const mouth = { x: 30, y: 40 };
    expect(pulledAside(rope, mouth, 1)).toEqual([rope[0], mouth, rope[1]]);
    expect(pulledAside(rope, mouth, 0.5)[1]).toEqual({ x: 15, y: 40 });
    expect(pulledAside(rope, mouth, 0)).toEqual(rope);
  });
});
