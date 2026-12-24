import { describe, expect, it } from "vitest";
import { GameApi } from "../src/api/game";
import { clickTrinket, inBag } from "../src/game/trinkets";

const run = (equipped: string[], bag: string[] = []) => ({ trinkets: [...equipped, ...bag], equipped, trinket_slots: 3 });

describe("clickTrinket", () => {
  it("moves trinkets between the bag and a free slot", () => {
    expect(clickTrinket(run(["a", "b"], ["c"]), null, "c")).toEqual({ equipped: ["a", "b", "c"], picked: null });
    expect(clickTrinket(run(["a", "b"], ["c"]), null, "a")).toEqual({ equipped: ["b"], picked: null });
  });

  it("swaps in two clicks when every slot is taken, keeping the slot's place", () => {
    const full = run(["a", "b", "c"], ["d", "e"]);
    expect(clickTrinket(full, null, "d")).toEqual({ equipped: full.equipped, picked: "d" });
    expect(clickTrinket(full, "d", "b")).toEqual({ equipped: ["a", "d", "c"], picked: null });
  });

  it("lets you change your mind, and never goes over the limit", () => {
    const full = run(["a", "b", "c"], ["d", "e"]);
    expect(clickTrinket(full, "d", "d").picked).toBeNull();
    expect(clickTrinket(full, "d", "e")).toEqual({ equipped: full.equipped, picked: "e" });
    expect(clickTrinket(full, null, "not owned")).toEqual({ equipped: full.equipped, picked: null });
  });
});

it("the bag holds what isn't in use", () => {
  expect(inBag(run(["a"], ["b"]))).toEqual(["b"]);
});

it("sends the whole loadout to the backend", async () => {
  const calls: { url: string; body: unknown }[] = [];
  const fakeFetch = (async (url: string, init?: RequestInit) => {
    calls.push({ url, body: JSON.parse(init?.body as string) });
    return { ok: true, json: async () => ({}) } as Response;
  }) as typeof fetch;
  await new GameApi("http://api.test", fakeFetch).equipTrinkets("abc", ["a", "b"]);
  expect(calls).toEqual([{ url: "http://api.test/game/runs/abc/trinkets", body: { trinket_ids: ["a", "b"] } }]);
});
