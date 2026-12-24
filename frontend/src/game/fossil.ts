import type { BossState, FieldItem, FossilState } from "./types";

/** Places on his skeleton that aren't armour: his skull (the heart) and what's inside his ribs. */
export const SKULL = "skull";
export const BELLY = "belly";
/** At the end of his beat he takes this long to turn around, on top of his usual rest. */
const TURN_SECONDS = 0.3;

type Worn = Pick<FieldItem, "bone">;

/** Whether this is one of the bones that make up his armour, and still on him. */
export const isOn = (item: Worn): boolean => item.bone != null && item.bone !== SKULL && item.bone !== BELLY;

/** How many of his legs, ribs, ... are still on. */
export function countOn(fossil: FossilState, items: readonly Worn[], part: FossilState["bones"][number]["part"]): number {
  return items.filter((item) => fossil.bones.some((slot) => slot.id === item.bone && slot.part === part)).length;
}

/** The amber is behind his ribs, out of the hook's reach. */
export function isTucked(boss: BossState | null, item: Worn, items: readonly Worn[]): boolean {
  return boss?.fossil != null && item.bone === BELLY && countOn(boss.fossil, items, "rib") > boss.fossil.treasure_ribs;
}

/** One of his bones, lying on the ground. */
export const isLooseBone = (fossil: FossilState, item: Pick<FieldItem, "mineral_id" | "bone">): boolean =>
  item.bone == null && fossil.bones.some((slot) => slot.bone === item.mineral_id);

/** Whether a loose bone has somewhere to go: a place of its kind that's empty. */
export const hasRoomFor = (fossil: FossilState, mineralId: string, items: readonly Worn[]): boolean =>
  fossil.bones.some((slot) => slot.bone === mineralId && !items.some((item) => item.bone === slot.id));

/** When a tail bone goes, the ones behind it move up (backend engine/fossil.py _close_up_tail does the same). */
export function closeUpTail(fossil: FossilState, items: readonly Worn[]): void {
  const places = fossil.bones.filter((slot) => slot.part === "tail").map((slot) => slot.id);
  items
    .filter((item) => item.bone != null && places.includes(item.bone))
    .sort((a, b) => places.indexOf(a.bone!) - places.indexOf(b.bone!))
    .forEach((item, i) => (item.bone = places[i]));
}

/**
 * How a boss fossil walks its beat: a few steps, a stop to sniff around, and so on, turning at the ends. How
 * far it has walked (`travelled`) is the one number both sides need to agree on where it is.
 */
export class Prowl {
  travelled: number;
  /** Legs it still has: one makes it limp, none and it stays where it is. */
  legs = 2;
  /** Too few bones left: it can only stand there and wobble. */
  fallingApart = false;
  private steps: number;
  private rest = 0;
  /** Seconds it's busy with something else: roaring, sweeping, biting. */
  private busy = 0;

  constructor(private readonly state: FossilState) {
    this.travelled = state.travelled;
    this.steps = state.stride;
  }

  get resting(): boolean {
    return this.rest > 0;
  }

  /** Current speed, px/s. */
  get speed(): number {
    if (this.legs === 0 || this.fallingApart || this.busy > 0 || this.rest > 0) return 0;
    return this.state.speed * (this.legs === 1 ? this.state.limp_mult : 1);
  }

  /** Where its hip is, and which way it faces (1 = right). */
  get position(): { x: number; facing: 1 | -1 } {
    const { left, right } = this.state;
    const span = right - left;
    const along = (this.state.start + this.travelled) % (2 * span);
    return along <= span ? { x: left + along, facing: 1 } : { x: right - (along - span), facing: -1 };
  }

  /** It stops for this long to do something. */
  pause(seconds: number): void {
    this.busy = Math.max(this.busy, seconds);
  }

  /** Walk on. Returns true when it just stopped to sniff around. */
  update(dt: number): boolean {
    if (this.busy > 0) {
      this.busy -= dt;
      return false;
    }
    if (this.rest > 0) {
      this.rest -= dt;
      return false;
    }
    if (this.legs === 0) {
      // Sitting on the ground it can still look for its bones
      this.rest = this.state.rest_seconds;
      return true;
    }
    const step = this.speed * dt;
    const span = this.state.right - this.state.left;
    const toEnd = span - ((this.state.start + this.travelled) % span);
    if (step >= toEnd) {
      this.travelled += toEnd + 0.01; // just past the end, so it faces the other way
      return this.stop(TURN_SECONDS);
    }
    this.travelled += step;
    this.steps -= step;
    return this.steps <= 0 ? this.stop(0) : false;
  }

  private stop(extra: number): boolean {
    this.steps = this.state.stride;
    this.rest = this.state.rest_seconds + extra;
    return true;
  }
}
