/** An enhancement as a card: to choose after a level (UpgradeScene) or to buy after a boss (MarketScene). */
import type Phaser from "phaser";
import { BoardImage } from "../art/plates";
import { matchNote } from "../game/against";
import type { BossInfo, Upgrade } from "../game/types";
import { gradeBadge, kindColor, medal } from "./icon";
import { textStyle, UI_FONT } from "./style";
import { forTouch, TOUCH } from "./touch";

export const CARD_W = 394;
export const CARD_H = 344;
export const CARD_GAP = 26;
/** The picture on top of the card sticks out a little. */
const MEDAL_R = 52;
export const MEDAL_Y = 38;
const NAME_Y = 112;
/** A mystery card's question mark: large, in the middle of the card. */
const MYSTERY_R = 88;
const MYSTERY_Y = 186;

/** How wide a row of cards is. */
export const cardsWidth = (count: number): number => count * CARD_W + (count - 1) * CARD_GAP;

function cardTheme(upgrade: Upgrade): { tag: string; color: number; text: string } {
  const color = kindColor(upgrade);
  if (upgrade.hook_form) return { tag: "HOOK FORM", color, text: "#ffd54f" };
  if (upgrade.kind === "active") return { tag: "ACTIVE", color, text: "#ffab91" };
  return { tag: "PASSIVE", color, text: "#90caf9" };
}

export interface UpgradeCardOptions {
  /** Its place in the row: the key to press, and when it moves in. */
  index: number;
  /** Levels of it you have. */
  owned: number;
  bosses: BossInfo[];
  /** The boss of the next level. */
  nextBoss?: string;
  /** Extra room under the card that belongs to it (a price tag). */
  below?: number;
  /** Show a question mark instead, until `reveal()`. What kind of enhancement it is stays visible. */
  mystery?: boolean;
  /** Taking it costs you this active (a run holds one at a time). On a mystery card: unless it's the same one. */
  replaces?: { name: string; levels: number } | null;
  /** A card was picked already: stop reacting to the pointer. */
  locked: () => boolean;
  onPick: () => void;
}

export class UpgradeCard {
  /** Everything on it; positions inside start at its top left corner. */
  readonly card: Phaser.GameObjects.Container;
  readonly picture: Phaser.GameObjects.Container;
  readonly halo: Phaser.GameObjects.Image;
  /** Set what depends on trinkets: transformation lines and uses per level. */
  readonly update: (family: string[], extraUses: number) => void;
  private readonly board: BoardImage;
  private readonly color: number;
  /** What there is to know about it: picture, name, words, level. */
  private readonly face: Phaser.GameObjects.Container;
  /** What a mystery card shows instead. */
  private cover: { box: Phaser.GameObjects.Container; mark: Phaser.GameObjects.Container } | null = null;
  /** What it would cost you: a red ribbon over the bottom edge. */
  private ribbon: Phaser.GameObjects.Container | null = null;
  private readonly loses: string;

