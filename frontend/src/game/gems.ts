import { t } from "../i18n";
import type { GemBonus } from "./types";

export const GEM_COLOR: Record<GemBonus["stat"], string> = { crit_chance: "#ff80ab", reel_speed_mult: "#9be4ff", grab_radius: "#d0b8ff", value_mult: "#ffd54f" };

/** What to call them. (Nothing else in the game shows a mineral's name.) */
export const GEM_NAME: Record<string, string> = {
  ruby: t("Ruby"),
  diamond: t("Diamond"),
  mole_diamond: t("Diamond Mole"),
  crystal_shard: t("Crystal Shard"),
  rex_amber: t("Warm Amber"),
};

/** 0.06 → "6%", 2 → "2 px". */
const amount = (stat: GemBonus["stat"], n: number): string => (stat === "grab_radius" ? t("{n} px", { n }) : `${Math.round(n * 100)}%`);

/** What a gem bonus does, and how much of it there is: "Reel speed +6%". */
export function gemLine({ stat }: Pick<GemBonus, "stat">, now: number): string {
  const n = amount(stat, now);
  switch (stat) {
    case "crit_chance":
      return t("Critical hits +{n}", { n });
    case "reel_speed_mult":
      return t("Reel speed +{n}", { n });
    case "grab_radius":
      return t("Grab range +{n}", { n });
    case "value_mult":
      return t("All values +{n}", { n });
  }
}

export const isMaxed = (bonus: Pick<GemBonus, "now" | "cap">): boolean => bonus.now >= bonus.cap - 1e-9;

/** How it grows: "+3% each, up to +30%". */
export function gemRule(bonus: GemBonus): string {
  if (isMaxed(bonus)) return t("That's the most it gives");
  const [each, cap] = [amount(bonus.stat, bonus.each), amount(bonus.stat, bonus.cap)];
  return bonus.per > 1 ? t("+{each} for every {per}, up to +{cap}", { each, per: bonus.per, cap }) : t("+{each} each, up to +{cap}", { each, cap });
}

/** A bonus that a haul made bigger, and by how much. */
export type GrownGem = GemBonus & { gained: number };

/** The bonuses that a haul made bigger. */
export const grownGems = (before: readonly GemBonus[], after: readonly GemBonus[]): GrownGem[] =>
  after.map((b) => ({ ...b, gained: b.now - (before.find((old) => old.stat === b.stat)?.now ?? 0) })).filter((b) => b.gained > 1e-9);

/** What a haul's gems just gave: "Critical hits +3%". (What they add up to is in the row of gems under the money.) */
export function gainLine(bonus: GrownGem): string {
  const line = gemLine(bonus, bonus.gained);
  return isMaxed(bonus) ? t("{line} (max)", { line }) : line;
}

/** A gem under the money panel: its picture, what it gives in all, and what it says when you point at it. */
export interface GemBadge {
  stat: GemBonus["stat"];
  gem: string;
  total: string;
  title: string;
  about: string;
}

/** One for every bonus the run has by now. */
export const gemBadges = (bonuses: readonly GemBonus[], noCrits: boolean): GemBadge[] =>
  bonuses
    .filter((b) => b.now > 0 && !(noCrits && b.stat === "crit_chance"))
    .map((b) => ({
      stat: b.stat,
      gem: b.gems[0],
      total: `+${amount(b.stat, b.now)}`,
      title: gemLine(b, b.now),
      about: `${b.gems.map((id) => GEM_NAME[id] ?? id).join(" / ")} ×${b.count}\n${gemRule(b)}\n${t("It lasts the whole run.")}`,
    }));
