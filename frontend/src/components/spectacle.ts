import type Phaser from "phaser";
import type { Effects, EffectSettings } from "../art/effects";
import { sound } from "../audio/sound";
import { GAME_HEIGHT, GAME_WIDTH, UI_SCALE } from "../config";
import { GROUND_Y, HOOK_ORIGIN } from "../game/layout";
import { t } from "../i18n";
import { medal, TRANSFORMATION_COLOR } from "../ui/icon";
import { panel, textStyle, titleStyle } from "../ui/style";
import { STAND } from "./miner";
import type { Point } from "./rope";

const DEPTH = 40;
/** The glow at the edges of the screen: over the field, under the HUD. */
const EDGE_DEPTH = 29;
/** Big digits in the earth behind the items. */
const DIGIT_DEPTH = 1;
/** Behind the items, so light there hides nothing. */
const UNDER_ITEMS = 4.5;
/** The edges glow for the last seconds of a level, and the very last ones are counted down. */
const HURRY_SECONDS = 10;
const COUNTDOWN_SECONDS = 5;

/** Each transformation has a color of its own. */
const FORM_COLOR: Record<string, number> = {
  magnetron: 0x4aa8ff,
  demolitionist: 0xff8a3a,
  tycoon: 0xffd24a,
  wanderer: 0xb594ff,
  chronomancer: 0x8fdcff,
  beastmaster: 0x9be07a,
  superconductor: 0xeaff5a,
};

const HAULS = ["", "", "", t("TRIPLE HAUL!"), t("QUADRUPLE HAUL!")];

export interface Clock {
  timeLeft: number;
  /** How fast the clock runs: 1 normally, 0 when it stands still. */
  rate: number;
  /** Rush Hour, Buzzer Beater: these are the best seconds of the level, not the worst. */
  rush: boolean;
}

