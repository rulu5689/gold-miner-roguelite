import { describe, expect, it } from "vitest";
import gems from "../../backend/app/data/gems.json";
import minerals from "../../backend/app/data/minerals.json";
import { gainLine, GEM_COLOR, GEM_NAME, gemBadges, gemLine, gemRule, grownGems, isMaxed } from "../src/game/gems";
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

  it("calls every gem what the minerals' data calls it", () => {
    for (const id of rules.flatMap((rule) => rule.gems)) expect(GEM_NAME[id]).toBe((minerals as { id: string; name: string }[]).find((m) => m.id === id)!.name);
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

  it("a haul says what its gems gave, not what you have of it in all", () => {
    const said = (before: Parameters<typeof bonuses>[0], after: Parameters<typeof bonuses>[0]) => grownGems(bonuses(before), bonuses(after)).map(gainLine);
    expect(said({}, { crit_chance: 0.03 })).toEqual(["Critical hits +3%"]);
    expect(said({ crit_chance: 0.09 }, { crit_chance: 0.12 })).toEqual(["Critical hits +3%"]);
    expect(said({ reel_speed_mult: 0.04 }, { reel_speed_mult: 0.08 })).toEqual(["Reel speed +4%"]); // two diamonds in one throw
    expect(said({ grab_radius: 1 }, { grab_radius: 2 })).toEqual(["Grab range +1 px"]);
    expect(said({ crit_chance: 0.27 }, { crit_chance: 0.3 })).toEqual(["Critical hits +3% (max)"]);
    expect(said({ crit_chance: 0.03 }, { crit_chance: 0.06, reel_speed_mult: 0.02 })).toEqual(["Critical hits +3%", "Reel speed +2%"]);
  });

  it("the row under the money shows what every kind adds up to, once it gives something", () => {
    const row = (now: Parameters<typeof bonuses>[0], noCrits = false) => gemBadges(bonuses(now), noCrits);
    expect(row({})).toEqual([]);
    const all = row({ crit_chance: 0.12, reel_speed_mult: 0.04, grab_radius: 5, value_mult: 0.05 });
    expect(all.map((b) => [b.gem, b.total])).toEqual([["ruby", "+12%"], ["diamond", "+4%"], ["crystal_shard", "+5 px"], ["rex_amber", "+5%"]]);
    expect(all[0].title).toBe("Critical hits +12%");
    expect(all[0].about).toBe("Ruby ×4\n+3% each, up to +30%\nIt lasts the whole run.");
    expect(all[1].about).toContain("Diamond / Diamond Mole ×2");
    expect(all[2].about).toContain("That's the most it gives");
    expect(row({ crit_chance: 0.12, reel_speed_mult: 0.04 }, true).map((b) => b.stat)).toEqual(["reel_speed_mult"]); // some items rule out critical hits altogether: no empty promise
  });
});
