import type Phaser from "phaser";
import { COG, CRANK_REACH, FORE_ARM, HAT_LIFT, HEAD_SCALE, MINER_PARTS, minerPart, minerTexture, type Mood, OVER_HAT, paintMiner, UPPER_ARM, type Gear } from "../art/minerArt";
import { WIND_UP } from "../game/stomp";
import type { Point } from "./rope";

/** The crank turns this many times as fast as usual at most: any faster and it's a blur. */
const FASTEST_CRANK = 2.5;
/** How far left of the drum the miner stands. */
export const STAND = 58;
/** Neck and shoulders, seen from between the miner's feet. */
export const NECK = { x: 0, y: -42 };
/** The near shoulder swings forward as the hand leaves the hip. */
export const NEAR_SHOULDER = { x: -8, y: -34.5, forward: 12 };
export const FAR_SHOULDER = { x: 13, y: -35.5 };
/** Where the near hand rests while there's nothing to crank: on the hip (from its shoulder). */
const HIP = polar({ x: -3, y: 15.5 });
/** Up in the air: a fist, or the hat (from the near shoulder). */
const FIST = polar({ x: 28, y: -25 });
const HAT_UP = polar({ x: 26, y: -30 });
/** Where the hand holds the hat: by the brim, in front (head units). */
export const BRIM = { x: 21, y: -20 };
/** The lamp on the hat, from the neck (head units). */
const LAMP = { x: 18, y: -29.6 - HAT_LIFT };

/** Where each transformation's headgear sparks: on the end of the fuse, on the coil (head units). */
const SPARKS: Partial<Record<Gear, Point & { tint: number }>> = {
  demolitionistGear: { x: 10, y: -61, tint: 0xffc04a },
  magnetronGear: { x: 0.4, y: -61.5, tint: 0x5cb8ff },
  superconductorGear: { x: 3, y: -66, tint: 0xaee4ff },
};

/** How long each cheer takes, and hurling something, seconds. */
const CHEER = { fist: 1.45, hat: 2.1, hurl: 0.95 };
/**
 * Hurling: which way the arm points (radians) as it winds up, lets go, and comes down again (the short way).
 * To the right it goes back behind the head and over the top; to the left, down in front and over the shoulder.
 */
const HURL_FAR = 34;
const HURL = {
  right: { from: Math.PI * 1.22, to: Math.PI * 1.9, after: Math.PI * -0.1, swing: 0.5, lean: 0.2 },
  left: { from: 0.4, to: Math.PI * -0.78, after: Math.PI * 1.22, swing: -0.4, lean: -0.17 },
};

interface Reach {
  turn: number;
  far: number;
}

interface Pose {
  /** How far the near arm is up, and where its hand goes (`dip`: this much lower). */
  up: number;
  hand: Reach;
  dip: number;
  /** 0 = the hat is on, 1 = it's in the hand. */
  waved: number;
  /** How tall the miner stands: 1 = as always. */
  stretch: number;
  /** Leaning back (below 0) or forward, radians. */
  lean: number;
}

/** A direction and a distance: hands swing around the shoulder instead of cutting through the chest. */
function polar(p: Point): Reach {
  return { turn: Math.atan2(p.y, p.x), far: Math.hypot(p.x, p.y) };
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const between = (a: Reach, b: Reach, k: number): Reach => ({ turn: mix(a.turn, b.turn, k), far: mix(a.far, b.far, k) });
const ease = (k: number) => k * k * (3 - 2 * k);
const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));
/** 0 before `from`, 1 after `to`, smooth in between. */
const ramped = (t: number, from: number, to: number) => ease(clamp((t - from) / (to - from), 0, 1));

const REST: Pose = { up: 0, hand: FIST, dip: 0, waved: 0, stretch: 1, lean: 0 };

/** Where the elbow goes when a hand has to reach `to` (it bends downward, or backward with the hand on the hip). */
function elbow(from: Point, to: Point): Point {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const real = Math.hypot(dx, dy) || 1;
  const d = Math.min(real, UPPER_ARM + FORE_ARM - 0.5);
  const along = (d * d + UPPER_ARM * UPPER_ARM - FORE_ARM * FORE_ARM) / (2 * d);
  const aside = Math.sqrt(Math.max(0, UPPER_ARM * UPPER_ARM - along * along));
  const stretch = Math.max(1, real / d);
  const ux = dx / real;
  const uy = dy / real;
  return { x: from.x + ux * along * stretch - uy * aside, y: from.y + uy * along * stretch + ux * aside };
}

