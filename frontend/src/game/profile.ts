/**
 * The player's profile: everything that survives between runs (achievements, lifetime stats,
 * items ever found, settings). Kept in browser storage; a save code (saveCode.ts) copies it to others.
 * Storage can be missing or throw (private windows, blocked site data), so every access is guarded
 * and the game works the same without it.
 */

export interface Settings {
  /** Camera shake on explosions and bites. */
  screenShake: boolean;
  /** "reduced" cuts particle counts for slower machines or calmer play. */
  effects: "full" | "reduced";
  /** "sharp" draws as finely as the screen shows; "fast" draws fewer pixels. The game switches to "fast" by itself when it can't keep up. */
  graphics: "sharp" | "fast";
  /** Count how long and how far this player plays (game/visitLog.ts). */
  playStats: boolean;
  /** Volumes, 0..1. */
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
}

export interface Profile {
  version: 1;
  /** Achievement id -> when it was unlocked (ms since epoch). */
  achievements: Record<string, number>;
  /** Lifetime totals ("sum" stats) and bests ("max" stats). */
  lifetime: Record<string, number>;
  /** Lifetime ids seen for "distinct" stats (e.g. hook forms played). */
  seen: Record<string, string[]>;
  /** Best value ever reached within one level or one run, keyed "level:stat" / "run:stat" (for progress bars). */
  records: Record<string, number>;
  /** Enhancement and trinket ids the player has ever owned. */
  discovered: string[];
  settings: Settings;
}

/** The subset of the Web Storage API the profile needs (tests pass a fake). */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const PROFILE_KEY = "gold-miner-roguelite:profile";
export const DEFAULT_SETTINGS: Readonly<Settings> = { screenShake: true, effects: "full", graphics: "sharp", masterVolume: 0.8, musicVolume: 0.5, sfxVolume: 0.8, playStats: true };

export function newProfile(): Profile {
  return { version: 1, achievements: {}, lifetime: {}, seen: {}, records: {}, discovered: [], settings: { ...DEFAULT_SETTINGS } };
}

/** The browser's localStorage, or null where it can't be used. */
export function browserStore(): KeyValueStore | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
export const numbers = (v: unknown): Record<string, number> =>
  isRecord(v) ? Object.fromEntries(Object.entries(v).filter((e): e is [string, number] => typeof e[1] === "number")) : {};

/** Lists of strings by key, without anything else that's in there. */
export const stringLists = (v: unknown): Record<string, string[]> =>
  isRecord(v) ? Object.fromEntries(Object.entries(v).map(([k, list]) => [k, Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : []])) : {};

const volume = (v: unknown, fallback: number): number => (typeof v === "number" && v >= 0 && v <= 1 ? v : fallback);

/** Load the profile; anything missing or malformed falls back to defaults. */
export function loadProfile(store: KeyValueStore | null = browserStore()): Profile {
  try {
    return parseProfile(JSON.parse(store?.getItem(PROFILE_KEY) ?? "null"));
  } catch {
    return newProfile();
  }
}

/** Read a profile from untrusted data (browser storage, a save code). */
export function parseProfile(raw: unknown): Profile {
  if (!isRecord(raw) || raw.version !== 1) return newProfile();
  const settings = isRecord(raw.settings) ? raw.settings : {};
  return {
    version: 1,
    achievements: numbers(raw.achievements),
    lifetime: numbers(raw.lifetime),
    seen: stringLists(raw.seen),
    records: numbers(raw.records),
    discovered: Array.isArray(raw.discovered) ? raw.discovered.filter((x): x is string => typeof x === "string") : [],
    settings: {
      screenShake: typeof settings.screenShake === "boolean" ? settings.screenShake : DEFAULT_SETTINGS.screenShake,
      effects: settings.effects === "reduced" ? "reduced" : "full",
      graphics: settings.graphics === "fast" ? "fast" : "sharp",
      masterVolume: volume(settings.masterVolume, DEFAULT_SETTINGS.masterVolume),
      musicVolume: volume(settings.musicVolume, DEFAULT_SETTINGS.musicVolume),
      sfxVolume: volume(settings.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
      playStats: typeof settings.playStats === "boolean" ? settings.playStats : DEFAULT_SETTINGS.playStats,
    },
  };
}

/**
 * Two browsers' progress as one, losing nothing: every unlock and item either has, and the higher of each
 * count (adding them up would count shared history twice). Settings stay `mine`.
 */
export function mergeProfile(mine: Profile, theirs: Profile): Profile {
  const pick = (a: Record<string, number>, b: Record<string, number>, best: (x: number, y: number) => number) =>
    Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [k, k in a && k in b ? best(a[k], b[k]) : (a[k] ?? b[k])]));
  const union = (a: string[] = [], b: string[] = []) => [...new Set([...a, ...b])];
  return {
    version: 1,
    achievements: pick(mine.achievements, theirs.achievements, Math.min), // when it was first unlocked
    lifetime: pick(mine.lifetime, theirs.lifetime, Math.max),
    seen: Object.fromEntries(union(Object.keys(mine.seen), Object.keys(theirs.seen)).map((k) => [k, union(mine.seen[k], theirs.seen[k])])),
    records: pick(mine.records, theirs.records, Math.max),
    discovered: union(mine.discovered, theirs.discovered),
    settings: mine.settings,
  };
}

/** Save the profile. Returns false if storage isn't available (the game carries on). */
export function saveProfile(profile: Profile, store: KeyValueStore | null = browserStore()): boolean {
  try {
    if (!store) return false;
    store.setItem(PROFILE_KEY, JSON.stringify(profile));
    return true;
  } catch {
    return false;
  }
}
