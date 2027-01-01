import type Phaser from "phaser";
import { HAT_LIFT, HEAD_SCALE, minerPart, minerTexture, paintMiner, type Mood } from "../art/minerArt";
import { Arm, BRIM, FAR_SHOULDER, NEAR_SHOULDER, NECK } from "./miner";
import type { Point } from "./rope";

/** Painted this finely: it's seen from close by. */
const DETAIL = 2;

export interface PuppetPose {
  /** Where the hands are, from between the feet (up is negative). */
  near: Point;
  far: Point;
  /** Leaning back (below 0) or forward, radians. */
  lean: number;
  /** Looking down (above 0) or up. */
  look: number;
  /** The hat: 0 = on the head, 1 = in the near hand, being waved. */
  waved: number;
  mood: Mood;
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** The miner away from the winch: as a container that can go anywhere (facing right; flip it with a negative scale). Glides from pose to pose. */
export class MinerPuppet {
  readonly root: Phaser.GameObjects.Container;
  readonly pose: PuppetPose = { near: { x: 12, y: -26 }, far: { x: 24, y: -26 }, lean: 0, look: 0, waved: 0, mood: "calm" };
  private readonly now: PuppetPose = structuredClone(this.pose);
  private readonly body: Phaser.GameObjects.Image;
  private readonly head: Phaser.GameObjects.Image;
  private readonly hat: Phaser.GameObjects.Image;
  private readonly nearArm: Arm;
  private readonly farArm: Arm;
  private time = 0;
  private nextBlink = 1.4;

  constructor(scene: Phaser.Scene, x: number, y: number, scale: number) {
    for (const step of paintMiner(scene, DETAIL)) void step;
    this.body = minerPart(scene, "body", 0, 0, DETAIL);
    this.head = minerPart(scene, "calm", 0, 0, DETAIL);
    this.hat = minerPart(scene, "hat", 0, 0, DETAIL);
    this.nearArm = new Arm(scene, 0, 0, 0xffffff, DETAIL);
    this.farArm = new Arm(scene, 0, 0, 0xdccbc0, DETAIL);
    const { nearArm: n, farArm: f } = this;
    this.root = scene.add.container(x, y, [f.upper, f.fore, this.body, this.head, this.hat, n.upper, n.fore]).setScale(scale);
    this.update(0);
  }

  update(dt: number): void {
    this.time += dt;
    const { pose, now } = this;
    const k = dt === 0 ? 1 : 1 - Math.exp(-dt * 11);
    for (const hand of ["near", "far"] as const) for (const axis of ["x", "y"] as const) now[hand][axis] = mix(now[hand][axis], pose[hand][axis], k);
    for (const part of ["lean", "look", "waved"] as const) now[part] = mix(now[part], pose[part], k);
    const wave = now.waved * Math.sin(this.time * 12);
    const breath = Math.sin(this.time * 2.5) * 0.012;
    const lean = now.lean + wave * 0.03;
    this.body.setRotation(lean);
    this.body.scaleY = (1 / 2 / DETAIL) * (1 + breath + 0.04 * now.waved);
    const tall = 1 + breath + 0.04 * now.waved;
    const at = (p: Point): Point => ({ x: p.x * Math.cos(lean) - p.y * tall * Math.sin(lean), y: p.x * Math.sin(lean) + p.y * tall * Math.cos(lean) });
    const neck = at(NECK);
    const facing = now.look + lean * 0.5 - now.waved * 0.14;
    this.nextBlink -= dt;
    if (this.nextBlink < -0.13) this.nextBlink = 1.4 + Math.random() * 3;
    this.head.setTexture(minerTexture(pose.mood === "calm" && this.nextBlink < 0 ? "blink" : pose.mood, DETAIL)).setPosition(neck.x, neck.y).setRotation(facing);

    const near = at({ x: NEAR_SHOULDER.x + NEAR_SHOULDER.forward * 0.8, y: NEAR_SHOULDER.y });
    const hand = { x: now.near.x + wave * 4, y: now.near.y - Math.abs(wave) * 2 };
    this.nearArm.reach(near, hand);
    this.farArm.reach(at(FAR_SHOULDER), now.far);

    const seat = { x: HEAD_SCALE * HAT_LIFT * Math.sin(facing) + neck.x, y: neck.y - HEAD_SCALE * HAT_LIFT * Math.cos(facing) };
    const tilt = mix(facing, 0.95 + 0.38 * Math.sin(this.time * 12), now.waved);
    const [bx, by] = [BRIM.x * HEAD_SCALE, BRIM.y * HEAD_SCALE];
    const held = { x: hand.x - bx * Math.cos(tilt) + by * Math.sin(tilt), y: hand.y - bx * Math.sin(tilt) - by * Math.cos(tilt) };
    this.hat.setPosition(mix(seat.x, held.x, now.waved), mix(seat.y, held.y, now.waved)).setRotation(tilt);
  }
}
