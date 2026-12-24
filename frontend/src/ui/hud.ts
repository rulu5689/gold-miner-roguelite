import Phaser from "phaser";
import { UI_HEIGHT, UI_SCALE, UI_WIDTH } from "../config";
import { panel, textStyle } from "./style";
import { forTouch } from "./touch";

const DEPTH = 30;
const COIN_SCALE = 0.77;

export interface HudState {
  money: number;
  target: number;
  level: number;
  timeLeft: number;
  timeLimit: number;
  critLine: string;
  status: string;
  /** Boss level: the goal replaces the money target, and the bar shows progress against the boss. */
  goal?: { text: string; share: number; done: boolean };
}

/** In-level HUD: money panel with a progress bar, level panel with a timer bar, and run info lines. */
export class Hud {
  /** Where flying coins should go (world coordinates). */
  readonly coinTarget = { x: 54 * UI_SCALE, y: 52 * UI_SCALE };
  /** Holds every HUD object; scaled so the HUD keeps its on-screen size. */
  readonly root: Phaser.GameObjects.Container;
  private money: Phaser.GameObjects.Text;
  private target: Phaser.GameObjects.Text;
  private progress: Phaser.GameObjects.Graphics;
  private level: Phaser.GameObjects.Text;
  private time: Phaser.GameObjects.Text;
  private timer: Phaser.GameObjects.Graphics;
  private crit: Phaser.GameObjects.Text;
  private theme: Phaser.GameObjects.Text;
  private status: Phaser.GameObjects.Text;
  private upgrades: Phaser.GameObjects.Text;
  private trinkets: Phaser.GameObjects.Text;
  private forms: Phaser.GameObjects.Text;
  private coin: Phaser.GameObjects.Image;
  private last = "";
  /** The money shown, rolling toward the real amount. */
  private shownMoney = 0;

  constructor(private scene: Phaser.Scene) {
    this.root = scene.add.container(0, 0).setScale(UI_SCALE).setDepth(DEPTH);
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      this.root.add(o);
      return o;
    };
    add(panel(scene, 16, 14, 370, 112));
    this.coin = add(scene.add.image(54, 52, "fx:coin").setScale(COIN_SCALE));
    this.money = add(scene.add.text(86, 28, "", textStyle(34, "#ffe082", { fontStyle: "bold" })));
    this.target = add(scene.add.text(88, 70, "", textStyle(18, "#f3e5c0")));
    this.progress = add(scene.add.graphics());

    const rx = UI_WIDTH - 16 - 310;
    add(panel(scene, rx, 14, 310, 112));
    this.level = add(scene.add.text(rx + 20, 26, "", textStyle(26, "#fff3d6", { fontStyle: "bold" })));
    this.time = add(scene.add.text(rx + 290, 26, "", textStyle(26, "#fff3d6", { fontStyle: "bold" })).setOrigin(1, 0));
    this.timer = add(scene.add.graphics());
    this.crit = add(scene.add.text(rx + 20, 92, "", textStyle(16, "#ff8fb1")));
    this.theme = add(scene.add.text(rx + 290, 92, "", textStyle(16, "#ffe0b2", { fontStyle: "bold" })).setOrigin(1, 0));