/** The big moments of a level: transformations, trinkets, big hauls, the last seconds and the end. */
export class Spectacle {
  private readonly edge: Phaser.GameObjects.Image;
  private readonly digit: Phaser.GameObjects.Text;
  private counted: Phaser.GameObjects.Text | null = null;
  private second = -1;
  private glow = 0;
  private time = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly effects: Effects,
    private readonly settings: EffectSettings,
  ) {
    this.edge = scene.add.image(0, 0, "fx:edge").setOrigin(0).setDepth(EDGE_DEPTH).setAlpha(0).setVisible(false);
    this.edge.setDisplaySize(GAME_WIDTH, GAME_HEIGHT);
    this.digit = scene.add.text(GAME_WIDTH / 2, GAME_HEIGHT * 0.56, "", titleStyle(300, "#ffd9a0")).setOrigin(0.5).setDepth(DIGIT_DEPTH).setAlpha(0);
  }

  private get full(): boolean {
    return this.settings.effects === "full";
  }

  /** The countdown is over: no digit left hanging in the earth. */
  hush(): void {
    this.scene.tweens.killTweensOf(this.digit);
    this.digit.setAlpha(0).setText("");
  }

  /** Every frame: the edges of the screen say how the clock is doing. */
  update(dt: number, { timeLeft, rate, rush }: Clock): void {
    this.time += dt;
    const hurry = timeLeft <= HURRY_SECONDS && timeLeft > 0;
    // It swells with every tick; slowed down or standing still it's a calm, cold light
    const beat = hurry ? 0.35 + 0.35 * (1 - timeLeft / HURRY_SECONDS) + (this.full ? 0.3 * (timeLeft - Math.floor(timeLeft)) ** 2 : 0) : 0;
    const target = rate < 1 ? 0.5 : beat;
    this.glow += (target - this.glow) * Math.min(1, dt * 9);
    this.edge.setVisible(this.glow > 0.02);
    if (this.edge.visible) this.edge.setAlpha(this.glow).setTint(rate < 1 ? 0x6cc8ff : rush ? 0xffb52e : 0xff4a2e);

    const second = Math.ceil(timeLeft);
    if (second === this.second) return;
    this.second = second;
    if (rate === 0 || second > COUNTDOWN_SECONDS || second < 1) return;
    this.scene.tweens.killTweensOf(this.digit);
    this.digit.setText(String(second)).setScale(0.8).setAlpha(0.3);
    this.scene.tweens.add({ targets: this.digit, scale: 1.05, duration: 700, ease: "Cubic.out" });
    this.scene.tweens.add({ targets: this.digit, alpha: 0, delay: 200, duration: 700 });
  }

  /**
   * A transformation: its badge bursts in over a turning light, the board unfolds under it, and in the
   * end the badge flies to its place in the HUD (`spot`; `landed` runs when it gets there).
   */
  transformation(id: string, name: string, description: string, spot: Point, landed: () => void): void {
    const { scene, effects } = this;
    const tint = FORM_COLOR[id] ?? TRANSFORMATION_COLOR;
    const x = GAME_WIDTH / 2;
    const y = GAME_HEIGHT * 0.34;
    sound.transformation();
    if (this.full) effects.flare(x, y, 900, tint, 420, 0.8);

    // The miner lights up as the new hat drops on
    effects.rays(HOOK_ORIGIN.x - STAND, GROUND_Y - 70, 170, tint, 1500, 7.9);
    effects.burst(HOOK_ORIGIN.x - STAND, GROUND_Y - 110, tint, 16);
    effects.ring(HOOK_ORIGIN.x, HOOK_ORIGIN.y, 20, 210, tint, 700);

    const rays = [0, 1].map((i) => scene.add.image(x, y, "fx:rays").setDepth(DEPTH - 0.5).setBlendMode("ADD").setTint(i ? 0xffffff : tint).setAlpha(0).setScale(0.4));
    rays.forEach((r, i) => {
      scene.tweens.add({ targets: r, alpha: i ? 0.35 : 0.85, scale: i ? 2.4 : 3.6, duration: 420, ease: "Back.out" });
      scene.tweens.add({ targets: r, angle: i ? -90 : 120, duration: 3000 });
      scene.tweens.add({ targets: r, alpha: 0, delay: 1900, duration: 400, onComplete: () => r.destroy() });
    });

    const board = scene.add.container(x, y).setDepth(DEPTH).setScale(0, UI_SCALE).setAlpha(0);
    const text = scene.add.text(0, 96, description, textStyle(18, "#f3e5c0", { align: "center", wordWrap: { width: 640 } })).setOrigin(0.5, 0);
    const h = 128 + text.height;
    board.add([
      panel(scene, -360, 0, 720, h, 0.93),
      scene.add.text(-196, 28, t("TRANSFORMATION"), textStyle(13, "#ffe0b2", { fontStyle: "bold", letterSpacing: 4 })).setOrigin(0.5),
      scene.add.text(196, 28, t("COMPLETE"), textStyle(13, "#ffe0b2", { fontStyle: "bold", letterSpacing: 4 })).setOrigin(0.5),
      scene.add.text(0, 70, name, titleStyle(40)).setOrigin(0.5),
      text,
    ]);
    scene.tweens.add({ targets: board, scaleX: UI_SCALE, alpha: 1, delay: 260, duration: 340, ease: "Back.out" });
    scene.tweens.add({ targets: board, scaleY: 0, alpha: 0, delay: 2250, duration: 220, ease: "Quad.in", onComplete: () => board.destroy() });

    const badge = medal(scene, id, x, y, 58, TRANSFORMATION_COLOR).setDepth(DEPTH + 1).setScale(0).setAngle(-160);
    scene.tweens.add({ targets: badge, scale: UI_SCALE, angle: 0, duration: 480, ease: "Back.out" });
    scene.time.delayedCall(300, () => {
      effects.burst(x, y, tint, 26);
      effects.ring(x, y, 40, 330, tint, 620);
      effects.ring(x, y, 30, 230, 0xffffff, 480, 0.7);
    });
    this.flyHome(badge, spot, 22 / 58, 2350, () => {
      effects.ring(spot.x, spot.y, 14, 80, tint, 420);
      effects.burst(spot.x, spot.y, tint, 10);
      landed();
    });
  }

  /** A trinket jumps out of the chest, turns in the light for a moment, and flies to the others. */
  trinket(id: string, color: number, spot: Point, landed: () => void): void {
    const { scene, effects } = this;
    const at = { x: HOOK_ORIGIN.x + 185, y: GROUND_Y + 66 };
    effects.burst(HOOK_ORIGIN.x, HOOK_ORIGIN.y, 0xffe082, 12);
    const prize = medal(scene, id, HOOK_ORIGIN.x, HOOK_ORIGIN.y, 34, color).setDepth(DEPTH - 2).setScale(0);
    scene.tweens.add({ targets: prize, x: at.x, duration: 420, ease: "Sine.out" });
    scene.tweens.add({ targets: prize, y: at.y, duration: 420, ease: "Back.in" });
    scene.tweens.add({ targets: prize, scale: UI_SCALE, duration: 420, ease: "Back.out" });
    scene.time.delayedCall(400, () => {
      effects.rays(at.x, at.y, 120, color, 1000, DEPTH - 2.5);
      effects.burst(at.x, at.y, color, 10);
    });
    this.flyHome(prize, spot, 17 / 34, 1350, () => {
      effects.burst(spot.x, spot.y, color, 8);
      landed();
    });
  }

  private flyHome(what: Phaser.GameObjects.Container, to: Point, size: number, delay: number, landed: () => void): void {
    const { scene } = this;
    scene.time.delayedCall(delay, () => {
      const from = { x: what.x, y: what.y };
      const fly = { t: 0 };
      scene.tweens.add({
        targets: fly,
        t: 1,
        duration: 520,
        ease: "Cubic.in",
        onUpdate: () => {
          const { t } = fly;
          const bow = Math.sin(Math.PI * t) * 90;
          what.setPosition(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t - bow).setScale(UI_SCALE * (1 + (size - 1) * t));
          if (this.full && Math.random() < 0.6) this.effects.sparkle(what.x, what.y);
        },
        onComplete: () => {
          what.destroy();
          landed();
        },
      });
    });
  }

  /** One more thing on the same throw: the count hops up from it, warmer every time. */
  combo(count: number, x: number, y: number): void {
    const warm = Math.min(1, (count - 2) / 3);
    const color = warm < 0.3 ? "#fff3d6" : warm < 0.6 ? "#ffe082" : "#ffb74d";
    this.counted?.destroy(); // only the latest count
    const label = (this.counted = this.words(`${count}!`, x, y - 30, 24 + count * 4, color));
    this.scene.tweens.add({ targets: label, scale: { from: 0.4, to: UI_SCALE }, duration: 180, ease: "Back.out" });
    this.scene.tweens.add({ targets: label, y: y - 74, alpha: 0, delay: 280, duration: 420, onComplete: () => label.destroy() });
    sound.combo(count);
  }

  /** Two items do something together for the first time: what that's called. */
  synergy(name: string, x: number, y: number): void {
    const { scene, effects } = this;
    const at = { x: Math.min(GAME_WIDTH - 330, Math.max(330, x)), y: Math.min(GAME_HEIGHT - 90, Math.max(GROUND_Y + 60, y)) };
    effects.rays(at.x, at.y, 170, 0xffc84a, 1700, UNDER_ITEMS);
    const box = scene.add.container(at.x, at.y).setDepth(DEPTH);
    box.add([
      scene.add.text(0, -25, t("COMBO"), textStyle(15, "#fff3d6", { fontStyle: "bold", letterSpacing: 5 })).setOrigin(0.5),
      scene.add.text(0, 6, name, titleStyle(34)).setOrigin(0.5),
    ]);
    scene.tweens.add({ targets: box, scale: { from: 0.3, to: UI_SCALE }, duration: 260, ease: "Back.out" });
    scene.tweens.add({ targets: box, y: at.y - 26, alpha: 0, delay: 1500, duration: 450, ease: "Quad.in", onComplete: () => box.destroy() });
    effects.burst(at.x, at.y, 0xffe082, 12);
    sound.sparkle();
  }

  /** Three or more items came in on one throw. */
  haul(count: number, jackpot: boolean): void {
    const text = jackpot ? t("JACKPOT!") : (HAULS[count] ?? t("{n} AT ONCE!", { n: count }));
    const label = this.words(text, HOOK_ORIGIN.x, GROUND_Y + 92, 38, "#ffffff");
    label.setTint(0xfff6b0, 0xfff6b0, jackpot ? 0xff7ab0 : 0xffa21e, jackpot ? 0xff7ab0 : 0xffa21e);
    this.scene.tweens.add({ targets: label, scale: { from: UI_SCALE * 1.7, to: UI_SCALE }, alpha: { from: 0, to: 1 }, duration: 200, ease: "Cubic.out" });
    this.scene.tweens.add({ targets: label, scaleX: UI_SCALE * 1.15, alpha: 0, delay: 750, duration: 300, ease: "Quad.in", onComplete: () => label.destroy() });
    const half = label.width * UI_SCALE * 0.5;
    for (const side of [-1, 1]) this.effects.burst(label.x + side * half, label.y, 0xffd76a, 5);
  }

  /** A critical payout: a star bursts at the winch. */
  critical(): void {
    this.effects.ring(HOOK_ORIGIN.x, HOOK_ORIGIN.y - 30, 16, 120, 0xff7ab0, 420);
    this.effects.burst(HOOK_ORIGIN.x, HOOK_ORIGIN.y - 30, 0xff9cc4, 16);
  }

  /** The target is reached: the money panel lights up. */
  targetReached(): void {
    const at = { x: 201 * UI_SCALE, y: 106 * UI_SCALE };
    for (let i = 0; i < 7; i++) this.scene.time.delayedCall(i * 45, () => this.effects.burst((40 + i * 54) * UI_SCALE, at.y, i % 2 ? 0xa5f09a : 0xffe082, 4));
    const label = this.words(t("Target reached!"), at.x, at.y + 78, 26, "#b9f6ca");
    this.scene.tweens.add({ targets: label, scale: { from: 0.5, to: UI_SCALE }, duration: 240, ease: "Back.out" });
    this.scene.tweens.add({ targets: label, alpha: 0, y: label.y - 24, delay: 1300, duration: 500, onComplete: () => label.destroy() });
    sound.fanfare([67, 74, 79]);
  }

  /** The level is over: a sign drops down on its ropes. Resolves when it has been seen. */
  sign(text: string, good: boolean): Promise<void> {
    const { scene } = this;
    const [w, h] = [470, 104];
    const y = GAME_HEIGHT * 0.4;
    const sign = scene.add.container(GAME_WIDTH / 2, -h * UI_SCALE).setDepth(DEPTH + 2).setScale(UI_SCALE);
    const ropes = scene.add.graphics();
    for (const x of [-w / 2 + 46, w / 2 - 46]) {
      ropes.fillStyle(0x2a1607).fillRect(x - 4, -700, 8, 706).fillStyle(0xc79a5b).fillRect(x - 2.5, -700, 5, 706);
      ropes.fillStyle(0x8d6230, 0.8);
      for (let k = 0; k < 88; k++) ropes.fillRect(x - 2.5, -700 + k * 8, 5, 2);
    }
    const words = scene.add.text(0, h / 2 - 2, text, titleStyle(46, good ? "#ffd54f" : "#ffb59a")).setOrigin(0.5);
    sign.add([ropes, panel(scene, -w / 2, 0, w, h, 1), words.setScale(Math.min(1, (w - 50) / words.width))]);
    sound.bell();
    scene.tweens.add({ targets: sign, y, duration: 560, ease: "Bounce.out" });
    scene.tweens.add({ targets: sign, angle: { from: -1.6, to: 1.2 }, duration: 420, yoyo: true, repeat: 2, ease: "Sine.inOut" });
    this.scene.tweens.add({ targets: this.edge, alpha: 0, duration: 300 });
    return new Promise((seen) => scene.time.delayedCall(1050, seen));
  }

  private words(text: string, x: number, y: number, size: number, color: string): Phaser.GameObjects.Text {
    return this.scene.add.text(x, y, text, textStyle(size, color, { fontStyle: "bold" })).setOrigin(0.5).setDepth(36);
  }
}
