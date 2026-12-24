import Phaser from "phaser";
import { BoardImage } from "../art/plates";
import { GAME_WIDTH, UI_HEIGHT, UI_SCALE, UI_WIDTH } from "../config";
import { icon, medal, TRANSFORMATION_COLOR } from "./icon";
import { panel, textStyle, UI_FONT } from "./style";
import { forTouch, TOUCH } from "./touch";

const DEPTH = 30;
const COIN_SCALE = 0.77;
const LEVEL_W = 310;
const LEVEL_X = UI_WIDTH - 16 - LEVEL_W;
/** The row of icons at the bottom left. */
const BUILD_Y = UI_HEIGHT - 31;
const BUILD_X = 38;
const BUILD_R = 18;
const BUILD_STEP = 42;

export interface HudState {
  money: number;
  target: number;
  level: number;
  timeLeft: number;
  timeLimit: number;
  /** The clock is standing still. */
  paused: boolean;
  critLine: string;
  status: string;
  /** Boss level: the goal replaces the money target, and the bar shows progress against the boss. */
  goal?: { text: string; share: number; done: boolean };
}

/** Something the player owns, as an icon at the bottom of the screen. */
export interface BuildItem {
  id: string;
  name: string;
  description: string;
  /** How many times it was picked. */
  count: number;
  color: number;
}

/** A bar that fills up, sunk into the wood. */
export function fillBar(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, share: number, color: number): void {
  g.fillStyle(0xffe0a0, 0.22).fillRoundedRect(x - 1, y, w + 2, h + 2, h / 2 + 1);
  g.fillStyle(0x120804, 0.95).fillRoundedRect(x - 1, y - 1, w + 2, h + 1.5, h / 2 + 1);
  const filled = Math.max(h, w * Math.min(1, share));
  if (share <= 0) return;
  g.fillStyle(color).fillRoundedRect(x, y, filled, h, h / 2);
  g.fillStyle(0x000000, 0.18).fillRoundedRect(x + 1, y + h * 0.55, filled - 2, h * 0.42, h * 0.2);
  g.fillStyle(0xffffff, 0.38).fillRoundedRect(x + 3, y + h * 0.14, filled - 6, h * 0.3, h * 0.15);
}

