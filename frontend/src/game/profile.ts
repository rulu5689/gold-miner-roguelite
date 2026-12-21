/**
 * The player's profile: everything that survives between runs (achievements, lifetime stats,
 * items ever found, settings). Kept in browser storage for now; the planned SQLite save replaces it.
 * Storage can be missing or throw (private windows, blocked site data), so every access is guarded
 * and the game works the same without it.
 */

export interface Settings {
  /** Camera shake on explosions and bites. */
  screenShake: boolean;
  /** "reduced" cuts particle counts for slower machines or calmer play. */
  effects: "full" | "reduced";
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
export const DEFAULT_SETTINGS: Readonly<Settings> = { screenShake: true, effects: "full", masterVolume: 0.8, musicVolume: 0.5, sfxVolume: 0.8 };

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

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const numbers = (v: unknown): Record<string, number> =>
  isRecord(v) ? Object.fromEntries(Object.entries(v).filter((e): e is [string, number] => typeof e[1] === "number")) : {};

const volume = (v: unknown, fallback: number): number => (typeof v === "number" && v >= 0 && v <= 1 ? v : fallback);

/** Load the profile; anything missing or malformed falls back to defaults. */
export function loadProfile(store: KeyValueStore | null = browserStore()): Profile {
  const fresh = newProfile();
  let raw: unknown;
  try {
    const text = store?.getItem(PROFILE_KEY);
    raw = text ? JSON.parse(text) : null;
  } catch {
    return fresh;
  }
  if (!isRecord(raw) || raw.version !== 1) return fresh;
  const seen = isRecord(raw.seen)
    ? Object.fromEntries(Object.entries(raw.seen).map(([k, v]) => [k, Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []]))
    : {};
  const settings = isRecord(raw.settings) ? raw.settings : {};
  return {
    version: 1,
    achievements: numbers(raw.achievements),
    lifetime: numbers(raw.lifetime),
    seen,
    records: numbers(raw.records),
    discovered: Array.isArray(raw.discovered) ? raw.discovered.filter((x): x is string => typeof x === "string") : [],
    settings: {
      screenShake: typeof settings.screenShake === "boolean" ? settings.screenShake : DEFAULT_SETTINGS.screenShake,
      effects: settings.effects === "reduced" ? "reduced" : "full",
      masterVolume: volume(settings.masterVolume, DEFAULT_SETTINGS.masterVolume),
      musicVolume: volume(settings.musicVolume, DEFAULT_SETTINGS.musicVolume),
      sfxVolume: volume(settings.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
    },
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
