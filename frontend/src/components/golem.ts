import Phaser from "phaser";
import { ART_SCALE, GOLEM_PARTS, golemTextures } from "../art/textures";
import type { BossBody } from "./bossBody";

/**
 * The Rock Golem's body: scenery behind its plates and heart (those are field items the hook grabs).
 * Torso, head and two arms are separate images so it can breathe, throw, slam, flinch, stagger and
 * fall apart.
 */
export class Golem implements BossBody {
  private readonly torso: Phaser.GameObjects.Image;
  private readonly head: Phaser.GameObjects.Image;
  private readonly arms: [Phaser.GameObjects.Image, Phaser.GameObjects.Image];
  private readonly parts: Phaser.GameObjects.Image[];
  private idle: Phaser.Tweens.Tween[] = [];
  private staggered = false;
  private dead = false;
  private nextArm = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    readonly x: number,
    readonly y: number,
    depth: number,
  ) {
    const keys = golemTextures(scene);
    const scale = 1 / ART_SCALE;
    const { torso, head, arm } = GOLEM_PARTS;
    this.torso = scene.add.image(x, y, keys.torso).setOrigin(0.5, torso.originY).setScale(scale).setDepth(depth);
    this.head = scene.add.image(x, y + head.offsetY, keys.head).setScale(scale).setDepth(depth + 0.1);
    const makeArm = (side: -1 | 1) =>
      scene.add
        .image(x + side * arm.offsetX, y + arm.offsetY, keys.arm)
        .setOrigin(0.5, 0.18)
        .setScale(scale)
        .setFlipX(side > 0)
        .setDepth(depth - 0.1);
    this.arms = [makeArm(-1), makeArm(1)];
    this.parts = [this.torso, this.head, ...this.arms];
    this.startIdle();
  }

  /** Breathing, a slow head bob and swaying arms. */
  private startIdle(): void {
    this.idle.forEach((t) => t.stop());
    const s = 1 / ART_SCALE;
    this.idle = [
      this.scene.tweens.add({ targets: this.torso, scaleY: s * 1.015, duration: 1400, yoyo: true, repeat: -1, ease: "Sine.inOut" }),
      this.scene.tweens.add({ targets: this.head, y: this.head.y + 4, duration: 1400, yoyo: true, repeat: -1, ease: "Sine.inOut" }),
      ...this.arms.map((arm, i) =>
        this.scene.tweens.add({ targets: arm, angle: i ? -4 : 4, duration: 1700, yoyo: true, repeat: -1, ease: "Sine.inOut", delay: i * 300 }),
      ),
    ];
  }

  /** Wind up and hurl: returns where the rocks leave the hand. */
  throwRock(): { x: number; y: number } {
    if (this.dead) return { x: this.x, y: this.y };
    const i = this.nextArm;
    this.nextArm = 1 - i;
    const arm = this.arms[i];
    const side = i ? 1 : -1;
    this.scene.tweens.add({
      targets: arm,
      angle: side * -150,
      duration: 260,
      ease: "Back.in",
      yoyo: true,
      hold: 80,
    });
    this.scene.tweens.add({ targets: this.head, x: this.x + side * 8, duration: 260, yoyo: true, ease: "Sine.inOut" });
    return { x: arm.x + side * 30, y: arm.y - 120 };
  }

  /** Both fists up, then down into the ground. `onImpact` fires when they land. */
  slam(onImpact: (fists: { x: number; y: number }[]) => void): void {
    if (this.dead) return;
    const [left, right] = this.arms;
    this.scene.tweens.add({
      targets: left,
      angle: 140,
      duration: 300,
      ease: "Quad.out",
      yoyo: true,
    });
    this.scene.tweens.add({ targets: right, angle: -140, duration: 300, ease: "Quad.out", yoyo: true });
    this.scene.tweens.add({ targets: this.torso, y: this.y - 10, duration: 300, yoyo: true, ease: "Quad.out" });
    this.scene.time.delayedCall(600, () => {
      const fists = this.arms.map((arm) => ({ x: arm.x, y: arm.y + 150 }));
      onImpact(fists);
    });
  }

  /** A plate came off: a red flinch. */
  hurt(): void {
    if (this.dead) return;
    for (const part of this.parts) part.setTint(0xff9a80);
    this.scene.tweens.add({ targets: this.head, angle: Phaser.Math.Between(-8, 8), duration: 80, yoyo: true });
    this.scene.time.delayedCall(140, () => {
      if (!this.dead) for (const part of this.parts) this.staggered ? part.setTint(0xb0a8a0) : part.clearTint();
    });
  }

  /** Plates grew back: a golden shimmer. */
  regrow(): void {
    if (this.dead) return;
    this.torso.setTint(0xffe7a0);
    this.scene.time.delayedCall(260, () => !this.dead && (this.staggered ? this.torso.setTint(0xb0a8a0) : this.torso.clearTint()));
  }

  /** The heart is exposed (true) or covered again (false): the golem sways, dimmed. */
  setStaggered(on: boolean): void {
    if (this.dead || on === this.staggered) return;
    this.staggered = on;
    for (const part of this.parts) on ? part.setTint(0xb0a8a0) : part.clearTint();
    if (on) {
      this.idle.forEach((t) => t.stop());
      this.idle = [
        this.scene.tweens.add({ targets: this.parts, angle: "+=3", duration: 520, yoyo: true, repeat: -1, ease: "Sine.inOut" }),
      ];
    } else {
      this.parts.forEach((p) => p.setAngle(0));
      this.startIdle();
    }
  }

  /** Defeated: the parts fall apart and fade. `onDust` gets spots for dust clouds. */
  crumble(onDust: (x: number, y: number) => void): void {
    if (this.dead) return;
    this.dead = true;
    this.idle.forEach((t) => t.stop());
    this.parts.forEach((part, i) => {
      part.setTint(0x9a9088);
      this.scene.tweens.add({
        targets: part,
        x: part.x + (i % 2 ? 1 : -1) * Phaser.Math.Between(20, 60),
        y: part.y + Phaser.Math.Between(60, 120),
        angle: Phaser.Math.Between(-50, 50),
        alpha: 0,
        delay: 250 + i * 90,
        duration: 900,
        ease: "Quad.in",
        onStart: () => onDust(part.x, part.y),
      });
    });
  }

  destroy(): void {
    this.idle.forEach((t) => t.stop());
    this.parts.forEach((p) => p.destroy());
  }
}
