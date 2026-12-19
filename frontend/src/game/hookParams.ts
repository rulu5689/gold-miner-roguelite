import type { HookModifiers } from "./types";

/** All tunable hook numbers live here. Upgrades change them through `applyModifiers`. */
export interface HookParams {
  /** Max swing angle from straight down, in radians. */
  maxAngle: number;
  /** Swing angular frequency (rad/s of the sine phase). */
  swingSpeed: number;
  /** Outward speed when fired, px/s. */
  shootSpeed: number;
  /** Return speed with nothing attached, px/s. */
  reelSpeed: number;
  /** Higher strength = heavy items slow the reel down less. */
  strength: number;
  /** Extra radius added to an item's own radius when checking a grab, px. */
  grabRadius: number;
  /** Rope length while swinging, px. */
  restLength: number;
  /** Magnetic items within this distance of the tip are pulled in (0 = off). */
  magnetRadius: number;
  /** How many small items one throw can carry. */
  capacity: number;
  /** Items heavier than this cannot be lifted. */
  maxLiftWeight: number;
  /** Turn rate (rad/s) toward treasure ahead of the hook while shooting (0 = off). */
  homing: number;
  /** Black Hole: every liftable item within this distance is pulled in, any size (0 = off). */
  vacuumRadius: number;
  /** Bore Drill: rocks the hook touches are shredded and the hook keeps going. */
  drill: boolean;
  /** Kraken: keeps going after grabbing items of any size, up to capacity. */
  grabAnySize: boolean;
}

export const DEFAULT_HOOK_PARAMS: Readonly<HookParams> = {
  maxAngle: (70 * Math.PI) / 180,
  swingSpeed: (2 * Math.PI) / 2.6,
  shootSpeed: 570,
  reelSpeed: 630,
  strength: 2,
  grabRadius: 6,
  restLength: 44,
  magnetRadius: 0,
  capacity: 1,
  maxLiftWeight: 10,
  homing: 0,
  vacuumRadius: 0,
  drill: false,
  grabAnySize: false,
};

/** Applies the backend's upgrade modifiers to the base hook numbers. */
export function applyModifiers(base: Readonly<HookParams>, mods: HookModifiers): HookParams {
  return {
    ...base,
    reelSpeed: base.reelSpeed * mods.reel_speed_mult,
    shootSpeed: base.shootSpeed * mods.shoot_speed_mult,
    grabRadius: base.grabRadius + mods.grab_radius,
    magnetRadius: mods.magnet_radius,
    capacity: mods.capacity,
    maxLiftWeight: mods.max_lift_weight,
    strength: base.strength + mods.strength,
    homing: base.homing + mods.homing,
    vacuumRadius: mods.vacuum_radius,
    drill: mods.drill > 0,
    grabAnySize: mods.grab_any_size > 0,
  };
}
