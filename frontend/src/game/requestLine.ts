/**
 * A level's calls to the backend, one after another ("finish level" always comes after the last haul).
 * Online, a call can be slow or get lost on the way, so this waits, tries again, and says when the game
 * should hold still meanwhile.
 */
import { ApiError } from "../api/client";

/** A call taking longer than this holds the game (the clock shouldn't run while nothing can be paid out). */
export const SLOW_MS = 1500;
/** An answer this late isn't coming any more: ask again. */
export const GIVE_UP_MS = 20_000;
/** Pauses before each new try; about a minute in all, long enough for a sleeping server to wake up. */
export const RETRY_MS = [400, 800, 1500, 3000, 5000, 8000, 12_000, 15_000, 15_000];

export interface LineEvents {
  /** true: an answer is overdue. false: it's here. */
  onWaiting: (waiting: boolean) => void;
  /**
   * The line stopped for good, and no call in it will be answered.
   * "out-of-step": the backend refused a call. After a lost answer that's to be expected (the first try did
   * arrive), so go on from the run as the backend has it. "unreachable": there's no getting through.
   */
  onStopped: (why: "out-of-step" | "unreachable") => void;
}

/** No answer, or a stand-in's answer (a proxy in front of a server that's starting or restarting). */
export const isUnreachable = (e: unknown): boolean => !(e instanceof ApiError) || [429, 502, 503, 504].includes(e.status);

const never = new Promise<never>(() => undefined);
const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

export class RequestLine {
  private last: Promise<unknown> = Promise.resolve();
  private stopped = false;
  private muted = false;
  private open = 0;

  constructor(private readonly events: LineEvents) {}

  /** Make this call once the ones before it are done. The promise never fails: if the line stops, it just never settles. */
  send<T>(call: () => Promise<T>): Promise<T> {
    const next = this.last.then(() => (this.stopped ? never : this.attempt(call)));
    this.last = next;
    this.open++;
    void next.then(() => this.open--);
    return next.then((answer) => (this.muted ? never : answer));
  }

  /** Every call so far has its answer. */
  get idle(): boolean {
    return this.open === 0;
  }

  /** The level is over or was left: calls still on their way are made, but nobody is told about them. */
  mute(): void {
    this.muted = true;
  }

  private async attempt<T>(call: () => Promise<T>): Promise<T> {
    let waiting = false;
    const wait = () => {
      if (waiting || this.muted) return;
      waiting = true;
      this.events.onWaiting(true);
    };
    const slow = setTimeout(wait, SLOW_MS);
    try {
      for (let tries = 0; ; tries++) {
        try {
          return await inTime(call());
        } catch (e) {
          if (!isUnreachable(e)) return this.stop("out-of-step");
          if (tries >= RETRY_MS.length) return this.stop("unreachable");
          wait();
          await sleep(RETRY_MS[tries]);
        }
      }
    } finally {
      clearTimeout(slow);
      if (waiting && !this.stopped && !this.muted) this.events.onWaiting(false);
    }
  }

  private stop(why: "out-of-step" | "unreachable"): Promise<never> {
    this.stopped = true;
    if (!this.muted) this.events.onStopped(why);
    return never;
  }
}

/** Fails when the answer takes too long. */
function inTime<T>(answer: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("No answer")), GIVE_UP_MS);
    answer.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}
