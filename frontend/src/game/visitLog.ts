/**
 * Anonymous play statistics: how long a visit lasts, which levels are played and how they end. Kept under a random
 * number this browser makes up. No name, no address, nothing else about the player; Options switches it off.
 */
import { browserStore, type KeyValueStore } from "./profile";

export interface LevelPlayed {
  /** The visit's first, second... new run; 0: a run from an earlier visit goes on. */
  run: number;
  level: number;
  result: "passed" | "lost" | null;
  seconds: number;
  /** How much of the level's target was earned, percent (null on boss levels). */
  reached: number | null;
  /** One more rock: extra throws (0: took the money at once; null: wasn't asked). */
  extra: number | null;
  caved: boolean;
}

export type HowItEnded = Pick<LevelPlayed, "result" | "reached" | "extra" | "caved">;

/** What the backend gets (backend app/schemas/visit.py). */
export interface Visit {
  player: string;
  visit: string;
  /** It began this many seconds ago. */
  age: number;
  seconds: number;
  device: "touch" | "desktop";
  language: string;
  levels: LevelPlayed[];
}

export const PLAYER_KEY = "gold-miner-roguelite:player";
/** No key, click or touch for this long: the player isn't there, ms. */
export const AWAY_MS = 60_000;
/** Back after this long: that's another visit, ms. */
export const NEW_VISIT_MS = 30 * 60_000;
/** The backend takes this many. */
const MAX_LEVELS = 300;

const hex = (bytes: number): string => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
const isNumber = (id: string | null | undefined): id is string => /^[0-9a-f]{16}$/.test(id ?? "");

/** This browser's random number, if it has one. */
export function loadPlayer(store: KeyValueStore | null = browserStore()): string | null {
  try {
    const id = store?.getItem(PLAYER_KEY);
    return isNumber(id) ? id : null;
  } catch {
    return null;
  }
}

/** Does the browser ask websites not to follow its user around? Then nothing is counted unless they switch it on. */
export const asksForPrivacy = (browser: { globalPrivacyControl?: unknown; doNotTrack?: unknown } | undefined = globalThis.navigator): boolean =>
  browser?.globalPrivacyControl === true || browser?.doNotTrack === "1";

export interface VisitLogSetup {
  /** Is counting switched on right now? */
  wanted: () => boolean;
  send: (visit: Visit) => Promise<void>;
  forget: (player: string) => Promise<void>;
  device: Visit["device"];
  language: string;
  store?: KeyValueStore | null;
  now?: () => number;
}

export class VisitLog {
  private readonly store: KeyValueStore | null;
  private readonly now: () => number;
  private visit = "";
  private startedAt = 0;
  private seconds = 0;
  private levels: LevelPlayed[] = [];
  /** The runs of this visit by their id, and the number each got. */
  private runs = new Map<string, number>();
  private touchedAt: number;
  private tickedAt: number;
  private sent = "";

  constructor(private readonly setup: VisitLogSetup) {
    this.store = setup.store === undefined ? browserStore() : setup.store;
    this.now = setup.now ?? Date.now;
    this.touchedAt = this.tickedAt = this.now();
    this.begin();
  }

  private begin(): void {
    this.visit = hex(4);
    this.startedAt = this.now();
    this.seconds = 0;
    this.levels = [];
    this.runs.clear();
  }

  /** The level being played. */
  private get open(): LevelPlayed | null {
    const last = this.levels[this.levels.length - 1];
    return last && last.result === null ? last : null;
  }

  /** A level starts, or goes on. */
  enter(runId: string, level: number, fresh: boolean): void {
    const known = this.runs.get(runId);
    const run = known ?? (fresh ? Math.max(0, ...this.runs.values()) + 1 : 0);
    this.runs.set(runId, run);
    if (this.open?.run === run && this.open.level === level) return; // back after a break
    if (this.levels.length >= MAX_LEVELS) return;
    this.levels.push({ run, level, result: null, seconds: 0, reached: null, extra: null, caved: false });
    this.report();
  }

  finish(how: HowItEnded): void {
    if (this.open) Object.assign(this.open, how);
    this.report();
  }

  /** The player did something. */
  touched(): void {
    const now = this.now();
    if (now - this.touchedAt > NEW_VISIT_MS) {
      const { open } = this;
      this.begin();
      if (open) this.levels = [{ ...open, run: 0, seconds: 0 }];
      this.tickedAt = now;
    }
    this.touchedAt = now;
  }

  /** About once a second: time counts while the page can be seen and the player is there. */
  tick(visible: boolean): void {
    const now = this.now();
    const passed = (now - this.tickedAt) / 1000;
    this.tickedAt = now;
    if (!visible || passed > 5 || now - this.touchedAt > AWAY_MS) return;
    this.seconds += passed;
    if (this.open) this.open.seconds += passed;
  }

  /** Tell the backend how things stand, if anything has changed. Nobody waits for it, and nothing goes wrong without it. */
  report(): void {
    if (!this.setup.wanted() || this.levels.length === 0) return;
    const player = this.player();
    if (!player) return;
    const { device, language } = this.setup;
    const levels = this.levels.map((level) => ({ ...level, seconds: Math.round(level.seconds) }));
    const body = { player, visit: this.visit, seconds: Math.round(this.seconds), device, language, levels };
    const news = JSON.stringify(body);
    if (news === this.sent) return;
    this.sent = news;
    this.setup.send({ ...body, age: Math.round((this.now() - this.startedAt) / 1000) }).catch(() => {
      if (this.sent === news) this.sent = ""; // the next one has it all anyway
    });
  }

  /** Counting was switched off: what there is goes, here and at the backend. */
  async forget(): Promise<void> {
    const player = loadPlayer(this.store);
    this.begin();
    this.sent = "";
    if (!player) return;
    try {
      this.store?.removeItem(PLAYER_KEY);
    } catch {
      // Storage is blocked
    }
    await this.setup.forget(player).catch(() => undefined);
  }

  /** This browser's number: made up when the first level starts. Null if the browser can't keep one. */
  private player(): string | null {
    const known = loadPlayer(this.store);
    if (known) return known;
    try {
      this.store?.setItem(PLAYER_KEY, hex(8));
    } catch {
      return null;
    }
    return loadPlayer(this.store);
  }
}

/** Keep an eye on the clock and the player. */
export function watchPlayer(log: VisitLog): void {
  setInterval(() => log.tick(document.visibilityState === "visible"), 1000);
  for (const sign of ["pointerdown", "pointermove", "keydown"]) window.addEventListener(sign, () => log.touched(), { capture: true, passive: true });
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && log.report());
  window.addEventListener("pagehide", () => log.report());
}
