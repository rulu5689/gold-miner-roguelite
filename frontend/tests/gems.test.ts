import { describe, expect, it } from "vitest";
import gems from "../../backend/app/data/gems.json";
import { GEM_COLOR, gemLine, gemRows, gemRule, grownGems, isMaxed } from "../src/game/gems";
import type { GemBonus } from "../src/game/types";

type Rule = Omit<GemBonus, "per" | "count" | "now"> & { per?: number };
const rules = gems.bonuses as Rule[];
/** Every bonus with nothing collected, but for these. */
const bonuses = (now: Partial<Record<GemBonus["stat"], number>> = {}): GemBonus[] =>
  rules.map((rule) => ({ per: 1, ...rule, now: now[rule.stat] ?? 0, count: Math.round((now[rule.stat] ?? 0) / rule.each) * (rule.per ?? 1) }));
const of = (list: GemBonus[], stat: GemBonus["stat"]) => list.find((b) => b.stat === stat)!;

describe("Gems that help for the rest of the run", () => {
  it("every bonus has words and a color", () => {
    for (const bonus of bonuses()) {
      expect(gemLine(bonus, bonus.each)).toMatch(/\+\d+(%| px)$/);
      expect(GEM_COLOR[bonus.stat]).toMatch(/^#/);
    }
  });

  it("says what they add up to, how they grow, and when that's all", () => {
    const list = bonuses({ reel_speed_mult: 0.06, grab_radius: 2, crit_chance: 0.3 });
    expect(gemLine(of(list, "reel_speed_mult"), 0.06)).toBe("Reel speed +6%");
    expect(gemRule(of(list, "reel_speed_mult"))).toBe("+2% each, up to +20%");
    expect(gemLine(of(list, "grab_radius"), 2)).toBe("Grab range +2 px");
    expect(gemRule(of(list, "grab_radius"))).toBe("+1 px for every 3, up to +5 px");
    expect(isMaxed(of(list, "crit_chance"))).toBe(true);
    expect(isMaxed({ now: 0.1 + 0.2 - 1e-12, cap: 0.3 })).toBe(true); // (sums of small steps don't come out even)
    expect(gemRule(of(list, "crit_chance"))).toBe("That's the most it gives");
  });

  it("a haul only mentions what grew: not every shard, nothing past the cap", () => {
    const before = bonuses({ crit_chance: 0.3, reel_speed_mult: 0.02, grab_radius: 1 });
    expect(grownGems(before, bonuses({ crit_chance: 0.3, reel_speed_mult: 0.04, grab_radius: 1 })).map((b) => b.stat)).toEqual(["reel_speed_mult"]);
    expect(grownGems(before, before)).toEqual([]);
    expect(grownGems([], bonuses({ crit_chance: 0.03 })).map((b) => b.stat)).toEqual(["crit_chance"]);
  });

  it("the pause menu lists the kinds you find everywhere from the start, King Rex's amber once you have it", () => {
    expect(gemRows(bonuses()).map((b) => b.stat)).toEqual(["crit_chance", "reel_speed_mult", "grab_radius"]);
    expect(gemRows(bonuses({ value_mult: 0.05 }))).toHaveLength(4);
  });
});
