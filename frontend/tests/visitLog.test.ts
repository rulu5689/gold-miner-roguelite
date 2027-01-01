import { describe, expect, it } from "vitest";
import { PlayApi } from "../src/api/play";
import { DEFAULT_SETTINGS, parseProfile, type KeyValueStore } from "../src/game/profile";
import { asksForPrivacy, AWAY_MS, loadPlayer, NEW_VISIT_MS, PLAYER_KEY, VisitLog, type Visit } from "../src/game/visitLog";

const passed = { result: "passed" as const, reached: 120, extra: null, caved: false };
const lost = { ...passed, result: "lost" as const, reached: 60 };

function setup({ works = true } = {}) {
  const kept = new Map<string, string>();
  const store: KeyValueStore = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v), removeItem: (k) => void kept.delete(k) };
  const game = { now: 1_000_000, wanted: true, works, sent: [] as Visit[], forgotten: [] as string[], kept };
  const log = new VisitLog({
    wanted: () => game.wanted,
    send: async (visit) => {
      if (!game.works) throw new Error("offline");
      game.sent.push(structuredClone(visit));
    },
    forget: async (player) => void game.forgotten.push(player),
    device: "desktop",
    language: "en",
    store,
    now: () => game.now,
  });
  /** The player plays on for so many seconds. */
  const play = (seconds: number, { there = true, visible = true } = {}) => {
    for (let i = 0; i < seconds; i++) {
      game.now += 1000;
      if (there) log.touched();
      log.tick(visible);
    }
  };
  return { game, log, play, last: () => game.sent[game.sent.length - 1] };
}

describe("a visit", () => {
  it("counts nothing, and has no number, before the first level starts", () => {
    const { game, log, play } = setup();
    play(20);
    log.report();
    expect(game.sent).toEqual([]);
    expect(game.kept.size).toBe(0);
  });

  it("tells how each level went, and the last message has it all", () => {
    const { game, log, play, last } = setup();
    log.enter("a", 1, true);
    play(40);
    log.finish(passed);
    play(5);
    log.enter("a", 2, false);
    play(60);
    log.finish({ ...lost, extra: 2, caved: true });
    log.enter("b", 1, true);
    play(3);
    log.report();
    expect(last()).toMatchObject({ seconds: 108, age: 108, device: "desktop", language: "en" });
    expect(last().levels).toEqual([
      { run: 1, level: 1, seconds: 40, ...passed },
      { run: 1, level: 2, seconds: 60, ...lost, extra: 2, caved: true },
      { run: 2, level: 1, seconds: 3, result: null, reached: null, extra: null, caved: false },
    ]);
    expect(new Set(game.sent.map((v) => `${v.player} ${v.visit}`)).size).toBe(1);
    expect(last().player).toMatch(/^[0-9a-f]{16}$/);
    expect(last().visit).toMatch(/^[0-9a-f]{8}$/);
  });

  it("knows a run from an earlier visit, and a level that goes on after a break", () => {
    const { log, last, play } = setup();
    log.enter("old", 7, false);
    play(10);
    log.enter("old", 7, false); // saved, quit to the title, and continued
    log.finish(passed);
    log.enter("old", 8, false);
    expect(last().levels.map((l) => [l.run, l.level, l.result])).toEqual([[0, 7, "passed"], [0, 8, null]]);
  });

  it("counts time only while the player is there", () => {
    const { log, play, last, game } = setup();
    log.enter("a", 1, true);
    play(10);
    play(30, { visible: false }); // another tab
    play(300, { there: false }); // gone for coffee: after a minute it stops
    game.now += 3_600_000; // the computer slept
    log.tick(true);
    log.report();
    expect(last().seconds).toBe(10 + AWAY_MS / 1000);
  });

  it("is over when the player comes back much later", () => {
    const { log, play, game, last } = setup();
    log.enter("a", 4, false);
    play(10);
    log.report();
    const first = last().visit;
    game.now += NEW_VISIT_MS + 1000;
    log.touched();
    play(5);
    log.report();
    expect(last().visit).not.toBe(first);
    expect(last()).toMatchObject({ player: game.sent[0].player, seconds: 5, levels: [{ run: 0, level: 4, seconds: 5 }] });
  });

  it("isn't sent twice, and a lost message is made up for", async () => {
    const { log, game } = setup();
    log.enter("a", 1, true);
    log.report();
    expect(game.sent).toHaveLength(1);
    const offline = setup({ works: false });
    offline.log.enter("a", 1, true);
    await Promise.resolve();
    await Promise.resolve();
    offline.game.works = true;
    offline.log.report();
    expect(offline.game.sent).toHaveLength(1);
  });
});

describe("the player's say", () => {
  it("switched off, nothing is sent, and what there was is deleted", async () => {
    const { log, game } = setup();
    log.enter("a", 1, true);
    const { player } = game.sent[0];
    game.wanted = false;
    await log.forget();
    expect([game.forgotten, game.kept.size]).toEqual([[player], 0]);
    log.enter("a", 2, false);
    log.finish(passed);
    expect(game.sent).toHaveLength(1);
    game.wanted = true;
    log.enter("a", 3, false);
    expect(game.sent[1].player).not.toBe(player);
  });

  it("is on by default, kept with the settings, and a browser that asks for privacy is heard", () => {
    expect(DEFAULT_SETTINGS.playStats).toBe(true);
    const read = (settings: object) => parseProfile({ version: 1, settings }).settings.playStats;
    expect([read({}), read({ playStats: false }), read({ playStats: "no" })]).toEqual([true, false, true]);
    expect([asksForPrivacy({ globalPrivacyControl: true }), asksForPrivacy({ doNotTrack: "1" }), asksForPrivacy({ doNotTrack: null }), asksForPrivacy({})]).toEqual([true, true, false, false]);
  });

  it("needs a browser that can keep a number", () => {
    const sent: Visit[] = [];
    const blocked = new VisitLog({ wanted: () => true, send: async (v) => void sent.push(v), forget: async () => undefined, device: "touch", language: "ja", store: null });
    blocked.enter("a", 1, true);
    expect(sent).toEqual([]);
    expect(loadPlayer({ getItem: () => "<script>", setItem: () => undefined, removeItem: () => undefined })).toBeNull();
    expect(PLAYER_KEY).not.toContain("playlog");
  });
});

it("keeps the number out of the address, where servers write it in their logs", async () => {
  const calls: [string, RequestInit | undefined][] = [];
  const api = new PlayApi("", (async (url: string, init?: RequestInit) => {
    calls.push([url, init]);
    return { ok: true, status: 204 } as Response;
  }) as typeof fetch);
  await api.record({ player: "0123456789abcdef" } as Visit);
  await api.forget("0123456789abcdef");
  expect(calls.map(([url, init]) => [init?.method, url, init?.keepalive ?? false])).toEqual([["PUT", "/play/visit", true], ["POST", "/play/forget", false]]);
  for (const [, init] of calls) expect(init?.body).toContain("0123456789abcdef");
});
