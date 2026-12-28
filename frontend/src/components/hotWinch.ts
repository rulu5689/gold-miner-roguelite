import type Phaser from "phaser";
import type { Effects } from "../art/effects";

/** Sparks a second at full speed. */
const SPARKS = 13;

/** Momentum: the faster the winch, the more it glows, and sparks fly off the drum while it reels. */
export class HotWinch {
  private readonly glow: Phaser.GameObjects.Image;
  private heat = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly effects: Effects,
    private readonly at: { x: number; y: number },
    depth: number,
  ) {
    this.glow = scene.add.image(at.x, at.y, "fx:glow").setDepth(depth).setBlendMode("ADD").setTint(0xff8a2a).setScale(1.7).setAlpha(0);
  }

  /** `boost`: how much of the most it can get, 0..1. */
  update(dt: number, boost: number, reeling: boolean): void {
    this.heat += (boost * (reeling ? 0.85 : 0.45) - this.heat) * Math.min(1, dt * 5);
    this.glow.setAlpha(this.heat);
    if (!reeling || Math.random() >= dt * SPARKS * boost) return;
    const side = Math.random() < 0.5 ? -1 : 1;
    this.effects.chips(this.at.x + side * 15, this.at.y - 6 + Math.random() * 10, 0xffc36a, 1);
  }
}
