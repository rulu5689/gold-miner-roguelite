/**
 * One more rock: the clock has run out with the target reached, and the winch keeps going. What comes up now goes into
 * a pot and pays more with every throw, but every throw shakes the roof. The backend decides whether it holds; this
 * keeps track of where a level is in all that. (Only in the test version so far.)
 */
import type { HookState } from "../entities/Hook";
import type { RoofAnswer, RoofState } from "./types";

/** A throw in the heat of the last second isn't meant as the first extra one: nothing happens for this long, seconds. */
export const BREATHER = 0.8;

export interface SignWords {
  pot: number;
  /** What this throw pays (while the hook is out), or the next one. */
  pay: number;
  risk: number;
  /** The hook is out. */
  out: boolean;
}

export class ExtraThrows {
  /** What the backend last said; null until it has answered. */
  state: RoofState | null = null;
  /** Whether the roof holds on the throw that's on its way home (null: not known yet, or the hook isn't). */
  answer: RoofAnswer | null = null;
  /** It's over: cashed out, or caved in. */
  over = false;
  /** No extra throw yet: the question is still open. */
  untouched = true;
  private since = 0;
  /** From the turn to the winch, px. */
  private way = 1;
  private turned = false;
  private told = false;

  tick(dt: number): void {
    this.since += dt;
  }

  /** The hook may go out again: it's home, and the roof has held. */
  ready(hook: HookState): boolean {
    return !this.over && this.state !== null && !this.state.fallen && hook === "swinging" && this.since >= BREATHER && !(this.turned && this.answer === null);
  }

  thrown(): void {
    this.untouched = false;
    this.answer = null;
    this.turned = this.told = false;
  }

  /** The hook is home and the roof is still up there: true once per throw. */
  held(hook: HookState): boolean {
    if (this.told || this.over || hook !== "swinging" || !this.answer?.holds) return false;
    return (this.told = true);
  }

  /** How far up the hook is, 0..1. */
  share(distance: number): number {
    return this.turned ? Math.max(0, 1 - distance / this.way) : 0;
  }

  /** The hook turned around, this far from the winch. */
  turn(distance: number): void {
    this.turned = true;
    this.way = Math.max(1, distance);
  }

  /** The roof comes down now: the hook is as far up as the backend said, or it was home before the answer was there. */
  fallsAt(distance: number, hook: HookState): boolean {
    if (this.over || !this.answer || this.answer.holds || !this.turned) return false;
    return hook === "swinging" || this.share(distance) >= this.answer.at;
  }

  /** What the signs say. */
  signs(hook: HookState): SignWords {
    const { state, answer } = this;
    if (!state) return { pot: 0, pay: 1, risk: 0, out: false };
    const out = hook !== "swinging";
    const pot = state.fallen ? state.lost : state.pot; // (nothing gives away that it's going to fall)
    if (out && answer) return { pot, pay: state.pay, risk: answer.risk, out };
    return { pot, pay: state.next_pay, risk: state.next_risk, out };
  }

  /** How badly the roof is cracked, 0..1: with the risk, and never quite whole. */
  get strain(): number {
    if (!this.state) return 0.06;
    return Math.min(1, 0.06 + this.state.next_risk * 1.4);
  }
}

/** One crack: from the grass down. `at`: how cracked the roof has to be for it to reach each point, 0..1. */
export interface Crack {
  points: { x: number; y: number; at: number }[];
  /** How wide it gets, as a share of the widest. */
  size: number;
}

/** The cracks of a level, always the same for the same `random`: some long ones with branches, spread over the whole width. */
export function cracksFor(random: () => number, width: number, top: number, bottom: number, count = 9): Crack[] {
  const cracks: Crack[] = [];
  const grow = (x: number, y: number, heading: number, steps: number, from: number, to: number, size: number, branches: boolean): void => {
    const points = [{ x, y, at: from }];
    for (let k = 1; k <= steps; k++) {
      heading += (random() - 0.5) * 1.1 - heading * 0.25;
      const step = 26 + random() * 30;
      x += Math.sin(heading) * step;
      y += Math.cos(heading) * step;
      if (x < 8 || x > width - 8 || y > bottom) break;
      points.push({ x, y, at: from + ((to - from) * k) / steps });
      if (branches && random() < 0.3) grow(x, y, heading + (random() < 0.5 ? -1 : 1) * (0.7 + random() * 0.5), 2 + Math.floor(random() * 5), points[k].at + 0.04, Math.min(1, points[k].at + 0.4), size * 0.55, false);
    }
    cracks.push({ points, size });
  };
  for (let i = 0; i < count; i++) {
    const x = ((i + 0.2 + random() * 0.6) * width) / count;
    // Every third one is there from the start, the others join in as it gets worse
    const from = i % 3 === 1 ? 0 : 0.08 + random() * 0.3;
    grow(x, top, (random() - 0.5) * 0.8, 9 + Math.floor(random() * 9), from, 0.75 + random() * 0.25, 0.6 + random() * 0.4, true);
  }
  return cracks;
}
