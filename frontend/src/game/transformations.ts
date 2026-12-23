import type { RunState, Transformation, Upgrade } from "./types";

/**
 * Transformation progress an upgrade card would make, e.g. "Magnetron 1 → 2/3". Only live
 * transformations the run hasn't reached yet count, and only trinkets in use (not in the bag). Empty when the upgrade belongs to none, or is
 * already owned (another stack adds no new member).
 */
export function familyProgress(upgrade: Upgrade, run: Pick<RunState, "upgrades" | "equipped">, transformations: Transformation[]): string[] {
  if ((run.upgrades[upgrade.id] ?? 0) > 0) return [];
  const owned = new Set([...Object.keys(run.upgrades), ...run.equipped]);
  const lines: string[] = [];
  for (const t of transformations) {
    if (t.status !== "live" || !t.members.includes(upgrade.id)) continue;
    const have = t.members.filter((m) => owned.has(m)).length;
    if (have >= t.needs) continue;
    lines.push(have + 1 >= t.needs ? `${t.name} ${have} → ${t.needs}/${t.needs}  TRANSFORM!` : `${t.name} ${have} → ${have + 1}/${t.needs}`);
  }
  return lines;
}
