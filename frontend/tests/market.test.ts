import { describe, expect, it } from "vitest";
import { GameApi } from "../src/api/game";
import { afterBuying, canAfford, onEnter, priceFeel, remark, REMARKS, toGo } from "../src/game/market";
import type { MarketOffer, RunState } from "../src/game/types";
import { nextScene } from "../src/scenes/flow";

const offer = (price: number, sold = false) => ({ upgrade: { id: "x" }, price, sold }) as MarketOffer;
const shopper = (money: number, target: number, purse: number, offers: MarketOffer[] = []) => ({ money, target, market: { offers, purse, quota: 2850 } });

describe("what buying costs", () => {
  it("comes out of the cushion first, then out of the next level's head start", () => {
    const run = shopper(14750, 12800, 4800); // $1,950 past the next target
    expect(toGo(run)).toBe(0);
    expect(afterBuying(run, 50)).toEqual({ purse: 4750, toGo: 0 });
    expect(afterBuying(run, 2870)).toEqual({ purse: 1930, toGo: 920 });
  });

  it("never makes the next level ask more than its own quota", () => {
    const behind = shopper(9050, 11900, 1950);
    expect(toGo(behind)).toBe(2850);
    expect(afterBuying(behind, 1900)).toEqual({ purse: 50, toGo: 2850 });
  });

  it("needs enough to spend, and something left to sell", () => {
    const run = shopper(9050, 11900, 1950);
    expect([offer(1950), offer(1960), offer(50, true)].map((o) => canAfford(run, o))).toEqual([true, false, false]);
    expect(canAfford({ ...run, market: null }, offer(50))).toBe(false);
  });
});

describe("Squint", () => {
  it("has something to say about every kind of price", () => {
    expect([50, 200, 570, 1710, 2280, 4560].map((p) => priceFeel(p, 2850))).toEqual(["steal", "steal", "fair", "fair", "steep", "steep"]);
    for (const kind of REMARKS) for (let n = 0; n < 6; n++) expect(remark(kind, n).length).toBeLessThan(70); // fits the bubble
    expect(remark("hello", 3)).toBe(remark("hello", 3));
  });
});

describe("after a level", () => {
  const market = { offers: [offer(50)], purse: 100, quota: 2850 };
  const next = (run: Partial<RunState>) => nextScene(run as RunState);

  it("goes to the market if there is one (after a boss), else to the upgrades, else on", () => {
    expect(next({ status: "choosing_upgrade", market })).toBe("MarketScene");
    expect(next({ status: "choosing_upgrade", market: null })).toBe("UpgradeScene");
    expect(next({ status: "choosing_upgrade", market: { ...market, offers: [] } })).toBe("MarketScene"); // the only way on leads through it
    expect(next({ status: "playing", market: null })).toBe("GameScene");
    expect(next({ status: "won", market })).toBe("EndingScene"); // after the last boss, before its market
    expect(next({ status: "choosing_upgrade" })).toBe("UpgradeScene"); // an older backend knows no markets
  });
});

it("Enter never leaves while you're about to swap or buy", () => {
  expect([onEnter(true, false), onEnter(true, true), onEnter(false, true), onEnter(false, false)]).toEqual(["swap", "swap", "buy", "leave"]);
});

it("buys and leaves through the backend", async () => {
  const calls: { url: string; body: unknown }[] = [];
  const fakeFetch = (async (url: string, init?: RequestInit) => {
    calls.push({ url, body: init?.body ? JSON.parse(init.body as string) : null });
    return { ok: true, json: async () => ({}) } as Response;
  }) as typeof fetch;
  const api = new GameApi("http://api.test", fakeFetch);
  await api.buy("abc", "quick_reel");
  await api.leaveMarket("abc");
  expect(calls).toEqual([
    { url: "http://api.test/game/runs/abc/market", body: { upgrade_id: "quick_reel" } },
    { url: "http://api.test/game/runs/abc/market/leave", body: null },
  ]);
});
