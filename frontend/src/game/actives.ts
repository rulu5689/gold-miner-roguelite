import type { HookState } from "../entities/Hook";
import type { ActiveAction } from "./types";

/** Keys for active enhancement slots, in the order they were picked. */
export const ACTIVE_KEYS = ["Q", "W", "E", "R", "T"] as const;

/** What makes no sense once an Old Camera has taken its picture: time is up, and nothing in the ground can be reached. */
const NOT_IN_A_PHOTO: readonly ActiveAction[] = ["add_time", "destroy_carried", "explode_at_hook", "smash_rock", "thunderbolt"];

/**
 * Whether an active can be used right now, given what the hook is doing (`rocks`: how many of the carried
 * items are rocks; `photo`: a photo finish is on).
 */
export function canUseActive(action: ActiveAction, hookState: HookState, carriedCount: number, rocks = 0, photo = false): boolean {
  if (photo && NOT_IN_A_PHOTO.includes(action)) return false;
  switch (action) {
    case "destroy_carried":
      return hookState === "reeling" && carriedCount > 0;
    case "explode_at_hook":
      return hookState !== "swinging";
    case "smelt_carried":
      return rocks > 0;
    case "smash_rock":
    case "thunderbolt":
      return hookState === "swinging";
    default:
      return true;
  }
}
