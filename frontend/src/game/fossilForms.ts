import { countOn } from "./fossil";
import type { FieldItem, FormState, FossilForm, FossilState } from "./types";

type Worn = Pick<FieldItem, "bone">;

/** A little past a stop, so it already looks to where it goes next. */
const PAST = 0.01;
/** At the end of a rest it takes this long to gather itself. */
export const READY_SECONDS = 0.4;
/** ...and how long until it sets off for the first time. */
const FIRST_REST = 0.5;

/** What he could still turn into: one for every group of bones he has any of (backend engine/fossil.py groups_left). */
export const groupsLeft = (fossil: FossilState, items: readonly Worn[]): FossilForm[] => fossil.forms.filter((form) => bonesOf(fossil, form, items) > 0);

/** How many bones of this group he still has on. */
export const bonesOf = (fossil: FossilState, form: Pick<FossilForm, "parts">, items: readonly Worn[]): number => form.parts.reduce((sum, part) => sum + countOn(fossil, items, part), 0);

/** Only one group is left: he can't hold himself together any more. */
export const fallingApart = (fossil: FossilState, items: readonly Worn[]): boolean => fossil.form === null && groupsLeft(fossil, items).length <= 1;

/**
 * How far along the player is: one group may stay, so what counts is the bones of the others, and the shortest way is
 * to leave the biggest one. `share`: 0..1 of that way.
 */
export function clearing(fossil: FossilState, items: readonly Worn[]): { left: { form: FossilForm; bones: number }[]; share: number } {
  const left = fossil.forms.map((form) => ({ form, bones: bonesOf(fossil, form, items) }));
  const rest = (counts: number[]) => counts.reduce((sum, n) => sum + n, 0) - Math.max(...counts);
  const whole = rest(fossil.forms.map((form) => fossil.bones.filter((slot) => form.parts.some((part) => part === slot.part)).length));
  return { left, share: 1 - Math.min(1, rest(left.map(({ bones }) => bones)) / whole) };
}

/**
 * Whether a companion that breaks rocks on its own (Pebble the Golem) may have this one. The player decides what King
 * Rex turns into, so off him it only takes bones of a group they have started on: the one that's closest to gone.
 */
export function mayBreak(fossil: FossilState, items: readonly Worn[], { bone }: Worn): boolean {
  if (bone == null || fossil.form || fossil.forms.length === 0) return true;
  const part = fossil.bones.find((slot) => slot.id === bone)?.part;
  const shares = fossil.forms.map((form) => ({ form, share: bonesOf(fossil, form, items) / fossil.bones.filter((slot) => form.parts.some((p) => p === slot.part)).length })).filter(({ share }) => share > 0 && share < 1);
  const least = Math.min(...shares.map(({ share }) => share));
  return shares.some(({ form, share }) => share === least && form.parts.some((p) => p === part));
}

export interface Spot {
  x: number;
  y: number;
  /** 1 = facing right. */
  facing: 1 | -1;
}

type Way = Pick<FormState, "kind" | "path" | "leap" | "facing">;

/** The stretch of its path it's on after this many px (before the start: on the last one), and how far along that. */
function stretchAt(form: Way, distance: number): { i: number; along: number; length: number } {
  const { path } = form;
  const lengths = path.map(([x, y], i) => Math.hypot(path[(i + 1) % path.length][0] - x, path[(i + 1) % path.length][1] - y));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  let along = ((distance % total) + total) % total;
  let i = 0;
  while (i < path.length - 1 && along >= lengths[i]) along -= lengths[i++];
  return { i, along, length: lengths[i] };
}

/** Where a form is after this many px along its path (backend engine/fossil_forms.py along does exactly the same). */
export function along(form: Way, distance: number): Spot {
  const { i, along: come, length } = stretchAt(form, distance);
  const [ax, ay] = form.path[i];
  const [bx, by] = form.path[(i + 1) % form.path.length];
  const f = come / length;
  return { x: ax + (bx - ax) * f, y: ay + (by - ay) * f - form.leap * length * 4 * f * (1 - f), facing: form.kind === "crab" ? form.facing : bx >= ax ? 1 : -1 };
}

