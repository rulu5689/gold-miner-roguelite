import type { Profile } from "./profile";
import type { TallyData } from "./savedRun";
import type { Achievement } from "./types";

export type StatKind = "sum" | "max" | "distinct";

/**
 * Stats the game reports, and how each adds up within a scope: "sum" counts things, "max" keeps the
 * best value, "distinct" counts different ids seen. Mirrors backend app/schemas/achievement.py STATS
 * (a backend test checks they match).
 */
export const STATS = {
  runs_started: "sum",
  level_reached: "max",
  money_earned: "sum",
  treasure_collected: "sum",
  rocks_collected: "sum",
  diamonds: "sum",
  creatures: "sum",
  pots: "sum",
  chests: "sum",
  crits: "sum",
  throws: "sum",
  haul_value: "max",
  haul_size: "max",
  time_left: "max",
  snake_bites: "sum",
  barrels: "sum",
  blast_rocks: "max",
  crystals: "sum",
  bounces_in_throw: "max",
  lightning: "sum",
  jackpots: "sum",
  trinkets_held: "max",
  transformations_active: "max",
  transformations_seen: "distinct",
  hook_forms: "distinct",
  golem_beaten: "sum",
  snake_beaten: "sum",
  burglar_beaten: "sum",
  rex_beaten: "sum",
  gus_beaten: "sum",
  burst_chain: "max",
  bosses_beaten: "sum",
  boss_time_left: "max",
  matched_bosses: "sum",
  snake_meals: "sum",
  starved_snakes: "sum",
  ss_items: "max",
  companions: "max",
  early_finish: "max",
  lightning_pulls: "sum",
  market_buys: "sum",
  hauls_eaten: "sum",
  photo_saves: "sum",
  went_home: "sum",
  levels_after_win: "max",
} as const satisfies Record<string, StatKind>;

export type Stat = keyof typeof STATS;
type Scope = Achievement["scope"];

/** What beating each boss counts as. */
export const BEATEN: Readonly<Record<string, Stat>> = { rock_golem: "golem_beaten", rock_snake: "snake_beaten", nugget_burglar: "burglar_beaten", king_rex: "rex_beaten", big_gus: "gus_beaten" };

/** One scope's numbers: "sum"/"max" values and "distinct" id sets. */
class Tally {
  values = new Map<string, number>();
  sets = new Map<string, Set<string>>();

  constructor(data?: TallyData) {
    for (const [stat, value] of Object.entries(data?.values ?? {})) this.values.set(stat, value);
    for (const [stat, ids] of Object.entries(data?.sets ?? {})) this.sets.set(stat, new Set(ids));
  }

  data(): TallyData {
    return { values: Object.fromEntries(this.values), sets: Object.fromEntries([...this.sets].map(([stat, ids]) => [stat, [...ids]])) };
  }

  get(stat: string): number {
    return STATS[stat as Stat] === "distinct" ? (this.sets.get(stat)?.size ?? 0) : (this.values.get(stat) ?? 0);
  }
}

export interface Progress {
  /** Current value (lifetime) or best value ever reached in one level / run. */
  value: number;
  goal: number;
  unlocked: boolean;
}

/**
 * Counts what happens in play and unlocks achievements (register 4) when their goals are met.
 * Game code reports events with add / best / see; scenes call startRun, startLevel and levelPassed.
 * Unlocks and lifetime stats go into the profile; `save` writes it (called on unlocks and flush).
 */
export class AchievementTracker {
  private level = new Tally();
  private run = new Tally();
  private readonly live: Achievement[];
  /** While true (practice runs) nothing is counted or unlocked. */
  paused = false;

  constructor(
    defs: readonly Achievement[],
    readonly profile: Profile,
    private readonly save: (profile: Profile) => void,
    private readonly onUnlock: (achievement: Achievement) => void = () => {},
  ) {
    this.live = defs.filter((a) => a.status === "live");
  }

  get definitions(): readonly Achievement[] {
    return this.live;
  }

  startRun(): void {
    this.paused = false;
    this.run = new Tally();
    this.level = new Tally();
    this.add("runs_started");
    this.flush();
  }

  startLevel(): void {
    this.level = new Tally();
  }

  /** The counts of this level and this run, to go on with later. */
  tallies(): { level_tally: TallyData; run_tally: TallyData } {
    return { level_tally: this.level.data(), run_tally: this.run.data() };
  }

