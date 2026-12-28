import { describe, expect, it } from "vitest";
import enhancements from "../../backend/app/data/enhancements.json";
import trinkets from "../../backend/app/data/trinkets.json";
import { comboNote, combosOf, nameInRun } from "../src/game/combos";
import type { Upgrade } from "../src/game/types";

const UPGRADES = (enhancements as unknown as Upgrade[]).filter((u) => u.status === "live").map((u) => ({ ...u, synergies: u.synergies ?? [] }));
const NAMES = new Map([...UPGRADES, ...trinkets].map(({ id, name }) => [id, name]));
const note = (id: string, has: string[], yours = true) => comboNote(id, new Set(has), UPGRADES, (other) => NAMES.get(other) ?? other, yours);

describe("items that work together", () => {
  it("know each other, whichever of the two it's written down on", () => {
    expect(combosOf("bounty_board", UPGRADES).map((c) => [c.name, c.partner])).toEqual([["Most Wanted", "treasure_map"]]);
    expect(combosOf("treasure_map", UPGRADES).map((c) => [c.name, c.partner])).toEqual([["Most Wanted", "bounty_board"]]);
    expect(combosOf("skeleton_key", UPGRADES).map((c) => c.partner)).toEqual(["mimic_pup"]);
  });

  it("don't promise what's only an idea", () => {
    expect(UPGRADES.some((u) => u.synergies.some((s) => !s.live))).toBe(true);
    expect(combosOf("mole_sapper", UPGRADES).map((c) => c.name)).toEqual(["Mine Elevator"]); // (Idol Hunter isn't built)
  });

  it("are mentioned once you have the other one", () => {
    expect(note("snake_charmer", [])).toBe("");
    expect(note("snake_charmer", ["snake_boots", "quick_reel"])).toBe("Combo with your Snake Boots: snakes sell for twice as much.");
    expect(note("snake_boots", ["snake_charmer"], false)).toBe("Combo with Snake Charmer: snakes sell for twice as much.");
  });

  it("say so when the other one is a trinket in the bag, where it does nothing", () => {
    const withKey = (equipped: string[]) => comboNote("mimic_pup", new Set(["skeleton_key"]), UPGRADES, nameInRun({ trinkets: ["skeleton_key"], equipped }, (id) => NAMES.get(id) ?? id));
    expect(withKey([])).toMatch(/^Combo with your Skeleton Key \(in your bag\): /);
    expect(withKey(["skeleton_key"])).toMatch(/^Combo with your Skeleton Key: /);
  });

  it("share a line when they do the same", () => {
    expect(note("deep_diver", ["seismograph", "mole_sapper"])).toBe("Combo with your Mole Sapper + Seismograph: treasure lifted out of the deep keeps its 30% bonus.");
  });
});
