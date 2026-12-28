import { describe, expect, it } from "vitest";
import { requestJson } from "../src/api/client";
import { KeepAwake, LEFT_ALONE_MS, QUIET_MS } from "../src/api/keepAwake";

const MINUTE = 60_000;

/** A game left open: `minutes` pass, with a look every minute. */
function opened(answers = true) {
  const clock = { now: 0 };
  const pings: number[] = [];
  const server = { answers };
  const awake = new KeepAwake(
    async () => {
      pings.push(clock.now / MINUTE);
      return server.answers;
    },
    () => clock.now,
  );
  const pass = async (minutes: number) => {
    for (let i = 0; i < minutes; i++) {
      clock.now += MINUTE;
      awake.look();
      await Promise.resolve();
      await Promise.resolve();
    }
  };
  return { awake, clock, pings, server, pass };
}

describe("keeping the server awake", () => {
  it("pings a paused game's server well before it falls asleep (15 minutes)", async () => {
    const { pings, pass } = opened();
    await pass(45);
    expect(pings).toEqual([10, 20, 30, 40]);
    expect(QUIET_MS).toBeLessThan(15 * MINUTE);
  });

  it("sends nothing while the game talks to the server anyway", async () => {
    const { awake, pings, pass } = opened();
    for (let i = 0; i < 10; i++) {
      await pass(5);
      awake.heard();
    }
    expect(pings).toEqual([]);
  });

  it("tries again every minute when there's no answer", async () => {
    const { pings, server, pass } = opened(false);
    await pass(12);
    server.answers = true;
    await pass(12);
    expect(pings).toEqual([10, 11, 12, 13, 23]);
  });

  it("lets the server sleep once nobody has touched the game for two hours, and wakes it at the first touch", async () => {
    const { awake, pings, pass } = opened();
    await pass(600);
    expect(pings[pings.length - 1]).toBeLessThan(LEFT_ALONE_MS / MINUTE);
    const before = pings.length;
    awake.touched();
    expect(pings).toHaveLength(before + 1);
    expect(pings[pings.length - 1]).toBe(600);
  });

  it("sends one ping, not one per click, when the player comes back to a slow server", async () => {
    const { awake, pings, pass } = opened();
    await pass(600);
    const before = pings.length;
    for (let i = 0; i < 5; i++) awake.touched();
    expect(pings).toHaveLength(before + 1);
  });

  it("works without a game around it: requests don't need the keeper", async () => {
    const answer = (async () => ({ ok: true, status: 200, json: async () => 7 }) as Response) as typeof fetch;
    expect(await requestJson("http://api.test", "/x", {}, answer)).toBe(7);
  });
});
