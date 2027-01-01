import type { HookState } from "../entities/Hook";
import type { ActiveAction, Upgrade } from "./types";

/** The key for the active enhancement. A run holds one at a time. */
export const ACTIVE_KEY = "Q";

/** What makes no sense once an Old Camera has taken its picture: time is up, and nothing in the ground can be reached. */
const NOT_IN_A_PHOTO: readonly ActiveAction[] = ["add_time", "slow_swing", "harpoon", "destroy_carried", "explode_at_hook", "smash_rock", "thunderbolt", "deliver_tnt", "quake", "random_pull"];

/**
 * Whether an active can be used right now, given what the hook is doing (`rocks`: how many of the carried
 * items are rocks; `photo`: a photo finish is on; `primed`: one has been used and is waiting for the next throw;
 * `overtime`: the clock has run out for good, and only extra throws are left).
 */
export function canUseActive(action: ActiveAction, hookState: HookState, carriedCount: number, rocks = 0, photo = false, primed = false, overtime = false): boolean {
  if (overtime && action === "add_time") return false;
  if (photo && NOT_IN_A_PHOTO.includes(action)) return false;
  switch (action) {
    case "destroy_carried":
      return hookState === "reeling" && carriedCount > 0;
    case "explode_at_hook":
      return hookState !== "swinging";
    case "smelt_carried":
      return rocks > 0;
    case "slow_swing":
    case "harpoon":
      return hookState === "swinging" && !primed;
    case "smash_rock":
    case "thunderbolt":
      return hookState === "swinging";
    default:
      return true;
  }
}

/** The active that would have to go if you took `upgrade`, and how many levels of it you have. Null: nothing would. */
export function replacedActive(upgrade: Pick<Upgrade, "id" | "kind">, owned: Readonly<Record<string, number>>, upgrades: Iterable<Pick<Upgrade, "id" | "kind" | "name">>): { name: string; levels: number } | null {
  if (upgrade.kind !== "active") return null;
  for (const { id, kind, name } of upgrades) if (kind === "active" && id !== upgrade.id && (owned[id] ?? 0) > 0) return { name, levels: owned[id] };
  return null;
}
