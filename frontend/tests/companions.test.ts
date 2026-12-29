import { beforeEach, describe, expect, it, vi } from "vitest";

/** Stands in for a picture: every call returns itself. */
const picture = (): unknown => new Proxy({}, { get: (_t, key) => (key === "then" ? undefined : () => stub) });
const stub = picture();
const size = { w: 10, h: 10, px: 5, py: 5 };
vi.mock("../src/art/companionArt", () => ({ companionPart: () => stub, companionTexture: () => "", COMPANION_PARTS: new Proxy({}, { get: () => size }) }));

const { Companions } = await import("../src/components/companions");

type Thing = { id: number; x: number; y: number };
const GROUND = 195;
const DT = 1 / 60;

describe("companions in a photo finish", () => {
  let nuggets: Thing[];
  let rocks: Thing[];
  let home: number[];
  let stomped: number[];
  let bones: Thing[];
  let snatched: number[];
  let treasure: Thing[];
  let struck: number[];
  let from: number[];
  let out: boolean;
  let gold: Thing[];
  let heaved: number[];
  let companions: InstanceType<typeof Companions<Thing>>;
  const crew = (lastJob: boolean) => ({ mole: true, sapper: false, golem: true, goose: false, pup: false, magpie: false, mule: null, cloud: 0, boneEvery: 0, pace: 1, lastJob });
  const run = (seconds: number, lastJob: boolean) => {
    for (let t = 0; t < seconds; t += DT) companions.update(DT, crew(lastJob));
  };

  beforeEach(() => {
    nuggets = [{ id: 1, x: 400, y: 800 }, { id: 2, x: 700, y: 900 }];
    rocks = [{ id: 11, x: 1200, y: 500 }, { id: 12, x: 300, y: 500 }];
    home = [];
    stomped = [];
    bones = [{ id: 21, x: 500, y: 900 }, { id: 22, x: 1300, y: 900 }];
    snatched = [];
    treasure = [{ id: 31, x: 1000, y: 600 }, { id: 32, x: 700, y: 900 }];
    struck = [];
    from = [];
    out = true;
    gold = [{ id: 41, x: 1300, y: 900 }];
    heaved = [];
    const take = (list: Thing[], item: Thing) => void list.splice(list.indexOf(item), 1);
    companions = new Companions<Thing>({ tweens: stub, time: stub, add: stub } as never, GROUND, { surface: 9.5, underground: 7.6 }, stub as never, {
      nugget: () => nuggets[0] ?? null,
      rock: () => rocks[0] ?? null,
      treasure: () => gold[0] ?? null,
      behind: (item) => ({ x: item.x, y: item.y + 40 }),
      heave: (item) => {
        heaved.push(item.id);
        item.y -= 120;
      },
      isThere: (item) => [nuggets, rocks, bones, gold].some((list) => list.includes(item)),
      take: (item) => (take(nuggets, item), stub as never),
      delivered: (item) => home.push(item.id),
      nuggetNear: (spot) => [...nuggets].sort((a, b) => Math.hypot(a.x - spot.x, a.y - spot.y) - Math.hypot(b.x - spot.x, b.y - spot.y))[0] ?? null,
      pluck: (item) => (take(nuggets, item), stub as never),
      dropped: (item) => home.push(item.id),
      stomp: (item) => (take(rocks, item), stomped.push(item.id)),
      bone: () => bones[0] ?? null,
      snatch: (item) => (take(bones, item), snatched.push(item.id), stub as never),
      below: () => treasure[0] ?? null,
      hookIsOut: () => out,
      rumble: () => undefined,
      strike: (item, spot) => (take(treasure, item), struck.push(item.id), from.push(spot.x)),
    });
  });

  it("nobody is busy before the first job", () => {
    run(3, false);
    expect(companions.busy).toBe(false);
  });

  it("jobs under way are finished and count, and no new ones start", () => {
    run(6.3, false); // both have just set out
    expect(companions.busy).toBe(true);
    expect([home, stomped]).toEqual([[], []]);
    run(6, true);
    expect(companions.busy).toBe(false);
    expect([home, stomped]).toEqual([[1], [11]]);
    run(30, true);
    expect([home, stomped]).toEqual([[1], [11]]);
  });

  it.each([15, 60])("the golem catches up with a rock that moves on, like a snake's stone (%i frames a second)", (fps) => {
    const stone = rocks[0]!;
    for (let t = 0; t < 12; t += 1 / fps) {
      stone.x -= 70 / fps;
      companions.update(1 / fps, crew(false));
    }
    expect(stomped).toEqual([11]);
  });

  it("with everyone waiting they hurry", () => {
    const until = (lastJob: boolean) => {
      let t = 0;
      for (; companions.busy && t < 20; t += DT) companions.update(DT, crew(lastJob));
      return t;
    };
    run(6.3, false);
    expect(until(true)).toBeLessThan(3);
  });

  const withSapper = (seconds: number, pace = 1, lastJob = false) => {
    for (let t = 0; t < seconds; t += DT) companions.update(DT, { ...crew(lastJob), mole: false, golem: false, sapper: true, pace });
  };

  it("the sapper heaves at a treasure every 8 seconds, twice as often for a Beastmaster", () => {
    withSapper(60);
    expect(heaved).toHaveLength(7); // the first one after 5 s
    heaved = [];
    gold[0] = { id: 41, x: 700, y: 600 };
    withSapper(24, 2);
    expect(heaved.length).toBeGreaterThanOrEqual(5);
  });

  it("someone takes the treasure while he's at it: he goes home", () => {
    withSapper(7);
    expect(heaved).toEqual([41]);
    gold = [];
    withSapper(2.4);
    expect(companions.busy).toBe(false);
    withSapper(20);
    expect(heaved).toEqual([41]);
  });

  const withMagpie = (seconds: number, lastJob = false) => {
    for (let t = 0; t < seconds; t += DT) companions.update(DT, { ...crew(lastJob), mole: false, golem: false, magpie: true });
  };

  it("the magpie fetches the nugget nearest to a miss, one per miss", () => {
    withMagpie(5);
    expect(companions.busy).toBe(false); // it waits to be needed
    expect(companions.missed({ x: 720, y: 1000 }, 1)).toBe(true);
    withMagpie(0.5);
    expect(companions.busy).toBe(true);
    expect(companions.missed({ x: 720, y: 1000 }, 1)).toBe(false); // it's out already
    withMagpie(4);
    expect(companions.busy).toBe(false);
    expect(home).toEqual([2]);
    companions.missed({ x: 720, y: 1000 }, 1);
    withMagpie(4);
    expect(home).toEqual([2, 1]);
    expect(companions.missed({ x: 720, y: 1000 }, 1)).toBe(false); // nothing left
  });

  it("a Beastmaster's magpie goes twice, and finishes when time is up", () => {
    withMagpie(0.1);
    companions.missed({ x: 400, y: 900 }, 2);
    withMagpie(1);
    withMagpie(6, true);
    expect(home).toEqual([1, 2]);
    expect(companions.busy).toBe(false);
  });

  it("the magpie takes the next one when somebody else was quicker", () => {
    withMagpie(0.1);
    companions.missed({ x: 400, y: 800 }, 1);
    withMagpie(0.2);
    nuggets.shift();
    withMagpie(4);
    expect(home).toEqual([2]);
  });

  it("the mule is never in the way of a photo finish", () => {
    for (let t = 0; t < 3; t += DT) companions.update(DT, { ...crew(false), mole: false, golem: false, mule: { left: 1, pulling: t < 2 } });
    expect(companions.busy).toBe(false);
  });

  const withPup = (seconds: number, boneEvery: number) => {
    for (let t = 0; t < seconds; t += DT) companions.update(DT, { ...crew(false), mole: false, golem: false, pup: true, boneEvery });
  };

  it("the pup runs off with one loose bone after the other", () => {
    withPup(4.5, 5); // the first after three seconds, and then it has to dig there
    expect(snatched).toEqual([21]);
    withPup(7.5, 5); // home again, five seconds of rest, and off for the next one
    expect(snatched).toEqual([21, 22]);
  });

  it("the pup stays home without bones, and lets a bone go that's back on", () => {
    withPup(20, 0);
    expect(snatched).toEqual([]);
    withPup(3.2, 5); // it has just set out for the first one
    bones.shift();
    withPup(3, 5);
    expect(snatched).toEqual([22]);
  });

  const withCloud = (seconds: number, lastJob = false) => {
    for (let t = 0; t < seconds; t += DT) companions.update(DT, { ...crew(lastJob), mole: false, golem: false, cloud: 10 });
  };

  it("the storm cloud drifts over to something, gathers itself and strikes, every ten seconds", () => {
    withCloud(4.5); // it has seen something, but it isn't ready
    expect(struck).toEqual([]);
    withCloud(1);
    expect(struck).toEqual([31]);
    expect(from[0]).toBeCloseTo(1000, 0);
    withCloud(8.5);
    expect(struck).toEqual([31]);
    withCloud(2.5);
    expect(struck).toEqual([31, 32]);
    withCloud(30); // nothing left
    expect(struck).toEqual([31, 32]);
  });

  it("the storm cloud holds back until there's a hook to pull things onto", () => {
    out = false;
    withCloud(12);
    expect(struck).toEqual([]);
    out = true;
    withCloud(0.1);
    expect(struck).toEqual([31]);
  });

  it("the storm cloud calms down when its treasure is gone, or time is up", () => {
    withCloud(4.5);
    const all = treasure.splice(0);
    withCloud(1);
    treasure.push(...all);
    withCloud(0.8);
    expect(struck).toEqual([]); // it starts over
    withCloud(30, true);
    expect(struck).toEqual([]);
  });
});
