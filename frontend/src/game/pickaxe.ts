import type { FieldItem } from "./types";

/** Half the width of the path a thrown pickaxe clears, px. */
const PICKAXE_RADIUS = 9;

/** The rock a pickaxe thrown from (x, y) at `angle` (0 = straight down) hits first, or null. */
export function firstRockInLine<T extends Pick<FieldItem, "x" | "y" | "radius">>(x: number, y: number, angle: number, rocks: readonly T[]): T | null {
  const dx = Math.sin(angle);
  const dy = Math.cos(angle);
  let first: T | null = null;
  let nearest = Infinity;
  for (const rock of rocks) {
    const along = (rock.x - x) * dx + (rock.y - y) * dy;
    const aside = Math.abs((rock.x - x) * dy - (rock.y - y) * dx);
    if (along <= 0 || aside > rock.radius + PICKAXE_RADIUS) continue;
    const hit = along - Math.sqrt((rock.radius + PICKAXE_RADIUS) ** 2 - aside ** 2);
    if (hit < nearest) [first, nearest] = [rock, hit];
  }
  return first;
}
