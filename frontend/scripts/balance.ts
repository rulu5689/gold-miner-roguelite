/**
 * Balance simulator: a bot plays backend-generated levels with the real Hook class.
 *
 *   cd backend && python -m app.balance_export ../frontend/balance-input.json
 *   cd frontend && npm run balance -- balance-input.json
 *
 * For every throw the bot test-fires its most promising targets on a copy of the field and picks the
 * best money per second (including the wait for the swing to line up). Money follows the backend
 * rules, using expected values: crit = x(1 + chance * extra), chests = 70% of their gold (about 30% are trinkets on average; fewer as a run collects them).
 * Creatures move on their real paths and the bot aims where they are (it doesn't lead them). Snakes
 * bite (time lost); crystals shatter into shards around them (positions approximated; the backend
 * picks the real ones). Lightning strikes as in the game, but the bot doesn't plan with it (only with Chain
 * Lightning). Of the active enhancements only Thunderbolt is simulated: used up as soon as the level starts.
 *
 * Skill (3rd argument): "human" (default) aims with a small random error and takes time to decide;
 * "perfect" aims exactly and instantly. The random draws are the same for every build.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { Hook, type Grabbable } from "../src/entities/Hook";
import { applyModifiers, DEFAULT_HOOK_PARAMS, type HookParams } from "../src/game/hookParams";
import { GAME_HEIGHT, GAME_WIDTH } from "../src/config";
import { HOOK_ORIGIN } from "../src/game/layout";
import { bestAround, boltPath, leapFrom, MAX_PULLS, nearestFirst, underCloud } from "../src/game/lightning";
import { motionAt } from "../src/game/motion";
import type { FieldItem, HookModifiers, Mineral } from "../src/game/types";

// Same world as the game (and the backend's level generator).
const WIDTH = GAME_WIDTH;
const HEIGHT = GAME_HEIGHT;
const ORIGIN = HOOK_ORIGIN;
const DT = 1 / 60;
const CANDIDATES = 8;
const CHEST_GOLD_SHARE = 0.7;
/** A level where the quota was never reached counts as this many seconds (60 s + 30 s penalty). */
const MISS_SECONDS = 90;
const SKILL = (process.argv[3] ?? "human") as "human" | "perfect";
/**
 * A person decides to fire this long before the hook gets there, going by how fast it's swinging right now.
 * On a steady swing that works out; a squirming hook (Sandworm, Kraken) may surge or slacken in the meantime.
 */
const LOOK_AHEAD = 0.2;
/** Human mode: aim error (std dev, radians; `--aim 0.08` for a shakier hand) and thinking time per throw (seconds). */
const AIM_ERROR = process.argv.includes("--aim") ? Number(process.argv[process.argv.indexOf("--aim") + 1]) : 0.04;
const REACTION = 0.4;

function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rand: () => number): number {
  return Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
}

interface RunEffects {
  crit_chance: number;
  crit_mult: number;
  value_mult: number;
  gem_value: number;
  loot_eaten: number;
  swallow_chance: number;
  rock_value_per_weight: number;
  echo_chance: number;
  static_charges: number;
  gem_lightning: number;
  dynamo: number;
  opening_bolts: number;
  conduct: number;
  storm_cloud: number;
  /** Uses per level. */
  thunderbolts: number;
  time_limit: number;
}
/** Lightning that jumped during this throw. */
interface Throw {
  pulled: number;
  gemJumped: boolean;
  conducted: boolean;
}
interface Build {
  name: string;
  group: string;
  hook: HookModifiers;
  run: RunEffects;
  /** "Typical run": a different set of upgrades for each level. */
  per_level?: Record<string, { hook: HookModifiers; run: RunEffects }>;
}
interface Level {
  seed: number;
  level: number;
  quota: number;
  items: FieldItem[];
}
interface Input {
  /** Echo Grab copies gems, chests and anything worth at least this much. */
  high_value: number;
  minerals: Mineral[];
  builds: Build[];
  levels: Level[];
}
type SimItem = FieldItem & Grabbable & { mineral: Mineral; home?: { x: number; y: number } };
/** A crystal is worth hitting for what its shards will pay later; the bot counts this share of it. */
const CRYSTAL_TARGET_SHARE = 0.6;
const TREASURE = new Set(["gold", "gem", "chest", "creature", "crystal", "pot"]);
/** Lightning: what it can pull onto the hook, and when the storm cloud strikes first, seconds. */
const PULLABLE = new Set(["gold", "gem", "chest", "creature", "pot"]);
const FIRST_BOLT = 5;
/** A Thunderbolt takes this long to aim, seconds. */
const BOLT_SECONDS = 1.5;