/** In-level HUD: money panel with a progress bar, level panel with a timer bar, and what you've built as icons. */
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
  private build: Phaser.GameObjects.Container;
  private forms: Phaser.GameObjects.Container;
  private hint: Phaser.GameObjects.Container;
  private hinted: BuildItem | null = null;
  /** Where the icons are, for the mouse. */
  private spots: { x: number; item: BuildItem }[] = [];
  private buttonSpots: { x: number; item: BuildItem }[] = [];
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
    add(panel(scene, 16, 14, 370, 112, 0.92));
    this.coin = add(scene.add.image(54, 52, "fx:coin").setScale(COIN_SCALE));
    this.money = add(scene.add.text(86, 26, "", textStyle(34, "#ffe082", { fontStyle: "bold" })));
    this.target = add(scene.add.text(88, 68, "", textStyle(18, "#f3e5c0")));
    this.progress = add(scene.add.graphics());

    add(panel(scene, LEVEL_X, 14, LEVEL_W, 112, 0.92));
    this.level = add(scene.add.text(LEVEL_X + 22, 25, "", textStyle(26, "#fff3d6", { fontStyle: "bold" })));
    this.time = add(scene.add.text(LEVEL_X + LEVEL_W - 22, 41, "", textStyle(26, "#fff3d6", { fontStyle: "bold" })).setOrigin(1, 0.5));
    this.timer = add(scene.add.graphics());
    this.crit = add(scene.add.text(LEVEL_X + 22, 90, "", textStyle(16, "#ff8fb1")));
    this.theme = add(scene.add.text(LEVEL_X + LEVEL_W - 22, 90, "", textStyle(16, "#ffe0b2", { fontStyle: "bold" })).setOrigin(1, 0));

    this.forms = add(scene.add.container(0, 0));
    this.status = add(scene.add.text(UI_WIDTH - 20, 136, "", textStyle(20, "#ffcc80", { fontStyle: "bold" })).setOrigin(1, 0));
    this.build = add(scene.add.container(0, 0));
    this.hint = add(scene.add.container(0, 0).setVisible(false));
  }

  /** What the player owns: trinkets in use first, then enhancements. The `actives` have buttons of their own. `bagged`: trinkets not in use. */
  setBuild(trinkets: readonly BuildItem[], upgrades: readonly BuildItem[], actives: readonly BuildItem[] = [], bagged = 0): void {
    const { scene } = this;
    const all = [...trinkets, ...upgrades];
    const gap = trinkets.length > 0 && upgrades.length > 0 ? 16 : 0;
    const buttons = actives.map((item, i) => ({ item, x: UI_WIDTH - 16 - (actives.length - i) * (ACTIVE_SIZE + ACTIVE_GAP) + ACTIVE_GAP + ACTIVE_SIZE / 2 }));
    const room = UI_WIDTH - 16 - actives.length * (ACTIVE_SIZE + ACTIVE_GAP) - BUILD_X - gap - 20;
    const step = Math.min(BUILD_STEP, room / Math.max(1, all.length));
    this.build.removeAll(true);
    this.spots = all.map((item, i) => ({ item, x: BUILD_X + i * step + (i >= trinkets.length ? gap : 0) }));
    if (gap > 0) this.build.add(scene.add.rectangle(this.spots[trinkets.length].x - step / 2 - gap / 2, BUILD_Y, 2, 30, 0xffe0a0, 0.45));
    for (const { item, x } of this.spots) {
      this.build.add(medal(scene, item.id, x, BUILD_Y, BUILD_R, item.color).setName(item.id));
      if (item.count > 1) this.build.add(scene.add.text(x + 9, BUILD_Y + 9, String(item.count), textStyle(16, "#ffe082", { fontStyle: "bold", strokeThickness: 5 })).setOrigin(0.5));
    }
    const end = this.spots.length > 0 ? this.spots[this.spots.length - 1].x + BUILD_R + 10 : BUILD_X - BUILD_R;
    this.buttonSpots = buttons;
    if (bagged > 0) this.build.add(scene.add.text(end, BUILD_Y, `+${bagged} in your bag`, textStyle(15, "#bcaaa4")).setOrigin(0, 0.5));
  }

  /** The icon of something new hops. */
  hop(id: string): void {
    const spot = [...this.build.list, ...this.forms.list].find((o) => o.name === id);
    if (spot) this.scene.tweens.add({ targets: spot, scale: { from: 2.4, to: 1 }, duration: 480, ease: "Bounce.out" });
  }

  /** Where an owned item's icon is, world coordinates (for things flying there). */
  iconSpot(id: string): { x: number; y: number } {
    const x = this.spots.find((s) => s.item.id === id)?.x ?? BUILD_X + this.spots.length * BUILD_STEP;
    return { x: x * UI_SCALE, y: BUILD_Y * UI_SCALE };
  }

  /** Where a transformation's badge is, world coordinates. */
  formSpot(id: string): { x: number; y: number } {
    const badge = this.forms.list.find((o) => o.name === id) as Phaser.GameObjects.Container | undefined;
    return { x: (badge?.x ?? 40) * UI_SCALE, y: 156 * UI_SCALE };
  }

  /** The level's theme ("Gem Cave"), in the level panel. */
  setTheme(name: string): void {
    this.theme.setText(name);
  }

  /** Active transformations, shown as gold badges under the money panel. */
  setTransformations(forms: readonly { id: string; name: string }[]): void {
    this.forms.removeAll(true);
    let x = 40;
    for (const { id, name } of forms) {
      const label = this.scene.add.text(x + 28, 156, name, textStyle(20, "#ffd54f", { fontStyle: "bold" })).setOrigin(0, 0.5);
      this.forms.add([medal(this.scene, id, x, 156, 22, TRANSFORMATION_COLOR).setName(id), label]);
      x += 28 + label.width + 36;
    }
  }

  update(s: HudState): void {
    this.pointAtIcons();
    // Money rolls up instead of jumping (and snaps if it ever goes down, e.g. a new run).
    const dt = this.scene.game.loop.delta / 1000;
    if (s.money < this.shownMoney || s.money - this.shownMoney < 1) this.shownMoney = s.money;
    else this.shownMoney += Math.max(1, (s.money - this.shownMoney) * Math.min(1, dt * 9));
    const shown = Math.round(this.shownMoney);

    // Last 10 seconds: the timer swells on every tick.
    const frac = s.timeLeft - Math.floor(s.timeLeft);
    this.time.setScale(s.timeLeft > 0 && s.timeLeft <= 10 ? 1 + 0.3 * Math.max(0, frac - 0.6) / 0.4 : 1);

    const goalKey = s.goal ? `${s.goal.text}|${s.goal.share}|${s.goal.done}` : "";
    const key = `${shown}|${s.target}|${s.level}|${Math.ceil(s.timeLeft * 4)}|${s.critLine}|${s.status}|${goalKey}|${s.paused}`;
    if (key === this.last) return;
    this.last = key;

    this.money.setText(`$${shown}`);
    const reached = s.goal ? s.goal.done : s.money >= s.target;
    if (s.goal) this.target.setText(s.goal.text).setColor(reached ? "#a5d6a7" : "#ffab91");
    else this.target.setText(reached ? `Target $${s.target}  ✓` : `Target $${s.target}`).setColor(reached ? "#a5d6a7" : "#f3e5c0");
    const share = s.goal ? s.goal.share : Math.min(1, s.money / Math.max(1, s.target));
    fillBar(this.progress.clear(), 34, 100, 334, 12, share, reached ? 0x66bb6a : s.goal ? 0xff7043 : 0xffb913);

    this.level.setText(`Level ${s.level}`);
    this.time.setText(`${Math.ceil(s.timeLeft)}s`).setColor(s.paused ? "#9be4ff" : s.timeLeft <= 10 ? "#ff8a80" : "#fff3d6");
    const t = Math.max(0, Math.min(1, s.timeLeft / Math.max(1, s.timeLimit)));
    fillBar(this.timer.clear(), LEVEL_X + 22, 66, LEVEL_W - 44, 16, t, s.paused ? 0x5cc4ff : t > 0.5 ? 0x66bb6a : t > 0.2 ? 0xffca28 : 0xef5350);

    this.crit.setText(s.critLine);
    this.status.setText(s.status);
  }

  /** A little bounce when money comes in. */
  pulseMoney(): void {
    this.scene.tweens.add({ targets: this.money, scale: { from: 1.2, to: 1 }, duration: 220, ease: "Back.out" });
    this.scene.tweens.add({ targets: this.coin, scale: { from: COIN_SCALE * 1.25, to: COIN_SCALE }, duration: 220, ease: "Back.out" });
  }

  /** The mouse over an icon: say what it is. (On a phone the pause menu's Items screen does that.) */
  private pointAtIcons(): void {
    if (TOUCH) return;
    const pointer = this.scene.input.activePointer;
    const x = pointer.worldX / UI_SCALE;
    const y = pointer.worldY / UI_SCALE;
    const near = (spots: typeof this.spots, reach: number) => spots.find((s) => Math.abs(s.x - x) < reach);
    const over = Math.abs(y - BUILD_Y) < BUILD_R + 5 ? (near(this.spots, BUILD_R + 2) ?? near(this.buttonSpots, ACTIVE_SIZE / 2)) : y > UI_HEIGHT - 14 - ACTIVE_SIZE ? near(this.buttonSpots, ACTIVE_SIZE / 2) : undefined;
    if ((over?.item ?? null) === this.hinted) return;
    this.hinted = over?.item ?? null;
    this.hint.removeAll(true).setVisible(over !== undefined);
    if (over) this.showHint(over.item, over.x);
  }

  private showHint({ name, description, count }: BuildItem, at: number): void {
    const { scene } = this;
    const title = scene.add.text(16, 10, count > 1 ? `${name}  ×${count}` : name, textStyle(20, "#ffd54f", { fontStyle: "bold" }));
    const about = scene.add.text(16, 38, description, textStyle(16, "#f3e5c0", { wordWrap: { width: 420 } }));
    const w = Math.max(title.width, about.width) + 32;
    const h = about.y + about.height + 12;
    const box = scene.add.graphics();
    box.fillStyle(0x000000, 0.35).fillRoundedRect(3, 6, w, h, 12).fillStyle(0x2b190b, 0.97).fillRoundedRect(0, 0, w, h, 12).lineStyle(2.5, 0xe0a526).strokeRoundedRect(0, 0, w, h, 12);
    this.hint.add([box, title, about]).setPosition(Math.max(12, Math.min(GAME_WIDTH / UI_SCALE - w - 12, at - 40)), UI_HEIGHT - ACTIVE_SIZE - 28 - h);
  }
}