/** One arm: shoulder to elbow to hand. It stretches a little rather than let go. */
export class Arm {
  readonly upper: Phaser.GameObjects.Image;
  readonly fore: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, depth: number, foreDepth: number, tint = 0xffffff, detail = 1) {
    this.upper = minerPart(scene, "upperArm", 0, 0, detail).setDepth(depth).setTint(tint);
    this.fore = minerPart(scene, "foreArm", 0, 0, detail).setDepth(foreDepth).setTint(tint);
  }

  reach(shoulder: Point, hand: Point): void {
    const e = elbow(shoulder, hand);
    const { scaleY } = this.upper;
    const place = (part: Phaser.GameObjects.Image, from: Point, to: Point, length: number) =>
      part
        .setPosition(from.x, from.y)
        .setRotation(Math.atan2(to.y - from.y, to.x - from.x))
        .setScale(scaleY * Math.max(1, Math.hypot(to.x - from.x, to.y - from.y) / length), scaleY);
    place(this.upper, shoulder, e, UPPER_ARM);
    place(this.fore, e, hand, FORE_ARM);
  }
}

/**
 * The miner and the winch. The drum spins with the rope (one way when shooting, the other when reeling),
 * driven by a cog the miner cranks. While aiming there's a hand on the hip; a heavy load is hard work and
 * shows; good loot gets a fist pump, great loot the hat waved in the air.
 */
