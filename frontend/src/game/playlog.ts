/**
 * Play log: one record per level you play, kept in browser storage, so real play can be compared
 * with the balance simulator (Options -> Download play log). Nothing leaves the browser unless you
 * download the file and share it.
 */

import { browserStore, type KeyValueStore } from "./profile";

export interface LevelRecord {
  /** When the level ended (ms since epoch). */
  at: number;
  run: string;
  seed: number;
  level: number;
  theme: string;
  /** Cumulative target, and money at the start and end of the level. */
  target: number;
  startMoney: number;
  endMoney: number;
  passed: boolean;
  /** Seconds into the level when money first reached the target (null = never). */
  targetReachedAt: number | null;
  /** Seconds the level actually lasted (time bonuses included, pauses not). */
  levelSeconds: number;
  throws: number;
  upgrades: Record<string, number>;
  trinkets: string[];
  hookForm: string | null;
  transformations: string[];
}

export const PLAYLOG_KEY = "gold-miner-roguelite:playlog";
/** Oldest records are dropped past this many. */
export const PLAYLOG_LIMIT = 500;

export function loadPlayLog(store: KeyValueStore | null = browserStore()): LevelRecord[] {
  try {
    const raw = store?.getItem(PLAYLOG_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as LevelRecord[]) : [];
  } catch {
    return [];
  }
}

/** Add a record (keeps the newest PLAYLOG_LIMIT). Returns false if storage isn't available. */
export function appendPlayLog(record: LevelRecord, store: KeyValueStore | null = browserStore()): boolean {
  try {
    if (!store) return false;
    const log = [...loadPlayLog(store), record].slice(-PLAYLOG_LIMIT);
    store.setItem(PLAYLOG_KEY, JSON.stringify(log));
    return true;
  } catch {
    return false;
  }
}

export function clearPlayLog(store: KeyValueStore | null = browserStore()): void {
  try {
    store?.removeItem(PLAYLOG_KEY);
  } catch {
    // nothing to clear
  }
}

/** The file a player shares: the records plus a per-level summary. */
export function playLogFile(log: readonly LevelRecord[]): string {
  const levels = [...new Set(log.map((r) => r.level))].sort((a, b) => a - b);
  const summary = levels.map((level) => {
    const rows = log.filter((r) => r.level === level);
    const reached = rows.map((r) => r.targetReachedAt).filter((t): t is number => t !== null);
    return {
      level,
      played: rows.length,
      passed: rows.filter((r) => r.passed).length,
      avgSecondsToTarget: reached.length ? Math.round((reached.reduce((a, b) => a + b, 0) / reached.length) * 10) / 10 : null,
    };
  });
  return JSON.stringify({ kind: "gold-miner-roguelite play log", version: 1, summary, levels: log }, null, 1);
}
