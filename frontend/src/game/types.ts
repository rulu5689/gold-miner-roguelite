/** Shapes mirror the backend schemas (app/schemas). Field names stay snake_case like the API. */

export interface Mineral {
  id: string;
  name: string;
  /** "boss": a boss's heart (backend app/data/bosses.json). */
  category: "gold" | "gem" | "chest" | "rock" | "explosive" | "creature" | "hazard" | "crystal" | "pot" | "boss";
  size: "small" | "medium" | "large" | "huge";
  shape: "circle" | "diamond" | "ruby" | "chest" | "barrel" | "keg" | "mole" | "mole_gem" | "snake" | "scarab" | "crystal" | "shard" | "pot" | "plate" | "heart" | "stone_scale" | "snake_head" | "goblin" | "idol" | "coins" | "rex_tail" | "rex_rib" | "rex_leg" | "rex_arm" | "rex_jaw" | "rex_skull" | "rex_amber" | "belt_gold" | "belt_rock" | "belt_coal" | "gus_core";
  radius: number;
  weight: number;
  value: number;
  value_max: number | null;
  color: string;
  spawn_weight: number;
  min_level: number;
  explosion_radius: number | null;
  /** A mole with a gem in its paws: it counts as a gem for everything that's about gems. */
  holds_gem: boolean;
  /** Any hook flies straight through it (a powder keg bursts). */
  brittle: boolean;
  spawns: boolean;
  motion: { sway_min: number; sway_max: number; bob: number; speed_min: number; speed_max: number } | null;
  /** Hazards: seconds lost when the hook touches it. */
  bite_seconds: number | null;
  shatter_into: string | null;
  /** Golden Soil: the next size this nugget grows to. */
  grows_into?: string | null;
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
  stick_capacity: number;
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
  plain_bounces: number;
  obstacle_bounces: number;
  gravity: number;
  chain_radius: number;
  chain_chance: number;
  orbiters: number;
  phase: number;
  aim_line: number;
  squirm: number;
  steady: number;
  empty_reel: number;
  crit_mult: number;
  gem_value: number;
  extra_charges: number;
  loot_eaten: number;
  swallow_chance: number;
  rock_value_per_weight: number;
  no_crit: number;
  // Run-level payloads and triggers (see backend app/schemas/upgrade.py)
  blast_on_grab: number;
  transmute_chance: number;
  echo_chance: number;
  time_per_grab: number;
  static_charges: number;
  gem_lightning: number;
  dynamo: number;
  opening_bolts: number;
  conduct: number;
  prism_boost: number;
  fountain_every: number;
  fountain_count: number;
  big_haul_bonus: number;
  hot_streak: number;
  momentum: number;
  momentum_max: number;
  tithe: number;
  crit_refill: number;
  knockout: number;
  jackpot_mult: number;
  scrap_baron: number;
  heirloom_bonus: number;
  gold_rain: number;
  golden_soil: number;
  crystal_regrow: number;
  mimic_rocks: number;
  blast_mult: number;
  blast_gold: number;
  time_per_1000: number;
  reel_pauses_timer: number;
  lodestone_radius: number;
  magnet_all: number;
  reach: number;
  melt_rocks: number;
  bounty: number;
  lucky_seven: number;
  idol: number;
  interest: number;
  rush_bonus: number;
  buzzer: number;
  level_money: number;
  rock_value: number;
  blast_pay: number;
  first_crit: number;
  deep_value: number;
  mixed_bag: number;
  flip_win: number;
  flip_loss: number;
  chest_gold: number;
  extra_cards: number;
  insurance: number;
  rock_shrink: number;
  rock_lighten: number;
  time_per_rock: number;
  photo_finish: number;
  second_wind: number;
  bite_proof: number;
  charm_snakes: number;
  creature_slow: number;
  creature_value: number;
  mole: number;
  /** Mole Sapper: px a treasure is pushed toward the winch. */
  sapper: number;
  golem: number;
  storm_cloud: number;
  goose_every: number;
  magpie: number;
  mule_loads: number;
  companion_speed: number;
  // Against one boss
  crack_plates: number;
  pin_tail: number;
  confuse_every: number;
  confuse_seconds: number;
  bait_every: number;
  fetch_bones: number;
  rope_snap: number;
  burst_reach: number;
}