export class Miner {
  private readonly drum: Phaser.GameObjects.Image;
  private readonly cog: Phaser.GameObjects.Image;
  private readonly crank: Phaser.GameObjects.Image;
  private readonly body: Phaser.GameObjects.Image;
  private readonly head: Phaser.GameObjects.Image;
  private readonly hat: Phaser.GameObjects.Image;
  private readonly beam: Phaser.GameObjects.Image;
  /** Headgear for the latest transformation, and the light on it. */
  private readonly gear: Phaser.GameObjects.Image;
  private readonly spark: Phaser.GameObjects.Image;
  private worn: Gear | null = null;
  private readonly near: Arm;
  private readonly far: Arm;
  private readonly scale: number;
  private drumAngle = 0;
  private time = 0;
  private nextBlink = 2;
  private headTurn = 0;
  /** 0 = hand on the hip, 1 = both hands on the crank. */
  private grip = 0;
  /** 0 = the far hand holds the crank, 1 = it let go (the rope is running out). */
  private off = 0;
  private cheering: { kind: keyof typeof CHEER; t: number } | null = null;
  private hurling = HURL.right;
  private startled = 0;
  /** Where the near hand is. */
  hand: Point;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly x: number,
    private readonly drumY: number,
    private readonly groundY: number,
  ) {
    for (const step of paintMiner(scene)) void step;
    minerPart(scene, "frame", x, groundY).setDepth(8);
    this.body = minerPart(scene, "body").setDepth(8.6);
    this.beam = minerPart(scene, "beam").setDepth(8.65);
    this.drum = minerPart(scene, "drum", x, drumY).setDepth(9);
    this.cog = minerPart(scene, "cog", x + COG.x, drumY + COG.y).setDepth(9.02);
    this.far = new Arm(scene, 8.5, 9.08, 0xdccbc0);
    this.crank = minerPart(scene, "crank", x + COG.x, drumY + COG.y).setDepth(9.1);
    this.head = minerPart(scene, "calm").setDepth(9.2);
    this.hat = minerPart(scene, "hat").setDepth(9.24);
    this.gear = minerPart(scene, "tycoonGear").setDepth(9.25).setVisible(false);
    this.spark = scene.add.image(0, 0, "fx:spark").setDepth(9.28).setBlendMode("ADD").setVisible(false);
    this.near = new Arm(scene, 9.3, 9.31);
    this.scale = this.body.scaleX;
    this.hand = { x, y: drumY };
    this.update(0, "swinging");
  }

  /** Good loot: a fist pump. `great` loot: the hat comes off and gets waved about. */
  cheer(great = false): void {
    // A transformation's headgear stays on
    const kind = great && !this.worn ? "hat" : "fist";
    if (this.cheering?.kind === "hurl" || (this.cheering?.kind === "hat" && kind === "fist")) return; // busy, or already happier than that
    if (this.cheering?.kind === kind && this.cheering.t < CHEER[kind] * 0.6) return;
    this.cheering = { kind, t: 0 };
  }

  /** Hurls something: it's in the `hand` until WIND_UP (game/stomp.ts), then it flies. */
  hurl(left: boolean): void {
    this.hurling = left ? HURL.left : HURL.right;
    this.cheering = { kind: "hurl", t: 0 };
  }

  /** Dress for the latest of these transformations. */
  wear(transformations: readonly string[]): void {
    const gear = `${transformations[transformations.length - 1]}Gear` as Gear;
    if (gear === this.worn || !(gear in MINER_PARTS)) return;
    this.worn = gear;
    if (this.cheering?.kind === "hat") this.cheering = null;
    const hatStays = OVER_HAT.includes(gear);
    this.hat.setVisible(hatStays);
    this.beam.setVisible(hatStays);
    this.gear.setTexture(minerTexture(gear)).setVisible(true).setScale(this.scale);
    this.scene.tweens.add({ targets: this.gear, scaleX: { from: this.scale * 1.7, to: this.scale }, scaleY: { from: this.scale * 1.7, to: this.scale }, duration: 420, ease: "Bounce.out" });
  }

  /** A startled jolt (snake bite). */
  flinch(): void {
    this.startled = 0.5;
    this.cheering = null;
  }

  /** The winch hiccups: something just grabbed on. */
  jolt(): void {
    this.scene.tweens.add({ targets: this.drum, scaleX: this.scale * 1.12, scaleY: this.scale * 0.9, duration: 60, yoyo: true });
  }

  /**
   * Call every frame with the hook's state and tip. `strain` (0..1) is how heavy the load is: the
   * crank turns slower and the miner heaves harder. `pace` is how fast the reel is, 1 = as usual.
   */
  update(dt: number, state: "swinging" | "shooting" | "reeling", strain = 0, tip?: Point, pace = 1): void {
    this.time += dt;
    const working = state === "reeling";
    if (state === "shooting") this.drumAngle += dt * 9;
    if (working) this.drumAngle -= dt * 5.4 * (1 - 0.66 * strain) * Math.min(pace, FASTEST_CRANK);
    const cogAngle = -this.drumAngle * COG.ratio;
    this.drum.setRotation(this.drumAngle);
    this.cog.setRotation(cogAngle);
    this.crank.setRotation(cogAngle);
    const axle = { x: this.x + COG.x, y: this.drumY + COG.y };
    const turn = { x: Math.cos(cogAngle) * CRANK_REACH, y: Math.sin(cogAngle) * CRANK_REACH };
    this.grip += ((working ? 1 : 0) - this.grip) * Math.min(1, dt * 12);
    this.off += ((state === "shooting" ? 1 : 0) - this.off) * Math.min(1, dt * 14);
    this.startled = Math.max(0, this.startled - dt);

    const cheer = this.celebrate(dt);

    // Breathing while waiting, leaning after the hook as it flies; rocking with the crank, and back into heavy loads
    const breath = Math.sin(this.time * 2.5);
    const lean = mix(0.05 * this.off, -0.13 * strain + turn.x * 0.005, this.grip) + cheer.lean;
    const squash = cheer.stretch * mix(1 + breath * 0.012, 1 - turn.y * 0.0035, this.grip);
    const jitter = this.startled > 0 ? Math.sin(this.startled * 62) * 5 * (this.startled / 0.5) : 0;
    const feet = { x: this.x - STAND + jitter, y: this.groundY - 9 };
    this.body.setPosition(feet.x, feet.y).setRotation(lean).setScale(this.scale * (2 - squash), this.scale * squash);
    const at = (p: Point): Point => {
      const y = p.y * squash;
      return { x: feet.x + p.x * Math.cos(lean) - y * Math.sin(lean), y: feet.y + p.x * Math.sin(lean) + y * Math.cos(lean) };
    };

    // The head looks along the rope, a little late
    const neck = at(NECK);
    const look = tip ? clamp(Math.atan2(tip.y - neck.y, Math.abs(tip.x - neck.x) + 90) * 0.42, -0.1, 0.34) : 0;
    this.headTurn += (look - this.headTurn) * Math.min(1, dt * 7);
    this.nextBlink -= dt;
    if (this.nextBlink < -0.13) this.nextBlink = 1.5 + Math.random() * 3.5;
    const facing = mix(this.headTurn, -0.16 + 0.05 * Math.sin(this.time * 14), cheer.up) + lean * 0.5;
    this.head.setTexture(minerTexture(this.mood(working ? strain : 0))).setPosition(neck.x, neck.y).setRotation(facing);
    /** From the neck, in head units, to where it is now. */
    const onHead = (p: Point): Point => {
      const [x, y] = [p.x * HEAD_SCALE, p.y * HEAD_SCALE];
      return { x: neck.x + x * Math.cos(facing) - y * Math.sin(facing), y: neck.y + x * Math.sin(facing) + y * Math.cos(facing) };
    };

    // Hands: near one on the hip, the crank or up in the air; far one on the crank, or off it while it spins freely
    const near = at({ x: NEAR_SHOULDER.x + NEAR_SHOULDER.forward * Math.max(this.grip, cheer.up), y: NEAR_SHOULDER.y });
    const far = at(FAR_SHOULDER);
    const handle = { x: axle.x + turn.x, y: axle.y + turn.y };
    const reach = between(between(HIP, polar({ x: handle.x - near.x, y: handle.y - near.y }), this.grip), cheer.hand, cheer.up);
    const nearHand = { x: near.x + Math.cos(reach.turn) * reach.far, y: near.y + Math.sin(reach.turn) * reach.far + cheer.dip };
    this.hand = nearHand;
    this.near.reach(near, nearHand);
    this.far.reach(far, { x: mix(handle.x + 1, far.x + 15, this.off), y: mix(handle.y, far.y + 3, this.off) });

    // The hat sits on the head, unless it's being waved
    const seat = onHead({ x: 0, y: -HAT_LIFT });
    const { waved } = cheer;
    const tilt = mix(facing, 0.95 + 0.38 * Math.sin((this.cheering?.t ?? 0) * 13), waved);
    const [bx, by] = [BRIM.x * HEAD_SCALE, BRIM.y * HEAD_SCALE];
    const held = { x: nearHand.x - bx * Math.cos(tilt) + by * Math.sin(tilt), y: nearHand.y - bx * Math.sin(tilt) - by * Math.cos(tilt) };
    this.hat.setPosition(mix(seat.x, held.x, waved), mix(seat.y, held.y, waved)).setRotation(tilt);
    const lamp = onHead(LAMP);
    this.beam.setPosition(lamp.x, lamp.y).setRotation(facing).setAlpha(0.28 * (1 - waved));
    this.wearGear(onHead, seat, facing);
  }

  private mood(strain: number): Mood {
    if (this.startled > 0) return "shock";
    if (this.cheering?.kind === "hurl" && this.cheering.t < WIND_UP) return "strain";
    if (this.cheering && this.cheering.t < CHEER[this.cheering.kind] - 0.12) return "joy";
    if (strain > 0.42) return "strain";
    return this.nextBlink < 0 ? "blink" : "calm";
  }

  /** Where a cheer is now. */
  private celebrate(dt: number): Pose {
    const c = this.cheering;
    if (!c) return REST;
    c.t += dt;
    const { t } = c;
    const all = CHEER[c.kind];
    if (t >= all) {
      this.cheering = null;
      return REST;
    }
    if (c.kind === "hurl") {
      const { from, to, after, swing, lean } = this.hurling;
      const back = ramped(t, 0, 0.24);
      const thrown = ramped(t, 0.27, WIND_UP + 0.04);
      const rest = ramped(t, all - 0.32, all);
      const turn = t < WIND_UP + 0.05 ? mix(from, to, thrown) : after + swing * ramped(t, WIND_UP + 0.05, 0.62);
      return { up: ramped(t, 0, 0.12) * (1 - rest), waved: 0, hand: { turn, far: HURL_FAR }, dip: 0, stretch: 1 - 0.08 * back * (1 - thrown), lean: mix(-lean, lean, thrown) * back * (1 - rest) };
    }
    // Knees bend first, then up it goes; the feet stay on the ground
    const crouch = ramped(t, 0, 0.13) * (1 - ramped(t, 0.13, 0.24));
    const up = ramped(t, 0.1, 0.25) * (1 - ramped(t, all - 0.25, all));
    if (c.kind === "hat") {
      const wave = Math.sin(t * 13);
      // The hand is at the brim before the hat comes off, and lets go once it's back on
      const waved = ramped(t, 0.22, 0.4) * (1 - ramped(t, all - 0.42, all - 0.24));
      return { up, waved, hand: { turn: HAT_UP.turn + 0.16 * wave * waved, far: HAT_UP.far + 4 * waved }, dip: 0, stretch: 1 - 0.09 * crouch + 0.05 * waved, lean: -0.07 * up };
    }
    // Yes! Yes! Yes!
    const pump = t > 0.32 && t < all - 0.3 ? Math.sin(((t - 0.32) / (all - 0.62)) * Math.PI * 2) ** 2 : 0;
    return { up, waved: 0, hand: FIST, dip: 15 * pump, stretch: 1 - 0.1 * crouch + 0.06 * up - 0.07 * pump, lean: -0.07 * up };
  }

  private wearGear(onHead: (p: Point) => Point, seat: Point, facing: number): void {
    if (!this.worn) return;
    this.gear.setPosition(seat.x, seat.y).setRotation(facing);
    const spark = SPARKS[this.worn];
    this.spark.setVisible(spark !== undefined);
    if (!spark) return;
    const at = onHead({ x: spark.x, y: spark.y - HAT_LIFT });
    this.spark
      .setPosition(at.x, at.y)
      .setTint(spark.tint)
      .setRotation(this.time * 7)
      .setScale(0.36 + 0.22 * Math.abs(Math.sin(this.time * 23)) + 0.1 * Math.random());
  }
}
