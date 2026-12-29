import type { BeltState, FieldItem } from "./types";

type Piece = Pick<FieldItem, "id" | "mineral_id" | "behind">;

/** This many alike burst. */
export const ALIKE = 3;
/** Two pieces touch if there's no more than this between them, px. */
const TOUCHING = 0.5;
/** In the pit and in the tunnel a piece is out of sight, and out of the hook's reach, this close to the way out (px). */
const DARK = 34;
/** If the backend saw it differently (nothing burst), ask again this much later (seconds). */
const ASK_AGAIN = 1.2;

const between = ([ax, ay]: readonly number[], [bx, by]: readonly number[]) => Math.hypot(bx - ax, by - ay);

/** From the pit to the furnace, tunnel and all (px). */
export function beltLength({ path: [a, b, c, d], tunnel }: BeltState): number {
  return between(a, b) + tunnel + between(c, d);
}

/** The point `s` px along the belt (the backend's engine/belt.py place() does exactly the same). */
export function placeOnBelt({ path: [a, b, c, d], tunnel }: BeltState, s: number): { x: number; y: number } {
  const lower = between(a, b);
  const upper = between(c, d);
  const [p, q, f] =
    s <= lower ? [a, b, Math.max(0, s) / lower] : s <= lower + tunnel ? [b, c, (s - lower) / tunnel] : [c, d, Math.min(1, (s - lower - tunnel) / upper)];
  return { x: p[0] + (q[0] - p[0]) * f, y: p[1] + (q[1] - p[1]) * f };
}

/** Whether a piece this far along is in the pit or in the tunnel. */
export function inTheDark({ path: [a, b], tunnel }: BeltState, s: number): boolean {
  const lower = between(a, b);
  return s < DARK || (s > lower - DARK && s < lower + tunnel + DARK);
}

/** The pieces on the belt, the one nearest the furnace first. */
export const inRow = <T extends Piece>(items: readonly T[]): T[] => items.filter((item) => item.behind != null).sort((a, b) => a.behind! - b.behind!);

/** The first and the last of the pieces like the one `at` that come right before and after it, itself included. `touch`: whether k and k + 1 count as neighbours. */
function alike(row: readonly Piece[], at: number, touch: (k: number) => boolean): [number, number] {
  let first = at;
  let last = at;
  while (first > 0 && row[first - 1].mineral_id === row[at].mineral_id && touch(first - 1)) first--;
  while (last < row.length - 1 && row[last + 1].mineral_id === row[at].mineral_id && touch(last)) last++;
  return [first, last];
}

/** How many pieces on either side go with three of this kind when they burst. */
const reachOf = (piece: Piece, coal: string, more: number): number => more + (piece.mineral_id === coal ? 1 : 0);

/**
 * What would burst, chain reactions and all, if this piece were pulled off the belt: the bursts one after another.
 * (Each time a gap closes, the pieces on both sides of it meet; the backend's engine/belt.py burst() decides the same way.)
 */
export function wouldBurst<T extends Piece>(items: readonly T[], piece: T, coal: string, more = 0): T[][] {
  let row = inRow(items);
  let gap = row.indexOf(piece);
  if (gap < 0) return [];
  row = row.filter((other) => other !== piece);
  const bursts: T[][] = [];
  while (gap > 0 && gap < row.length && row[gap - 1].mineral_id === row[gap].mineral_id) {
    let [first, last] = alike(row, gap, () => true);
    if (last - first + 1 < ALIKE) break;
    const reach = reachOf(row[gap], coal, more);
    [first, last] = [Math.max(0, first - reach), Math.min(row.length - 1, last + reach)];
    bursts.push(row.slice(first, last + 1));
    row = [...row.slice(0, first), ...row.slice(last + 1)];
    gap = first;
  }
  return bursts;
}

/** What the belt wants from the scene after a frame. */
export interface BeltNews<T> {
  /** Pieces that touch now, three or more alike: they burst. */
  meet: T[][];
  /** The front piece is falling into the furnace. */
  fell: T | null;
}

/**
 * A furnace boss's conveyor belt. It carries its pieces from the pit to the furnace; the front piece never waits, and
 * the ones behind a gap roll up to it. `travelled` is the one number both sides need to agree on where everything is, so
 * the scene sends it along with whatever depends on it. What's in the row, and in what order, both sides know anyway.
 */
export class Belt<T extends Piece> {
  travelled: number;
  readonly length: number;
  private readonly lower: number;
  private hurryLeft = 0;
  private jamLeft = 0;
  private dazeLeft = 0;
  /** Every piece there has been, in the order they lie in, gone ones included: whatever takes the place of one goes there. */
  private readonly order: number[] = [];
  /** Pieces the backend has been asked about, and for how much longer that counts: they stay put until it has answered. */
  private readonly asked = new Map<number, number>();

  /** `more`: this many extra pieces on either side go with whatever bursts (Dynamite Belt). */
  constructor(
    readonly state: BeltState,
    private readonly more = 0,
  ) {
    this.travelled = state.travelled;
    this.length = beltLength(state);
    this.lower = between(state.path[0], state.path[1]);
  }