const input = JSON.parse(readFileSync(process.argv[2] ?? "balance-input.json", "utf-8")) as Input;
const minerals = new Map(input.minerals.map((m) => [m.id, m]));

function toSimItems(items: FieldItem[]): SimItem[] {
  return items.map((item) => {
    const m = minerals.get(item.mineral_id)!;
    return {
      ...item,
      mineral: m,
      home: item.motion ? { x: item.x, y: item.y } : undefined,
      small: m.size === "small",
      magnetic: m.size === "small" && m.category === "gold",
      homingTarget: TREASURE.has(m.category),
      vacuumable: m.category !== "explosive" && m.category !== "hazard",
      drillable: m.category === "rock",
      solid: m.category === "rock" || m.category === "explosive" || m.category === "hazard",
      metal: m.category === "gold",
    };
  });
}

function moveCreatures(items: SimItem[], clock: number): void {
  for (const item of items) {
    if (!item.motion || !item.home) continue;
    const pos = motionAt(item.home.x, item.home.y, item.motion, clock);
    item.x = pos.x;
    item.y = pos.y;
  }
}

/** Expected money for bringing `item` back (mirrors game_engine.collect_item). */
function money(item: SimItem, run: RunEffects): number {
  const m = item.mineral;
  if (m.category === "explosive" || m.category === "hazard" || m.category === "crystal") return 0;
  let base = m.category === "chest" ? item.value * CHEST_GOLD_SHARE : item.value;
  if (m.category === "rock" && run.rock_value_per_weight > 0) base = Math.max(base, run.rock_value_per_weight * item.weight);
  const gem = m.category === "gem" || m.holds_gem ? run.gem_value : 0;
  return base * (1 + run.value_mult + gem) * (1 + run.crit_chance * (1 + run.crit_mult)) * (1 - run.loot_eaten) * (1 - run.swallow_chance);
}

/** A bolt pulls `first` onto the hook, and with Superconductor one more treasure (once per throw). Only so many a throw. */
function pullIn(first: SimItem | null | undefined, hook: Hook<SimItem>, field: { items: SimItem[] }, run: RunEffects, now: Throw): boolean {
  if (!first || now.pulled >= MAX_PULLS) return false;
  const next = now.conducted || now.pulled + 1 >= MAX_PULLS ? null : leapFrom(first, pullable(first, hook, field), run.conduct);
  now.conducted ||= next !== null;
  const pulled = next ? [first, next] : [first];
  now.pulled += pulled.length;
  hook.attach(pulled);
  field.items = field.items.filter((i) => !pulled.includes(i));
  return true;
}

function pullable(from: { x: number; y: number }, hook: Hook<SimItem>, field: { items: SimItem[] }): SimItem[] {
  return nearestFirst(from, field.items, (i) => PULLABLE.has(i.mineral.category) && i.weight <= hook.params.maxLiftWeight);
}

/**
 * Advance one frame at level time `clock` and apply field changes (grabs, drills, barrels, bites,
 * shattering). Returns money delivered, seconds lost to bites, and the value of crystals shattered.
 */
