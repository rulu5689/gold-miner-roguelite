import type { FieldItem, Mineral } from "./types";

type Spot = { x: number; y: number };

/** A bolt doesn't bother with anything worth less, and what it can charge (both as in the backend's engine/lightning.py). */
const WORTH_A_BOLT = 100;
const CONDUCTS: ReadonlySet<string> = new Set(["gold", "gem", "creature"]);
/** The storm cloud goes for the best thing this close to straight below it, px. */
const UNDER = 170;
/** Half the width of a Thunderbolt's path, px. */
const BOLT_RADIUS = 9;

/** Whether lightning can charge this: loose treasure that's worth something, that the hook can lift, and that isn't charged yet. */
export function canCharge(item: Pick<FieldItem, "value" | "weight" | "charged" | "petrified" | "behind" | "bone">, category: Mineral["category"], maxLift: number): boolean {
  return CONDUCTS.has(category) && item.value >= WORTH_A_BOLT && item.weight <= maxLift && !item.charged && !item.petrified && item.behind == null && item.bone == null;
}

/** What a cloud at `x` strikes: the most valuable thing below it, or else the nearest to either side. */
export function underCloud<T extends Pick<FieldItem, "x" | "value">>(x: number, items: readonly T[]): T | null {
  const below = items.filter((item) => Math.abs(item.x - x) <= UNDER);
  if (below.length > 0) return below.reduce((best, item) => (item.value > best.value ? item : best));
  return items.reduce<T | null>((best, item) => (best && Math.abs(best.x - x) <= Math.abs(item.x - x) ? best : item), null);
}

/** Those of `items` that `can` say yes to, nearest to `from` first. */
export function nearestFirst<T extends Spot>(from: Spot, items: readonly T[], can: (item: T) => boolean = () => true): T[] {
  const far = (item: T) => Math.hypot(item.x - from.x, item.y - from.y);
  return items.filter(can).sort((a, b) => far(a) - far(b));
}

/**
 * Storm in a Bottle: the backend has struck these already. Which bolt hit what? Each one went for the best
 * there was, and then leapt to the nearest, `leaps` times.
 */
export function boltsFor<T extends Spot & Pick<FieldItem, "value">>(struck: readonly T[], leaps: number): T[][] {
  const left = [...struck].sort((a, b) => b.value - a.value);
  const bolts: T[][] = [];
  while (left.length > 0) {
    const bolt = [left.shift()!];
    while (bolt.length <= leaps && left.length > 0) {
      const [next] = nearestFirst(bolt[bolt.length - 1], left);
      bolt.push(...left.splice(left.indexOf(next), 1));
    }
    bolts.push(bolt);
  }
  return bolts;
}

export interface BoltPath<T> {
  /** What it goes through, nearest first. */
  rocks: T[];
  /** The treasure that stops it. */
  treasure: T | null;
  end: Spot;
}

/**
 * Thunderbolt: from (x, y) at `angle` (0 = straight down) it bursts every "rock", and ends at the first
 * "treasure", at a "wall" (a boss's armour) or at the edge of the world. It passes over everything else.
 */
export function boltPath<T extends Pick<FieldItem, "x" | "y" | "radius">>(
  from: Spot,
  angle: number,
  items: readonly T[],
  kind: (item: T) => "rock" | "treasure" | "wall" | null,
  world: { width: number; height: number },
): BoltPath<T> {
  const dx = Math.sin(angle);
  const dy = Math.cos(angle);
  const inWay = items
    .flatMap((item) => {
      const what = kind(item);
      const along = (item.x - from.x) * dx + (item.y - from.y) * dy;
      const aside = Math.abs((item.x - from.x) * dy - (item.y - from.y) * dx);
      const wide = item.radius + BOLT_RADIUS;
      return what && along > 0 && aside <= wide ? [{ item, what, at: along - Math.sqrt(wide ** 2 - aside ** 2) }] : [];
    })
    .sort((a, b) => a.at - b.at);
  const stop = inWay.findIndex(({ what }) => what !== "rock");
  const rocks = (stop < 0 ? inWay : inWay.slice(0, stop)).map(({ item }) => item);
  if (stop >= 0) {
    const { item, what, at } = inWay[stop];
    if (what === "treasure") return { rocks, treasure: item, end: { x: item.x, y: item.y } };
    return { rocks, treasure: null, end: { x: from.x + dx * at, y: from.y + dy * at } };
  }
  const toSide = dx === 0 ? Infinity : ((dx > 0 ? world.width : 0) - from.x) / dx;
  const far = Math.min(toSide, (world.height - from.y) / dy);
  return { rocks, treasure: null, end: { x: from.x + dx * far, y: from.y + dy * far } };
}
