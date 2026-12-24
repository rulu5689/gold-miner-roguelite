import type { RunState } from "./types";

type Loadout = Pick<RunState, "trinkets" | "equipped" | "trinket_slots">;

/** Owned trinkets that aren't in use, in the order found. */
export const inBag = (run: Pick<RunState, "trinkets" | "equipped">): string[] => run.trinkets.filter((id) => !run.equipped.includes(id));

/**
 * What clicking a trinket does. One in use goes back to the bag; one in the bag goes into a free
 * slot. With every slot taken, a bag trinket is `picked` instead, and the next click on one in use
 * swaps the two (clicking the picked one again cancels).
 */
export function clickTrinket(run: Loadout, picked: string | null, id: string): { equipped: string[]; picked: string | null } {
  const { equipped } = run;
  if (equipped.includes(id)) {
    if (picked) return { equipped: equipped.map((t) => (t === id ? picked : t)), picked: null };
    return { equipped: equipped.filter((t) => t !== id), picked: null };
  }
  if (!run.trinkets.includes(id)) return { equipped, picked };
  if (equipped.length < run.trinket_slots) return { equipped: [...equipped, id], picked: null };
  return { equipped, picked: picked === id ? null : id };
}