function frame(
  hook: Hook<SimItem>,
  field: { items: SimItem[] },
  run: RunEffects,
  clock: number,
  now: Throw,
): { money: number; weight: number; penalty: number; shattered: number; grabbed: SimItem[] } {
  moveCreatures(field.items, clock);
  const ev = hook.update(DT, field.items);
  const gone = new Set<SimItem>([...ev.grabbed, ...ev.drilled]);
  let penalty = 0;
  let shattered = 0;
  const added: SimItem[] = [];
  for (const snake of ev.grabbed.filter((i) => i.mineral.category === "hazard")) {
    hook.drop([snake]);
    gone.delete(snake); // it stays on the field
    hook.state = "reeling";
    penalty += snake.mineral.bite_seconds ?? 0;
  }
  for (const crystal of ev.grabbed.filter((i) => i.mineral.category === "crystal")) {
    hook.drop([crystal]);
    shattered += crystal.value;
    const shard = minerals.get(crystal.mineral.shatter_into ?? "")!;
    for (let k = 0; k < crystal.mineral.shatter_count; k++) {
      const a = (k / crystal.mineral.shatter_count) * Math.PI * 2;
      added.push(...toSimItems([{ id: -1 - k, mineral_id: shard.id, x: crystal.x + Math.cos(a) * 60, y: crystal.y + Math.sin(a) * 60, radius: shard.radius, weight: shard.weight, value: shard.value, motion: null }]));
    }
  }
  for (const barrel of ev.grabbed.filter((i) => i.mineral.category === "explosive")) {
    hook.drop([barrel]);
    const r = barrel.mineral.explosion_radius ?? 0;
    for (const o of field.items) {
      if (o.mineral.category === "rock" && Math.hypot(o.x - barrel.x, o.y - barrel.y) <= r + o.radius) gone.add(o);
    }
    hook.drop(hook.carried.filter((c) => c.mineral.category === "rock" && Math.hypot(c.x - barrel.x, c.y - barrel.y) <= r + c.radius));
  }
  if (gone.size) field.items = field.items.filter((i) => !gone.has(i));
  if (added.length) field.items = [...field.items, ...added];
  const gem = ev.grabbed.find((i) => i.mineral.category === "gem");
  if (gem && run.gem_lightning > 0 && !now.gemJumped) {
    const [next] = pullable(gem, hook, field).filter((i) => i.mineral.category === "gem");
    if (next && Math.hypot(next.x - gem.x, next.y - gem.y) <= run.gem_lightning) now.gemJumped = pullIn(next, hook, field, run, now);
  }
  return { money: ev.delivered.reduce((sum, i) => sum + money(i, run), 0), weight: ev.delivered.reduce((sum, i) => sum + i.weight, 0), penalty, shattered, grabbed: ev.grabbed };
}

function angleTo(item: { x: number; y: number }): number {
  return Math.atan2(item.x - ORIGIN.x, item.y - ORIGIN.y);
}

/**
 * Where to aim at `item`: for a creature, lead it to where it will be when the hook arrives
 * (like a player would), given the wait for the swing and the hook's flight time.
 */
function aimAngle(item: SimItem, hook: Hook<SimItem>, p: HookParams, clock: number): number {
  if (!item.motion || !item.home) return angleTo(item);
  let angle = angleTo(item);
  for (let k = 0; k < 3; k++) {
    const wait = Math.min(3, waitFor(hook, angle, p));
    const flight = Math.hypot(item.x - ORIGIN.x, item.y - ORIGIN.y) / p.shootSpeed;
    angle = angleTo(motionAt(item.home.x, item.home.y, item.motion, clock + wait + REACTION + flight));
  }
  return angle;
}

/** Seconds until the swing passes `target` (from the hook's current swing phase). */
function waitFor(hook: Hook<SimItem>, target: number, p: HookParams): number {
  let prev = hook.angleIn(0) - target;
  for (let t = 1 / 240; t < (2 * Math.PI) / p.swingSpeed; t += 1 / 240) {
    const diff = hook.angleIn(t) - target;
    if (prev === 0 || prev * diff <= 0) return t;
    prev = diff;
  }
  return Infinity;
}

/** Where a person expects the swing to be `ahead` seconds from now: a swing like any other, as fast as it looks now. */
function expected(hook: Hook<SimItem>, p: HookParams, ahead: number): number {
  const phase = (seconds: number) => Math.asin(Math.max(-1, Math.min(1, hook.angleIn(seconds) / p.maxAngle)));
  const step = 1 / 240;
  const now = phase(0);
  const rate = (now - phase(-step)) / step;
  return p.maxAngle * Math.sin(now + rate * ahead);
}

/** How much faster than a steady swing the hook passes `angle`. */
function hurry(hook: Hook<SimItem>, angle: number, p: HookParams): number {
  const wait = waitFor(hook, angle, p);
  if (wait === Infinity) return 1;
  const speed = Math.abs(hook.angleIn(wait + 1 / 480) - hook.angleIn(wait - 1 / 480)) * 240;
  return speed / Math.max(0.2, p.swingSpeed * Math.sqrt(Math.max(0, p.maxAngle ** 2 - angle ** 2)));
}

