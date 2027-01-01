import type Phaser from "phaser";
import { CART, endingPart, RAILS, WHEEL } from "../art/endingArt";
import { ART_SCALE } from "../art/canvas";
import { mineralTexture } from "../art/textures";
import type { Mineral } from "../game/types";
import { MinerPuppet } from "./minerPuppet";

const RIDER = 1.72;
/** How deep the miner sits in the gold, below the cart's rim. */
const SEAT = 62;
/** What's in the cart: x from its middle, height above the rim, size (radius), and which item. */
const BEHIND: [number, number, number, string][] = [
  [-66, 8, 25, "gold_large"], [-30, 20, 27, "gold_large"], [12, 24, 24, "gold_medium"], [48, 16, 26, "gold_large"], [74, 4, 20, "gold_medium"], [-50, 30, 15, "ruby"], [62, 32, 16, "diamond"],
];
const BEFORE: [number, number, number, string][] = [
  [-80, 0, 17, "gold_medium"], [-56, 7, 20, "gold_large"], [-27, 4, 19, "gold_medium"], [2, 7, 21, "gold_large"], [31, 3, 18, "gold_medium"], [57, 8, 20, "gold_large"], [82, 0, 15, "gold_medium"],
  [-40, 14, 11, "diamond"], [18, 15, 12, "ruby"], [70, 17, 11, "crystal_shard"], [-68, 17, 10, "gold_small"],
];

/** A cart full of gold on its rails, with the miner on top. Move it with `x`; the wheels turn along. */
export class CartRide {
  readonly root: Phaser.GameObjects.Container;
  readonly rider: MinerPuppet;
  /** Where the cart's middle is. */
  x: number;
  /** Nose down (above 0) or up, radians: when it brakes or starts. */
  tilt = 0;
  private readonly wheels: Phaser.GameObjects.Image[];
  private readonly load: Phaser.GameObjects.Image[] = [];
  private last: number;
  private time = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    minerals: readonly Mineral[],
    x: number,
    depth: number,
  ) {
    this.x = this.last = x;
    const rim = -WHEEL.r * 2 - CART.h + 46;
    const pile = (items: typeof BEHIND) =>
      items.flatMap(([dx, up, r, id], i) => {
        const mineral = minerals.find((m) => m.id === id);
        if (!mineral) return [];
        const piece = scene.add.image(dx, rim - up, mineralTexture(scene, mineral, i)).setScale(r / mineral.radius / ART_SCALE).setRotation(i * 1.7);
        this.load.push(piece);
        return [piece];
      });
    const back = pile(BEHIND);
    this.rider = new MinerPuppet(scene, -4, rim + SEAT - 24, RIDER);
    const front = pile(BEFORE);
    const body = endingPart(scene, "cart", -CART.w / 2, rim - 18, CART.w);
    this.wheels = [-WHEEL.apart, WHEEL.apart].map((dx) => endingPart(scene, "wheel", dx, -WHEEL.r, WHEEL.r * 2 + 4).setOrigin(0.5));
    this.root = scene.add.container(x, RAILS - 5, [...back, this.rider.root, ...front, body, ...this.wheels]).setDepth(depth);
    this.update(0);
  }

  /** The gold jumps (the cart hit something). */
  rattle(): void {
    for (const piece of this.load) {
      const { y } = piece;
      this.scene.tweens.add({ targets: piece, y: y - 5 - Math.random() * 15, duration: 110 + Math.random() * 60, yoyo: true, ease: "Quad.out", onComplete: () => piece.setY(y) });
    }
  }

  /** Something from the cart, loose: to throw it out. */
  spare(minerals: readonly Mineral[], id: string, r: number): Phaser.GameObjects.Image | null {
    const mineral = minerals.find((m) => m.id === id);
    return mineral ? this.scene.add.image(this.x, RAILS - 130, mineralTexture(this.scene, mineral, 1)).setScale(r / mineral.radius / ART_SCALE) : null;
  }

  update(dt: number): void {
    this.time += dt;
    const moved = this.x - this.last;
    this.last = this.x;
    const speed = dt > 0 ? Math.abs(moved) / dt : 0;
    for (const wheel of this.wheels) wheel.rotation += moved / WHEEL.r;
    // Over the joints of the rails: a little hop for every one
    const hop = Math.min(1, speed / 260) * Math.abs(Math.sin((this.x / 68) * Math.PI)) ** 6 * 4;
    this.root.setPosition(this.x, RAILS - 5 - hop).setRotation(this.tilt + Math.min(1, speed / 400) * Math.sin(this.time * 21) * 0.006);
    this.rider.update(dt);
  }
}
