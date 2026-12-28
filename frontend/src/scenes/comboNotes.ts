import type Phaser from "phaser";
import { comboNote, nameInRun } from "../game/combos";
import type { RunState, Trinket, Upgrade } from "../game/types";

/** What any item would do together with the ones this run has ("" for most). */
export function comboNotes(registry: Phaser.Data.DataManager, run: RunState): (id: string) => string {
  const upgrades = (registry.get("upgrades") as Upgrade[] | undefined) ?? [];
  const trinkets = (registry.get("trinkets") as Trinket[] | undefined) ?? [];
  const names = new Map([...upgrades, ...trinkets].map(({ id, name }) => [id, name]));
  const has = new Set([...Object.keys(run.upgrades), ...run.trinkets]);
  return (id) => comboNote(id, has, upgrades, nameInRun(run, (partner) => names.get(partner) ?? partner));
}
