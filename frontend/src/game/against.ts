/** Items that are a match for one boss: what the game says about them (no Phaser, so it can be tested). */

import { language, t } from "../i18n";
import type { Against, BossInfo } from "./types";

type Item = { id: string; name: string; against: Against | null };

/** "the Rock Golem", but "King Rex". Chinese and Japanese need nothing in front. */
export const theBoss = (name: string): string => (language !== "en" || name.startsWith("King ") ? name : `the ${name}`);

/** "Against the Rock Golem: ...", or "" for an item that treats all bosses the same. */
export function matchNote(item: { against: Against | null } | undefined, bosses: readonly Pick<BossInfo, "id" | "name">[]): string {
  if (!item?.against) return "";
  const { boss, effect } = item.against;
  return t("Against {boss}: {effect}.", { boss: theBoss(bosses.find((b) => b.id === boss)?.name ?? boss), effect });
}

/** The items that are a match for this boss. */
export const matchesFor = <T extends Item>(items: Iterable<T>, bossId: string | undefined): T[] =>
  bossId ? [...items].filter((item) => item.against?.boss === bossId) : [];
