import { beforeEach, describe, expect, it, vi } from "vitest";

/** Stands in for a picture: every call returns itself. */
const picture = (): unknown => new Proxy({}, { get: (_t, key) => (key === "then" ? undefined : () => stub) });
const stub = picture();
vi.mock("../src/art/companionArt", () => ({ companionPart: () => stub, companionTexture: () => "" }));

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
  let companions: InstanceType<typeof Companions<Thing>>;
  const crew = (lastJob: boolean) => ({ mole: true, golem: true, goose: false, pup: false, cloud: 0, boneEvery: 0, pace: 1, lastJob });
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
    const take = (list: Thing[], item: Thing) => void list.splice(list.indexOf(item), 1);
    companions = new Companions<Thing>({ tweens: stub, time: stub, add: stub } as never, GROUND, { surface: 9.5, underground: 7.6 }, stub as never, {
      nugget: () => nuggets[0] ?? null,
      rock: () => rocks[0] ?? null,
      isThere: (item) => [nuggets, rocks, bones].some((list) => list.includes(item)),
      take: (item) => (take(nuggets, item), stub as never),
      delivered: (item) => home.push(item.id),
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

  it("with everyone waiting they hurry", () => {
    const until = (lastJob: boolean) => {
      let t = 0;
      for (; companions.busy && t < 20; t += DT) companions.update(DT, crew(lastJob));
      return t;
    };
    run(6.3, false);
    expect(until(true)).toBeLessThan(3);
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
