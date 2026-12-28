/** Pairs of items that do something extra together (no Phaser, so it can be tested). They're written down on one of the two, always an enhancement. */

import { t } from "../i18n";
import { inBag } from "./trinkets";
import type { RunState, Upgrade } from "./types";

export interface Combo {
  name: string;
  effect: string;
  /** The other item. */
  partner: string;
}

type Item = Pick<Upgrade, "id" | "synergies">;

/** Everything `id` does together with another item, whichever of the two it's written down on. */
export function combosOf(id: string, upgrades: Iterable<Item>): Combo[] {
  const found: Combo[] = [];
  for (const item of upgrades) {
    for (const { partner, name, effect, live } of item.synergies) {
      if (!live) continue;
      if (item.id === id) found.push({ name, effect, partner });
      else if (partner === id) found.push({ name, effect, partner: item.id });
    }
  }
  return found;
}

/** An item's name, with a hint if it's a trinket that waits in the bag: there it does nothing, pairs included. */
export const nameInRun = (run: Pick<RunState, "trinkets" | "equipped">, nameOf: (id: string) => string) => (id: string): string =>
  inBag(run).includes(id) ? t("{item} (in your bag)", { item: nameOf(id) }) : nameOf(id);

/**
 * "Combo with your Deep Diver: ...", a line for each item in `has` that `id` works together with, or "". Two that
 * do the same share a line. `yours`: they are the player's right now, not just known.
 */
export function comboNote(id: string, has: ReadonlySet<string>, upgrades: Iterable<Item>, nameOf: (id: string) => string, yours = true): string {
  const effects = new Map<string, string[]>();
  for (const { partner, effect } of combosOf(id, upgrades)) {
    if (has.has(partner)) effects.set(effect, [...(effects.get(effect) ?? []), nameOf(partner)]);
  }
  return [...effects].map(([effect, items]) => t(yours ? "Combo with your {item}: {effect}." : "Combo with {item}: {effect}.", { item: items.join(" + "), effect })).join("\n");
}