/**
 * How a changed King Rex gets around: a frog leaps from stop to stop, a crab scuttles, and a dragon winds along behind
 * its amber, or stops to look for it. `travelled` is the one number both sides need to agree on where he is.
 */
export class Roam {
  travelled: number;
  /** The share of its bones it still has: every one that goes makes it slower, and without any it stays where it is. */
  bones = 1;
  /** Dragon: its amber is still ahead of it. */
  chasing = false;
  private rest: number;
  /** Seconds it's busy with something else, from the moment it's on the ground. */
  private busy = 0;
  /** Seconds the hook holds on to it, wherever it is. */
  private held = 0;
  /** Dragon: px until it stops to look around. */
  private steps: number;

  constructor(
    readonly form: FormState,
    travelled: number,
  ) {
    this.travelled = travelled;
    this.rest = Math.min(FIRST_REST, form.rest_seconds); // no free shot at him while he's still getting up
    this.steps = form.stride;
  }

  /** Where it is, or this far ahead of or behind that along its path. */
  at(ahead = 0): Spot {
    return along(this.form, this.travelled - this.form.since + ahead);
  }

  /** In the middle of a leap or a dash: how much of it is done (0 at a stop, and always for a dragon). */
  get stretch(): number {
    if (this.form.kind === "dragon") return 0;
    const { along: come, length } = stretchAt(this.form, this.travelled - this.form.since);
    return come <= PAST * 2 ? 0 : come / length;
  }

  /** Where it stops next. */
  get nextStop(): { x: number; y: number } {
    const { path } = this.form;
    const [x, y] = path[(stretchAt(this.form, this.travelled - this.form.since).i + 1) % path.length];
    return { x, y };
  }

  get airborne(): boolean {
    return this.form.leap > 0 && this.stretch > 0;
  }

  get resting(): boolean {
    return this.rest > 0 || this.busy > 0;
  }

  /** 0..1: about to move on. */
  get gathering(): number {
    return this.bones === 0 || this.busy > 0 || this.rest <= 0 ? 0 : Math.max(0, 1 - this.rest / READY_SECONDS);
  }

  /** Current speed, px/s. */
  get speed(): number {
    const { speed, slowest, kind } = this.form;
    if (this.held > 0 || (!this.airborne && this.resting)) return 0;
    if (this.bones === 0 && (kind === "dragon" || this.stretch === 0)) return 0;
    return speed * (slowest + (1 - slowest) * this.bones);
  }

  /** It stops for this long to do something (a leap it finishes first). */
  pause(seconds: number): void {
    this.busy = Math.max(this.busy, seconds);
  }

  /** The hook pulls at it: it hangs where it is. */
  hold(seconds: number): void {
    this.held = Math.max(this.held, seconds);
  }

  letGo(): void {
    this.held = 0;
  }

  /** On it goes. Says when it takes off for its next stop, and when it gets there. */
  update(dt: number): "off" | "there" | null {
    if (this.held > 0) {
      this.held -= dt;
      return null;
    }
    if (!this.airborne) {
      if (this.busy > 0) {
        this.busy -= dt;
        return null;
      }
      if (this.rest > 0) {
        this.rest -= dt;
        return this.rest <= 0 && this.bones > 0 ? "off" : null;
      }
    }
    const step = this.speed * dt;
    if (step === 0) return null;
    if (this.form.kind === "dragon") {
      this.travelled += step;
      if (this.chasing) return null;
      this.steps -= step;
      return this.steps <= 0 ? this.stop() : null;
    }
    const { along: come, length } = stretchAt(this.form, this.travelled - this.form.since);
    if (step < length - come) {
      this.travelled += step;
      return null;
    }
    this.travelled += length - come + PAST;
    return this.stop();
  }

  private stop(): "there" {
    this.rest = this.form.rest_seconds;
    this.steps = this.form.stride;
    return "there";
  }
}
