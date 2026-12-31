import { describe, expect, it } from "vitest";
import { boneGoal, formWords } from "../src/game/boss";
import { along, clearing, fallingApart, groupsLeft, mayBreak, Roam } from "../src/game/fossilForms";
import type { BoneSlot, FormState, FossilForm, FossilState } from "../src/game/types";

const form = (over: Partial<FormState> = {}): FormState => ({
  kind: "frog", parts: ["leg"], seats: { leg1: [0, 0] }, speed: 100, slowest: 0.5, rest_seconds: 1, height: 800, leap: 0, treasure_ahead: 0, lost_seconds: 0, stride: 0, pinch_reach: 0,
  path: [[400, 800], [800, 800], [600, 800]], since: 0, facing: -1, ...over,
});
const slot = (id: string, part: BoneSlot["part"]): BoneSlot => ({ id, part, bone: part, x: 0, y: 0, turn: 0, scale: 1 });
const FORMS: FossilForm[] = [form(), form({ kind: "dragon", parts: ["tail"] }), form({ kind: "crab", parts: ["rib", "arm"] })];
const ALL = ["tail1", "tail2", "tail3", "tail4", "rib1", "rib2", "rib3", "rib4", "arm", "leg1", "leg2", "jaw"];
const rex = { forms: FORMS, form: null, bones: ALL.map((id) => slot(id, id.replace(/\d/, "") as BoneSlot["part"])) } as unknown as FossilState;
const on = (...bones: string[]) => bones.map((bone) => ({ bone }));
const without = (...gone: string[]) => on(...ALL.filter((id) => !gone.some((g) => id.startsWith(g))));

function go(roam: Roam, seconds: number): string[] {
  const steps: string[] = [];
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    const step = roam.update(1 / 60);
    if (step) steps.push(step);
  }
  return steps;
}

describe("what King Rex turns into", () => {
  it("is what he has left once two groups of bones are gone", () => {
    expect(groupsLeft(rex, without()).map((f) => f.kind)).toEqual(["frog", "dragon", "crab"]);
    expect(fallingApart(rex, without("leg"))).toBe(false);
    expect(fallingApart(rex, without("leg", "tail1", "tail2", "tail3"))).toBe(false);
    expect(fallingApart(rex, without("leg", "tail"))).toBe(true);
    expect(groupsLeft(rex, without("leg", "tail")).map((f) => f.kind)).toEqual(["crab"]);
    expect(groupsLeft(rex, without("rib", "tail", "arm", "jaw")).map((f) => f.kind)).toEqual(["frog"]);
    expect(fallingApart(rex, on("jaw"))).toBe(true); // a blast took the rest
    expect(fallingApart({ ...rex, form: form() }, without("leg", "tail"))).toBe(false); // he has changed already
  });

  it("shows how many bones each group has left, and how close he is", () => {
    expect(clearing(rex, without()).share).toBe(0);
    expect(clearing(rex, without("jaw")).share).toBe(0); // it counts for nothing
    expect(clearing(rex, without("leg")).share).toBeCloseTo(2 / 6);
    expect(clearing(rex, without("leg", "tail")).share).toBe(1);
    expect(clearing(rex, without("rib", "arm", "tail1", "tail2", "tail3")).share).toBeCloseTo(5 / 6);
    expect(boneGoal(rex, without("leg", "tail1")).text).toBe("Clear two:  legs ✓ · tail 3 · ribs 5");
    expect(formWords("frog").exposed).toContain("frog");
  });
});

describe("what Pebble the Golem breaks on King Rex", () => {
  it("only helps with bones the player has started on, nearly gone ones first", () => {
    const wants = (...gone: string[]) => ALL.filter((id) => !gone.some((g) => id.startsWith(g)) && mayBreak(rex, without(...gone), { bone: id }));
    expect(wants()).toEqual([]);
    expect(wants("jaw")).toEqual([]);
    expect(wants("leg1")).toEqual(["leg2"]);
    expect(wants("leg")).toEqual([]); // that one is done
    expect(wants("tail1", "rib1", "rib2", "rib3")).toEqual(["rib4", "arm"]);
    expect(mayBreak(rex, without(), { bone: null })).toBe(true); // a loose one, or any rock
    expect(mayBreak({ ...rex, form: form() }, on("leg1"), { bone: "leg1" })).toBe(true);
  });
});

