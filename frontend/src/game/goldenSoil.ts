/** Golden Soil: which nugget it's working on. The backend checks and does the growing (game_engine.grow). */
import type { FieldItem, Mineral } from "./types";

/** More growths than any level has time for, and the room something that grows needs around it, px (both as in the backend). */
export const GROWTHS_PER_LEVEL = 24;
const GROWING_ROOM = 2;

/** The nugget nearest the surface that can grow, and has room to: a small one, or one that has grown before. */
export function nextToGrow<T extends FieldItem>(field: readonly T[], mineral: (id: string) => Mineral | undefined, small: string): T | null {
  const canGrow = (item: T): boolean => {
    const into = mineral(item.mineral_id)?.grows_into;
    if (!into || item.petrified || item.transmuted || !(item.grown || item.mineral_id === small)) return false;
    const { radius } = mineral(into)!;
    return field.every((o) => o === item || o.motion !== null || Math.hypot(o.x - item.x, o.y - item.y) >= o.radius + radius + GROWING_ROOM);
  };
  return [...field].sort((a, b) => a.y - b.y).find(canGrow) ?? null;
}
