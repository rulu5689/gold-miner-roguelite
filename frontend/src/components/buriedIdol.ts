import type Phaser from "phaser";
import type { Effects } from "../art/effects";
import { ART_SCALE } from "../art/textures";
import { sound } from "../audio/sound";

/** It catches the light this often, seconds. */
const GLINT_EVERY = 2.6;
/** How dark it is under the dirt. */
const DIRT = 0x9a744c;

interface Idol {
  x: number;
  y: number;
  radius: number;
}

/**
 * Treasure Map: the idol lies under the dirt. Only its outline shows, and now and then it catches the light. The
 * dirt comes off when anything moves it, or when a wanted poster gives it away.
 */
export class BuriedIdol {
  private readonly dirt: Phaser.GameObjects.Image;
  private readonly at: { x: number; y: number };
  private clock = GLINT_EVERY * 0.5;
  private done = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly effects: Effects,
    private readonly sprite: Phaser.GameObjects.Image,
    readonly idol: Idol,
  ) {
    this.at = { x: idol.x, y: idol.y };
    sprite.setTint(DIRT).setAlpha(0.72);
    this.dirt = scene.add.image(idol.x, idol.y, "fx:clods").setScale(1 / ART_SCALE).setDepth(sprite.depth + 0.01);
  }

  update(dt: number): void {
    if (this.done) return;
    const { idol, at } = this;
    if (!this.sprite.active) return this.gone();
    if (idol.x !== at.x || idol.y !== at.y) return this.unearth();
    this.clock += dt;
    if (this.clock < GLINT_EVERY) return;
    this.clock = 0;
    const [x, y] = [at.x + (Math.random() - 0.5) * 20, at.y - 14 + (Math.random() - 0.5) * 14];
    this.effects.flare(x, y, 58, 0xffd76a, 620, 0.9);
    const star = this.scene.add.image(x, y, "fx:spark").setDepth(this.sprite.depth + 0.02).setBlendMode("ADD").setTint(0xffe9a8).setScale(0);
    this.scene.tweens.add({ targets: star, scale: 1.1, angle: 45, duration: 260, yoyo: true, ease: "Sine.out", onComplete: () => star.destroy() });
  }

  /** Off with the dirt. `shine`: for everyone to see. */
  unearth(shine = false): void {
    if (this.done) return;
    this.gone();
    const { x, y } = this.at;
    this.sprite.clearTint().setAlpha(1);
    this.effects.dust(x, y + 8, 0x8d6e63, 16);
    if (!shine) return;
    this.effects.rays(x, y, 120, 0xffd76a, 1300, this.sprite.depth - 0.1);
    this.effects.ring(x, y, 20, 110, 0xffd76a, 560);
    this.scene.tweens.add({ targets: this.sprite, scale: { from: 1.35 / ART_SCALE, to: 1 / ART_SCALE }, duration: 320, ease: "Back.out" });
    sound.sparkle();
  }

  private gone(): void {
    this.done = true;
    this.dirt.destroy();
  }
}
