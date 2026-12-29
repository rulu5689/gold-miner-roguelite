import { describe, expect, it } from "vitest";
import { guardsHeart, stripGoal, stripProgress } from "../src/game/boss";
import { Heist, type HeistEvent } from "../src/game/burglar";
import type { BossState, BurglarState } from "../src/game/types";

/** Out at (100, 500), a nugget 300 px to the right, down into a burrow 400 px below it. */
const state = (over: Partial<BurglarState> = {}): BurglarState => ({
  speed: 150,
  tired_mult: 0.6,
  flee_mult: 1.4,
  peek_seconds: 1,
  stuff_seconds: 1.5,
  sack: ["gold_small", "gold_small", "gold_medium", "gold_small"],
  sack_max: 6,
  holes: [],
  route: [[100, 500], [400, 500], [400, 900]],
  target: 7,
  travelled: 0,
  linger: 1,
  ...over,
});

const heist = (over: Partial<BurglarState> = {}) => {
  const h = new Heist(state());
  h.begin(state(over));
  return h;
};

/** Run until something happens (or `until` says so), returning the event and how long it took. */
function run(h: Heist, lootThere = true, until: () => boolean = () => false): { event: HeistEvent | null; seconds: number } {
  for (let t = 1 / 60; t < 30; t += 1 / 60) {
    const event = h.update(1 / 60, lootThere);
    if (event || until()) return { event, seconds: t };
  }
  return { event: null, seconds: 30 };
}

describe("Nugget Burglar's heist", () => {
  it("peeks, runs to the nugget, stuffs it, and dives into the other burrow", () => {
    const h = heist();
    expect(h.hidden).toBe(true); // only his eyes: nothing to hit yet
    const out = run(h);
    expect(out.event).toBe("out");
    expect(out.seconds).toBeCloseTo(1, 1);
    expect(h.hidden).toBe(false);
    const stole = run(h);
    expect(stole.event).toBe("stole");
    expect(stole.seconds).toBeCloseTo(300 / 150 + 1.5, 1);
    expect(h.position).toMatchObject({ x: 400, y: 500 });
    const dived = run(h);
    expect(dived.event).toBe("dived");
    expect(dived.seconds).toBeCloseTo(400 / 150, 1);
    expect(h.position).toMatchObject({ x: 400, y: 900 });
    expect(h.hidden).toBe(true);
  });

  it("is robbed when the nugget is gone before he gets there, or while he's stuffing it", () => {
    const early = heist();
    run(early);
    expect(run(early, false).event).toBe("robbed");
    expect(run(early, false).event).toBe("dived");

    const late = heist();
    run(late);
    run(late, true, () => late.phase === "stuffing");
    expect(run(late, false).event).toBe("robbed");
    expect(run(late, false).event).toBe("dived");
  });

  it("runs for it when he's hit, faster, without stopping at the nugget", () => {
    const h = heist();
    run(h);
    const before = h.travelled;
    h.scare();
    expect(h.speed).toBe(0); // frozen for a moment, which makes a hit readable
    const { event, seconds } = run(h);
    expect(event).toBe("dived");
    expect(seconds).toBeCloseTo(0.3 + (700 - before) / (150 * 1.4), 1);
  });

  it("can't be scared in his burrow", () => {
    const h = heist();
    h.scare();
    expect(h.phase).toBe("peeking");
  });

  it("is slow, rests and steals nothing once his sack is empty", () => {
    const h = heist({ sack: [], target: null });
    h.tired = true;
    run(h);
    expect(h.speed).toBeCloseTo(150 * 0.6);
    run(h, false, () => h.phase === "resting");
    expect(h.phase).toBe("resting");
    expect(run(h, false).event).toBe("dived");
  });

  it("tells the backend nothing about where he is while the next route is on its way", () => {
    const h = heist();
    run(h);
    expect(h.at).toBe(h.travelled);
    h.waiting = true;
    expect(h.at).toBeUndefined();
    h.begin(state());
    expect(h.at).toBe(0);
  });

  it("an earthquake keeps him where he is, from the moment he's out", () => {
    const [usual, shaken] = [heist(), heist()];
    shaken.daze(5);
    // Behind his burrow's edge the seconds don't run down: he peeks out as always
    expect(run(shaken).seconds).toBeCloseTo(run(usual).seconds, 5);
    expect(run(shaken).seconds).toBeCloseTo(run(usual).seconds + 5, 1);
    expect(shaken.dizzy).toBe(false);
  });
});

describe("the burglar level's goal", () => {
  const boss: BossState = { id: "nugget_burglar", name: "Nugget Burglar", x: 0, y: 0, heart: "goblin", layers: [], expose_at: 0, snake: null, burglar: state(), fossil: null, belt: null, action_every: 1, actions_done: 0, arms_out: [0, 0], defeated: false };

  it("counts what's left in his sack, and drops back when he steals", () => {
    expect(stripProgress(boss, 4)).toEqual({ stripped: 2, toStrip: 6 });
    expect(stripProgress(boss, 5).stripped).toBe(1);
    expect(stripProgress(boss, 0)).toEqual({ stripped: 6, toStrip: 6 });
    expect(stripGoal(boss, 4)).toContain("4");
  });

  it("nothing on the field guards him", () => {
    expect(guardsHeart(boss, { mineral_id: "gold_small", behind: null })).toBe(false);
  });
});
