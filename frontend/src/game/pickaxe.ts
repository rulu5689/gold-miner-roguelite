import { GOLEM_PARTS } from "../art/textures";
import type { BossState, FieldItem } from "./types";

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

export type Arm = "left" | "right";
export const ARMS: readonly Arm[] = ["left", "right"];
/** The boulders of a golem's arm: how far below the joint, and how big, px. */
const ARM_STONES = [
  { down: 6, radius: 38 },
  { down: 59, radius: 28 },
  { down: 114, radius: 38 },
];

/** Where the pickaxe can stick in a golem boss: his arms, but not one that's out already. The first stone of each is the shoulder. */
export function golemArms(boss: BossState, out: readonly [number, number]): { x: number; y: number; radius: number; arm: Arm }[] {
  if (boss.snake || boss.burglar || boss.fossil) return [];
  const { offsetX, offsetY } = GOLEM_PARTS.arm;
  return ARMS.flatMap((arm, i) => (out[i] > 0 ? [] : ARM_STONES.map(({ down, radius }) => ({ x: boss.x + (i ? offsetX : -offsetX), y: boss.y + offsetY + down, radius, arm }))));
}
