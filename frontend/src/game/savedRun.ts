/**
 * The run in progress, remembered in the browser so it can be continued after closing the page. The
 * backend keeps the run itself; this is its id plus what only the frontend knows (the clock above all).
 */

import { browserStore, isRecord, stringLists, numbers, type KeyValueStore } from "./profile";
import type { RunState } from "./types";

/** One scope's achievement counts (see achievements.ts). */
export interface TallyData {
  values: Record<string, number>;
  sets: Record<string, string[]>;
}

export interface SavedRun {
  run_id: string;
  /** The level the numbers below belong to. */
  level: number;
  time_left: number;
  /** Money at the start of the level (Tycoon counts from there). */
  start_money: number;
  /** Seconds since the boss's last attack, and since the last gold rain. */
  boss_clock: number;
  rain_clock: number;
  /** Golden Soil: seconds the next nugget has been growing for. */
  soil_clock: number;
  /** Smelling Salts were used on this level. */
  salted: boolean;
  /** Heavy loads the Pack Mule has pulled up on this level. */
  mule_loads: number;
  /** Momentum: throws in a row that brought something back. */
  streak: number;
  /** Handbrake, Harpoon Gun: used, and waiting for the next throw. */
  primed: boolean;
  level_tally: TallyData;
  run_tally: TallyData;
  /** ms since epoch. */
  saved_at: number;
}

/** What GameScene starts with: a run, and when it's being continued mid-level, where the clocks were. */
export type LevelStart = RunState & { saved?: SavedRun };

export const RUN_KEY = "gold-miner-roguelite:run";

/** Read a saved run from untrusted data (browser storage, a save code); null if it isn't one. */
export function parseSavedRun(raw: unknown): SavedRun | null {
  if (!isRecord(raw) || typeof raw.run_id !== "string") return null;
  const number = (key: string): number => (typeof raw[key] === "number" && Number.isFinite(raw[key]) ? Math.max(0, raw[key] as number) : 0);
  const tally = (v: unknown): TallyData => (isRecord(v) ? { values: numbers(v.values), sets: stringLists(v.sets) } : { values: {}, sets: {} });
  return {
    run_id: raw.run_id,
    level: number("level"),
    time_left: number("time_left"),
    start_money: number("start_money"),
    boss_clock: number("boss_clock"),
    rain_clock: number("rain_clock"),
    soil_clock: number("soil_clock"),
    salted: raw.salted === true,
    mule_loads: number("mule_loads"),
    streak: number("streak"),
    primed: raw.primed === true,
    level_tally: tally(raw.level_tally),
    run_tally: tally(raw.run_tally),
    saved_at: number("saved_at"),
  };
}

export function loadSavedRun(store: KeyValueStore | null = browserStore()): SavedRun | null {
  try {
    return parseSavedRun(JSON.parse(store?.getItem(RUN_KEY) ?? "null"));
  } catch {
    return null;
  }
}

/** Remember the run (null: there's none to go back to). */
export function storeSavedRun(run: SavedRun | null, store: KeyValueStore | null = browserStore()): void {
  try {
    if (run) store?.setItem(RUN_KEY, JSON.stringify(run));
    else store?.removeItem(RUN_KEY);
  } catch {
    // Storage is blocked: the run just can't be continued later.
  }
}

/** What to start the run with: mid-level it goes on where the clocks were, on a new level it starts fresh. */
export function continueWith(run: RunState, saved: SavedRun): LevelStart {
  return run.status === "playing" && run.level === saved.level ? { ...run, saved } : run;
}
