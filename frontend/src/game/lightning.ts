import type { FieldItem, Mineral } from "./types";

type Spot = { x: number; y: number };

/** However much lightning there is, it pulls in this many items a throw at most (so a whole storm brings back 4, like a full Magnetron). */
export const MAX_PULLS = 3;
/** The Dynamo pulls in the best treasure this close to the hook, px. */
export const DYNAMO_REACH = 200;
/** The storm cloud strikes the highest treasure this close to straight below it, px. */
const UNDER = 170;
/** Half the width of a Thunderbolt's path, px. */
const BOLT_RADIUS = 9;

/** What every effect about gems means by one: a cut gem, or a mole with one in its paws (the backend's `is_gem`). */
export function isGem(mineral: Pick<Mineral, "category" | "holds_gem">): boolean {
  return mineral.category === "gem" || mineral.holds_gem;
}

/** What a cloud at `x` strikes: the first thing below it, or else the nearest to either side. */
export function underCloud<T extends Spot>(x: number, items: readonly T[]): T | null {
  const below = items.filter((item) => Math.abs(item.x - x) <= UNDER);
  if (below.length > 0) return below.reduce((top, item) => (item.y < top.y ? item : top));
  return items.reduce<T | null>((near, item) => (near && Math.abs(near.x - x) <= Math.abs(item.x - x) ? near : item), null);
}

/** What a full Dynamo pulls in: the most valuable thing around the hook. */
export function bestAround<T extends Spot & Pick<FieldItem, "value">>(hook: Spot, items: readonly T[]): T | null {
  const around = items.filter((item) => Math.hypot(item.x - hook.x, item.y - hook.y) <= DYNAMO_REACH);
  return around.reduce<T | null>((best, item) => (best && best.value >= item.value ? best : item), null);
}

/** Superconductor: where a bolt that hit `struck` leaps on to, if there's anything within `reach` px. */
export function leapFrom<T extends Spot>(struck: T, items: readonly T[], reach: number): T | null {
  const [next] = nearestFirst(struck, items, (item) => item !== struck && Math.hypot(item.x - struck.x, item.y - struck.y) <= reach);
  return next ?? null;
}

/** Those of `items` that `can` say yes to, nearest to `from` first. */
export function nearestFirst<T extends Spot>(from: Spot, items: readonly T[], can: (item: T) => boolean = () => true): T[] {
  const far = (item: T) => Math.hypot(item.x - from.x, item.y - from.y);
  return items.filter(can).sort((a, b) => far(a) - far(b));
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
