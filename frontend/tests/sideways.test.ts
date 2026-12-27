import { describe, expect, it } from "vitest";
import type { KeyValueStore } from "../src/game/profile";
import { loadScreenChoice, needsTurn, saveScreenChoice, unturn } from "../src/ui/sideways";

function memory(start: Record<string, string> = {}): KeyValueStore {
  const data = new Map(Object.entries(start));
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

describe("playing sideways", () => {
  it("turns the game only while it's wanted and the phone is upright", () => {
    const sideways = { sideways: true, full: false };
    expect(needsTurn(sideways, 390, 664)).toBe(true);
    expect(needsTurn(sideways, 844, 390)).toBe(false); // the phone was turned for real
    expect(needsTurn({ sideways: false, full: false }, 390, 664)).toBe(false);
  });

  it("remembers the choice on this device", () => {
    const store = memory();
    expect(loadScreenChoice(store, false)).toEqual({ sideways: false, full: false });
    saveScreenChoice(store, { sideways: true, full: true });
    expect(loadScreenChoice(store, false)).toEqual({ sideways: true, full: true });
  });

  it("starts sideways when opened from the home screen, unless told otherwise", () => {
    expect(loadScreenChoice(memory(), true).sideways).toBe(true);
    const store = memory();
    saveScreenChoice(store, { sideways: false, full: false });
    expect(loadScreenChoice(store, true).sideways).toBe(false);
  });

  it("copes with storage that's missing, broken or blocked", () => {
    const blocked: KeyValueStore = { getItem: () => { throw new Error("no"); }, setItem: () => { throw new Error("no"); }, removeItem: () => undefined };
    for (const store of [null, blocked, memory({ "gold-miner-roguelite:screen": "{oops" }), memory({ "gold-miner-roguelite:screen": '{"sideways":"yes"}' })]) {
      expect(loadScreenChoice(store, false)).toEqual({ sideways: false, full: false });
    }
    expect(() => saveScreenChoice(blocked, { sideways: true, full: true })).not.toThrow();
  });
});

describe("touches on a turned game", () => {
  // A 640 x 360 game turned a quarter clockwise: on the page it's 360 wide and 640 tall
  const box = { left: 10, top: 20, width: 360, height: 640 };
  /** What Phaser makes of a page position: 0..1 across and down the game. */
  const share = (x: number, y: number) => {
    const at = unturn(x, y, box);
    return [(at.x - box.left) / box.width, (at.y - box.top) / box.height].map((v) => +v.toFixed(6));
  };

  it("finds the game's corners where they ended up", () => {
    expect(share(370, 20)).toEqual([0, 0]); // the game's top left is at the page's top right
    expect(share(370, 660)).toEqual([1, 0]);
    expect(share(10, 20)).toEqual([0, 1]);
    expect(share(10, 660)).toEqual([1, 1]);
  });

  it("goes along the page's height for the game's width, and right to left for its height", () => {
    expect(share(190, 340)).toEqual([0.5, 0.5]);
    expect(share(370, 180)).toEqual([0.25, 0]);
    expect(share(280, 20)).toEqual([0, 0.25]);
  });
});
