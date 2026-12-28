import { checkBackendHealth } from "./health";

const MINUTE = 60_000;
/** A free server falls asleep after 15 minutes without a request. This long without one, the open game sends one itself, ms. */
export const QUIET_MS = 10 * MINUTE;
/** No key, click or touch for this long: nobody's coming back soon, so the server may sleep, ms. */
export const LEFT_ALONE_MS = 120 * MINUTE;

/** Keeps the server awake while the game is open but asks for nothing: paused, at the title, choosing a card. */
export class KeepAwake {
  private heardAt: number;
  private askedAt = -Infinity;
  private touchedAt: number;

  /** `ping` tells whether the server answered. */
  constructor(
    private readonly ping: () => Promise<boolean>,
    private readonly now: () => number = Date.now,
  ) {
    this.heardAt = this.touchedAt = now();
  }

  /** The server answered something. */
  heard(): void {
    this.heardAt = this.now();
  }

  /** The player did something. Back after a long time, that wakes the server right away. */
  touched(): void {
    this.touchedAt = this.now();
    this.look();
  }

  /** Once a minute: is it time for a ping? */
  look(): void {
    const now = this.now();
    const quiet = now - this.heardAt >= QUIET_MS && now - this.askedAt >= MINUTE;
    if (quiet && now - this.touchedAt < LEFT_ALONE_MS) this.ask();
  }

  ask(): void {
    this.askedAt = this.now();
    void this.ping().then((answered) => answered && this.heard());
  }
}

let keeper: KeepAwake | null = null;

/** Every answer of the server counts: while there are any, no pings are needed. */
export const serverAnswered = (): void => keeper?.heard();

export function keepServerAwake(baseUrl: string): void {
  const awake = (keeper = new KeepAwake(async () => (await checkBackendHealth(baseUrl)) === "connected"));
  setInterval(() => awake.look(), MINUTE);
  for (const sign of ["pointerdown", "keydown"]) window.addEventListener(sign, () => awake.touched(), { capture: true, passive: true });
  // A server that has gone to sleep needs up to a minute to wake: that starts as soon as the player is back.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") awake.ask();
  });
}
