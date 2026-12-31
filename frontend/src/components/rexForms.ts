import { REX_SCALE } from "../art/rexArt";
import { bonesOf, Roam } from "../game/fossilForms";
import type { FieldItem, FormState, FossilState } from "../game/types";

/** Where a part goes: from the middle of his skull as if he faced right (px), or a spot in the world. */
export interface Pose {
  x: number;
  y: number;
  /** Radians; in the world it's already turned the way it should show. */
  turn: number;
  scale: number;
  /** Drawn mirrored (a crab's front legs, a dragon's tail on its way left). */
  mirrored?: boolean;
  /** (x, y) is a spot in the world. */
  world?: boolean;
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const mixed = (a: Pose, b: Pose, k: number): Pose => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k), turn: mix(a.turn, b.turn, k), scale: mix(a.scale, b.scale, k) });
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const ease = (k: number) => k * k * (3 - 2 * k);

/** A frog's legs, near and far: folded beside him, and stretched out behind him in a leap. */
const FROG_LEGS: Record<string, { sitting: Pose; leaping: Pose }> = {
  leg1: { sitting: { x: -92, y: 62, turn: 0.3, scale: 0.9 }, leaping: { x: -160, y: 146, turn: 0.86, scale: 1 } },
  leg2: { sitting: { x: -128, y: 52, turn: 0.42, scale: 0.86 }, leaping: { x: -176, y: 92, turn: 1.32, scale: 0.95 } },
};
/** A crab's legs, two on either side, and its claw. */
const CRAB_LEGS: Record<string, Pose> = {
  rib1: { x: -150, y: 84, turn: 0.75, scale: 1.25 },
  rib2: { x: -84, y: 118, turn: 0.4, scale: 1.35 },
  rib3: { x: 52, y: 124, turn: -0.35, scale: 1.35, mirrored: true },
  rib4: { x: 112, y: 100, turn: -0.7, scale: 1.25, mirrored: true },
};
const CRAB_CLAW: Pose = { x: 188, y: 8, turn: -1.05, scale: 1.9 };
/** A dragon's tail gets thinner towards the end; the last bit behind a stretch of it starts this far from its middle. */
const DRAGON_TAIL: Record<string, number> = { tail1: 1.12, tail2: 1.02, tail3: 0.9, tail4: 0.76 };
const TAIL_HALF = 58 * REX_SCALE;
const TIP_GAP = 16;
/** Its waves while it moves along, and while it hangs there (px). */
const RIPPLE = 7;

const LAND_SECONDS = 0.28;

/**
 * What King Rex looks like once he has turned into a frog, a crab or a dragon: where his skull is and where the bones
 * he has left go. The puppet itself (sprites, fire, teeth) is in kingRex.ts.
 */
export class RexForm {
  readonly roam: Roam;
  /** The middle of his skull, and how it's tilted. */
  x = 0;
  y = 0;
  lean = 0;
  /** 0..1: his claw is up. */
  claw = 0;
  private clock = 0;
  private landed = LAND_SECONDS;
  private heading = 0;

  constructor(
    readonly form: FormState,
    private readonly fossil: FossilState,
    travelled: number,
  ) {
    this.roam = new Roam(form, travelled);
    this.settle(0);
  }

  get kind(): FormState["kind"] {
    return this.form.kind;
  }

  get facing(): 1 | -1 {
    return this.roam.at().facing;
  }

  /** On he goes, with the bones he has left. */
  update(dt: number, worn: readonly Pick<FieldItem, "bone">[], chasing: boolean): "off" | "there" | null {
    this.roam.bones = bonesOf(this.fossil, this.form, worn) / this.fossil.bones.filter((slot) => this.form.parts.some((part) => part === slot.part)).length;
    this.roam.chasing = chasing;
    const step = this.roam.update(dt);
    if (step === "there") this.landed = 0;
    this.settle(dt);
    return step;
  }

