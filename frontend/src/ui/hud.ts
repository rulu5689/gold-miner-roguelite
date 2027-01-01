import Phaser from "phaser";
import { BoardImage } from "../art/plates";
import { ART_SCALE, mineralTexture } from "../art/textures";
import { GAME_WIDTH, UI_HEIGHT, UI_SCALE, UI_WIDTH } from "../config";
import { GEM_COLOR, type GemBadge } from "../game/gems";
import type { Mineral } from "../game/types";
import { t } from "../i18n";
import { icon, medal, TRANSFORMATION_COLOR } from "./icon";
import { panel, textStyle, UI_FONT } from "./style";
import { forTouch, TOUCH } from "./touch";

const DEPTH = 30;
const COIN_SCALE = 0.77;
const MONEY_X = 16;
const MONEY_W = 370;
const LEVEL_W = 310;
const LEVEL_X = UI_WIDTH - 16 - LEVEL_W;
/** Where the level panel is. */
export const LEVEL_PANEL = { x: LEVEL_X, y: 14, w: LEVEL_W, h: 112 };
/** The row of icons at the bottom left. */
const BUILD_Y = UI_HEIGHT - forTouch(34, 31);
const BUILD_X = 38;
const BUILD_R = forTouch(23, 18);
const BUILD_STEP = forTouch(54, 42);
/** The transformation badges under the money panel. */
const FORM_Y = 156;
/** The gems follow in the same row, or start one of their own if that would end up under the winch. */
const GEM_SIZE = forTouch(34, 28);
const GEM_TEXT = forTouch(23, 19);
const GEM_GAP = forTouch(20, 16);
/** From the middle of a gem to its number. */
const GEM_IN = GEM_SIZE / 2 + 9;
const ROW_END = 600;
const ROW_H = forTouch(52, 46);
/** How long a tapped gem's words stay (a mouse just has to stay on it). */
const TAP_HINT_MS = 3500;

export interface HudState {
  money: number;
  target: number;
  level: number;
  timeLeft: number;
  timeLimit: number;
  /** The clock runs slower than usual, or stands still. */
  slowed: boolean;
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
  coinTarget = { x: 54 * UI_SCALE, y: 52 * UI_SCALE };
  /** ...that is, to the money counter, unless there's a pot (ui/potSigns.ts). */
  readonly moneySpot = { ...this.coinTarget };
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
  private gems: Phaser.GameObjects.Container;
  private hint: Phaser.GameObjects.Container;
  private hinted: BuildItem | null = null;
  /** Where the icons are, for the mouse or a finger. */
  private spots: { x: number; item: BuildItem }[] = [];
  private formSpots: { x: number; w: number; item: BuildItem }[] = [];
  private gemSpots: { x: number; w: number; item: BuildItem }[] = [];
  private gemY = FORM_Y;
  private badges: readonly GemBadge[] = [];
  private minerals: ReadonlyMap<string, Mineral> = new Map();
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private buttonSpot: { x: number; item: BuildItem } | null = null;
  private coin: Phaser.GameObjects.Image;
  private last = "";
  /** The money shown, rolling toward the real amount. */
  private shownMoney = 0;