/** The pause button, left of the level panel (Esc does the same). Lives in the HUD container. */
export function pauseButton(scene: Phaser.Scene, parent: Phaser.GameObjects.Container, onPress: () => void): void {
  const size = forTouch(84, 52);
  const reach = forTouch(12, 0);
  const x = LEVEL_X - 14 - size;
  const y = 14;
  const bars = scene.add.graphics();
  const bar = size / 8;
  for (const side of [-1, 1]) {
    const left = x + size / 2 + side * bar * 1.15 - bar / 2;
    bars.fillStyle(0x1a0c04, 0.8).fillRoundedRect(left - 1.5, y + size * 0.28 - 1.5, bar + 3, size * 0.44 + 4, 4);
    bars.fillStyle(0xffd54f).fillRoundedRect(left, y + size * 0.28, bar, size * 0.44, 3);
  }
  const zone = scene.add.zone(x - reach, 0, size + 2 * reach, y + size + reach).setOrigin(0).setInteractive({ useHandCursor: true });
  zone.on("pointerdown", onPress);
  parent.add([new BoardImage(scene, x, y, size, size, "panel", undefined, 0.92).image, bars, zone]);
}

/** Active enhancement buttons: square, in a row at the bottom right. */
export const ACTIVE_SIZE = forTouch(88, 62);
const ACTIVE_GAP = forTouch(14, 10);

