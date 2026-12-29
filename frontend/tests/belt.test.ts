import { describe, expect, it } from "vitest";
import { Belt, beltLength, inRow, inTheDark, placeOnBelt, wouldBurst } from "../src/game/belt";
import { bossWords, guardsHeart, isPlate, isSolid, stripGoal, stripProgress } from "../src/game/boss";
import type { BeltState, BossState } from "../src/game/types";

/** 400 px from the pit to the tunnel, 100 px of tunnel, 500 px to the furnace. */
const state = (extra: Partial<BeltState> = {}): BeltState => ({
  loads: ["gold", "rock", "coal"],
  coal: "coal",
  pieces: 10,
  spacing: 50,
  path: [[500, 800], [100, 800], [100, 500], [400, 900]],
  tunnel: 100,
  mirrored: false,
  travelled: 800,
  speed: 20,
  hurry_mult: 5,
  hurry_seconds: 2,
  roll_speed: 300,
  jam_seconds: 4,
  ...extra,
});
const KINDS: Record<string, string> = { G: "gold", R: "rock", C: "coal" };
interface Piece {
  id: number;
  mineral_id: string;
  behind: number | null;
}
const load = (kinds: string): Piece[] => [...kinds].map((kind, k) => ({ id: k, mineral_id: KINDS[kind], behind: k * 50 }));
const seen = (pieces: Piece[]) => inRow(pieces).map((piece) => piece.mineral_id[0].toUpperCase()).join("");
/** Run a belt for a while, frame by frame; returns everything that met and fell. */
function run(belt: Belt<Piece>, pieces: Piece[], seconds: number, held = false) {
  const met: string[] = [];
  const fell: number[] = [];
  for (let t = 0; t < seconds; t += 1 / 60) {
    const news = belt.update(1 / 60, pieces, held);
    for (const group of news.meet) met.push(group.map((piece) => piece.id).join(","));
    if (news.fell) fell.push(news.fell.id);
  }
  return { met, fell };
}

describe("the way a belt runs", () => {
  it("goes from the pit through the tunnel to the furnace, like the backend's", () => {
    const s = state();
    expect(beltLength(s)).toBe(1000);
    expect(placeOnBelt(s, -30)).toEqual({ x: 500, y: 800 });
    expect(placeOnBelt(s, 100)).toEqual({ x: 400, y: 800 });
    expect(placeOnBelt(s, 450)).toEqual({ x: 100, y: 650 });
    expect(placeOnBelt(s, 750)).toEqual({ x: 250, y: 700 });
    expect(placeOnBelt(s, 2000)).toEqual({ x: 400, y: 900 });
  });

  it("is dark in the pit and in the tunnel", () => {
    const s = state();
    expect([10, 100, 380, 450, 520, 560, 990].map((at) => inTheDark(s, at))).toEqual([true, false, true, true, true, false, false]);
  });

  it("carries its pieces along at its own speed", () => {
    const [belt, pieces] = [new Belt<Piece>(state()), load("GRC")];
    run(belt, pieces, 2);
    expect(belt.travelled).toBeCloseTo(840, 0);
    expect(pieces.map((piece) => piece.behind)).toEqual([0, 50, 100]);
    expect(belt.at(pieces[0]).x).toBeGreaterThan(placeOnBelt(state(), 800).x);
  });

  it("hurries when he pulls the lever, stops when it's jammed, dazed or held", () => {
    const belt = new Belt<Piece>(state());
    belt.hurry();
    expect(belt.speed).toBe(100);
    belt.jam();
    expect(belt.speed).toBe(0);
    run(belt, load("GR"), 3.9);
    expect(belt.travelled).toBeCloseTo(800, 0);
    run(belt, load("GR"), 0.12);
    expect(belt.speed).toBe(100); // the lever is still down
    belt.daze(2);
    expect(belt.speed).toBe(0);
    run(belt, load("GR"), 2.1);
    expect(belt.speed).toBe(20);
    const before = belt.travelled;
    run(belt, load("GR"), 2, true);
    expect(belt.travelled).toBe(before);
  });
});