  /** `onAsk`: an icon was tapped on a touch screen (a mouse only has to point at it). */
  constructor(
    private scene: Phaser.Scene,
    private readonly onAsk: (id: string) => void,
  ) {
    this.root = scene.add.container(0, 0).setScale(UI_SCALE).setDepth(DEPTH);
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      this.root.add(o);
      return o;
    };
    add(panel(scene, MONEY_X, 14, MONEY_W, 112, 0.92));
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
    this.gems = add(scene.add.container(0, 0));
    this.status = add(scene.add.text(UI_WIDTH - 20, 136, "", textStyle(20, "#ffcc80", { fontStyle: "bold" })).setOrigin(1, 0));
    this.build = add(scene.add.container(0, 0));
    this.hint = add(scene.add.container(0, 0).setVisible(false));
  }

  /** What the player owns: trinkets in use first, then enhancements. The `active` one has a button of its own. `bagged`: trinkets not in use. */
  setBuild(trinkets: readonly BuildItem[], upgrades: readonly BuildItem[], active: BuildItem | null = null, bagged = 0): void {
    const { scene } = this;
    const all = [...trinkets, ...upgrades];
    const gap = trinkets.length > 0 && upgrades.length > 0 ? 16 : 0;
    const room = UI_WIDTH - 16 - (active ? ACTIVE_SIZE + ACTIVE_GAP : 0) - BUILD_X - gap - 20;
    const step = Math.min(BUILD_STEP, room / Math.max(1, all.length));
    this.build.removeAll(true);
    this.spots = all.map((item, i) => ({ item, x: BUILD_X + i * step + (i >= trinkets.length ? gap : 0) }));
    if (gap > 0) this.build.add(scene.add.rectangle(this.spots[trinkets.length].x - step / 2 - gap / 2, BUILD_Y, 2, 30, 0xffe0a0, 0.45));
    for (const { item, x } of this.spots) {
      this.build.add(medal(scene, item.id, x, BUILD_Y, BUILD_R, item.color).setName(item.id));
      if (item.count > 1) this.build.add(scene.add.text(x + 9, BUILD_Y + 9, String(item.count), textStyle(16, "#ffe082", { fontStyle: "bold", strokeThickness: 5 })).setOrigin(0.5));
    }
    const end = this.spots.length > 0 ? this.spots[this.spots.length - 1].x + BUILD_R + 10 : BUILD_X - BUILD_R;
    this.buttonSpot = active && { item: active, x: UI_WIDTH - 16 - ACTIVE_SIZE / 2 };
    const bag = bagged > 0 ? scene.add.text(end, BUILD_Y, t("+{n} in your bag", { n: bagged }), textStyle(forTouch(19, 15), "#bcaaa4")).setOrigin(0, 0.5) : null;
    if (bag) this.build.add(bag);
    if (!TOUCH || this.spots.length === 0) return;
    // One strip for the lot: the nearest icon is meant
    const top = BUILD_Y - BUILD_R - 12;
    const row = scene.add.zone(0, top, end + (bag?.width ?? 0), UI_HEIGHT - top).setOrigin(0).setInteractive();
    row.on("pointerdown", (_p: Phaser.Input.Pointer, x: number) => this.onAsk(this.spots.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a)).item.id));
    this.build.add(row);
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
    return { x: (badge?.x ?? 40) * UI_SCALE, y: FORM_Y * UI_SCALE };
  }

  /** The level's theme ("Gem Cave"), in the level panel. */
  setTheme(name: string): void {
    this.theme.setText(name);
  }

  /** Active transformations, shown as gold badges under the money panel. */
  setTransformations(forms: readonly { id: string; name: string; description: string }[]): void {
    this.forms.removeAll(true);
    this.formSpots = [];
    let x = 40;
    for (const { id, name, description } of forms) {
      const label = this.scene.add.text(x + 28, FORM_Y, name, textStyle(20, "#ffd54f", { fontStyle: "bold" })).setOrigin(0, 0.5);
      this.forms.add([medal(this.scene, id, x, FORM_Y, 22, TRANSFORMATION_COLOR).setName(id), label]);
      const w = 28 + label.width;
      this.formSpots.push({ x, w, item: { id, name, description, count: 1, color: TRANSFORMATION_COLOR } });
      if (TOUCH) {
        const zone = this.scene.add.zone(x - 26, FORM_Y - 28, w + 40, 58).setOrigin(0).setInteractive();
        zone.on("pointerdown", () => this.onAsk(id));
        this.forms.add(zone);
      }
      x += w + 36;
    }
    this.placeGems();
  }

  /** What the run's gems add up to: a picture and a number for each kind. */
  setGems(badges: readonly GemBadge[], minerals: ReadonlyMap<string, Mineral>): void {
    this.badges = badges;
    this.minerals = minerals;
    this.placeGems();
  }

  private placeGems(): void {
    const { scene } = this;
    this.gems.removeAll(true);
    const made = this.badges.map(({ stat, gem, total, title, about }) => {
      const mineral = this.minerals.get(gem)!;
      const image = scene.add.image(0, 0, mineralTexture(scene, mineral, 0)).setScale(GEM_SIZE / (2 * mineral.radius * ART_SCALE));
      const text = scene.add.text(GEM_IN, 0, total, textStyle(GEM_TEXT, GEM_COLOR[stat], { fontStyle: "bold", strokeThickness: 4 })).setOrigin(0, 0.5);
      const item: BuildItem = { id: stat, name: title, description: about, count: 1, color: 0 };
      return { badge: scene.add.container(0, 0, [image, text]).setName(stat), w: GEM_IN + text.width, item };
    });
    const last = this.formSpots[this.formSpots.length - 1];
    const width = made.reduce((sum, { w }) => sum + GEM_SIZE / 2 + w + GEM_GAP, 0);
    const beside = last ? last.x + last.w + 36 : 40;
    const fits = !last || beside + width < ROW_END;
    this.gemY = fits ? FORM_Y : FORM_Y + ROW_H;
    let x = fits ? beside : 40;
    this.gemSpots = made.map(({ badge, w, item }) => {
      const spot = { x, w, item };
      this.gems.add(badge.setPosition(x, this.gemY));
      if (TOUCH) {
        const zone = scene.add.zone(x - GEM_SIZE / 2 - GEM_GAP / 2, this.gemY - 26, GEM_SIZE / 2 + w + GEM_GAP, 52).setOrigin(0).setInteractive();
        zone.on("pointerdown", () => this.tapGem(spot));
        this.gems.add(zone);
      }
      x += w + GEM_GAP + GEM_SIZE / 2;
      return spot;
    });
  }

  /** One more of this kind came in: it hops. */
  gemGrew(stat: GemBadge["stat"]): void {
    const badge = this.gems.list.find((o) => o.name === stat);
    if (badge) this.scene.tweens.add({ targets: badge, scale: { from: 1.7, to: 1 }, duration: 420, ease: "Back.out" });
  }

  /** On a touch screen there's no pointing at it: a tap shows the words for a moment, another one puts them away. */
  private tapGem(spot: { x: number; item: BuildItem }): void {
    this.hintTimer?.remove();
    this.hint.removeAll(true);
    this.hinted = this.hinted?.id === spot.item.id ? null : spot.item;
    this.hint.setVisible(this.hinted !== null);
    if (!this.hinted) return;
    this.showHint(spot.item, spot.x, this.gemY + 30);
    this.hintTimer = this.scene.time.delayedCall(TAP_HINT_MS, () => {
      this.hinted = null;
      this.hint.removeAll(true).setVisible(false);
    });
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
    const key = `${shown}|${s.target}|${s.level}|${Math.ceil(s.timeLeft * 4)}|${s.critLine}|${s.status}|${goalKey}|${s.slowed}`;
    if (key === this.last) return;
    this.last = key;

    this.money.setText(`$${shown}`);
    const reached = s.goal ? s.goal.done : s.money >= s.target;
    if (s.goal) this.target.setText(s.goal.text).setColor(reached ? "#a5d6a7" : "#ffab91");
    else this.target.setText(`${t("Target ${n}", { n: s.target })}${reached ? "  ✓" : ""}`).setColor(reached ? "#a5d6a7" : "#f3e5c0");
    const share = s.goal ? s.goal.share : Math.min(1, s.money / Math.max(1, s.target));
    fillBar(this.progress.clear(), 34, 100, 334, 12, share, reached ? 0x66bb6a : s.goal ? 0xff7043 : 0xffb913);

    this.level.setText(t("Level {n}", { n: s.level }));
    this.time.setText(t("{n}s", { n: Math.ceil(s.timeLeft) })).setColor(s.slowed ? "#9be4ff" : s.timeLeft <= 10 ? "#ff8a80" : "#fff3d6");
    const left = Math.max(0, Math.min(1, s.timeLeft / Math.max(1, s.timeLimit)));
    fillBar(this.timer.clear(), LEVEL_X + 22, 66, LEVEL_W - 44, 16, left, s.slowed ? 0x5cc4ff : left > 0.5 ? 0x66bb6a : left > 0.2 ? 0xffca28 : 0xef5350);

    this.crit.setText(s.critLine);
    this.theme.setScale(Math.min(1, (LEVEL_W - 58 - this.crit.width) / this.theme.width));
    this.status.setText(s.status).setScale(1);
    this.status.setScale(Math.min(1, 640 / this.status.width)); // with everything counting at once: not across the miner
  }

  /** A little bounce when money comes in. */
  pulseMoney(): void {
    this.scene.tweens.add({ targets: this.money, scale: { from: 1.2, to: 1 }, duration: 220, ease: "Back.out" });
    this.scene.tweens.add({ targets: this.coin, scale: { from: COIN_SCALE * 1.25, to: COIN_SCALE }, duration: 220, ease: "Back.out" });
  }

  /** The mouse over an icon: say what it is. (A tap on a touch screen opens the Items screen on it instead.) */
  private pointAtIcons(): void {
    if (TOUCH) return;
    const pointer = this.scene.input.activePointer;
    const x = pointer.worldX / UI_SCALE;
    const y = pointer.worldY / UI_SCALE;
    const button = this.buttonSpot && y > UI_HEIGHT - 14 - ACTIVE_SIZE && Math.abs(this.buttonSpot.x - x) < ACTIVE_SIZE / 2 ? this.buttonSpot : null;
    const form = Math.abs(y - FORM_Y) < 24 ? this.formSpots.find((s) => x > s.x - 24 && x < s.x + s.w) : null;
    const gem = Math.abs(y - this.gemY) < 20 ? this.gemSpots.find((s) => x > s.x - GEM_SIZE / 2 - 4 && x < s.x + s.w + 4) : null;
    const over = button ?? form ?? gem ?? (Math.abs(y - BUILD_Y) < BUILD_R + 5 ? this.spots.find((s) => Math.abs(s.x - x) < BUILD_R + 2) : null) ?? null;
    if ((over?.item ?? null) === this.hinted) return;
    this.hinted = over?.item ?? null;
    this.hint.removeAll(true).setVisible(over !== null);
    if (over) this.showHint(over.item, over.x, over === form ? FORM_Y + 30 : over === gem ? this.gemY + 24 : null);
  }

  /** `top`: where the box starts, or null for right above the icons at the bottom. */
  private showHint({ name, description, count }: BuildItem, at: number, top: number | null): void {
    const { scene } = this;
    const title = scene.add.text(16, 10, count > 1 ? `${name}  ×${count}` : name, textStyle(20, "#ffd54f", { fontStyle: "bold" }));
    const about = scene.add.text(16, 38, description, textStyle(16, "#f3e5c0", { wordWrap: { width: 420 } }));
    const w = Math.max(title.width, about.width) + 32;
    const h = about.y + about.height + 12;
    const box = scene.add.graphics();
    box.fillStyle(0x000000, 0.35).fillRoundedRect(3, 6, w, h, 12).fillStyle(0x2b190b, 0.97).fillRoundedRect(0, 0, w, h, 12).lineStyle(2.5, 0xe0a526).strokeRoundedRect(0, 0, w, h, 12);
    this.hint.add([box, title, about]).setPosition(Math.max(12, Math.min(GAME_WIDTH / UI_SCALE - w - 12, at - 40)), top ?? UI_HEIGHT - ACTIVE_SIZE - 28 - h);
  }
}

