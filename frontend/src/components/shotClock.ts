import type Phaser from "phaser";
import type { Effects } from "../art/effects";
import { textStyle } from "../ui/style";
import type { Point } from "./rope";

const W = 96;
const H = 46;
const POST = 34;
/** The lamp stays on this long after a haul beat the buzzer, s. */
const LAMP_SECONDS = 1.1;

/** Buzzer Beater: a shot clock comes up out of the ground for the last seconds, with a red lamp on top. */
export class ShotClock {
  private readonly box: Phaser.GameObjects.Container;
  private readonly digits: Phaser.GameObjects.Text;
  private readonly lamp: Phaser.GameObjects.Graphics;
  private readonly light: Phaser.GameObjects.Image;
  private up = 0;
  private lit = 0;

  /** `at`: where its post stands on the ground. */
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly effects: Effects,
    private readonly at: Point,
    depth: number,
  ) {
    const board = scene.add.graphics();
    board.fillStyle(0x23170d).fillRect(-6, -POST, 12, POST + 6).fillStyle(0x6d747a).fillRect(-4, -POST, 8, POST + 6).fillStyle(0xffffff, 0.35).fillRect(-3, -POST, 2, POST + 6);
    board.fillStyle(0x23170d).fillRoundedRect(-W / 2 - 3, -POST - H - 3, W + 6, H + 6, 8);
    board.fillStyle(0x7d868d).fillRoundedRect(-W / 2, -POST - H, W, H, 6).fillStyle(0xffffff, 0.3).fillRoundedRect(-W / 2 + 2, -POST - H + 2, W - 4, 4, 2);
    board.fillStyle(0x190505).fillRoundedRect(-W / 2 + 6, -POST - H + 7, W - 12, H - 14, 4);
    this.digits = scene.add.text(0, -POST - H / 2, "", textStyle(26, "#ff4b33", { fontStyle: "bold", strokeThickness: 0 })).setOrigin(0.5);
    this.lamp = scene.add.graphics();
    this.light = scene.add.image(0, -POST - H - 9, "fx:glow").setBlendMode("ADD").setTint(0xff3a20).setScale(1.6).setAlpha(0);
    this.box = scene.add.container(at.x, at.y, [board, this.lamp, this.digits, this.light]).setDepth(depth).setVisible(false);
    this.paintLamp(false);
  }

  /** Every frame. `on`: these are the seconds that count. */
  update(dt: number, on: boolean, timeLeft: number): void {
    this.up = Math.max(0, Math.min(1, this.up + (on ? dt : -dt) * 3.2));
    this.box.setVisible(this.up > 0);
    if (!this.box.visible) return;
    const k = 1 - (1 - this.up) ** 3;
    this.box.setScale(1, k).setAlpha(Math.min(1, this.up * 2));
    this.digits.setText(Math.max(0, timeLeft).toFixed(1));
    if (this.lit <= 0) return;
    this.lit -= dt;
    this.light.setAlpha(Math.max(0, this.lit / LAMP_SECONDS));
    if (this.lit <= 0) this.paintLamp(false);
  }

  /** A haul made it in time: the lamp goes on. */
  beaten(): void {
    this.lit = LAMP_SECONDS;
    this.paintLamp(true);
    this.effects.ring(this.at.x, this.at.y - POST - H - 9, 12, 120, 0xff5a3a, 480);
    this.scene.tweens.add({ targets: this.digits, scale: { from: 1.35, to: 1 }, duration: 260, ease: "Back.out" });
  }

  private paintLamp(on: boolean): void {
    const y = -POST - H - 3;
    this.lamp.clear().fillStyle(0x23170d).fillRoundedRect(-13, y - 14, 26, 16, { tl: 12, tr: 12, bl: 0, br: 0 });
    this.lamp.fillStyle(on ? 0xff5238 : 0x7c1a10).fillRoundedRect(-10, y - 11, 20, 12, { tl: 9, tr: 9, bl: 0, br: 0 }).fillStyle(0xffffff, on ? 0.7 : 0.25).fillCircle(-4, y - 6, 2);
  }
}
