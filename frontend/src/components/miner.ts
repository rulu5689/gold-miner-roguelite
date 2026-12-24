import type Phaser from "phaser";
import { CRANK_REACH, FORE_ARM, MINER_PARTS, minerPart, minerTexture, paintMiner, UPPER_ARM, type Gear } from "../art/minerArt";
import type { Point } from "./rope";

/** Shoulders and neck, seen from between the miner's feet. */
const NECK = { x: 1, y: -54 };
const NEAR_SHOULDER = { x: 9, y: -48 };
const FAR_SHOULDER = { x: 13, y: -50 };
/** How far left of the drum the miner stands. */
const STAND = 45;

/** Where each transformation's headgear sparks: on the end of the fuse, on the coil. */
const SPARKS: Partial<Record<Gear, { x: number; y: number; tint: number }>> = {
  demolitionistGear: { x: 10, y: -61, tint: 0xffc04a },
  magnetronGear: { x: 0.4, y: -61.5, tint: 0x5cb8ff },
};

/** Where the elbow goes when a hand has to reach `to` (it bends downward). */
function elbow(from: Point, to: Point): Point {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const d = Math.min(Math.hypot(dx, dy), UPPER_ARM + FORE_ARM - 0.5) || 1;
  const along = (d * d + UPPER_ARM * UPPER_ARM - FORE_ARM * FORE_ARM) / (2 * d);
  const aside = Math.sqrt(Math.max(0, UPPER_ARM * UPPER_ARM - along * along));
  const ux = dx / Math.hypot(dx, dy || 0.001);
  const uy = dy / Math.hypot(dx || 0.001, dy);
  return { x: from.x + ux * along - uy * aside, y: from.y + uy * along + ux * aside };
}

/** One arm: shoulder to elbow to hand. */
class Arm {
  private readonly upper: Phaser.GameObjects.Image;
  private readonly fore: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene, depth: number, dim = false) {
    this.upper = minerPart(scene, "upperArm").setDepth(depth);
    this.fore = minerPart(scene, "foreArm").setDepth(depth);
    if (dim) for (const part of [this.upper, this.fore]) part.setTint(0xc4b4b4);
  }

  reach(shoulder: Point, hand: Point): void {
    const e = elbow(shoulder, hand);
    this.upper.setPosition(shoulder.x, shoulder.y).setRotation(Math.atan2(e.y - shoulder.y, e.x - shoulder.x));
    this.fore.setPosition(e.x, e.y).setRotation(Math.atan2(hand.y - e.y, hand.x - e.x));
  }
}

/**
 * The miner and the winch. The drum spins with the rope (one way when shooting, the other when
 * reeling), and the miner cranks it with both hands. The head follows the hook, and blinks.
 */
