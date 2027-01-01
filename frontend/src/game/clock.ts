import type { HookState } from "../entities/Hook";

/**
 * How fast the level's clock runs: 1 is normal, 0.5 half speed. Chronomancer (`slower`, the effect `reel_pauses_timer`)
 * slows it down while treasure is on its way up. Ordinary rocks don't count, and neither does an empty hook.
 */
export function clockRate(slower: number, state: HookState, carried: readonly { homingTarget: boolean; solid: boolean }[]): number {
  if (slower <= 0 || state !== "reeling" || !carried.some((item) => item.homingTarget && !item.solid)) return 1;
  return Math.max(0, 1 - slower);
}