  constructor(
    private readonly scene: Phaser.Scene,
    readonly x: number,
    readonly y: number,
    readonly upgrade: Upgrade,
    { index, owned, bosses, nextBoss, below = 0, mystery = false, replaces = null, locked, onPick }: UpgradeCardOptions,
  ) {
    const theme = cardTheme(upgrade);
    const mid = CARD_W / 2;
    this.loses = replaces ? `${replaces.name}${replaces.levels > 1 ? ` (level ${replaces.levels})` : ""}` : "";
    const card = (this.card = scene.add.container(x, y + 46).setAlpha(0));
    scene.tweens.add({ targets: card, y, alpha: 1, delay: 60 + index * 110, duration: 380, ease: "Back.out" });

    const board = (this.board = new BoardImage(scene, 0, 0, CARD_W, CARD_H, "card", theme.color));
    const halo = (this.halo = scene.add.image(mid, MEDAL_Y, "fx:glow").setScale(4.6).setTint(theme.color).setAlpha(0).setBlendMode("ADD"));
    const picture = (this.picture = medal(scene, upgrade.id, mid, MEDAL_Y, MEDAL_R, theme.color));
    const inset = scene.add.graphics().fillStyle(0x140a04, 0.34).fillRoundedRect(16, NAME_Y + 22, CARD_W - 32, CARD_H - NAME_Y - 38, 12); // calm wood behind the words
    const face = (this.face = scene.add.container(0, 0, [picture]).setVisible(!mystery));
    card.add([board.image, inset, halo, face]);
    scene.tweens.add({ targets: picture, scale: { from: 0, to: 1 }, delay: 220 + index * 110, duration: 380, ease: "Back.out" });

    // Key badge and type tag
    const badge = scene.add.graphics();
    if (!TOUCH) {
      badge.fillStyle(0x140a04, 0.6).fillRoundedRect(21, 23, 34, 34, 8);
      badge.fillStyle(0xffca28).fillRoundedRect(22, 22, 32, 31, 7).fillStyle(0xffffff, 0.35).fillRoundedRect(25, 24, 26, 11, 5);
      card.add([badge, scene.add.text(38, 37, String(index + 1), { fontFamily: UI_FONT, fontSize: "20px", fontStyle: "bold", color: "#2a1607", resolution: 2.5 }).setOrigin(0.5)]);
    }
    card.add(scene.add.text(CARD_W - 24, 36, theme.tag, textStyle(14, theme.text, { fontStyle: "bold", strokeThickness: 4 })).setOrigin(1, 0.5));

    const name = scene.add.text(mid, NAME_Y, upgrade.name, textStyle(29, "#ffd54f", { fontStyle: "bold" })).setOrigin(0.5);
    name.setScale(Math.min(1, (CARD_W - 40) / name.width));
    const about = scene.add.text(mid, 0, upgrade.description, textStyle(19, "#f7ecd2", { align: "center", wordWrap: { width: CARD_W - 48 } })).setOrigin(0.5);
    // What it does to one boss in particular; it stands out when that boss is next
    const next = upgrade.against !== null && upgrade.against.boss === nextBoss;
    const note = matchNote(upgrade, bosses);
    const match = scene.add.text(mid, 0, note, textStyle(16, next ? "#ffd54f" : "#ffb199", { align: "center", fontStyle: next ? "bold" : "normal", wordWrap: { width: CARD_W - 52 } })).setOrigin(0.5);
    const usesLine = scene.add.text(mid, CARD_H - 62, "", textStyle(17, "#ffab91", { fontStyle: "bold" })).setOrigin(0.5);
    const familyLines = scene.add.container(0, 0);
    face.add([name, about, match, usesLine, familyLines, gradeBadge(scene, upgrade.grade, TOUCH ? 22 : 64, 38, 32)]);
    this.levelMark(mid, CARD_H - 34, owned, upgrade.max_stacks);
    if (mystery) {
      const markY = MYSTERY_Y - (replaces ? 12 : 0);
      const mark = medal(scene, "mystery", mid, markY, MYSTERY_R, theme.color);
      const words = replaces
        ? scene.add.text(mid, CARD_H - 36, `It replaces your ${this.loses},\nunless it's another ${replaces.name}.`, textStyle(17, "#ffab91", { align: "center", fontStyle: "bold" })).setOrigin(0.5)
        : scene.add.text(mid, CARD_H - 38, "Buy it to find out", textStyle(19, "#d7c7a6")).setOrigin(0.5);
      words.setScale(Math.min(1, (CARD_W - 28) / words.width));
      this.cover = { mark, box: scene.add.container(0, 0, [mark, words]) };
      card.add(this.cover.box);
      halo.setY(markY);
      scene.tweens.add({ targets: mark, angle: { from: -4, to: 4 }, delay: index * 300, duration: 1500, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    }

    if (replaces && !mystery) this.warn(false);

    const zone = scene.add.zone(x, y, CARD_W, CARD_H + below).setOrigin(0).setInteractive({ useHandCursor: true });
    zone.on("pointerover", () => !locked() && this.light(true));
    zone.on("pointerout", () => !locked() && this.light(false));
    zone.on("pointerdown", onPick);
    this.color = theme.color;

    this.update = (family, extraUses) => {
      if (upgrade.kind === "active") {
        const uses = (upgrade.charges ?? 0) * (owned + 1) + extraUses;
        usesLine.setText(`${uses} use${uses > 1 ? "s" : ""} per level`);
      }
      // The description gets the room between the name and the lines below it, as large as fits.
      const top = NAME_Y + 22;
      const bottom = CARD_H - (upgrade.kind === "active" ? 76 : 52) - family.length * 24;
      let size = forTouch(23, 20);
      const height = () => about.setFontSize(size).height + (note ? match.setFontSize(Math.max(12, size - 3)).height + 8 : 0);
      while (height() > bottom - top && size > 12) size--;
      const first = (top + bottom - height()) / 2;
      about.setY(first + about.height / 2);
      match.setY(first + about.height + 8 + match.height / 2);
      familyLines.removeAll(true);
      family.forEach((line, k) => {
        const ready = line.endsWith("TRANSFORM!");
        const style = textStyle(17, ready ? "#ffd54f" : "#ce93d8", { fontStyle: ready ? "bold" : "normal" });
        familyLines.add(scene.add.text(mid, bottom + 12 + k * 24, `★ ${line}`, style).setOrigin(0.5));
      });
    };
  }

  /** Say what picking it costs. `asking`: it was picked once; once more and it's done. */
  warn(asking: boolean): void {
    const { scene } = this;
    this.ribbon?.destroy();
    const label = scene.add.text(0, 0, asking ? `Pick it again to give up ${this.loses}` : `Replaces your ${this.loses}`, textStyle(17, asking ? "#ffffff" : "#ffe3d8", { fontStyle: "bold", strokeThickness: 4 })).setOrigin(0.5);
    label.setScale(Math.min(1, (CARD_W - 70) / label.width));
    const w = Math.max(250, label.displayWidth + 40);
    const h = 32;
    const band = scene.add.graphics();
    band.fillStyle(0x5c0f0f).fillTriangle(-w / 2 - 14, -h / 2 + 5, -w / 2 + 8, -h / 2 + 5, -w / 2 + 8, h / 2 + 5).fillTriangle(-w / 2 - 14, h / 2 + 5, -w / 2 + 8, -h / 2 + 5, -w / 2 + 8, h / 2 + 5);
    band.fillTriangle(w / 2 + 14, -h / 2 + 5, w / 2 - 8, -h / 2 + 5, w / 2 - 8, h / 2 + 5).fillTriangle(w / 2 + 14, h / 2 + 5, w / 2 - 8, -h / 2 + 5, w / 2 - 8, h / 2 + 5);
    band.fillStyle(0x2a0a08, 0.9).fillRoundedRect(-w / 2 - 2, -h / 2 - 2, w + 4, h + 4, 7).fillStyle(asking ? 0xe0442f : 0xb0281f).fillRoundedRect(-w / 2, -h / 2, w, h, 6).fillStyle(0xffffff, 0.16).fillRoundedRect(-w / 2 + 3, -h / 2 + 2, w - 6, h * 0.36, 4);
    this.ribbon = scene.add.container(CARD_W / 2, CARD_H - 1, [band, label]);
    this.card.add(this.ribbon);
    if (asking) scene.tweens.add({ targets: this.ribbon, scale: { from: 1.18, to: 1 }, duration: 260, ease: "Back.out" });
  }

  /** The pointer is on it (or it's selected): it rises and glows. */
  light(on: boolean): void {
    this.board.look(on ? "cardLit" : "card", this.color);
    this.scene.tweens.add({ targets: this.card, y: on ? this.y - 10 : this.y, duration: 140, ease: "Quad.out" });
    this.scene.tweens.add({ targets: this.halo, alpha: on ? 0.55 : 0, duration: 160 });
    this.scene.tweens.add({ targets: this.cover?.mark ?? this.picture, scale: on ? 1.12 : 1, duration: 160, ease: "Back.out" });
  }

  /** A mystery card turns over and shows what it is. */
  reveal(onShown?: () => void): void {
    const { cover, card, scene } = this;
    if (!cover) return;
    this.cover = null;
    const turn = { k: 1 };
    const paint = () => card.setScale(turn.k, 1).setX(this.x + ((1 - turn.k) * CARD_W) / 2); // around its middle
    scene.tweens.add({
      targets: turn,
      k: 0,
      duration: 170,
      ease: "Quad.in",
      onUpdate: paint,
      onComplete: () => {
        scene.tweens.killTweensOf(cover.mark);
        cover.box.destroy();
        this.halo.setY(MEDAL_Y);
        this.face.setVisible(true);
        onShown?.();
        scene.tweens.add({ targets: turn, k: 1, duration: 300, ease: "Back.out", onUpdate: paint, onComplete: paint });
      },
    });
  }

  /** "New", or a row of pips: the levels you have, and the one you'd get. */
  private levelMark(x: number, y: number, owned: number, max: number): void {
    const label = this.scene.add.text(x, y, owned === 0 ? "New" : `Level ${owned + 1}`, textStyle(17, "#a5d6a7", { fontStyle: "bold" })).setOrigin(0.5);
    this.face.add(label);
    if (max < 2) return;
    const pips = this.scene.add.graphics();
    const w = label.width + 14 + max * 16;
    label.setX(x - w / 2 + label.width / 2);
    for (let i = 0; i < max; i++) {
      const px = x - w / 2 + label.width + 22 + i * 16;
      pips.fillStyle(0x140a04, 0.9).fillCircle(px, y, 7).fillStyle(i < owned ? 0xffc933 : i === owned ? 0x8bd450 : 0x5d4a3a).fillCircle(px, y, 5);
      if (i <= owned) pips.fillStyle(0xffffff, 0.55).fillCircle(px - 1.5, y - 1.8, 1.7);
    }
    this.face.add(pips);
  }
}