  /** How fast it runs right now, px per second. */
  get speed(): number {
    if (this.jammed || this.dazeLeft > 0) return 0;
    return this.state.speed * (this.hurrying ? this.state.hurry_mult : 1);
  }

  get jammed(): boolean {
    return this.jamLeft > 0;
  }

  get hurrying(): boolean {
    return this.hurryLeft > 0;
  }

  /** He pulled the lever. */
  hurry(): void {
    this.hurryLeft = this.state.hurry_seconds;
  }

  /** Bits of burst rock got into it. */
  jam(): void {
    this.jamLeft = this.state.jam_seconds;
  }

  /** Seismograph: he has no idea which lever is which. */
  daze(seconds: number): void {
    this.dazeLeft = Math.max(this.dazeLeft, seconds);
    this.hurryLeft = 0;
  }

  /** How far along the belt a piece is. */
  along = (piece: Piece): number => this.travelled - (piece.behind ?? 0);

  at = (piece: Piece): { x: number; y: number } => placeOnBelt(this.state, this.along(piece));

  /** Past the tunnel, on its way to the furnace. */
  onUpper = (piece: Piece): boolean => this.along(piece) > this.lower + this.state.tunnel / 2;

  /** Not all the way inside the pit or the tunnel (their frames cover it before that). */
  inSight = (piece: Piece): boolean => {
    const s = this.along(piece);
    return s > 2 && (s < this.lower - 4 || s > this.lower + this.state.tunnel + 4);
  };

  /** In the pit or in the tunnel: nobody can get at it. */
  hidden = (piece: Piece): boolean => piece.behind != null && inTheDark(this.state, this.along(piece));

  /** It's about to burst or to be eaten: too late for the hook. */
  spokenFor = (piece: Piece): boolean => this.asked.has(piece.id);

  /** The backend has answered: whatever is left of these pieces is free again. */
  answered(pieces: readonly Piece[]): void {
    for (const { id } of pieces) this.asked.delete(id);
  }

  /** A new piece: out of the pit, or in the place of the one it `replaces`. The gap there may have closed meanwhile, so the ones behind it make room. */
  add(piece: T & Pick<FieldItem, "replaces">, items: readonly T[]): void {
    const row = inRow(items);
    this.learn(row);
    const place = piece.replaces == null ? -1 : this.order.indexOf(piece.replaces);
    this.order.splice(place < 0 ? this.order.length : place, 0, piece.id);
    const k = place < 0 ? row.length : row.filter((other) => this.order.indexOf(other.id) < place).length;
    row.splice(k, 0, piece);
    if (place >= 0 && k > 0) piece.behind = row[k - 1].behind! + this.state.spacing;
    for (let n = Math.max(1, k); n < row.length; n++) row[n].behind = Math.max(row[n].behind!, row[n - 1].behind! + this.state.spacing);
  }

  private learn(row: readonly T[]): void {
    for (const { id } of row) if (!this.order.includes(id)) this.order.push(id);
  }

  /** Run on, and let the pieces behind a gap roll up. `held`: something holds it still (the winch's brake, or his fire is out). */
  update(dt: number, items: readonly T[], held = false): BeltNews<T> {
    for (const [id, left] of this.asked) left > dt ? this.asked.set(id, left - dt) : this.asked.delete(id);
    const { speed } = this;
    this.jamLeft = Math.max(0, this.jamLeft - dt);
    this.dazeLeft = Math.max(0, this.dazeLeft - dt);
    if (!this.jammed) this.hurryLeft = Math.max(0, this.hurryLeft - dt);
    const row = inRow(items);
    this.learn(row);
    if (!held) this.travelled += speed * dt;
    row.forEach((piece, k) => {
      if (k > 0) piece.behind = Math.max(row[k - 1].behind! + this.state.spacing, piece.behind! - this.state.roll_speed * dt);
    });

    const front = row[0];
    const fell = !held && front && !this.spokenFor(front) && this.along(front) >= this.length ? front : null;
    if (fell) this.ask([fell]);
    const meet: T[][] = [];
    const touch = (k: number) => row[k + 1].behind! - row[k].behind! <= this.state.spacing + TOUCHING;
    for (let k = 0; k < row.length; k++) {
      const [first, last] = alike(row, k, touch);
      const group = row.slice(first, last + 1);
      k = last;
      if (group.length < ALIKE || group.some(this.spokenFor)) continue;
      // Its neighbours go with it, and so do more alike that are still rolling up (for the backend they're there already)
      const [from, to] = alike(row, first, () => true);
      const reach = reachOf(group[0], this.state.coal, this.more);
      this.ask(row.slice(Math.max(0, from - reach), to + 1 + reach));
      meet.push(group);
    }
    return { meet, fell };
  }

  ask(pieces: readonly Piece[]): void {
    for (const { id } of pieces) this.asked.set(id, ASK_AGAIN);
  }
}
