import type { BossState, PlateLayer } from "./types";

/** The layer that covers the heart (layers go from the outermost to the innermost). */
export const innerLayer = (boss: BossState): PlateLayer => boss.layers[boss.layers.length - 1];

/** Distance of the outermost plates from the heart. */
export const bossRadius = (boss: BossState): number => boss.layers[0].ring_radius;

export const isPlate = (boss: BossState | null, item: { mineral_id: string }): boolean =>
  boss !== null && boss.layers.some((layer) => layer.plate === item.mineral_id);

/**
 * Obstacles that Pinball Claw bounces off and Phase Hook passes through. Phase Hook does catch a
 * boss's plates: otherwise it could never strip them, and the level couldn't be won.
 */
export function isSolid(category: string, plate: boolean, phase: boolean): boolean {
  if (plate && phase) return false;
  return category === "rock" || category === "explosive" || category === "hazard";
}

/** Boss level goal: how many inner plates are off, out of how many must go. */
export function stripProgress(boss: BossState, innerLeft: number): { stripped: number; toStrip: number } {
  const inner = innerLayer(boss);
  const toStrip = inner.plates - boss.expose_at;
  return { stripped: Math.min(toStrip, Math.max(0, inner.plates - innerLeft)), toStrip };
}
