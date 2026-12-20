/** Shapes mirror the backend schemas (app/schemas). Field names stay snake_case like the API. */

export interface Mineral {
  id: string;
  name: string;
  category: "gold" | "gem" | "chest" | "rock" | "explosive" | "creature" | "hazard" | "crystal" | "pot";
  size: "small" | "medium" | "large" | "huge";
  shape: "circle" | "diamond" | "ruby" | "chest" | "barrel" | "mole" | "mole_gem" | "snake" | "scarab" | "crystal" | "shard" | "pot";
  radius: number;
  weight: number;
  value: number;
  value_max: number | null;
  color: string;
  spawn_weight: number;
  min_level: number;
  explosion_radius: number | null;
  crit_bonus: number;
  spawns: boolean;
  motion: { sway_min: number; sway_max: number; bob: number; speed_min: number; speed_max: number } | null;
  /** Hazards: seconds lost when the hook touches it. */
  bite_seconds: number | null;
  shatter_into: string | null;
  shatter_count: number;
}

/** A creature's path (see game/motion.ts). */
export interface Motion {
  sway: number;
  bob: number;
  speed: number;
  phase: number;
}

export interface Effects {
  reel_speed_mult: number;
  shoot_speed_mult: number;
  grab_radius: number;
  magnet_radius: number;
  capacity: number;
  max_lift_weight: number;
  strength: number;
  crit_chance: number;
  time_bonus: number;
  value_mult: number;
  homing: number;
  vacuum_radius: number;
  drill: number;
  grab_any_size: number;
  curve_radius: number;
  wave: number;
  wall_bounces: number;
  obstacle_bounces: number;
  gravity: number;
  chain_radius: number;
  orbiters: number;
  phase: number;
  loot_eaten: number;
  rock_value_per_weight: number;
  no_crit: number;
}

export type ActiveAction = "destroy_carried" | "add_time" | "boost_reel" | "value_boost" | "explode_at_hook";

/** An enhancement from register 1 (the upgrade pool holds the live ones). */
export interface Upgrade {
  id: string;
  name: string;
  description: string;
  kind: "passive" | "active";
  status: "planned" | "live";
  max_stacks: number;
  effects: Effects;
  action: ActiveAction | null;
  params: Record<string, number>;
  charges: number | null;
  hook_form: string | null;
  min_level: number;
  offer_weight: number;
}

/** A trinket from register 2. */
export interface Trinket {
  id: string;
  name: string;
  description: string;
  rarity: "common" | "rare" | "epic" | "legendary";
  effects: Effects;
}

export interface HookModifiers {
  reel_speed_mult: number;
  shoot_speed_mult: number;
  grab_radius: number;
  magnet_radius: number;
  capacity: number;
  max_lift_weight: number;
  strength: number;
  homing: number;
  vacuum_radius: number;
  drill: number;
  grab_any_size: number;
  curve_radius: number;
  wave: number;
  wall_bounces: number;
  obstacle_bounces: number;
  gravity: number;
  chain_radius: number;
  orbiters: number;
  phase: number;
}

export interface FieldItem {
  id: number;
  mineral_id: string;
  x: number;
  y: number;
  radius: number;
  weight: number;
  value: number;
  motion: Motion | null;
}

export interface RunState {
  run_id: string;
  seed: number;
  level: number;
  money: number;
  target: number;
  time_limit: number;
  status: "playing" | "choosing_upgrade" | "game_over";
  items: FieldItem[];
  upgrades: Record<string, number>;
  trinkets: string[];
  active_charges: Record<string, number>;
  gold_rush_items: number;
  gold_rush_mult: number;
  crit_from_items: number;
  hook: HookModifiers;
  crit_chance: number;
  value_mult: number;
  loot_eaten: number;
  rock_value_per_weight: number;
  crits_disabled: boolean;
  hook_form: string | null;
  upgrade_choices: Upgrade[];
}

export interface CollectResult {
  value: number;
  money: number;
  critical: boolean;
  crit_chance: number;
  gold_rush_items: number;
  eaten: number;
  trinket: Trinket | null;
  hook: HookModifiers;
}

export interface UseActiveResult {
  enhancement_id: string;
  action: ActiveAction;
  params: Record<string, number>;
  charges_left: number;
  destroyed_ids: number[];
  gold_rush_items: number;
}

export interface LevelResult {
  passed: boolean;
  money: number;
  target: number;
  run: RunState;
}
