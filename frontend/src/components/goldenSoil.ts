import type Phaser from "phaser";
import type { Effects } from "../art/effects";
import type { Point } from "./rope";

const GOLD = 0xffd54a;
/** Motes of gold a second: a few at first, and many just before it grows. */
const MOTES = [2, 11];
/** How fast the light moves on to another nugget (1 = in about a second). */
const FOLLOW = 5;

/** Golden Soil: the nugget it's working on glows, a ring around it fills up, and gold seeps in from the earth. */
export class GoldenSoil {
  private readonly glow: Phaser.GameObjects.Image;
  private readonly ring: Phaser.GameObjects.Graphics;
  private seen = 0;
  private time = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly effects: Effects,
    private readonly depth: number,
  ) {
    this.glow = scene.add.image(0, 0, "fx:glow").setDepth(depth).setBlendMode("ADD").setTint(GOLD).setAlpha(0);
    this.ring = scene.add.graphics().setDepth(depth);
  }

  /** `on`: the nugget it works on (null: nothing can grow now); `ripe`: how far it is, 0..1. */
  update(dt: number, on: (Point & { radius: number }) | null, ripe: number): void {
    this.time += dt;
    this.seen += ((on ? 1 : 0) - this.seen) * Math.min(1, dt * FOLLOW);
    this.glow.setAlpha(this.seen * (0.28 + 0.4 * ripe ** 2 + 0.06 * Math.sin(this.time * 3)));
    this.ring.clear();
    if (!on) return;
    this.glow.setPosition(on.x, on.y).setDisplaySize(on.radius * 6, on.radius * 6);
    const r = on.radius + 9;
    const top = -Math.PI / 2;
    this.ring.lineStyle(3, 0x2a1505, 0.35 * this.seen).strokeCircle(on.x, on.y, r);
    this.ring.lineStyle(3, GOLD, 0.9 * this.seen).beginPath().arc(on.x, on.y, r, top, top + Math.max(0.01, ripe) * 2 * Math.PI).strokePath();
    if (Math.random() < dt * (MOTES[0] + (MOTES[1] - MOTES[0]) * ripe ** 2)) this.mote(on);
  }

  /** It grew: gold bursts out all around. `radius`: how large it is now. */
  grown(at: Point, radius: number): void {
    this.effects.burst(at.x, at.y, 0xffe082, 14);
    this.effects.ring(at.x, at.y, radius * 0.6, radius + 46, GOLD, 520);
    this.effects.dust(at.x, at.y + radius * 0.6, 0x8d6e63, 8);
  }

  /** A speck of gold comes out of the earth and sinks into the nugget. */
  private mote(on: Point & { radius: number }): void {
    const a = Math.random() * 2 * Math.PI;
    const far = on.radius + 34 + Math.random() * 22;
    const speck = this.scene.add.image(on.x + Math.cos(a) * far, on.y + Math.sin(a) * far, "fx:glow").setDepth(this.depth).setBlendMode("ADD").setTint(0xffe9a0).setDisplaySize(13, 13).setAlpha(0);
    this.scene.tweens.add({ targets: speck, alpha: 1, duration: 220 });
    this.scene.tweens.add({ targets: speck, x: on.x, y: on.y, duration: 850, ease: "Quad.in", onComplete: () => speck.destroy() });
  }
}