/** What an item does to one boss in particular, on top of its normal effect. */
export interface Against {
  /** Boss id. */
  boss: string;
  /** A hint that something is up, not what. */
  effect: string;
}

export type ActiveAction = "destroy_carried" | "add_time" | "boost_reel" | "slow_swing" | "harpoon" | "value_boost" | "explode_at_hook" | "smelt_carried" | "smash_rock" | "thunderbolt" | "deliver_tnt" | "quake" | "random_pull";

/** How strong an item is, from B to SS: the stronger, the rarer. */
export type Grade = "B" | "A" | "S" | "SS";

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
  grade: Grade;
  against: Against | null;
  synergies: Synergy[];
}

/** What an item does together with another one. */
export interface Synergy {
  /** The other item: an enhancement or a trinket. */
  partner: string;
  name: string;
  effect: string;
  /** False: only an idea so far. */
  live: boolean;
}

/** A trinket from register 2. */
export interface Trinket {
  id: string;
  name: string;
  description: string;
  grade: Grade;
  effects: Effects;
  /** Achievement that adds this trinket to the drop pool (null = always in it). */
  unlocked_by: string | null;
  /** The boss that drops it when it's beaten (null = found in chests). */
  dropped_by: string | null;
  against: Against | null;
}

/** An achievement from register 4 (see game/achievements.ts for how stats are counted). */
export interface Achievement {
  id: string;
  name: string;
  description: string;
  category: "progress" | "skill" | "build" | "boss" | "fun";
  status: "planned" | "live";
  stat: string;
  scope: "level" | "run" | "lifetime";
  goal: number;
  compare: "at_least" | "at_most";
  when: "any" | "level_passed";
  hidden: boolean;
  reward: string;
}

export interface HookModifiers {
  reel_speed_mult: number;
  shoot_speed_mult: number;
  grab_radius: number;
  magnet_radius: number;
  stick_capacity: number;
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
  plain_bounces: number;
  obstacle_bounces: number;
  gravity: number;
  chain_radius: number;
  chain_chance: number;
  orbiters: number;
  phase: number;
  lodestone_radius: number;
  magnet_all: number;
  reach: number;
  aim_line: number;
  squirm: number;
  steady: number;
  empty_reel: number;
}

/** A transformation from register 3: own `needs` of its members and you transform. */
export interface Transformation {
  id: string;
  name: string;
  family: string;
  members: string[];
  needs: number;
  description: string;
  status: "planned" | "live";
  effects: Effects;
}

/** What one kind of gem does for the rest of a run: `each` for every `per` of `gems`, up to `cap` (backend app/data/gems.json). */
export interface GemBonus {
  stat: "crit_chance" | "reel_speed_mult" | "grab_radius" | "value_mult";
  gems: string[];
  each: number;
  per: number;
  cap: number;
  /** How many were brought home, and what that adds up to. */
  count: number;
  now: number;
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
  /** Crystal shards: the crystal they broke from. */
  parent_id?: number | null;
  /** Turned to stone by Alchemist's Touch: worth (and counts as) a rock. */
  petrified?: boolean;
  /** Turned to gold by the Smelter: no longer counts as a rock. */
  smelted?: boolean;
  /** Turned into a gem by Alchemist's Touch. */
  transmuted?: boolean;
  /** Golden Soil has it: it keeps growing until it's brought home. */
  grown?: boolean;
  /** Rides on a boss snake, this far behind its head along the path (0 = the head). */
  behind?: number | null;
  /** On a furnace's belt: the rock this piece of gold was made of, whose place in the row it takes. */
  replaces?: number | null;
  /** On a boss fossil: which place on its skeleton it's in (a BoneSlot id, "skull" or "belly"). None once it's off. */
  bone?: string | null;
  /** Something lifted it out of the lowest third of the ground: for a Deep Diver it still counts as deep. */
  from_deep?: boolean;
  /** Rock Hammer cracked this golem plate: it crumbles when the hook touches it. */
  cracked?: boolean;
}

