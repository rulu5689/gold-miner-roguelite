import { describe, expect, it } from "vitest";
import { BREATHER, cracksFor, ExtraThrows } from "../src/game/oneMoreRock";
import type { RoofAnswer, RoofState } from "../src/game/types";

const roof = (changes: Partial<RoofState> = {}): RoofState => ({ throws: 0, pot: 0, pay: 1, next_pay: 2, next_risk: 0.1, fallen: false, lost: 0, ...changes });
const answer = (changes: Partial<RoofAnswer> = {}): RoofAnswer => ({ roof: roof({ throws: 1, pay: 2, next_pay: 3, next_risk: 0.2 }), risk: 0.14, holds: true, at: 1, ...changes });

/** Ready for the first extra throw. */
function begun(): ExtraThrows {
  const extra = new ExtraThrows();
  extra.state = roof();
  extra.tick(BREATHER);
  return extra;
}

describe("extra throws", () => {
  it("wait a moment, and for the backend", () => {
    const extra = new ExtraThrows();
    extra.tick(BREATHER);
    expect(extra.ready("swinging")).toBe(false);
    extra.state = roof();
    expect(extra.ready("swinging")).toBe(true);

    const quick = new ExtraThrows();
    quick.state = roof();
    expect(quick.ready("swinging")).toBe(false);
  });

  it("need the hook home and an answer about the last throw", () => {
    const extra = begun();
    extra.thrown();
    expect(extra.ready("shooting")).toBe(false);
    extra.turn(500);
    expect(extra.ready("reeling")).toBe(false);
    expect(extra.ready("swinging")).toBe(false);
    extra.answer = answer();
    expect(extra.ready("swinging")).toBe(true);
  });

  it("are over once cashed out or caved in", () => {
    const extra = begun();
    extra.over = true;
    expect(extra.ready("swinging")).toBe(false);
    extra.over = false;
    extra.state = roof({ fallen: true });
    expect(extra.ready("swinging")).toBe(false);
  });

  it("tell once that the roof held, when the hook is home", () => {
    const extra = begun();
    extra.thrown();
    extra.turn(500);
    extra.answer = answer();
    expect(extra.held("reeling")).toBe(false);
    expect(extra.held("swinging")).toBe(true);
    expect(extra.held("swinging")).toBe(false);
  });
});

describe("the roof", () => {
  const falling = (at: number): ExtraThrows => {
    const extra = begun();
    extra.thrown();
    extra.turn(800);
    extra.answer = answer({ holds: false, at });
    return extra;
  };

  it("falls when the hook is as far up as the backend said", () => {
    const extra = falling(0.5);
    expect(extra.fallsAt(700, "reeling")).toBe(false);
    expect(extra.fallsAt(401, "reeling")).toBe(false);
    expect(extra.fallsAt(399, "reeling")).toBe(true);
  });

  it("falls even if the hook was home before the answer came", () => {
    expect(falling(0.9).fallsAt(0, "swinging")).toBe(true);
  });

  it("stays up if it holds, and until there's an answer", () => {
    const extra = begun();
    extra.thrown();
    extra.turn(800);
    expect(extra.fallsAt(0, "swinging")).toBe(false);
    extra.answer = answer();
    expect(extra.fallsAt(0, "swinging")).toBe(false);
  });

  it("falls only once", () => {
    const extra = falling(0.5);
    extra.over = true;
    expect(extra.fallsAt(0, "reeling")).toBe(false);
  });
});

describe("the signs", () => {
  it("say what the next throw pays and risks, and on the way up what this one does", () => {
    const extra = begun();
    expect(extra.signs("swinging")).toEqual({ pot: 0, pay: 2, risk: 0.1, out: false });
    extra.thrown();
    expect(extra.signs("shooting")).toEqual({ pot: 0, pay: 2, risk: 0.1, out: true });
    extra.turn(500);
    extra.answer = answer();
    extra.state = extra.answer.roof;
    expect(extra.signs("reeling")).toEqual({ pot: 0, pay: 2, risk: 0.14, out: true });
    expect(extra.signs("swinging")).toEqual({ pot: 0, pay: 3, risk: 0.2, out: false });
  });

  it("give nothing away while the hook is on its way up", () => {
    const signs = [true, false].map((holds) => {
      const extra = begun();
      extra.state = roof({ pot: 750 });
      extra.thrown();
      extra.turn(500);
      extra.answer = answer({ holds, at: 0.9, roof: holds ? roof({ throws: 2, pot: 750, next_risk: 0.3 }) : roof({ throws: 2, pot: 0, lost: 750, fallen: true, next_risk: 0.3 }) });
      extra.state = extra.answer.roof;
      return { ...extra.signs("reeling"), strain: extra.strain };
    });
    expect(signs[0]).toEqual(signs[1]);
    expect(signs[0].pot).toBe(750);
  });
});

describe("cracks", () => {
  const level = () => {
    let n = 1;
    return cracksFor(() => (n = (n * 16807) % 2147483647) / 2147483647, 1872, 200, 1020);
  };

  it("are the same for the same level", () => expect(level()).toEqual(level()));

  it("stay in the ground and only ever grow", () => {
    for (const { points, size } of level()) {
      expect(size).toBeGreaterThan(0);
      points.forEach((p, i) => {
        expect(p.x).toBeGreaterThan(0);
        expect(p.x).toBeLessThan(1872);
        expect(p.y).toBeLessThan(1020);
        if (i > 0) expect(p.at).toBeGreaterThan(points[i - 1].at);
      });
    }
  });

  it("are few at first, and get worse with the risk", () => {
    const shown = (open: number) => level().reduce((n, { points }) => n + points.filter((p) => p.at <= open).length, 0);
    expect(shown(0.15)).toBeGreaterThan(0);
    expect(shown(0.4)).toBeGreaterThan(shown(0.15) * 1.5);
    expect(shown(1)).toBeGreaterThan(shown(0.4) * 1.5);

    const extra = begun();
    const before = extra.strain;
    extra.state = roof({ next_risk: 0.3 });
    expect(extra.strain).toBeGreaterThan(before);
    extra.state = roof({ next_risk: 0.9 });
    expect(extra.strain).toBeLessThanOrEqual(1);
  });
});