const PAUSE_SIZE = forTouch(84, 52);
const PAUSE_X = LEVEL_X - 14 - PAUSE_SIZE;

/** The pause button, left of the level panel (Esc does the same). Lives in the HUD container. */
export function pauseButton(scene: Phaser.Scene, parent: Phaser.GameObjects.Container, onPress: () => void): void {
  const size = PAUSE_SIZE;
  const reach = forTouch(12, 0);
  const x = PAUSE_X;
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

const FINISH_X = PAUSE_X - forTouch(16, 10) - PAUSE_SIZE;
/** The middle of the sky between the money panel and the buttons: what slides in there covers neither. */
export const SKY_X = (MONEY_X + MONEY_W + FINISH_X) / 2;

/** ▶❚❚ next to the pause button: finish the level. It pops up when the target is reached. Lives in the HUD container. */
export class FinishButton {
  private readonly root: Phaser.GameObjects.Container;
  private readonly board: BoardImage;
  private readonly sign: Phaser.GameObjects.Graphics;
  /** What it does, below it: for a moment when it pops up, and under the mouse. */
  private readonly words: Phaser.GameObjects.Text;
  private state = "hidden";

  constructor(
    private readonly scene: Phaser.Scene,
    parent: Phaser.GameObjects.Container,
    key: string,
    onPress: () => void,
  ) {
    const size = PAUSE_SIZE;
    const reach = forTouch(8, 0);
    this.root = scene.add.container(FINISH_X + size / 2, 14 + size / 2).setVisible(false);
    this.board = new BoardImage(scene, -size / 2, -size / 2, size, size, "button");
    this.sign = scene.add.graphics();
    const bar = size / 10;
    const [left, top, tall] = [-size * 0.31, -size * 0.2, size * 0.4];
    const bars = [size * 0.05, size * 0.05 + bar * 1.75];
    const arrow = (d: number) => this.sign.fillTriangle(left - d, top - d, left - d, top + tall + d, left + size * 0.3 + d, 0);
    this.sign.fillStyle(0x1a0c04, 0.8);
    arrow(2);
    for (const x of bars) this.sign.fillRoundedRect(x - 1.5, top - 1.5, bar + 3, tall + 4, 3);
    this.sign.fillStyle(0xffd54f);
    arrow(0);
    for (const x of bars) this.sign.fillRoundedRect(x, top, bar, tall, 2);
    this.words = scene.add.text(PAUSE_X + PAUSE_SIZE, 14 + size + 5, "", textStyle(forTouch(20, 17), "#ffe9a8", { fontStyle: "bold", strokeThickness: 4 })).setOrigin(1, 0).setAlpha(0);
    const zone = scene.add.zone(-size / 2 - reach, -size / 2 - 14, size + 2 * reach, size + 14 + reach).setOrigin(0).setInteractive({ useHandCursor: true });
    zone.on("pointerdown", onPress);
    if (!TOUCH) {
      zone.on("pointerover", () => this.say(true));
      zone.on("pointerout", () => this.say(false));
    }
    this.root.add([this.board.image, this.sign, zone]);
    parent.add([this.root, this.words]);
    if (!TOUCH) this.root.add(keyBadge(scene, -size / 2 - 5, size / 2 + 7, key));
  }

  /** `waiting`: it was pressed, and the hook is still on its way home. */
  set(shown: boolean, waiting: boolean): void {
    const state = !shown ? "hidden" : waiting ? "waiting" : "ready";
    if (state === this.state) return;
    const { state: before, scene } = this;
    this.state = state;
    this.root.setVisible(shown);
    this.board.look(waiting ? "button" : "buttonLit");
    this.sign.setAlpha(waiting ? 0.55 : 1);
    this.words.setText(t(waiting ? "Reeling in..." : "Finish level"));
    this.say(shown);
    if (before === "hidden") scene.tweens.add({ targets: this.root, scale: { from: 0.3, to: 1 }, duration: 380, ease: "Back.out" });
    if (state === "ready") scene.tweens.add({ targets: this.words, alpha: 0, delay: 2600, duration: 400 });
  }

  private say(on: boolean): void {
    this.scene.tweens.killTweensOf(this.words);
    this.words.setAlpha(on ? 1 : 0);
  }
}

/** A key cap on the lower left corner of a button. */
export function keyBadge(scene: Phaser.Scene, left: number, bottom: number, key: string): Phaser.GameObjects.GameObject[] {
  const cap = scene.add.graphics();
  cap.fillStyle(0x140a04, 0.8).fillRoundedRect(left - 5, bottom - 18, 24, 24, 6).fillStyle(0xffca28).fillRoundedRect(left - 4, bottom - 18, 22, 21, 5).fillStyle(0xffffff, 0.35).fillRoundedRect(left - 2, bottom - 16, 18, 8, 4);
  return [cap, scene.add.text(left + 7, bottom - 7.5, key, { fontFamily: UI_FONT, fontSize: "15px", fontStyle: "bold", color: "#2a1607", resolution: 2.5 }).setOrigin(0.5)];
}

/** The active enhancement's button: square, at the bottom right. */
export const ACTIVE_SIZE = forTouch(88, 62);
const ACTIVE_GAP = forTouch(14, 10);

/** The button for the active enhancement: its picture, uses left and key. Lives in the HUD container. */
export class ActiveButton {
  private readonly board: BoardImage;
  private readonly picture: Phaser.GameObjects.Image;
  private readonly uses: Phaser.GameObjects.Text;
  private state = "";
  private charges = -1;
  readonly zone: Phaser.GameObjects.Zone;

  constructor(
    private readonly scene: Phaser.Scene,
    parent: Phaser.GameObjects.Container,
    id: string,
    key: string,
    onPress: () => void,
  ) {
    const s = ACTIVE_SIZE;
    const x = UI_WIDTH - 16 - s;
    const y = UI_HEIGHT - 14 - s;
    this.board = new BoardImage(scene, x, y, s, s, "button");
    this.picture = icon(scene, id, x + s / 2, y + s / 2 - 1, s * 0.76);
    this.uses = scene.add.text(x + s + 3, y - 5, "", textStyle(forTouch(26, 21), "#ffd54f", { fontStyle: "bold", strokeThickness: 5 })).setOrigin(1, 0);
    this.zone = scene.add.zone(x, y, s, s).setOrigin(0).setInteractive({ useHandCursor: true });
    this.zone.on("pointerdown", onPress);
    parent.add([this.board.image, this.picture, this.uses, this.zone]);
    if (TOUCH) return;
    parent.add(keyBadge(scene, x, y + s, key));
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
