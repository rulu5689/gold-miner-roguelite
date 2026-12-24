import type { HookState } from "../entities/Hook";
import type { ActiveAction } from "./types";

/** Keys for active enhancement slots, in the order they were picked. */
export const ACTIVE_KEYS = ["Q", "W", "E", "R", "T"] as const;

/** Whether an active can be used right now, given what the hook is doing (`rocks`: how many of the carried items are rocks). */
export function canUseActive(action: ActiveAction, hookState: HookState, carriedCount: number, rocks = 0): boolean {
  switch (action) {
    case "destroy_carried":
      return hookState === "reeling" && carriedCount > 0;
    case "explode_at_hook":
      return hookState !== "swinging";
    case "smelt_carried":
      return rocks > 0;
    case "smash_rock":
      return hookState === "swinging";
    default:
      return true;
  }
}
