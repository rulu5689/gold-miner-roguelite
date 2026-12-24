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
  let companions: InstanceType<typeof Companions<Thing>>;
  const crew = (lastJob: boolean) => ({ mole: true, golem: true, goose: false, pup: false, pace: 1, lastJob });
  const run = (seconds: number, lastJob: boolean) => {
    for (let t = 0; t < seconds; t += DT) companions.update(DT, crew(lastJob));
  };

  beforeEach(() => {
    nuggets = [{ id: 1, x: 400, y: 800 }, { id: 2, x: 700, y: 900 }];
    rocks = [{ id: 11, x: 1200, y: 500 }, { id: 12, x: 300, y: 500 }];
    home = [];
    stomped = [];
    const take = (list: Thing[], item: Thing) => void list.splice(list.indexOf(item), 1);
    companions = new Companions<Thing>({} as never, GROUND, { surface: 9.5, underground: 7.6 }, stub as never, {
      nugget: () => nuggets[0] ?? null,
      rock: () => rocks[0] ?? null,
      isThere: (item) => nuggets.includes(item) || rocks.includes(item),
      take: (item) => (take(nuggets, item), stub as never),
      delivered: (item) => home.push(item.id),
      stomp: (item) => (take(rocks, item), stomped.push(item.id)),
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
});