/** One ring of a boss's armour plates, or one stretch of stones along a snake. */
export interface PlateLayer {
  /** Mineral id of this layer's plates. */
  plate: string;
  plates: number;
  /** Rings: distance from the heart. */
  ring_radius: number;
  /** Snakes: length of body each stone takes up. */
  spacing: number;
}

/** A furnace boss's conveyor belt (backend schemas/boss.py BeltState). See game/belt.ts. */
export interface BeltState {
  /** Mineral ids of what it carries, and which of them is coal (it takes its neighbours along). */
  loads: string[];
  coal: string;
  /** Pieces on it at the start; neighbours are `spacing` px apart. */
  pieces: number;
  spacing: number;
  /** Where the middle of a piece goes: from the pit to the tunnel, and (after `tunnel` px out of sight) from there to the furnace. */
  path: [number, number][];
  tunnel: number;
  mirrored: boolean;
  /** How far the belt had run when the backend last heard. */
  travelled: number;
  /** px/s, and what pulling the lever does to that for a while. */
  speed: number;
  hurry_mult: number;
  hurry_seconds: number;
  /** Pieces behind a gap roll up this fast, px/s. */
  roll_speed: number;
  /** Bursting rock jams the belt for this long, seconds. */
  jam_seconds: number;
}

/** A boss snake: the closed loop it slides along (evenly spaced points) and how it moves. See game/snake.ts. */
export interface SnakeState {
  path: [number, number][];
  path_step: number;
  /** How far the head had slid along the path when the backend last heard. */
  travelled: number;
  /** px/s along the path. */
  speed: number;
  head_gap: number;
  dash_mult: number;
  dash_seconds: number;
  stagger_mult: number;
  /** Stones behind a gap slide forward this many px for every px the snake travels, so it gets shorter. */
  close_up: number;
  /** Mineral ids of the rocks it swallows (each makes it a stone longer, up to its full length). */
  eats: string[];
}

/** A boss burglar (backend schemas/boss.py BurglarState): the goblin running from burrow to burrow. */
export interface BurglarState {
  speed: number;
  tired_mult: number;
  flee_mult: number;
  peek_seconds: number;
  stuff_seconds: number;
  /** Loot in his sack now (mineral ids), and the most he can carry. */
  sack: string[];
  sack_max: number;
  /** His burrows. */
  holes: [number, number][];
  /** Out of a burrow, to a stop, into another burrow. */
  route: [number, number][];
  /** The nugget he's after (item id). */
  target: number | null;
  /** How far along the route he is, px. */
  travelled: number;
  /** He stays this many times as long at the stop of this heist (more than 1: Loose Change is lying there). */
  linger: number;
}

/** Where one bone sits on a boss fossil, measured from its hip while it faces right (world px). */
export interface BoneSlot {
  id: string;
  part: "tail" | "rib" | "leg" | "arm" | "jaw";
  /** Mineral id of the bone that belongs here. */
  bone: string;
  x: number;
  y: number;
  turn: number;
  scale: number;
}

/** What a boss fossil turns into once only these parts are left on it (backend schemas/boss.py FossilForm). */
export interface FossilForm {
  kind: "frog" | "dragon" | "crab";
  parts: BoneSlot["part"][];
  /** Where each of its bones sits, from its skull while it faces right (px); a dragon's: this far behind it along its path. */
  seats: Record<string, [number, number]>;
  speed: number;
  /** With its last bone it still has this share of its speed. */
  slowest: number;
  rest_seconds: number;
  /** Frog and crab: the height of its skull at a stop. */
  height: number;
  /** Frog: how high it leaps, as a share of the distance. */
  leap: number;
  /** Dragon: its amber flies this far ahead of it; without that it's lost for a while, and stops every `stride` px. */
  treasure_ahead: number;
  lost_seconds: number;
  stride: number;
  pinch_reach: number;
}

