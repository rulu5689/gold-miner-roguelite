import Phaser from "phaser";
import { ART_SCALE, GOLEM_PARTS, golemTextures } from "../art/textures";
import { ARMS, type Arm } from "../game/pickaxe";
import type { BossBody } from "./bossBody";

const STAGGERED = 0xb0a8a0;
/** An arm with a pickaxe in the shoulder just hangs there. */
const LIMP = 0x8a827c;
/** He pulls the pickaxe out this long after his attack, ms. */
const PULL_OUT_MS = 900;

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
  /** How many attacks his left and right arm still sit out, and the pickaxes in his shoulders. */
  out: [number, number] = [0, 0];
  private readonly axes: [Phaser.GameObjects.Image | null, Phaser.GameObjects.Image | null] = [null, null];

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
        this.scene.tweens.add({ targets: arm, angle: (i ? -4 : 4) * (this.axes[i] ? 0.4 : 1), duration: 1700, yoyo: true, repeat: -1, ease: "Sine.inOut", delay: i * 300 }),
      ),
    ];
  }

  /** Wind up and hurl: returns where the rocks leave the hand. */
  throwRock(): { x: number; y: number } {
    if (this.dead) return { x: this.x, y: this.y };
    const i = this.axes[this.nextArm] ? 1 - this.nextArm : this.nextArm;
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
    this.scene.time.delayedCall(140, () => this.dress());
  }

  /** Every part in the shade it has right now. */
  private dress(): void {
    if (this.dead) return;
    for (const part of this.parts) {
      const i = this.arms.indexOf(part);
      if (this.staggered) part.setTint(STAGGERED);
      else if (i >= 0 && this.axes[i]) part.setTint(LIMP);
      else part.clearTint();
    }
  }

  // --- A pickaxe in the shoulder ----------------------------------------------------------------

  /** It sticks: the arm drops and just hangs there. */
  stick(arm: Arm): void {
    const i = ARMS.indexOf(arm);
    if (this.dead || this.axes[i]) return;
    const side = i ? 1 : -1;
    const { x, y } = this.arms[i];
    const axe = this.scene.add.image(x + side * 12, y - 16, "fx:pickaxe").setScale(1.25 / ART_SCALE).setFlipX(i === 0).setAngle(side * 24).setDepth(this.head.depth + 0.2);
    this.axes[i] = axe;
    this.scene.tweens.add({ targets: axe, angle: side * 34, duration: 55, yoyo: true, repeat: 4 });
    this.scene.tweens.add({ targets: this.head, x: this.x - side * 10, duration: 90, yoyo: true, ease: "Quad.out" });
    if (!this.staggered) this.startIdle();
    this.dress();
  }

  /** The backend's count after an attack. He pulls the pickaxe out of an arm that works again. */
  setArms(out: [number, number]): void {
    this.out = out;
    this.scene.time.delayedCall(PULL_OUT_MS, () => this.pullOut());
  }

  private pullOut(): void {
    if (this.dead) return;
    this.axes.forEach((axe, i) => {
      if (!axe || this.out[i] > 0) return;
      this.axes[i] = null;
      this.drop(axe, i ? 1 : -1);
      this.scene.tweens.add({ targets: this.arms[i], y: this.arms[i].y - 14, duration: 120, yoyo: true, ease: "Quad.out" });
      if (!this.staggered) this.startIdle();
    });
    this.dress();
  }

  private drop(axe: Phaser.GameObjects.Image, side: number): void {
    this.scene.tweens.add({ targets: axe, x: axe.x + side * 90, angle: side * 540, duration: 620 });
    this.scene.tweens.add({ targets: axe, y: axe.y + 220, alpha: 0, duration: 620, ease: "Back.in", onComplete: () => axe.destroy() });
  }

  /** He wants to do something that takes both hands, and can't. */
  struggle(): void {
    if (this.dead) return;
    this.scene.tweens.add({ targets: [this.torso, this.head], x: this.x + 7, duration: 60, yoyo: true, repeat: 5, onComplete: () => !this.dead && [this.torso, this.head].forEach((part) => part.setX(this.x)) });
    this.arms.forEach((arm, i) => {
      if (!this.axes[i]) this.scene.tweens.add({ targets: arm, angle: i ? -120 : 120, duration: 240, ease: "Quad.out", yoyo: true });
      else this.scene.tweens.add({ targets: arm, y: arm.y - 9, duration: 90, yoyo: true, repeat: 3 });
    });
  }

  /** Plates grew back: a golden shimmer. */
  regrow(): void {
    if (this.dead) return;
    this.torso.setTint(0xffe7a0);
    this.scene.time.delayedCall(260, () => this.dress());
  }

  /** The heart is exposed (true) or covered again (false): the golem sways, dimmed. */
  setStaggered(on: boolean): void {
    if (this.dead || on === this.staggered) return;
    this.staggered = on;
    this.dress();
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
    this.axes.forEach((axe, i) => axe && this.drop(axe, i ? 1 : -1));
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
    this.axes.forEach((axe) => axe?.destroy());
  }
}