export class Miner {
  private readonly drum: Phaser.GameObjects.Image;
  private readonly crank: Phaser.GameObjects.Image;
  private readonly body: Phaser.GameObjects.Image;
  private readonly head: Phaser.GameObjects.Image;
  private readonly beam: Phaser.GameObjects.Image;
  /** Headgear for the latest transformation, and the light on it. */
  private readonly gear: Phaser.GameObjects.Image;
  private readonly spark: Phaser.GameObjects.Image;
  private worn: Gear | null = null;
  private readonly near: Arm;
  private readonly far: Arm;
  private drumAngle = 0;
  private time = 0;
  private nextBlink = 2;
  private headTurn = 0;
  /** Extra offsets driven by tweens: a hop when cheering (arms up), a shake when flinching. */
  private readonly hop = { y: 0, arms: 0 };
  private readonly shake = { x: 0 };

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly x: number,
    private readonly drumY: number,
    private readonly groundY: number,
  ) {
    for (const step of paintMiner(scene)) void step;
    minerPart(scene, "frame", x, groundY).setDepth(8);
    this.far = new Arm(scene, 8.5, true);
    this.body = minerPart(scene, "body").setDepth(8.6);
    this.drum = minerPart(scene, "drum", x, drumY).setDepth(9);
    this.crank = minerPart(scene, "crank", x, drumY).setDepth(9.1);
    this.beam = minerPart(scene, "beam").setDepth(8.65).setAlpha(0.28);
    this.head = minerPart(scene, "head").setDepth(9.2);
    this.gear = minerPart(scene, "tycoonGear").setDepth(9.25).setVisible(false);
    this.spark = scene.add.image(0, 0, "fx:spark").setDepth(9.28).setBlendMode("ADD").setVisible(false);
    this.near = new Arm(scene, 9.3);
    this.update(0, "swinging");
  }

  /** A happy hop with both arms in the air (big haul, trinket). */
  cheer(): void {
    this.scene.tweens.add({ targets: this.hop, y: 14, duration: 140, yoyo: true, repeat: 2, ease: "Quad.out" });
    this.scene.tweens.add({ targets: this.hop, arms: 1, duration: 120, hold: 620, yoyo: true, ease: "Sine.inOut" });
  }

  /** Dress for the latest of these transformations. */
  wear(transformations: readonly string[]): void {
    const gear = `${transformations[transformations.length - 1]}Gear` as Gear;
    if (gear === this.worn || !(gear in MINER_PARTS)) return;
    this.worn = gear;
    const scale = this.head.scaleX;
    this.gear.setTexture(minerTexture(gear)).setVisible(true).setScale(scale);
    this.scene.tweens.add({ targets: this.gear, scaleX: { from: scale * 1.7, to: scale }, scaleY: { from: scale * 1.7, to: scale }, duration: 420, ease: "Bounce.out" });
  }

  /** A startled jolt (snake bite). */
  flinch(): void {
    this.scene.tweens.add({ targets: this.shake, x: { from: -5, to: 5 }, duration: 50, yoyo: true, repeat: 3, onComplete: () => (this.shake.x = 0) });
  }

  /** The winch hiccups: something just grabbed on. */
  jolt(): void {
    this.scene.tweens.add({ targets: this.drum, scaleX: this.drum.scaleX * 1.12, scaleY: this.drum.scaleY * 0.9, duration: 60, yoyo: true });
  }

  /**
   * Call every frame with the hook's state and tip. `strain` (0..1) is how heavy the load is: the
   * crank turns slower and the miner heaves harder.
   */
  update(dt: number, state: "swinging" | "shooting" | "reeling", strain = 0, tip?: Point): void {
    this.time += dt;
    if (state === "shooting") this.drumAngle += dt * 9;
    if (state === "reeling") this.drumAngle -= dt * 7 * (1 - 0.7 * strain);
    this.drum.setRotation(this.drumAngle);
    this.crank.setRotation(this.drumAngle);
    const crank = { x: Math.cos(this.drumAngle) * CRANK_REACH, y: Math.sin(this.drumAngle) * CRANK_REACH };

    // Breathing while waiting; rocking with the crank while working it, leaning back into heavy loads
    const working = state === "reeling";
    const breath = Math.sin(this.time * 2.5);
    const lean = working ? -0.1 * strain + crank.x * 0.0022 : 0;
    const feet = { x: this.x - STAND + this.shake.x, y: this.groundY - 7 - this.hop.y };
    this.body.setPosition(feet.x, feet.y).setRotation(lean);
    this.body.setScale(this.body.scaleX, this.body.scaleX * (working ? 1 + crank.y * 0.0012 : 1 + breath * 0.008));

    const tall = this.body.scaleY / this.body.scaleX;
    const at = (p: Point): Point => {
      const y = p.y * tall;
      return { x: feet.x + p.x * Math.cos(lean) - y * Math.sin(lean), y: feet.y + p.x * Math.sin(lean) + y * Math.cos(lean) };
    };

    // The head looks along the rope, a little late
    const neck = at(NECK);
    const look = tip ? Math.max(-0.12, Math.min(0.42, Math.atan2(tip.y - neck.y, Math.abs(tip.x - neck.x) + 90) * 0.5)) : 0;
    this.headTurn += (look - this.headTurn) * Math.min(1, dt * 7);
    this.nextBlink -= dt;
    if (this.nextBlink < -0.13) this.nextBlink = 1.5 + Math.random() * 3.5;
    const straining = working && strain > 0.6 && Math.sin(this.time * 6) > -0.4; // eyes shut from the effort
    this.head
      .setTexture(minerTexture(this.nextBlink < 0 || straining ? "headBlink" : "head"))
      .setPosition(neck.x, neck.y)
      .setRotation(this.headTurn + lean * 0.5);
    const turn = this.head.rotation;
    this.beam.setPosition(neck.x + 17 * Math.cos(turn) + 28.8 * Math.sin(turn), neck.y + 17 * Math.sin(turn) - 28.8 * Math.cos(turn)).setRotation(turn);

    if (this.worn) {
      this.gear.setPosition(neck.x, neck.y).setRotation(turn);
      const spark = SPARKS[this.worn];
      this.spark.setVisible(spark !== undefined);
      if (spark) {
        this.spark
          .setPosition(neck.x + spark.x * Math.cos(turn) - spark.y * Math.sin(turn), neck.y + spark.x * Math.sin(turn) + spark.y * Math.cos(turn))
          .setTint(spark.tint)
          .setRotation(this.time * 7)
          .setScale(0.36 + 0.22 * Math.abs(Math.sin(this.time * 23)) + 0.1 * Math.random());
      }
    }

    // Both hands on the crank, or up in the air
    const handle = { x: this.x + crank.x, y: this.drumY + crank.y };
    const up = this.hop.arms;
    const wave = Math.sin(this.time * 22) * 3 * up;
    const hand = (dx: number, raised: Point): Point => ({ x: handle.x + dx + (raised.x - handle.x - dx) * up, y: handle.y + (raised.y - handle.y) * up });
    const near = at(NEAR_SHOULDER);
    const far = at(FAR_SHOULDER);
    this.near.reach(near, hand(0, { x: near.x - 16 + wave, y: near.y - 42 }));
    this.far.reach(far, hand(2, { x: far.x + 20 - wave, y: far.y - 40 }));
  }
}