/** ...and the way it goes: a closed loop of points. See game/fossilForms.ts. */
export interface FormState extends FossilForm {
  path: [number, number][];
  /** How far the fossil had travelled when it changed, and which way it faced (1 = right). */
  since: number;
  facing: 1 | -1;
}

/** A boss fossil (backend schemas/boss.py FossilState): a skeleton that walks up and down. See game/fossil.ts. */
export interface FossilState {
  /** What it can turn into, and what it has turned into. */
  forms: FossilForm[];
  form: FormState | null;
  speed: number;
  limp_mult: number;
  stride: number;
  rest_seconds: number;
  left: number;
  right: number;
  hip_y: number;
  sit_drop: number;
  bones: BoneSlot[];
  skull: [number, number];
  treasure: string;
  treasure_at: [number, number];
  /** The treasure can be taken once this many ribs or fewer are on. */
  treasure_ribs: number;
  /** A bone it wears takes this long to tear off, per unit of weight and divided by the winch's strength. */
  tear_seconds: number;
  /** Loose bones this near (sideways) it pulls back on. */
  rebuild_reach: number;
  warning_seconds: number;
  sweep_reach: number;
  bite_reach: number;
  /** How long his jaws stay open for a rope, and how long he holds on to it. */
  bite_patience: number;
  bite_seconds: number;
  /** Where on its beat it started, and how far it has walked since, px. */
  start: number;
  travelled: number;
}

/**
 * The boss on a boss level. Plates (rocks) guard its heart, which can be taken once few are left: in rings
 * around it, or (with `snake`) in a row behind it, the heart being the snake's head. With
 * `burglar` the heart is the goblin and what guards him is the loot in his sack (no layers). With `fossil`
 * the heart is the skull of a skeleton, guarded by its own bones (no layers). With `belt` it's the core of a
 * furnace, guarded by what a conveyor belt feeds it (no layers).
 */
export interface BossState {
  id: string;
  name: string;
  /** Where the heart is. */
  x: number;
  y: number;
  /** Mineral id of the heart. */
  heart: string;
  /** The armour at the start of the level, outermost layer first. */
  layers: PlateLayer[];
  /** The heart can be lifted once this many plates or fewer are left (rings: on the innermost layer). */
  expose_at: number;
  snake: SnakeState | null;
  burglar: BurglarState | null;
  fossil: FossilState | null;
  belt: BeltState | null;
  /** Seconds between attacks (burglars: in hiding between heists). */
  action_every: number;
  actions_done: number;
  /** Golem: how many attacks its left and right arm still sit out, with a pickaxe in the shoulder. */
  arms_out: [number, number];
  defeated: boolean;
}

/** A boss from the backend's app/data/bosses.json (for the practice menu). */
export interface BossInfo {
  id: string;
  name: string;
  blurb: string;
  levels: number[];
  /** The item that wins the fight. */
  heart: string;
}

export interface BossActionResult {
  action: "throw" | "slam" | "regrow" | "barrels" | "rocks" | "dash" | "heist" | "stomp" | "sweep" | "bite" | "pinch" | "pinned" | "helpless" | "lever" | "none";
  spawned: FieldItem[];
  burglar: BurglarState | null;
  arms_out: [number, number];
}

/** What a blast, a hit on a burglar or his theft did. */
export interface BlastResult {
  destroyed_ids: number[];
  spawned: FieldItem[];
  /** Demolition Expert: what the blast paid, and the money after it. */
  paid: number;
  money: number;
  /** One more rock: what's in the pot now. */
  pot: number;
  /** The burglar on this level after it (his sack may have changed). */
  burglar: BurglarState | null;
}

/** One more rock: the extra throws of this level (backend app/schemas/cave_in.py). */
export interface RoofState {
  throws: number;
  /** What they brought back: yours once you cash out. */
  pot: number;
  /** Whatever arrives now pays this many times as much. */
  pay: number;
  next_pay: number;
  next_risk: number;
  /** The roof fell in, and `lost` was in the pot. */
  fallen: boolean;
  lost: number;
}