  /** Continue a run: go on counting where `tallies` left off. */
  continueRun(saved: { level_tally: TallyData; run_tally: TallyData }): void {
    this.paused = false;
    this.level = new Tally(saved.level_tally);
    this.run = new Tally(saved.run_tally);
  }

  /** Count something ("sum" stats). */
  add(stat: Stat, n = 1): void {
    if (n <= 0 || this.paused) return;
    for (const t of [this.level, this.run]) t.values.set(stat, t.get(stat) + n);
    this.profile.lifetime[stat] = (this.profile.lifetime[stat] ?? 0) + n;
    this.changed(stat);
  }

  /** Report a value; the best one counts ("max" stats). */
  best(stat: Stat, value: number): void {
    if (this.paused) return;
    for (const t of [this.level, this.run]) t.values.set(stat, Math.max(t.get(stat), value));
    this.profile.lifetime[stat] = Math.max(this.profile.lifetime[stat] ?? 0, value);
    this.changed(stat);
  }

  /** Report an id; different ids count ("distinct" stats). */
  see(stat: Stat, id: string): void {
    if (this.paused) return;
    for (const t of [this.level, this.run]) {
      const set = t.sets.get(stat) ?? new Set<string>();
      set.add(id);
      t.sets.set(stat, set);
    }
    const seen = this.profile.seen[stat] ?? [];
    if (!seen.includes(id)) this.profile.seen[stat] = [...seen, id];
    this.changed(stat);
  }

  /** A boss is beaten, with this many seconds left, and with something in use that's made for it (or not). */
  bossBeaten(boss: string, secondsLeft: number, matched: boolean): void {
    this.add("bosses_beaten");
    if (BEATEN[boss]) this.add(BEATEN[boss]);
    this.best("boss_time_left", Math.max(0, secondsLeft));
    if (matched) this.add("matched_bosses");
    if (boss === "rock_snake" && this.level.get("snake_meals") === 0) this.add("starved_snakes");
  }

  /** Remember items the player has owned (for the Items screen). */
  discover(ids: Iterable<string>): void {
    if (this.paused) return;
    for (const id of ids) if (!this.profile.discovered.includes(id)) this.profile.discovered.push(id);
  }

  /** A level was passed: check end-of-level achievements, then save. */
  levelPassed(): void {
    if (this.paused) return;
    for (const a of this.live) {
      if (a.when === "level_passed" && !this.isUnlocked(a.id) && this.met(a, this.tally(a.scope).get(a.stat))) this.unlock(a);
    }
    this.flush();
  }

  flush(): void {
    this.save(this.profile);
  }

  isUnlocked(id: string): boolean {
    return id in this.profile.achievements;
  }

  unlockedIds(): string[] {
    return this.live.filter((a) => this.isUnlocked(a.id)).map((a) => a.id);
  }

  /** For progress bars: lifetime value, or the best ever reached in one level / run. */
  progress(a: Achievement): Progress {
    const value = a.scope === "lifetime" ? this.lifetimeValue(a.stat) : (this.profile.records[`${a.scope}:${a.stat}`] ?? 0);
    return { value, goal: a.goal, unlocked: this.isUnlocked(a.id) };
  }

  private lifetimeValue(stat: string): number {
    return STATS[stat as Stat] === "distinct" ? (this.profile.seen[stat]?.length ?? 0) : (this.profile.lifetime[stat] ?? 0);
  }

  private tally(scope: Scope): Tally | { get: (stat: string) => number } {
    if (scope === "level") return this.level;
    if (scope === "run") return this.run;
    return { get: (stat: string) => this.lifetimeValue(stat) };
  }

  private met(a: Achievement, value: number): boolean {
    return a.compare === "at_most" ? value <= a.goal : value >= a.goal;
  }

  private changed(stat: string): void {
    for (const scope of ["level", "run"] as const) {
      const key = `${scope}:${stat}`;
      this.profile.records[key] = Math.max(this.profile.records[key] ?? 0, this.tally(scope).get(stat));
    }
    for (const a of this.live) {
      if (a.stat !== stat || a.when !== "any" || a.compare !== "at_least" || this.isUnlocked(a.id)) continue;
      if (this.met(a, this.tally(a.scope).get(stat))) this.unlock(a);
    }
  }

  private unlock(a: Achievement): void {
    this.profile.achievements[a.id] = Date.now();
    this.save(this.profile);
    this.onUnlock(a);
  }
}