describe("where a changed King Rex is", () => {
  it("is where the backend expects him", () => {
    // The same table is in backend/tests/test_fossil.py
    const frog = form({ leap: 0.5 });
    const crab = form({ kind: "crab" });
    const dragon = form({ kind: "dragon", path: [[0, 0], [30, 40], [30, 100]] });
    const table: [FormState, number, [number, number, number]][] = [
      [frog, 0, [400, 800, 1]], [frog, 100, [500, 650, 1]], [frog, 200, [600, 600, 1]], [frog, 400, [800, 800, -1]],
      [frog, 700, [500, 700, -1]], [frog, 900, [500, 650, 1]], [crab, 100, [500, 800, -1]], [crab, 500, [700, 800, -1]],
      [dragon, 25, [15, 20, 1]], [dragon, 80, [30, 70, 1]], [dragon, -Math.hypot(30, 100) / 2, [15, 50, -1]],
    ];
    for (const [f, distance, [x, y, facing]] of table) {
      const spot = along(f, distance);
      expect(spot.x).toBeCloseTo(x, 5);
      expect(spot.y).toBeCloseTo(y, 5);
      expect(spot.facing).toBe(facing);
    }
  });
});

describe("how a changed King Rex moves", () => {
  it("leaps, sits still, and leaps again", () => {
    const roam = new Roam(form({ leap: 0.5, speed: 400, since: 50 }), 50);
    expect(go(roam, 0.4)).toEqual([]); // he sets off soon after he has changed
    expect(roam.at().x).toBe(400);
    expect(roam.gathering).toBeGreaterThan(0.5);
    expect(go(roam, 0.4)).toEqual(["off"]);
    expect(roam.airborne).toBe(true);
    expect(roam.nextStop.x).toBe(800);
    expect(roam.at().y).toBeLessThan(750);
    expect(go(roam, 0.9)).toEqual(["there"]);
    expect(roam.airborne).toBe(false);
    expect(roam.at().x).toBeCloseTo(800, 1);
    expect(roam.nextStop.x).toBe(600);
    expect(roam.at().facing).toBe(-1); // he already looks to where he goes next
    expect(go(roam, 0.6)).toEqual([]); // and now he rests for as long as he should
    expect(go(roam, 0.5)).toEqual(["off"]);
  });

  it("finishes a leap before it stops for anything but the hook", () => {
    const roam = new Roam(form({ leap: 0.5, speed: 400 }), 0);
    go(roam, 0.8);
    roam.pause(2);
    expect(go(roam, 1)).toEqual(["there"]);
    go(roam, 1.5);
    expect(roam.stretch).toBe(0); // busy for 2 s from the moment he's down
    go(roam, 1.4);
    expect(roam.airborne).toBe(true);
    const { x } = roam.at();
    roam.hold(0.5);
    go(roam, 0.4);
    expect(roam.at().x).toBe(x);
    roam.letGo();
    go(roam, 0.1);
    expect(roam.at().x).not.toBe(x);
  });

  it("gets slower with every bone it loses, and stays put without any", () => {
    const roam = new Roam(form({ kind: "crab" }), 0);
    go(roam, 0.7);
    expect(roam.speed).toBe(100);
    roam.bones = 0.5;
    expect(roam.speed).toBe(75);
    roam.bones = 0;
    expect(go(roam, 9)).toEqual(["there"]); // to the end of this dash, and no further
    expect(roam.speed).toBe(0);
  });

  it("never stops as long as it chases its amber, and looks around for it once that's gone", () => {
    const ring: [number, number][] = Array.from({ length: 60 }, (_, i) => [500 + 200 * Math.cos(i / 9.549), 600 + 200 * Math.sin(i / 9.549)]);
    const roam = new Roam(form({ kind: "dragon", path: ring, stride: 150, speed: 100 }), 0);
    roam.chasing = true;
    expect(go(roam, 5.5)).toEqual(["off"]);
    expect(roam.travelled).toBeCloseTo(500, -1);
    roam.chasing = false;
    roam.pause(2);
    go(roam, 1.9);
    expect(roam.travelled).toBeCloseTo(500, -1);
    expect(go(roam, 6)).toEqual(["there", "off", "there", "off"]);
    roam.bones = 0;
    const { travelled } = roam;
    go(roam, 3);
    expect(roam.travelled).toBe(travelled);
  });
});
