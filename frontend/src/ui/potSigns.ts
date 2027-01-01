import type Phaser from "phaser";
import { BoardImage } from "../art/plates";
import { sound } from "../audio/sound";
import { UI_SCALE } from "../config";
import { GROUND_Y } from "../game/layout";
import type { SignWords } from "../game/oneMoreRock";
import { t } from "../i18n";
import { keyBadge, LEVEL_PANEL } from "./hud";
import { panel, textStyle } from "./style";
import { forTouch, TOUCH } from "./touch";

const W = 168;
const H = 74;
/** The two signs stand in the grass on both sides of the miner. */
const LEFT_X = 520;
const RIGHT_X = 920;
const FOOT = GROUND_Y / UI_SCALE + 3;
const BOARD_Y = FOOT - 32 - H;
const SMALL = forTouch(17, 15);

/** One more rock: a sign with the pot, one with what the next throw pays and risks, and the button to cash out (in place of the clock: there's none any more). */
export class PotSigns {
  /** Where the pot is, world coordinates: that's where the coins fly now. */
  readonly potSpot = { x: LEFT_X * UI_SCALE, y: (BOARD_Y + 46) * UI_SCALE };
  private readonly left: Phaser.GameObjects.Container;
  private readonly right: Phaser.GameObjects.Container;
  private readonly pot: Phaser.GameObjects.Text;
  private readonly pay: Phaser.GameObjects.Text;
  private readonly risk: Phaser.GameObjects.Text;
  private readonly payNote: Phaser.GameObjects.Text;
  private readonly button: Phaser.GameObjects.Container;
  private readonly board: BoardImage;
  private readonly title: Phaser.GameObjects.Text;
  private readonly amount: Phaser.GameObjects.Text;
  private shown = { pot: 0 };
  private last = "";
  private lastRisk = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    parent: Phaser.GameObjects.Container,
    key: string,
    onCash: () => void,
  ) {
    this.left = this.signpost(LEFT_X, parent, 0);
    this.pot = scene.add.text(0, 46, "$0", textStyle(33, "#ffe082", { fontStyle: "bold" })).setOrigin(0.5);
    this.left.add([scene.add.text(0, 17, t("The pot"), textStyle(SMALL, "#f3e5c0")).setOrigin(0.5), this.pot]);

    this.right = this.signpost(RIGHT_X, parent, 140);
    this.pay = scene.add.text(-W / 4 + 2, 46, "", textStyle(33, "#a5f09a", { fontStyle: "bold" })).setOrigin(0.5);
    this.risk = scene.add.text(W / 4 - 2, 46, "", textStyle(27, "#ffab91", { fontStyle: "bold" })).setOrigin(0.5);
    this.payNote = scene.add.text(-W / 4 + 2, 17, "", textStyle(SMALL, "#f3e5c0")).setOrigin(0.5);
    const riskNote = scene.add.text(W / 4 - 2, 17, t("cave-in"), textStyle(SMALL, "#f3e5c0")).setOrigin(0.5);
    for (const note of [this.payNote, riskNote]) note.setScale(Math.min(1, (W / 2 - 8) / Math.max(1, note.width)));
    this.right.add([scene.add.rectangle(0, H / 2 + 4, 1.5, H - 30, 0xffe0a0, 0.3), this.pay, this.risk, this.payNote, riskNote]);

    const { x, y, w, h } = LEVEL_PANEL;
    this.button = scene.add.container(x + w / 2, y + h / 2);
    this.board = new BoardImage(scene, -w / 2, -h / 2, w, h, "buttonLit");
    this.title = scene.add.text(0, -24, "", textStyle(26, "#fff3d6", { fontStyle: "bold" })).setOrigin(0.5);
    this.amount = scene.add.text(0, 18, "", textStyle(40, "#ffe082", { fontStyle: "bold" })).setOrigin(0.5);
    const zone = scene.add.zone(-w / 2, -h / 2 - 14, w, h + 14 + forTouch(10, 0)).setOrigin(0).setInteractive({ useHandCursor: true });
    zone.on("pointerdown", onCash);
    this.button.add([this.board.image, this.title, this.amount, zone]);
    if (!TOUCH) this.button.add(keyBadge(scene, -w / 2 + 4, h / 2 + 4, key));
    parent.add(this.button);
    scene.tweens.add({ targets: this.button, scale: { from: 0.4, to: 1 }, duration: 360, ease: "Back.out" });
  }

  /** A board on two posts, knocked into the ground. */
  private signpost(x: number, parent: Phaser.GameObjects.Container, delay: number): Phaser.GameObjects.Container {
    const { scene } = this;
    const posts = scene.add.graphics();
    for (const side of [-1, 1]) {
      const at = side * (W / 2 - 24);
      posts.fillStyle(0x1f0f05).fillRect(at - 6, H - 8, 12, FOOT - BOARD_Y - H + 8).fillStyle(0x8a5a2e).fillRect(at - 4, H - 8, 8, FOOT - BOARD_Y - H + 6).fillStyle(0xc08a4e).fillRect(at - 4, H - 8, 2.5, FOOT - BOARD_Y - H + 6);
    }
    const sign = scene.add.container(x, BOARD_Y - 190, [posts, panel(scene, -W / 2, 0, W, H, 1)]);
    parent.add(sign);
    scene.tweens.add({ targets: sign, y: BOARD_Y, delay, duration: 260, ease: "Quad.in", onComplete: () => sound.thud() });
    return sign;
  }

  /** `ready`: the hook is home, and you can take the money. */
  update(words: SignWords, ready: boolean): void {
    if (words.pot !== this.shown.pot) {
      const change = words.pot - this.shown.pot;
      this.shown.pot = Math.abs(change) < 2 ? words.pot : this.shown.pot + change * Math.min(1, this.scene.game.loop.delta / 90);
    }
    const pot = Math.round(this.shown.pot);
    const key = `${pot}|${words.pay}|${words.risk}|${words.out}|${ready}`;
    if (key === this.last) return;
    this.last = key;
    this.pot.setText(`$${pot}`);
    this.pot.setScale(Math.min(1, (W - 20) / this.pot.width));
    this.pay.setText(`x${words.pay}`);
    this.payNote.setText(t(words.out ? "this pays" : "next pays"));
    this.payNote.setScale(Math.min(1, (W / 2 - 8) / Math.max(1, this.payNote.width)));
    this.risk.setText(`${Math.round(words.risk * 100)}%`).setColor(words.risk < 0.25 ? "#ffe0b2" : words.risk < 0.45 ? "#ffab6e" : "#ff6e5a");
    if (words.out && words.risk > this.lastRisk) this.scene.tweens.add({ targets: this.risk, scale: { from: 1.7, to: 1 }, duration: 320, ease: "Back.out" });
    this.lastRisk = words.risk;
    this.board.look(ready ? "buttonLit" : "button");
    this.title.setText(words.out ? t("Reeling in...") : pot > 0 ? t("Cash out") : t("Finish level"));
    this.amount.setText(pot > 0 ? `$${pot}` : "").setAlpha(ready ? 1 : 0.5);
    this.title.setY(pot > 0 ? -24 : 0);
    this.title.setAlpha(ready ? 1 : 0.6);
  }

  /** Money came in. */
  pulse(): void {
    this.scene.tweens.add({ targets: this.left, scale: { from: 1.1, to: 1 }, duration: 240, ease: "Back.out" });
  }

  /** The pot is paid out: it's empty now. */
  empty(): void {
    this.shown.pot = 0;
    this.last = "";
    this.pot.setText("$0");
    this.hideButton();
  }

  /** The roof fell in: both signs are knocked over, and what the pot held is struck out. */
  topple(): void {
    this.hideButton();
    const line = this.scene.add.rectangle(0, 46, this.pot.displayWidth + 16, 4, 0xff5a48).setScale(0, 1);
    this.left.add(line);
    this.pot.setColor("#bcaaa4");
    this.scene.tweens.add({ targets: line, scaleX: 1, delay: 420, duration: 160 });
    this.scene.tweens.add({ targets: this.left, angle: -9, y: BOARD_Y + 9, delay: 260, duration: 520, ease: "Bounce.out" });
    this.scene.tweens.add({ targets: this.right, angle: 13, y: BOARD_Y + 12, delay: 340, duration: 560, ease: "Bounce.out" });
  }

  private hideButton(): void {
    this.scene.tweens.add({ targets: this.button, scale: 0.6, alpha: 0, duration: 180, onComplete: () => this.button.setVisible(false) });
  }
}