/** A button for an active enhancement: its picture, uses left and key. Lives in the HUD container. */
export class ActiveButton {
  private readonly board: BoardImage;
  private readonly picture: Phaser.GameObjects.Image;
  private readonly uses: Phaser.GameObjects.Text;
  private state = "";
  private charges = -1;
  readonly zone: Phaser.GameObjects.Zone;

  /** The `index`th of `count` buttons. */
  constructor(
    private readonly scene: Phaser.Scene,
    parent: Phaser.GameObjects.Container,
    index: number,
    count: number,
    id: string,
    key: string,
    onPress: () => void,
  ) {
    const s = ACTIVE_SIZE;
    const x = UI_WIDTH - 16 - (count - index) * (s + ACTIVE_GAP) + ACTIVE_GAP;
    const y = UI_HEIGHT - 14 - s;
    this.board = new BoardImage(scene, x, y, s, s, "button");
    this.picture = icon(scene, id, x + s / 2, y + s / 2 - 1, s * 0.76);
    this.uses = scene.add.text(x + s + 3, y - 5, "", textStyle(forTouch(26, 21), "#ffd54f", { fontStyle: "bold", strokeThickness: 5 })).setOrigin(1, 0);
    this.zone = scene.add.zone(x, y, s, s).setOrigin(0).setInteractive({ useHandCursor: true });
    this.zone.on("pointerdown", onPress);
    parent.add([this.board.image, this.picture, this.uses, this.zone]);
    if (TOUCH) return;
    const badge = scene.add.graphics();
    badge.fillStyle(0x140a04, 0.8).fillRoundedRect(x - 5, y + s - 18, 24, 24, 6).fillStyle(0xffca28).fillRoundedRect(x - 4, y + s - 18, 22, 21, 5).fillStyle(0xffffff, 0.35).fillRoundedRect(x - 2, y + s - 16, 18, 8, 4);
    const letter = scene.add.text(x + 7, y + s - 7.5, key, { fontFamily: UI_FONT, fontSize: "15px", fontStyle: "bold", color: "#2a1607", resolution: 2.5 }).setOrigin(0.5);
    parent.add([badge, letter]);
  }

  set(charges: number, usable: boolean): void {
    const state = `${charges}|${usable}`;
    if (state === this.state) return;
    this.state = state;
    this.board.look(usable ? "buttonLit" : "buttonOff");
    this.picture.setAlpha(usable ? 1 : charges > 0 ? 0.6 : 0.3);
    this.uses.setText(`×${charges}`).setColor(usable ? "#ffd54f" : "#b5a89d");
    if (this.charges >= 0 && charges !== this.charges) this.nudge(charges > this.charges);
    this.charges = charges;
  }

  /** Used (it sinks in) or refilled (it hops). */
  nudge(refilled: boolean): void {
    const size = (ACTIVE_SIZE * 0.76) / this.picture.width;
    this.scene.tweens.add({ targets: this.picture, scale: { from: size * (refilled ? 1.6 : 0.6), to: size }, duration: 320, ease: "Back.out" });
  }
}