  private settle(dt: number): void {
    this.clock += dt;
    this.landed = Math.min(LAND_SECONDS, this.landed + dt);
    const { x, y } = this.roam.at();
    const { stretch, gathering } = this.roam;
    const squash = Math.sin((this.landed / LAND_SECONDS) * Math.PI);
    this.x = x;
    if (this.kind === "frog") {
      this.y = y + 20 * squash + 24 * ease(gathering) + (stretch === 0 ? Math.sin(this.clock * 2.4) * 2 : 0);
      this.lean = stretch > 0 ? mix(-0.34, 0.24, ease(stretch)) : -0.1 * gathering + 0.06 * squash;
    } else if (this.kind === "crab") {
      const going = this.roam.speed > 0 ? 1 : 0;
      this.y = y - going * Math.abs(Math.sin(this.roam.travelled * 0.055)) * 9 + 8 * squash + 7 * gathering + (going ? 0 : Math.sin(this.clock * 2.2) * 2);
      this.lean = going * 0.05 * Math.sin(this.roam.travelled * 0.055) + 0.02 * Math.sin(this.clock * 1.6);
    } else {
      this.y = y + this.ripple(0);
      const ahead = this.roam.at(26);
      const behind = this.roam.at(-26);
      const steep = Math.atan2(ahead.y - behind.y, Math.abs(ahead.x - behind.x) + 20);
      this.heading += (Math.max(-0.5, Math.min(0.5, steep * 0.6)) - this.heading) * Math.min(1, dt * 7);
      this.lean = this.heading;
    }
  }

  private ripple(behind: number): number {
    return Math.sin(this.clock * 3.2 - behind * 0.013) * RIPPLE;
  }

  /** Where this bone goes (null: it isn't part of what he is now). `tip`: the last bit of a tail, behind the bone in `last`. */
  pose(place: string): Pose | null {
    if (this.kind === "frog") return this.frogLeg(place);
    if (this.kind === "crab") return this.crabPart(place);
    const seat = this.form.seats[place];
    return seat ? this.tailPiece(seat[0], TAIL_HALF * (DRAGON_TAIL[place] ?? 1), DRAGON_TAIL[place] ?? 1) : null;
  }

  /** A dragon's last bit of tail, behind this bone. */
  tip(last: string): Pose {
    const scale = DRAGON_TAIL[last] ?? 1;
    return this.tailPiece(this.form.seats[last][0] + TAIL_HALF * scale + TIP_GAP, 14, Math.min(1, scale * 1.3));
  }

  private frogLeg(place: string): Pose | null {
    const leg = FROG_LEGS[place];
    if (!leg) return null;
    const { stretch, gathering } = this.roam;
    // They push off, trail behind him, and come forward again to land on
    const out = stretch === 0 ? 0 : ease(clamp01(Math.min(stretch / 0.16, (1 - stretch) / 0.22)));
    const pose = mixed(leg.sitting, leg.leaping, out);
    // On the ground the feet stay where they are while he ducks
    return stretch === 0 ? { ...pose, y: pose.y - 20 * Math.sin((this.landed / LAND_SECONDS) * Math.PI) - 24 * ease(gathering), turn: pose.turn + 0.12 * gathering } : pose;
  }

  private crabPart(place: string): Pose | null {
    if (place === "arm") {
      const up = this.claw;
      return { ...CRAB_CLAW, x: CRAB_CLAW.x + 14 * up, y: CRAB_CLAW.y - 26 * up + Math.sin(this.clock * 2.6) * 4, turn: CRAB_CLAW.turn + Math.sin(this.clock * 2.6) * 0.06 - 0.2 * up + Math.sin(this.clock * 26) * 0.07 * up, scale: CRAB_CLAW.scale * (1 + 0.12 * up) };
    }
    const leg = CRAB_LEGS[place];
    if (!leg) return null;
    const i = Number(place.slice(-1));
    const going = this.roam.speed > 0 ? 1 : 0.12;
    const step = this.roam.travelled * 0.11 + i * 1.9 + (going < 1 ? this.clock * 2 : 0);
    return { ...leg, y: leg.y - Math.max(0, Math.sin(step)) * 16 * going, turn: leg.turn + Math.cos(step) * 0.26 * going };
  }

  private tailPiece(behind: number, half: number, scale: number): Pose {
    const a = this.roam.at(-behind - half);
    const b = this.roam.at(-behind + half);
    const { x, y } = this.roam.at(-behind);
    const turn = Math.atan2(b.y + this.ripple(behind - half) - a.y - this.ripple(behind + half), b.x - a.x);
    const left = Math.abs(turn) > Math.PI / 2;
    return { x, y: y + this.ripple(behind), turn: left ? turn + Math.PI : turn, scale, mirrored: left, world: true };
  }
}