/** Whether the roof holds until the hook is home. */
export interface RoofAnswer {
  roof: RoofState;
  /** The chance this throw had of bringing it down, its load included. */
  risk: number;
  holds: boolean;
  /** If not: how far up the hook is then, as a share of its way home. */
  at: number;
}

export interface RunState {
  run_id: string;
  /** The boss on this level, if it's a boss level. */
  boss: BossState | null;
  /** A practice run: one chosen level (doesn't count toward achievements). */
  practice: boolean;
  /** This level's theme (backend app/data/setpieces.json): id, name, one-line description. */
  archetype: string;
  archetype_name: string;
  archetype_blurb: string;
  /** Achievements unlocked when the run started. */
  unlocked: string[];
  seed: number;
  level: number;
  money: number;
  target: number;
  time_limit: number;
  /** "won": the last boss is beaten, and you can go home or dig on. */
  status: "playing" | "choosing_upgrade" | "won" | "game_over";
  /** The last boss is beaten: this run counts as won, whatever happens after that. */
  won: boolean;
  /** Gold Rain Totem: rains so far this level. */
  rains: number;
  /** Golden Soil: growths so far this level. */
  growths: number;
  items: FieldItem[];
  upgrades: Record<string, number>;
  /** Trinkets owned, in the order found. */
  trinkets: string[];
  /** The ones that take effect (at most `trinket_slots`); the rest are in the bag. */
  equipped: string[];
  trinket_slots: number;
  /** The most a run can hold, in use or in the bag. */
  max_trinkets: number;
  /** The active enhancement (a run holds one at most) and its uses left. */
  active_charges: Record<string, number>;
  /** Mixed Bag: the different kinds of things brought back in a row so far. */
  kinds: string[];
  gold_rush_items: number;
  gold_rush_mult: number;
  /** What the gems brought home add up to (each kind helps for the rest of the run). */
  gem_bonuses: GemBonus[];
  hook: HookModifiers;
  crit_chance: number;
  value_mult: number;
  loot_eaten: number;
  rock_value_per_weight: number;
  crits_disabled: boolean;
  hook_form: string | null;
  effects: Effects;
  /** Active transformations (register 3 ids). */
  transformations: string[];
  static_charge: number;
  /** Dynamo: the weight brought back since its last bolt (it stops when it's full). */
  dynamo: number;
  shrine: number;
  /** Items brought back in the whole run (Lucky Seven, Golden Goose). */
  hauls: number;
  /** Bounty Board: the item that's wanted on this level. */
  bounty_id: number | null;
  /** Something was brought back on this level already. */
  first_haul_done: boolean;
  upgrade_choices: Upgrade[];
  /** Open after a boss is beaten, until the upgrade is chosen. */
  market: Market | null;
  /** One more rock: the extra throws after the clock has run out (null: not there yet). */
  roof: RoofState | null;
}

export interface MarketOffer {
  upgrade: Upgrade;
  price: number;
  sold: boolean;
}

/** Random enhancements at random prices (backend app/engine/market.py). */
export interface Market {
  offers: MarketOffer[];
  /** What can be spent here. */
  purse: number;
  /** What the next level asks for at most, whatever is spent. */
  quota: number;
}

export interface CollectResult {
  value: number;
  money: number;
  /** One more rock: what's in the pot now. */
  pot: number;
  critical: boolean;
  crit_chance: number;
  gold_rush_items: number;
  eaten: number;
  /** The Sandworm ate this whole throw: `eaten` is what it was worth. */
  swallowed: boolean;
  trinket: Trinket | null;
  /** The trinkets in use now. */
  equipped: string[];
  hook: HookModifiers;
  spawned: FieldItem[];
  destroyed_ids: number[];
  /** Dynamite Belt found mid-level: your active gained this many uses. */
  charges_added: number;
  refilled: string | null;
  hot: boolean;
  /** Dynamo: how full it is now. */
  dynamo: number;
  bonus: number;
  bonus_reason: string;
  /** Hourglass Sand: seconds to add to the clock. */
  time_bonus: number;
  /** Lucky Seven: it paid triple, `bonus` included. */
  lucky: boolean;
  hauls: number;
  /** Buzzer Beater: home in the last seconds, so it paid double. */
  buzzer: boolean;
  /** The treasure on the Bounty Board. */
  bounty: boolean;
  /** Gambler's Coin: how it fell for this item ("": there's no coin). */
  coin: "" | "heads" | "tails";
  /** Mixed Bag: the different kinds in a row so far. */
  kinds: string[];
  gem_bonuses: GemBonus[];
  shrine: number;
  /** This was the boss's heart: the boss is defeated and the level is won. */
  boss_defeated: boolean;
  transformations: string[];
  effects: Effects;
}

