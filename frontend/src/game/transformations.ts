import { t } from "../i18n";
import type { RunState, Transformation, Upgrade } from "./types";

/** A line on an upgrade card. `ready`: this one completes the transformation. */
export interface FamilyLine {
  text: string;
  ready: boolean;
}

/**
 * Transformation progress an upgrade card would make, e.g. "Magnetron 1 → 2/3". Only live
 * transformations the run hasn't reached yet count, and only trinkets in use (not in the bag). Empty when the upgrade belongs to none, or is
 * already owned (another stack adds no new member).
 */
export function familyProgress(upgrade: Upgrade, run: Pick<RunState, "upgrades" | "equipped">, transformations: Transformation[]): FamilyLine[] {
  if ((run.upgrades[upgrade.id] ?? 0) > 0) return [];
  const owned = new Set([...Object.keys(run.upgrades), ...run.equipped]);
  const lines: FamilyLine[] = [];
  for (const { status, members, needs, name } of transformations) {
    if (status !== "live" || !members.includes(upgrade.id)) continue;
    const have = members.filter((m) => owned.has(m)).length;
    if (have >= needs) continue;
    const progress = `${name} ${have} → ${have + 1}/${needs}`;
    const ready = have + 1 >= needs;
    lines.push({ ready, text: ready ? t("{progress}  TRANSFORM!", { progress }) : progress });
  }
  return lines;
}
