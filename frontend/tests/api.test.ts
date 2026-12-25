import { describe, expect, it } from "vitest";
import { GameApi } from "../src/api/game";

describe("GameApi", () => {
  it("posts JSON to the run endpoints", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const fakeFetch = (async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return { ok: true, json: async () => ({ value: 50, money: 50 }) } as Response;
    }) as typeof fetch;

    const res = await new GameApi("http://api.test", fakeFetch).haul("abc", [7, 9]);
    expect(res).toEqual({ value: 50, money: 50 });
    expect(calls[0].url).toBe("http://api.test/game/runs/abc/haul");
    expect(calls[0].init?.method).toBe("POST");
    expect(JSON.parse(calls[0].init?.body as string)).toEqual({ item_ids: [7, 9], haul_size: 2 });
  });

  it("sends the haul size, grabs, gold rain and what the companions do", async () => {
    const calls: { url: string; body: unknown }[] = [];
    const fakeFetch = (async (url: string, init?: RequestInit) => {
      calls.push({ url, body: init?.body ? JSON.parse(init.body as string) : undefined });
      return { ok: true, json: async () => ({}) } as Response;
    }) as typeof fetch;
    const api = new GameApi("http://api.test", fakeFetch);
    await api.haul("abc", [7], 3);
    await api.grab("abc", 8);
    await api.grab("abc", 9, undefined, true);
    await api.goldRain("abc");
    await api.haul("abc", [7], 1, undefined, 8.5);
    await api.companion("abc", "mole", 12);
    expect(calls).toEqual([
      { url: "http://api.test/game/runs/abc/haul", body: { item_ids: [7], haul_size: 3 } },
      { url: "http://api.test/game/runs/abc/grab", body: { item_id: 8, dynamo: false } },
      { url: "http://api.test/game/runs/abc/grab", body: { item_id: 9, dynamo: true } },
      { url: "http://api.test/game/runs/abc/gold-rain", body: undefined },
      { url: "http://api.test/game/runs/abc/haul", body: { item_ids: [7], haul_size: 1, time_left: 8.5 } },
      { url: "http://api.test/game/runs/abc/companion", body: { who: "mole", item_id: 12 } },
    ]);
  });

  it("throws on an error response", async () => {
    const fakeFetch = (async () => ({ ok: false, status: 400, json: async () => ({}) }) as Response) as typeof fetch;
    await expect(new GameApi("http://api.test", fakeFetch).finishLevel("abc")).rejects.toThrow("400");
  });
});