/** What a throw paid: one entry per item, each with the run right after it. */
export interface HaulResult {
  items: (CollectResult & { item_id: number })[];
}

export interface GrabResult {
  item_id: number;
  value: number;
  transmuted: boolean;
  /** Alchemist's Touch turned it to stone (worth a rock now). */
  petrified: boolean;
  echoed: boolean;
  lightning: boolean;
  static_charge: number;
  /** Dynamo: how full it is now (empty, if it let go). */
  dynamo: number;
  time_bonus: number;
  destroyed_ids: number[];
  spawned: FieldItem[];
  /** Item id -> new value (Prism Claw). JSON object keys are strings. */
  boosted: Record<string, number>;
  /** Rock Hammer: plates that cracked. */
  cracked_ids: number[];
  paid: number;
  money: number;
  /** One more rock: what's in the pot now. */
  pot: number;
  burglar: BurglarState | null;
}

export interface UseActiveResult {
  enhancement_id: string;
  action: ActiveAction;
  params: Record<string, number>;
  charges_left: number;
  destroyed_ids: number[];
  spawned: FieldItem[];
  gold_rush_items: number;
  /** Smelter: item id -> new value. */
  revalued: Record<string, number>;
  /** Seismograph: where the items lie now that the quake moved: item id -> [x, y]. */
  moved: Record<string, [number, number]>;
  /** Lucky Dip: the item it came up with. */
  picked: number | null;
  paid: number;
  money: number;
  /** One more rock: what's in the pot now. */
  pot: number;
  burglar: BurglarState | null;
}

/** What a companion did: the mole's or magpie's nugget paid `value`, the golem left `spawned` behind, the pup has a bone to chew on. */
export interface CompanionResult {
  who: "mole" | "magpie" | "golem" | "pup" | "sapper";
  item_id: number;
  value: number;
  money: number;
  /** One more rock: what's in the pot now. */
  pot: number;
  spawned: FieldItem[];
  /** Where the sapper left the treasure (null: there was no room). */
  moved: [number, number] | null;
}

export interface LevelResult {
  passed: boolean;
  money: number;
  target: number;
  run: RunState;
  shrine_trinket: Trinket | null;
  heirloom: number;
  /** Interest: earned on your money at the end of the level. */
  interest: number;
  /** The Insurance Policy paid this much to reach the target (`money` is what you had without it). */
  insured: number;
  /** A boss level: the boss's name and whether it was beaten. */
  boss_name: string;
  boss_defeated: boolean;
  /** One more rock: the pot you cashed out (already in `money`), or what was in it when the roof fell in. */
  pot: number;
  pot_lost: number;
  caved_in: boolean;
}

/** A level theme (backend app/data/setpieces.json archetypes). */
export interface Theme {
  id: string;
  name: string;
  blurb: string;
  min_level: number;
}

/** The level plan (backend app/data/levels.json): fixed quotas per level. */
export interface LevelPlan {
  /** Beating the boss of this level wins the run. */
  ending_after: number | null;
  levels: { level: number; quota: number; abundance: number; target_seconds: number }[];
  quota_growth: number;
  field_growth: number;
  tolerance: number;
}

export interface PracticeRequest {
  level: number;
  archetype: string | null;
  build: "typical" | "matched" | "none";
}
