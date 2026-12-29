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
  // Trajectories (they stack)
  /** Boomerang Line: the path curls with this radius, px (0 = straight). */
  curveRadius: number;
  /** Serpentine Line: wave amplitude in radians (0 = straight). */
  wave: number;
  /** Ricochet: bounces off the side and bottom walls, each aimed at the nearest treasure. */
  wallBounces: number;
  /** Wanderer: bounces off those walls that take no aim; after one the hook flies dead straight. */
  plainBounces: number;
  /** Pinball Claw: bounces off barrels (they blow up) and snakes; rocks are grabbed as usual. */
  obstacleBounces: number;
  /** Gravity Well: turn rate (rad/s) toward heavy treasure. */
  gravity: number;
  /** Chain Hook: after a grab, leap to the nearest item this close, px. */
  chainRadius: number;
  /** ... with this chance (0 to 1), once per throw. */
  chainChance: number;
  /** Orbiting Pebbles: how many pebbles circle the tip. */
  orbiters: number;
  /** Phase Hook: pass through rocks, barrels and snakes. */
  phase: boolean;
  /** Lodestone Core: while reeling, carried items pull small gold within this distance onto them (0 = off). */
  lodestoneRadius: number;
  /** Magnetron: the magnet pulls treasure up to medium size, not just small gold. */
  magnetAll: boolean;
  /** How many items magnets, pebbles and the lodestone may stick to the hook per throw. */
  stickCapacity: number;
  /** Kraken: once a throw, small loot within this many px of the tip gets lashed onto the hook (0 = off). */
  reach: number;
  /** Lead Line: show where the throw would go while aiming. */
  aimLine: boolean;
  /** Sandworm, Kraken: how much the hook squirms while you aim (0 = a steady swing, 1 = a wild one). */
  squirm: number;
  /** Steady Hands: how even the swing is, 0 = it rushes through the middle and lingers at the ends, 1 = the same speed all the way. A swing takes as long either way. */
  evenness: number;
  /** Safety Net: with nothing on it, the hook comes back this much faster (2 = three times as fast). */
  emptyReel: number;
}

export const DEFAULT_HOOK_PARAMS: Readonly<HookParams> = {
  maxAngle: (70 * Math.PI) / 180,
  swingSpeed: (2 * Math.PI) / 2.6,
  shootSpeed: 740,
  reelSpeed: 820,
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
  curveRadius: 0,
  wave: 0,
  wallBounces: 0,
  plainBounces: 0,
  obstacleBounces: 0,
  gravity: 0,
  chainRadius: 0,
  chainChance: 0,
  orbiters: 0,
  phase: false,
  lodestoneRadius: 0,
  magnetAll: false,
  stickCapacity: 0,
  reach: 0,
  aimLine: false,
  squirm: 0,
  evenness: 0,
  emptyReel: 0,
};

/**
 * Serpentine Line barely weaves in a boss fight (radians, instead of 1): at full swing about a third of
 * the throws at a golem hit something other than what you aimed at, and the hook couldn't thread the
 * hole in its armour.
 */
export const BOSS_WAVE = 0.25;

/** Sandworm and Kraken calm down in front of a boss: aiming at one is hard enough (a Kraken won 1 fight in 5 less). */
export const BOSS_SQUIRM = 0.25;

/** The hook for this level: the run's upgrades, with a calmer Serpentine Line and less squirming against a boss. */
export function levelHook(mods: HookModifiers, boss: boolean): HookParams {
  const params = applyModifiers(DEFAULT_HOOK_PARAMS, mods);
  return boss ? { ...params, wave: Math.min(params.wave, BOSS_WAVE), squirm: Math.min(params.squirm, BOSS_SQUIRM) } : params;
}

/** The most even a swing gets: beyond this it turns around too abruptly at the ends. */
const MOST_EVEN = 0.985;

/**
 * Steady Hands: how to swing slower through the middle by this share (0.15 = 15%). First the swing gets more even, which
 * costs no time: it makes up for it at the ends, where it dawdles anyway. Only what that can't do comes off the beat (a
 * hook that is simply slower keeps you waiting longer than the better aim is worth).
 */
export function steadySwing(slower: number): { evenness: number; beat: number } {
  const through = 1 - Math.min(0.9, Math.max(0, slower));
  const middle = (evenness: number) => (evenness > 0 ? evenness / Math.asin(evenness) : 1);
  if (through <= middle(MOST_EVEN)) return { evenness: MOST_EVEN, beat: through / middle(MOST_EVEN) };
  let [low, high] = [0, MOST_EVEN];
  for (let i = 0; i < 30; i++) {
    const half = (low + high) / 2;
    if (middle(half) > through) low = half;
    else high = half;
  }
  return { evenness: low, beat: 1 };
}

/** Harpoon Gun: how fast its shot flies, px/s (a hook that's faster than that stays as fast as it is). */
const HARPOON_SPEED = DEFAULT_HOOK_PARAMS.shootSpeed * 2;

/** Harpoon Gun: one shot flies fast and dead straight, through whatever a Phase Hook goes through. It lifts and carries what the hook does. */
export function harpoonShot(params: Readonly<HookParams>): HookParams {
  return { ...params, shootSpeed: Math.max(params.shootSpeed, HARPOON_SPEED), phase: true, curveRadius: 0, wave: 0, homing: 0, gravity: 0, aimLine: true };
}

/** Applies the backend's upgrade modifiers to the base hook numbers. */
export function applyModifiers(base: Readonly<HookParams>, mods: HookModifiers): HookParams {
  const calm = steadySwing(mods.steady ?? 0);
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
    curveRadius: mods.curve_radius,
    wave: mods.wave,
    wallBounces: mods.wall_bounces,
    plainBounces: mods.plain_bounces,
    obstacleBounces: mods.obstacle_bounces,
    gravity: mods.gravity,
    chainRadius: mods.chain_radius,
    chainChance: mods.chain_chance,
    orbiters: mods.orbiters,
    phase: mods.phase > 0,
    lodestoneRadius: mods.lodestone_radius ?? 0,
    magnetAll: (mods.magnet_all ?? 0) > 0,
    stickCapacity: mods.stick_capacity ?? 0,
    reach: mods.reach ?? 0,
    aimLine: (mods.aim_line ?? 0) > 0,
    squirm: mods.squirm ?? 0,
    evenness: calm.evenness,
    swingSpeed: base.swingSpeed * calm.beat,
    emptyReel: mods.empty_reel ?? 0,
  };
}