describe("pulling a piece off the belt", () => {
  it("lets the ones behind roll up, never the ones in front back", () => {
    const [belt, pieces] = [new Belt<Piece>(state()), load("GRCRG")];
    pieces[1].behind = null;
    const { behind } = pieces[0];
    belt.update(1 / 60, pieces);
    expect(pieces[2].behind).toBeCloseTo(95);
    run(belt, pieces, 0.5);
    expect(pieces[0].behind).toBe(behind);
    expect(pieces.slice(2).map((piece) => piece.behind)).toEqual([50, 100, 150]);
  });

  it("closes the gap even while the belt stands still", () => {
    const [belt, pieces] = [new Belt<Piece>(state()), load("GRC")];
    pieces[1].behind = null;
    run(belt, pieces, 0.5, true);
    expect(pieces[2].behind).toBe(50);
    expect(belt.travelled).toBe(800);
  });

  it("makes three alike meet, but only once they touch, and only asks once", () => {
    const [belt, pieces] = [new Belt<Piece>(state({ speed: 1 })), load("CGRGGC")];
    pieces[2].behind = null;
    expect(belt.update(1 / 60, pieces).meet).toEqual([]);
    expect(run(belt, pieces, 0.5).met).toEqual(["1,3,4"]);
    expect([1, 3, 4, 0].map((id) => belt.spokenFor(pieces[id]))).toEqual([true, true, true, false]);
  });

  it("asks again later if nothing came of it, and sooner if the backend has answered", () => {
    const [belt, pieces] = [new Belt<Piece>(state({ speed: 1 })), load("GGG")];
    expect(run(belt, pieces, 1).met).toHaveLength(1);
    expect(run(belt, pieces, 1).met).toHaveLength(1);
    belt.answered(pieces);
    expect(pieces.some(belt.spokenFor)).toBe(false);
    expect(run(belt, pieces, 0.1).met).toHaveLength(1);
  });

  it("keeps the hook off the neighbours a burst will take along, until it's over", () => {
    const taken = (kinds: string, more: number) => {
      const [belt, pieces] = [new Belt<Piece>(state({ speed: 1 }), more), load(kinds)];
      belt.update(1 / 60, pieces);
      return pieces.filter(belt.spokenFor).map((piece) => piece.id);
    };
    expect(taken("RGRCCCGRG", 0)).toEqual([2, 3, 4, 5, 6]);
    expect(taken("RGCRRRCGR", 0)).toEqual([3, 4, 5]);
    expect(taken("RGCRRRCGR", 2)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    const [belt, pieces] = [new Belt<Piece>(state({ speed: 1 })), load("CGGGGR")];
    pieces[4].behind! += 60; // still on its way, but it goes with the three in front of it
    pieces[5].behind! += 60;
    expect(belt.update(1 / 60, pieces).meet[0].map((piece) => piece.id)).toEqual([1, 2, 3]);
    expect(belt.spokenFor(pieces[4])).toBe(true);
  });

  it("two alike are not enough", () => {
    expect(run(new Belt<Piece>(state({ speed: 1 })), load("GGRRCC"), 1).met).toEqual([]);
  });

  it("feeds him when the front piece gets to the end, unless something holds the belt", () => {
    const [belt, pieces] = [new Belt<Piece>(state({ travelled: 990 })), load("GR")];
    expect(run(belt, pieces, 0.4).fell).toEqual([]);
    expect(run(belt, pieces, 0.4).fell).toEqual([0]);
    const held = new Belt<Piece>(state({ travelled: 1001 }));
    expect(run(held, load("GR"), 1, true).fell).toEqual([]);
  });
});

describe("new pieces on the belt", () => {
  const gold = (replaces: number | null, behind: number) => ({ id: 20, mineral_id: "gold", behind, replaces });

  it("come out of the pit after all the others", () => {
    const [belt, pieces] = [new Belt<Piece>(state()), load("GRC")];
    const piece = gold(null, 120); // the backend knew of one piece less
    belt.add(piece, pieces);
    expect(piece.behind).toBe(150);
  });

  it("take the place of the rock they were made of, even if the gap has closed", () => {
    for (const seconds of [0.05, 0.5]) {
      const [belt, all] = [new Belt<Piece>(state()), load("GRCRG")];
      belt.update(1 / 60, all);
      const pieces = all.filter((piece) => piece.id !== 1 && piece.id !== 3); // two rocks burnt, one answer after the other
      run(belt, pieces, seconds);
      const piece = gold(3, 999);
      belt.add(piece, pieces);
      expect(inRow([...pieces, piece]).map((other) => other.id)).toEqual([0, 2, 20, 4]);
      const first = { ...gold(1, 0), id: 21 };
      belt.add(first, [...pieces, piece]);
      const row = [...pieces, piece, first];
      expect(inRow(row).map((other) => other.id)).toEqual([0, 21, 2, 20, 4]);
      run(belt, row, 1);
      expect(inRow(row).map((other) => other.behind)).toEqual([0, 50, 100, 150, 200]);
    }
  });
});

describe("what would burst", () => {
  const bursts = (kinds: string, at: number, more = 0) => {
    const pieces = load(kinds);
    return wouldBurst(pieces, pieces[at], "coal", more).map((group) => group.map((piece) => piece.id).join(","));
  };

  it("the ones that meet when a gap closes", () => {
    expect(bursts("CGRGGC", 2)).toEqual(["1,3,4"]);
    expect(bursts("CGRGCC", 2)).toEqual([]);
    expect(bursts("RGGRC", 0)).toEqual([]); // nothing in front to meet
    expect(bursts("CGGR", 3)).toEqual([]);
  });

  it("and the ones that meet after that", () => {
    expect(bursts("RCCGRGGCR", 4)).toEqual(["3,5,6", "0,1,2,7,8"]);
  });

  it("coal takes its neighbours along; with a Dynamite Belt everything does, and coal even more", () => {
    expect(bursts("RCRGRGGRCR", 4, 2)).toEqual(["1,2,3,5,6,7,8"]);
    expect(bursts("GRGCRCCGRG", 4)).toEqual(["2,3,5,6,7"]);
    expect(bursts("GRGCRCCGRG", 4, 2)).toEqual(["0,1,2,3,5,6,7,8,9"]);
  });

  it("agrees with what the belt then does", () => {
    const pieces = load("RCGRGGCGRCRRG");
    const expected = wouldBurst(pieces, pieces[3], "coal");
    expect(expected).toHaveLength(1);
    pieces[3].behind = null;
    expect(run(new Belt<Piece>(state({ speed: 1 })), pieces, 1).met).toEqual(expected.map((group) => group.map((piece) => piece.id).join(",")));
    expect(seen(pieces)).toBe("RCGGGCGRCRRG");
  });

  it("nothing for something that isn't on the belt", () => {
    const pieces = load("GRG");
    expect(wouldBurst(pieces, { id: 9, mineral_id: "gold", behind: null }, "coal")).toEqual([]);
  });
});

describe("Big Gus", () => {
  const boss = { id: "big_gus", name: "Big Gus", x: 0, y: 0, heart: "core", layers: [], expose_at: 3, snake: null, burglar: null, fossil: null, belt: state(), action_every: 8, actions_done: 0, arms_out: [0, 0], defeated: false } as BossState;
  const piece = { mineral_id: "rock", behind: 50, bone: null };

  it("is guarded by what's on his belt, not by what's off it", () => {
    expect(guardsHeart(boss, piece)).toBe(true);
    expect(guardsHeart(boss, { ...piece, behind: null })).toBe(false);
    expect(isPlate(boss, piece)).toBe(true);
    expect(isPlate(boss, { ...piece, behind: null })).toBe(false);
  });

  it("a Phase Hook catches the rocks on his belt, but no others", () => {
    expect(isSolid("rock", piece, boss, true)).toBe(false);
    expect(isSolid("rock", { ...piece, behind: null }, boss, true)).toBe(true);
  });

  it("counts down to when his fire goes out", () => {
    expect(stripProgress(boss, 10)).toEqual({ stripped: 0, toStrip: 7 });
    expect(stripProgress(boss, 12)).toEqual({ stripped: 0, toStrip: 7 }); // he got more than he had
    expect(stripProgress(boss, 4)).toEqual({ stripped: 6, toStrip: 7 });
    expect(stripGoal(boss, 4)).toBe("Starve his fire  6/7");
    expect(bossWords(boss).take).toContain("core");
  });
});
