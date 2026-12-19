import Phaser from "phaser";
import { GAME_HEIGHT, GAME_WIDTH } from "../config";
import { panel, textStyle } from "./style";

const DEPTH = 30;

export interface HudState {
  money: number;
  target: number;
  level: number;
  timeLeft: number;
  timeLimit: number;
  critLine: string;
  status: string;
}

/** In-level HUD: money panel with a progress bar, level panel with a timer bar, and run info lines. */
export class Hud {
  /** Where flying coins should go. */
  readonly coinTarget = { x: 54, y: 52 };
  private money: Phaser.GameObjects.Text;
  private target: Phaser.GameObjects.Text;
  private progress: Phaser.GameObjects.Graphics;
  private level: Phaser.GameObjects.Text;
  private time: Phaser.GameObjects.Text;
  private timer: Phaser.GameObjects.Graphics;
  private crit: Phaser.GameObjects.Text;
  private status: Phaser.GameObjects.Text;
  private upgrades: Phaser.GameObjects.Text;
  private trinkets: Phaser.GameObjects.Text;
  private coin: Phaser.GameObjects.Image;
  private last = "";

  constructor(private scene: Phaser.Scene) {
    panel(scene, 16, 14, 370, 112).setDepth(DEPTH);
    this.coin = scene.add.image(this.coinTarget.x, this.coinTarget.y, "fx:coin").setScale(1.15).setDepth(DEPTH);
    this.money = scene.add.text(86, 28, "", textStyle(34, "#ffe082", { fontStyle: "bold" })).setDepth(DEPTH);
    this.target = scene.add.text(88, 70, "", textStyle(18, "#f3e5c0")).setDepth(DEPTH);
    this.progress = scene.add.graphics().setDepth(DEPTH);

    const rx = GAME_WIDTH - 16 - 310;
    panel(scene, rx, 14, 310, 112).setDepth(DEPTH);
    this.level = scene.add.text(rx + 20, 26, "", textStyle(26, "#fff3d6", { fontStyle: "bold" })).setDepth(DEPTH);
    this.time = scene.add.text(rx + 290, 26, "", textStyle(26, "#fff3d6", { fontStyle: "bold" })).setOrigin(1, 0).setDepth(DEPTH);
    this.timer = scene.add.graphics().setDepth(DEPTH);
    this.crit = scene.add.text(rx + 20, 92, "", textStyle(16, "#ff8fb1")).setDepth(DEPTH);

    this.status = scene.add.text(GAME_WIDTH - 20, 136, "", textStyle(20, "#ffcc80", { fontStyle: "bold" })).setOrigin(1, 0).setDepth(DEPTH);
    this.trinkets = scene.add.text(18, GAME_HEIGHT - 36, "", textStyle(17, "#e1bee7")).setOrigin(0, 1).setDepth(DEPTH);
    this.upgrades = scene.add.text(18, GAME_HEIGHT - 12, "", textStyle(17, "#ffe0b2")).setOrigin(0, 1).setDepth(DEPTH);
  }

  setUpgrades(text: string): void {
    this.upgrades.setText(text);
  }

  setTrinkets(text: string): void {
    this.trinkets.setText(text);
  }

  update(s: HudState): void {
    const key = `${s.money}|${s.target}|${s.level}|${Math.ceil(s.timeLeft * 4)}|${s.critLine}|${s.status}`;
    if (key === this.last) return;
    this.last = key;

    this.money.setText(`$${s.money}`);
    const reached = s.money >= s.target;
    this.target.setText(reached ? `Target $${s.target}  ✓` : `Target $${s.target}`).setColor(reached ? "#a5d6a7" : "#f3e5c0");
    const share = Math.min(1, s.money / Math.max(1, s.target));
    const pg = this.progress.clear();
    pg.fillStyle(0x000000, 0.45).fillRoundedRect(30, 102, 340, 12, 6);
    if (share > 0) pg.fillStyle(reached ? 0x66bb6a : 0xffc107).fillRoundedRect(30, 102, Math.max(12, 340 * share), 12, 6);
    pg.fillStyle(0xffffff, 0.25).fillRoundedRect(32, 103, Math.max(8, 336 * share), 4, 2);

    this.level.setText(`Level ${s.level}`);
    const secs = Math.ceil(s.timeLeft);
    const urgent = s.timeLeft <= 10;
    this.time.setText(`${secs}s`).setColor(urgent ? "#ff8a80" : "#fff3d6");
    const t = Math.max(0, Math.min(1, s.timeLeft / Math.max(1, s.timeLimit)));
    const rx = GAME_WIDTH - 16 - 310;
    const tg = this.timer.clear();
    tg.fillStyle(0x000000, 0.45).fillRoundedRect(rx + 20, 68, 270, 16, 8);
    const color = t > 0.5 ? 0x66bb6a : t > 0.2 ? 0xffca28 : 0xef5350;
    if (t > 0) tg.fillStyle(color).fillRoundedRect(rx + 20, 68, Math.max(16, 270 * t), 16, 8);
    tg.fillStyle(0xffffff, 0.25).fillRoundedRect(rx + 22, 69, Math.max(10, 266 * t), 5, 3);

    this.crit.setText(s.critLine);
    this.status.setText(s.status);
  }

  /** A little bounce when money comes in. */
  pulseMoney(): void {
    this.scene.tweens.add({ targets: [this.money, this.coin], scale: { from: 1.2, to: 1 }, duration: 220, ease: "Back.out" });
    this.coin.setScale(1.15);
  }
}

/** A rounded button for an active enhancement: key badge, name and uses left. */
export class ActiveButton {
  private bg: Phaser.GameObjects.Graphics;
  private label: Phaser.GameObjects.Text;
  private state = "";
  readonly zone: Phaser.GameObjects.Zone;

  constructor(
    scene: Phaser.Scene,
    private readonly x: number,
    private readonly y: number,
    private readonly w: number,
    private readonly h: number,
    key: string,
    onPress: () => void,
  ) {
    this.bg = scene.add.graphics().setDepth(DEPTH);
    scene.add.text(x + 20, y + h / 2, key, textStyle(18, "#2a1607", { fontStyle: "bold", strokeThickness: 0, shadow: undefined }))
      .setOrigin(0.5).setDepth(DEPTH);
    this.label = scene.add.text(x + 42, y + h / 2, "", textStyle(18)).setOrigin(0, 0.5).setDepth(DEPTH);
    this.zone = scene.add.zone(x, y, w, h).setOrigin(0).setInteractive({ useHandCursor: true }).setDepth(DEPTH);
    this.zone.on("pointerdown", onPress);
  }

  set(name: string, charges: number, usable: boolean): void {
    const key = `${name}|${charges}|${usable}`;
    if (key === this.state) return;
    this.state = key;
    const g = this.bg.clear();
    g.fillStyle(0x000000, 0.3).fillRoundedRect(this.x + 2, this.y + 4, this.w, this.h, 10);
    g.fillStyle(usable ? 0x6d4321 : 0x2f2620, 0.92).fillRoundedRect(this.x, this.y, this.w, this.h, 10);
    g.lineStyle(2, usable ? 0xffca28 : 0x5d4e43).strokeRoundedRect(this.x, this.y, this.w, this.h, 10);
    g.fillStyle(usable ? 0xffca28 : 0x6d5f55).fillRoundedRect(this.x + 7, this.y + 7, 26, this.h - 14, 6);
    this.label.setText(`${name}  ×${charges}`).setColor(usable ? "#fff3d6" : "#9e9086");
  }
}
