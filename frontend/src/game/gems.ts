import { t } from "../i18n";
import type { GemBonus } from "./types";

export const GEM_COLOR: Record<GemBonus["stat"], string> = { crit_chance: "#ff80ab", reel_speed_mult: "#9be4ff", grab_radius: "#d0b8ff", value_mult: "#ffd54f" };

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

/** The bonuses that a haul made bigger. */
export const grownGems = (before: readonly GemBonus[], after: readonly GemBonus[]): GemBonus[] =>
  after.filter((b) => b.now > (before.find((old) => old.stat === b.stat)?.now ?? 0) + 1e-9);

/** The rows of the pause menu: every kind of gem, but a one-off like King Rex's amber only once you have it. */
export const gemRows = (bonuses: readonly GemBonus[]): GemBonus[] => bonuses.filter((b) => b.count > 0 || b.each < b.cap);
