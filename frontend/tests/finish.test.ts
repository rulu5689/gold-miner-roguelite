import { expect, it } from "vitest";
import { canFinish } from "../src/game/finish";
import type { BossState } from "../src/game/types";

const run = { status: "playing" as const, boss: null, money: 1350, target: 1350 };

it("a level can be finished early once its target is reached", () => {
  expect(canFinish(run)).toBe(true);
  expect(canFinish({ ...run, money: 1349 })).toBe(false);
});

it("a boss has to be beaten, however rich you are", () => {
  expect(canFinish({ ...run, money: 99999, boss: {} as BossState })).toBe(false);
});

it("only while the level is on", () => {
  expect(canFinish({ ...run, status: "choosing_upgrade" })).toBe(false);
});