/** Test-fire at `angle` on a copy of the field: money and seconds until the hook is back. */
function trial(angle: number, field: SimItem[], p: HookParams, run: RunEffects, clock: number): { money: number; time: number } {
  const copy = { items: field.map((item) => ({ ...item })) };
  const hook = new Hook<SimItem>(ORIGIN.x, ORIGIN.y, p, { width: WIDTH, height: HEIGHT });
  hook.angle = angle;
  hook.fire();
  let gained = 0;
  let t = 0;
  const now: Throw = { pulled: 0, gemJumped: false, conducted: false };
  while (hook.state !== "swinging" && t < 15) {
    const r = frame(hook, copy, run, clock + t, now);
    gained += r.money + r.shattered * CRYSTAL_TARGET_SHARE;
    t += DT + r.penalty;
  }
  return { money: gained, time: t };
}

/** What the bot thinks an item is worth aiming at (crystals count for their future shards). */
function targetValue(item: SimItem, run: RunEffects): number {
  return item.mineral.category === "crystal" ? item.value * CRYSTAL_TARGET_SHARE : money(item, run);
}

function playLevel(build: Build, level: Level): { money: number; throws: number; toQuota: number } {
  const config = build.per_level?.[String(level.level)] ?? build;
  const p = applyModifiers(DEFAULT_HOOK_PARAMS, config.hook);
  const run = config.run;
  const field = { items: toSimItems(level.items) };
  const hook = new Hook<SimItem>(ORIGIN.x, ORIGIN.y, p, { width: WIDTH, height: HEIGHT });
  let t = 0;
  let earned = 0;
  let throws = 0;
  let toQuota = Infinity;
  const rand = seededRandom(level.seed * 1000 + level.level);
  // The storm cloud has its own luck, so that aiming stays the same for every build
  const luck = seededRandom(level.seed * 1000 + level.level + 7);
  let nextBolt = run.storm_cloud > 0 ? FIRST_BOLT : Infinity;
  let filled = 0;
  let hauls = 0;
  let pending = false;
  let cloudX = 1130;
  let thunderbolts = run.thunderbolts;

  while (t < run.time_limit) {
    if (thunderbolts > 0) {
      // The best treasure that's first in some line
      thunderbolts--;
      const kind = (i: SimItem) => (i.mineral.category === "rock" ? "rock" : PULLABLE.has(i.mineral.category) && i.weight <= p.maxLiftWeight ? "treasure" : null);
      const worth = (i: SimItem | null) => (i ? money(i, run) : 0);
      const shots = Array.from({ length: 81 }, (_, k) => boltPath(ORIGIN, p.maxAngle * (k / 40 - 1), field.items, kind, { width: WIDTH, height: HEIGHT }));
      const { rocks, treasure } = shots.reduce((top, shot) => (worth(shot.treasure) > worth(top.treasure) ? shot : top));
      if (treasure) {
        const next = leapFrom(treasure, pullable(treasure, hook, field), run.conduct);
        earned += worth(treasure) + worth(next);
        field.items = field.items.filter((i) => i !== treasure && i !== next && !rocks.includes(i));
        t += BOLT_SECONDS;
      }
    }
    // Shortlist by a rough value-per-distance score, then test-fire the shortlist.
    const shortlist = field.items
      .filter((i) => Math.abs(angleTo(i)) <= p.maxAngle && targetValue(i, run) > 0)
      .map((i) => ({ i, score: targetValue(i, run) / Math.hypot(i.x - ORIGIN.x, i.y - ORIGIN.y) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, CANDIDATES);
    let best: { angle: number; rate: number } | null = null;
    // Curving or bouncing hooks rarely want to aim straight at an item: also try a fan of angles,
    // like a player learning where their curve or bank shot lands.
    const curved = p.curveRadius > 0 || p.wave > 0 || p.wallBounces > 0 || p.obstacleBounces > 0 || p.gravity > 0;
    const fan = curved ? Array.from({ length: 23 }, (_, k) => -p.maxAngle * 0.95 + (k / 22) * p.maxAngle * 1.9) : [];
    const candidates = [...shortlist.map(({ i }) => aimAngle(i, hook, p, t)), ...fan];
    for (const angle of candidates) {
      const wait = waitFor(hook, angle, p);
      const result = trial(angle, field.items, p, run, t);
      if (result.money <= 0) continue;
      const rate = result.money / (wait + result.time);
      if (!best || rate > best.rate) best = { angle, rate };
    }
    if (!best) break;

    // Human: think first, then aim a little off.
    let aimAt = best.angle;
    if (SKILL === "human") {
      for (let r = 0; r < REACTION && t < run.time_limit; r += DT) {
        moveCreatures(field.items, t);
        hook.update(DT, field.items);
        t += DT;
      }
      aimAt = Math.max(-p.maxAngle * 0.99, Math.min(p.maxAngle * 0.99, best.angle + gaussian(rand) * AIM_ERROR));
    }

    // Wait for the swing to line up, then fire and play the throw out.
    const squirming = SKILL === "human" && p.squirm > 0;
    const seen = () => (squirming ? expected(hook, p, LOOK_AHEAD) : hook.angle);
    if (squirming) aimAt += (aimAt - best.angle) * (hurry(hook, best.angle, p) - 1); // the same slip in time covers more of a faster swing
    let prev = seen() - aimAt;
    let waited = 0;
    while (t < run.time_limit) {
      moveCreatures(field.items, t);
      hook.update(DT, field.items);
      t += DT;
      waited += DT;
      const diff = seen() - aimAt;
      if (prev * diff <= 0 || waited > 6) break;
      prev = diff;
    }
    for (let ahead = 0; squirming && ahead < LOOK_AHEAD && t < run.time_limit; ahead += DT) {
      moveCreatures(field.items, t);
      hook.update(DT, field.items);
      t += DT;
    }
    if (t >= run.time_limit) break;
    hook.fire();
    throws++;
    const now: Throw = { pulled: 0, gemJumped: false, conducted: false };
    if (throws === 1 && run.opening_bolts > 0) {
      const near = pullable(ORIGIN, hook, field);
      pullIn(near.find((i) => i.mineral.category === "gem") ?? near[0], hook, field, run, now);
    }
    if (pending) {
      const [first] = pullable(ORIGIN, hook, field);
      pullIn(first, hook, field, run, now);
      pending = false;
    }
    while (hook.state !== "swinging" && t < run.time_limit) {
      const r = frame(hook, field, run, t, now);
      earned += r.money;
      if (r.money > 0 && run.static_charges > 0 && ++hauls % run.static_charges === 0) pending = true;
      filled = Math.min(filled + r.weight, run.dynamo);
      if (run.dynamo > 0 && filled >= run.dynamo && r.grabbed.length > 0 && hook.state !== "swinging") {
        const tip = { x: hook.tipX, y: hook.tipY };
        if (pullIn(bestAround(tip, pullable(tip, hook, field)), hook, field, run, now)) filled = 0;
      }
      if (t >= nextBolt && hook.state !== "swinging" && pullIn(underCloud(cloudX, pullable({ x: cloudX, y: 0 }, hook, field)), hook, field, run, now)) {
        nextBolt = t + run.storm_cloud;
        cloudX = 600 + luck() * 690; // it drifts on
      }
      t += DT + r.penalty;
      // Echo Grab: something precious may leave a copy behind (the bot doesn't count on it)
      for (const { mineral, id, mineral_id, x, y, radius, weight, value } of r.grabbed) {
        const precious = mineral.category === "gem" || mineral.category === "chest" || (mineral.value >= input.high_value && mineral.category !== "crystal");
        if (run.echo_chance > 0 && precious && rand() < run.echo_chance) field.items = [...field.items, ...toSimItems([{ id: -100 - id, mineral_id, x, y, radius, weight, value, motion: null } as FieldItem])];
      }
      if (earned >= level.quota && toQuota === Infinity) toQuota = t;
    }
  }
  return { money: earned, throws, toQuota };
}

// --- Run every build on every level -----------------------------------------
const started = Date.now();
const results = input.builds.map((build) => {
  const perLevel = input.levels.map((level) => playLevel(build, level));
  return { build, perLevel };
});
const baseline = results.find((r) => r.build.group === "baseline")!;

const rows = results.map(({ build, perLevel }) => {
  const avg = perLevel.reduce((s, r) => s + r.money, 0) / perLevel.length;
  const ratio = perLevel.reduce((s, r, i) => s + r.money / Math.max(1, baseline.perLevel[i].money), 0) / perLevel.length;
  const ofQuota = perLevel.reduce((s, r, i) => s + r.money / input.levels[i].quota, 0) / perLevel.length;
  const throws = perLevel.reduce((s, r) => s + r.throws, 0) / perLevel.length;
  // Seconds to reach the quota; a missed level counts as MISS_SECONDS (the same for every build).
  const seconds = perLevel.map((r) => (r.toQuota === Infinity ? MISS_SECONDS : r.toQuota));
  const toQuota = seconds.reduce((s, x) => s + x, 0) / seconds.length;
  const missed = perLevel.filter((r) => r.toQuota === Infinity).length;
  return { build, avg, ratio, ofQuota, throws, toQuota, missed };
});
const baseRow = rows.find((r) => r.build.group === "baseline")!;

const groups = [...new Set(rows.map((r) => r.build.group))];
console.log(`Skill: ${SKILL}. Simulated ${input.builds.length} builds x ${input.levels.length} levels in ${((Date.now() - started) / 1000).toFixed(1)}s`);
console.log("to quota = avg seconds to earn the level's quota (lower is better); speed = plain hook's time / this build's time");
console.log("$ vs plain = total money in the time limit compared with the plain hook; missed = levels where the quota was never reached\n");
console.log(
  `${"Build".padEnd(26)}${"Group".padEnd(20)}${"to quota".padStart(9)}${"speed".padStart(8)}${"$/level".padStart(9)}${"$ vs plain".padStart(11)}${"missed".padStart(8)}${"throws".padStart(8)}`,
);
for (const group of groups.filter((g) => g !== "typical")) {
  for (const r of rows.filter((x) => x.build.group === group).sort((a, b) => a.toQuota - b.toQuota)) {
    const pct = `${r.ratio >= 1 ? "+" : ""}${Math.round((r.ratio - 1) * 100)}%`;
    const speed = `${(baseRow.toQuota / r.toQuota).toFixed(2)}x`;
    console.log(
      `${r.build.name.padEnd(26)}${group.padEnd(20)}${(r.toQuota.toFixed(1) + "s").padStart(9)}${speed.padStart(8)}${Math.round(r.avg).toString().padStart(9)}${pct.padStart(11)}${String(r.missed).padStart(8)}${r.throws.toFixed(1).padStart(8)}`,
    );
  }
}

// --- Per-level results (for the backend's seed pool: python -m app.level_pool select) ----------
const perLevelFlag = process.argv.indexOf("--per-level");
if (perLevelFlag > 0 && process.argv[perLevelFlag + 1]) {
  const out = results
    .filter((x) => x.build.group === "baseline" || x.build.group === "typical")
    .flatMap(({ build, perLevel }) =>
      perLevel.map((r, i) => ({
        build: build.group,
        seed: input.levels[i].seed,
        level: input.levels[i].level,
        // null = never reached the quota
        seconds: r.toQuota === Infinity ? null : Math.round(r.toQuota * 10) / 10,
        money: Math.round(r.money),
      })),
    );
  writeFileSync(process.argv[perLevelFlag + 1], JSON.stringify(out));
  console.log(`Wrote ${out.length} per-level results to ${process.argv[perLevelFlag + 1]}`);
}

// --- Difficulty curve: per level, for the plain hook and a typical run ---------------------
const levelNumbers = [...new Set(input.levels.map((l) => l.level))].sort((a, b) => a - b);
const seeds = input.levels.filter((l) => l.level === levelNumbers[0]).length;
console.log(`\nDifficulty by level: avg seconds to reach the quota (missed / ${seeds} seeds; a miss counts as ${MISS_SECONDS} s)`);
console.log(`${"".padEnd(28)}${levelNumbers.map((n) => `L${n}`.padStart(12)).join("")}`);
for (const r of results.filter((x) => x.build.group === "baseline" || x.build.group === "typical")) {
  const cells = levelNumbers.map((n) => {
    const idx = input.levels.map((l, i) => (l.level === n ? i : -1)).filter((i) => i >= 0);
    const secs = idx.map((i) => (r.perLevel[i].toQuota === Infinity ? MISS_SECONDS : r.perLevel[i].toQuota));
    const missed = idx.filter((i) => r.perLevel[i].toQuota === Infinity).length;
    return `${(secs.reduce((a, b) => a + b, 0) / secs.length).toFixed(0)}s (${missed})`.padStart(12);
  });
  console.log(`${r.build.name.padEnd(28)}${cells.join("")}`);
}
