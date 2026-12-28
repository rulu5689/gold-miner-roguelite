import type { Upgrade } from "./types";

/** S and SS enhancements you don't have yet are offered once: pass on one, and it's gone for the rest of the run (game_engine.OFFERED_ONCE). */
export const offeredOnce = ({ id, grade }: Upgrade, owned: Record<string, number>): boolean => (grade === "S" || grade === "SS") && !owned[id];
