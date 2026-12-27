import type { BurglarState } from "./types";

/** After a hit he freezes this long, then bolts. */
const YELP_SECONDS = 0.3;
/** Someone took the nugget he was after: he stops this long to shake his fist. */
const FUME_SECONDS = 0.7;
/** Out of breath, he rests this many times as long as he'd take to stuff a nugget. */
const REST_MULT = 1.3;

export type HeistPhase = "hidden" | "peeking" | "running" | "stuffing" | "fuming" | "resting";
/** What just happened: he left his burrow, pocketed the nugget, found it gone, or dived into a burrow. */
export type HeistEvent = "out" | "stole" | "robbed" | "dived";

/**
 * How a burglar boss runs along the route the backend picked: out of a burrow, a stop to stuff a nugget in
 * his sack, into another burrow. How far along he is (`at`) is the one number both sides need to agree on
 * where he is, so the scene sends it along with hits, blasts and thefts.
 */
export class Heist {
  phase: HeistPhase = "hidden";
  travelled: number;
  /** His sack is empty: he's slow, steals nothing, and can be caught. */
  tired = false;
  /** The next heist has been asked for (the backend may already be on it). */
  waiting = false;
  private timer = 0;
  private yelp = 0;
  private scared = false;
  private stopped = false;
  /** The ground shook: he can't find his feet for this long (it starts once he's out). */
  private dizzyLeft = 0;

  constructor(public state: BurglarState) {
    this.travelled = state.travelled;
  }

  get hidden(): boolean {
    return this.phase === "hidden" || this.phase === "peeking";
  }

  /** The ground shakes under him. */
  daze(seconds: number): void {
    this.dizzyLeft = seconds;
  }

  get dizzy(): boolean {
    return this.dizzyLeft > 0;
  }

  /** What to tell the backend. Undefined while the next route is on its way: the old distance means nothing on it. */
  get at(): number | undefined {
    return this.waiting ? undefined : this.travelled;
  }

  /** Current speed, px/s. */
  get speed(): number {
    const { speed, tired_mult, flee_mult } = this.state;
    if (this.phase !== "running" || this.yelp > 0 || this.dizzy) return 0;
    if (this.tired) return speed * tired_mult;
    return this.scared ? speed * flee_mult : speed;
  }

  /** What he's after now are your own coins (Loose Change): tired or not, he can't leave them. */
  get baited(): boolean {
    return this.state.target !== null && this.state.linger > 1;
  }

  /** Set out on the route in `state`: he looks out of the burrow first. */
  begin(state: BurglarState): void {
    this.state = state;
    this.travelled = 0;
    this.waiting = false;
    this.scared = this.stopped = false;
    this.yelp = 0;
    this.phase = "peeking";
    this.timer = state.peek_seconds;
  }

  /** A hit or a blast: he forgets about the nugget and runs for it. */
  scare(): void {
    if (this.hidden) return;
    this.scared = true;
    this.yelp = YELP_SECONDS;
    this.phase = "running";
  }

  /** Run on. `lootThere`: whether the nugget he's after still lies where it was. */
  update(dt: number, lootThere: boolean): HeistEvent | null {
    if (this.phase === "hidden") return null;
    if (this.yelp > 0) {
      this.yelp -= dt;
      return null;
    }
    if (this.dizzy && !this.hidden) {
      this.dizzyLeft -= dt;
      return null;
    }
    if (this.phase !== "running") {
      this.timer -= dt;
      const lostIt = this.phase === "stuffing" && !lootThere;
      if (this.timer > 0 && !lostIt) return null;
      const was = this.phase;
      this.phase = "running";
      if (was === "peeking") return "out";
      if (lostIt) return this.stop("fuming", FUME_SECONDS, "robbed");
      return was === "stuffing" ? "stole" : null;
    }
    const before = this.travelled;
    const halfway = this.toStop;
    this.travelled += this.speed * dt;
    if (before < halfway && this.travelled >= halfway && !this.stopped && !(this.scared && !this.tired)) {
      this.stopped = true;
      this.travelled = halfway;
      if (this.state.target === null || (this.tired && !this.baited)) return this.stop("resting", this.state.stuff_seconds * REST_MULT, null);
      return lootThere ? this.stop("stuffing", this.state.stuff_seconds * this.state.linger, null) : this.stop("fuming", FUME_SECONDS, "robbed");
    }
    if (this.travelled < this.length) return null;
    this.travelled = this.length;
    this.phase = "hidden";
    return "dived";
  }

  /**
   * Lead Line: where he'll be from now on, every `step` seconds (null: down a burrow), if nothing happens to
   * him. Empty while nobody knows where he goes next.
   */
  forecast(seconds: number, step: number): ({ x: number; y: number; facing: 1 | -1 } | null)[] {
    if (this.phase === "hidden") return [];
    const ghost: Heist = Object.assign(Object.create(Heist.prototype) as Heist, this);
    return Array.from({ length: Math.ceil(seconds / step) }, () => {
      const spot = ghost.hidden ? null : ghost.position;
      ghost.update(step, true);
      return spot;
    });
  }

  private stop(phase: HeistPhase, seconds: number, event: HeistEvent | null): HeistEvent | null {
    this.phase = phase;
    this.timer = seconds;
    return event;
  }

  /** Distance to the stop, and of the whole route. */
  get toStop(): number {
    const [a, stop] = this.state.route;
    return Math.hypot(stop[0] - a[0], stop[1] - a[1]);
  }

  get length(): number {
    const [, stop, b] = this.state.route;
    return this.toStop + Math.hypot(b[0] - stop[0], b[1] - stop[1]);
  }

  /** Where he is, and which way he's facing (1 = right). */
  get position(): { x: number; y: number; facing: 1 | -1 } {
    return this.pointAt(this.travelled);
  }

  /** The spot this far along the route. */
  pointAt(distance: number): { x: number; y: number; facing: 1 | -1 } {
    const [a, stop, b] = this.state.route;
    const first = this.toStop;
    const [p, q, d] = distance <= first ? [a, stop, distance] : [stop, b, distance - first];
    const leg = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const f = leg > 0 ? Math.min(1, d / leg) : 0;
    return { x: p[0] + (q[0] - p[0]) * f, y: p[1] + (q[1] - p[1]) * f, facing: q[0] >= p[0] ? 1 : -1 };
  }
}