    this.forms = add(scene.add.text(18, 136, "", textStyle(20, "#ffd54f", { fontStyle: "bold" })));
    this.status = add(scene.add.text(UI_WIDTH - 20, 136, "", textStyle(20, "#ffcc80", { fontStyle: "bold" })).setOrigin(1, 0));
    this.trinkets = add(scene.add.text(18, UI_HEIGHT - 36, "", textStyle(17, "#e1bee7")).setOrigin(0, 1));
    this.upgrades = add(scene.add.text(18, UI_HEIGHT - 12, "", textStyle(17, "#ffe0b2")).setOrigin(0, 1));
  }

  setUpgrades(text: string): void {
    this.upgrades.setText(text);
  }

  setTrinkets(text: string): void {
    this.trinkets.setText(text);
  }

  /** The level's theme ("Gem Cave"), in the level panel. */
  setTheme(name: string): void {
    this.theme.setText(name);
  }

  /** Active transformations, shown as gold badges under the money panel. */
  setTransformations(names: string[]): void {
    this.forms.setText(names.map((n) => `★ ${n}`).join("   "));
  }

  update(s: HudState): void {
    // Money rolls up instead of jumping (and snaps if it ever goes down, e.g. a new run).
    const dt = this.scene.game.loop.delta / 1000;
    if (s.money < this.shownMoney || s.money - this.shownMoney < 1) this.shownMoney = s.money;
    else this.shownMoney += Math.max(1, (s.money - this.shownMoney) * Math.min(1, dt * 9));
    const shown = Math.round(this.shownMoney);

    // Last 10 seconds: the timer swells on every tick.
    const frac = s.timeLeft - Math.floor(s.timeLeft);
    this.time.setScale(s.timeLeft > 0 && s.timeLeft <= 10 ? 1 + 0.3 * Math.max(0, frac - 0.6) / 0.4 : 1);

    const goalKey = s.goal ? `${s.goal.text}|${s.goal.share}|${s.goal.done}` : "";
    const key = `${shown}|${s.target}|${s.level}|${Math.ceil(s.timeLeft * 4)}|${s.critLine}|${s.status}|${goalKey}`;
    if (key === this.last) return;
    this.last = key;

    this.money.setText(`$${shown}`);
    const reached = s.goal ? s.goal.done : s.money >= s.target;
    if (s.goal) this.target.setText(s.goal.text).setColor(reached ? "#a5d6a7" : "#ffab91");
    else this.target.setText(reached ? `Target $${s.target}  ✓` : `Target $${s.target}`).setColor(reached ? "#a5d6a7" : "#f3e5c0");
    const share = s.goal ? s.goal.share : Math.min(1, s.money / Math.max(1, s.target));
    const pg = this.progress.clear();
    pg.fillStyle(0x000000, 0.45).fillRoundedRect(30, 102, 340, 12, 6);
    const barColor = reached ? 0x66bb6a : s.goal ? 0xff7043 : 0xffc107;
    if (share > 0) pg.fillStyle(barColor).fillRoundedRect(30, 102, Math.max(12, 340 * share), 12, 6);
    pg.fillStyle(0xffffff, 0.25).fillRoundedRect(32, 103, Math.max(8, 336 * share), 4, 2);

    this.level.setText(`Level ${s.level}`);
    const secs = Math.ceil(s.timeLeft);
    const urgent = s.timeLeft <= 10;
    this.time.setText(`${secs}s`).setColor(urgent ? "#ff8a80" : "#fff3d6");
    const t = Math.max(0, Math.min(1, s.timeLeft / Math.max(1, s.timeLimit)));
    const rx = UI_WIDTH - 16 - 310;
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
    this.coin.setScale(COIN_SCALE);
  }
}

/** The pause button, left of the level panel (Esc does the same). Lives in the HUD container. */
export function pauseButton(scene: Phaser.Scene, parent: Phaser.GameObjects.Container, onPress: () => void): void {
  const size = forTouch(84, 52);
  const reach = forTouch(12, 0);
  const x = UI_WIDTH - 16 - 310 - 14 - size;
  const y = 14;
  const g = panel(scene, x, y, size, size);
  const bar = size / 8;
  for (const side of [-1, 1]) g.fillStyle(0xffe082).fillRoundedRect(x + size / 2 + side * bar * 1.15 - bar / 2, y + size * 0.28, bar, size * 0.44, 3);
  const zone = scene.add.zone(x - reach, 0, size + 2 * reach, y + size + reach).setOrigin(0).setInteractive({ useHandCursor: true });
  zone.on("pointerdown", onPress);
  parent.add([g, zone]);
}

/** A rounded button for an active enhancement: key badge, name and uses left. Lives in the HUD container. */
export class ActiveButton {
  private bg: Phaser.GameObjects.Graphics;
  private label: Phaser.GameObjects.Text;
  private state = "";
  readonly zone: Phaser.GameObjects.Zone;

  constructor(
    scene: Phaser.Scene,
    parent: Phaser.GameObjects.Container,
    private readonly x: number,
    private readonly y: number,
    private readonly w: number,
    private readonly h: number,
    key: string,
    onPress: () => void,
  ) {
    this.bg = scene.add.graphics();
    const badge = scene.add
      .text(x + 20, y + h / 2, forTouch("", key), textStyle(18, "#2a1607", { fontStyle: "bold", strokeThickness: 0, shadow: undefined }))
      .setOrigin(0.5);
    this.label = scene.add.text(x + 42, y + h / 2, "", textStyle(forTouch(21, 18))).setOrigin(0, 0.5);
    this.zone = scene.add.zone(x, y, w, h).setOrigin(0).setInteractive({ useHandCursor: true });
    this.zone.on("pointerdown", onPress);
    parent.add([this.bg, badge, this.label, this.zone]);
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
