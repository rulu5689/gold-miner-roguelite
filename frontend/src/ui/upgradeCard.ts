/** An enhancement as a card: to choose after a level (UpgradeScene) or to buy after a boss (MarketScene). */
import type Phaser from "phaser";
import { BoardImage } from "../art/plates";
import { matchNote } from "../game/against";
import type { FamilyLine } from "../game/transformations";
import type { BossInfo, Upgrade } from "../game/types";
import { t } from "../i18n";
import { gradeBadge, kindColor, medal } from "./icon";
import { textStyle } from "./style";
import { forTouch } from "./touch";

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
/** How large the cards are drawn so that a row of them fits (Pact of Echoes: four). */
export const cardsScale = (count: number, room: number): number => Math.min(1, room / cardsWidth(count));

function cardTheme(upgrade: Upgrade): { tag: string; color: number; text: string } {
  const color = kindColor(upgrade);
  if (upgrade.hook_form) return { tag: t("HOOK FORM"), color, text: "#ffd54f" };
  if (upgrade.kind === "active") return { tag: t("ACTIVE"), color, text: "#ffab91" };
  return { tag: t("PASSIVE"), color, text: "#90caf9" };
}

export interface UpgradeCardOptions {
  /** Its place in the row: the cards move in one after another. */
  index: number;
  /** Levels of it you have. */
  owned: number;
  bosses: BossInfo[];
  /** The boss of the next level. */
  nextBoss?: string;
  /** It's offered this once: pass on it, and it won't come back in this run (S and SS). */
  once?: boolean;
  /** Drawn smaller than it is: there are many. */
  scale?: number;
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
  /** Set what depends on trinkets: transformation lines, uses per level, and what it does together with something you have ("" for most). */
  readonly update: (family: FamilyLine[], extraUses: number, combo: string) => void;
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
    { index, owned, bosses, nextBoss, below = 0, scale = 1, mystery = false, replaces = null, once = false, locked, onPick }: UpgradeCardOptions,
  ) {
    const theme = cardTheme(upgrade);
    const mid = CARD_W / 2;
    this.loses = !replaces ? "" : replaces.levels > 1 ? t("{name} (level {n})", { name: replaces.name, n: replaces.levels }) : replaces.name;
    const card = (this.card = scene.add.container(x, y + 46).setAlpha(0).setScale(scale));
    scene.tweens.add({ targets: card, y, alpha: 1, delay: 60 + index * 110, duration: 380, ease: "Back.out" });

    const board = (this.board = new BoardImage(scene, 0, 0, CARD_W, CARD_H, "card", theme.color));
    const halo = (this.halo = scene.add.image(mid, MEDAL_Y, "fx:glow").setScale(4.6).setTint(theme.color).setAlpha(0).setBlendMode("ADD"));
    const picture = (this.picture = medal(scene, upgrade.id, mid, MEDAL_Y, MEDAL_R, theme.color));
    const inset = scene.add.graphics().fillStyle(0x140a04, 0.34).fillRoundedRect(16, NAME_Y + 22, CARD_W - 32, CARD_H - NAME_Y - 38, 12); // calm wood behind the words
    const face = (this.face = scene.add.container(0, 0, [picture]).setVisible(!mystery));
    card.add([board.image, inset, halo, face]);
    scene.tweens.add({ targets: picture, scale: { from: 0, to: 1 }, delay: 220 + index * 110, duration: 380, ease: "Back.out" });

    card.add(scene.add.text(CARD_W - 24, 36, theme.tag, textStyle(14, theme.text, { fontStyle: "bold", strokeThickness: 4 })).setOrigin(1, 0.5));

    const name = scene.add.text(mid, NAME_Y, upgrade.name, textStyle(29, "#ffd54f", { fontStyle: "bold" })).setOrigin(0.5);
    name.setScale(Math.min(1, (CARD_W - 40) / name.width));
    const about = scene.add.text(mid, 0, upgrade.description, textStyle(19, "#f7ecd2", { align: "center", wordWrap: { width: CARD_W - 48 } })).setOrigin(0.5);
    // What it does to one boss in particular; it stands out when that boss is next
    const next = upgrade.against !== null && upgrade.against.boss === nextBoss;
    const note = matchNote(upgrade, bosses);
    const match = scene.add.text(mid, 0, note, textStyle(16, next ? "#ffd54f" : "#ffb199", { align: "center", fontStyle: next ? "bold" : "normal", wordWrap: { width: CARD_W - 52 } })).setOrigin(0.5);
    const pair = scene.add.text(mid, 0, "", textStyle(16, "#ffd54f", { align: "center", fontStyle: "bold", wordWrap: { width: CARD_W - 52 } })).setOrigin(0.5);
    const usesLine = scene.add.text(mid, CARD_H - 62, "", textStyle(17, "#ffab91", { fontStyle: "bold" })).setOrigin(0.5);
    const familyLines = scene.add.container(0, 0);
    face.add([name, about, match, pair, usesLine, familyLines, gradeBadge(scene, upgrade.grade, 22, 38, 32)]);
    this.levelMark(mid, CARD_H - 34, owned, upgrade.max_stacks, once);
    if (mystery) {
      const markY = MYSTERY_Y - (replaces ? 12 : 0);
      const mark = medal(scene, "mystery", mid, markY, MYSTERY_R, theme.color);
      const words = replaces
        ? scene.add.text(mid, CARD_H - 36, t("It replaces your {item},\nunless it's another {name}.", { item: this.loses, name: replaces.name }), textStyle(17, "#ffab91", { align: "center", fontStyle: "bold" })).setOrigin(0.5)
        : scene.add.text(mid, CARD_H - 38, t("Buy it to find out"), textStyle(19, "#d7c7a6")).setOrigin(0.5);
      words.setScale(Math.min(1, (CARD_W - 28) / words.width));
      this.cover = { mark, box: scene.add.container(0, 0, [mark, words]) };
      card.add(this.cover.box);
      halo.setY(markY);
      scene.tweens.add({ targets: mark, angle: { from: -4, to: 4 }, delay: index * 300, duration: 1500, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    }

    if (replaces && !mystery) this.warn(false);

    const zone = scene.add.zone(x, y, CARD_W * scale, (CARD_H + below) * scale).setOrigin(0).setInteractive({ useHandCursor: true });
    zone.on("pointerover", () => !locked() && this.light(true));
    zone.on("pointerout", () => !locked() && this.light(false));
    zone.on("pointerdown", onPick);
    this.color = theme.color;

    this.update = (family, extraUses, combo) => {
      pair.setText(combo);
      const notes = [match, pair].filter((line) => line.text !== "");
      if (upgrade.kind === "active") {
        const uses = (upgrade.charges ?? 0) * (owned + 1);
        if (!upgrade.per_run) usesLine.setText(t(uses + extraUses > 1 ? "{n} uses per level" : "{n} use per level", { n: uses + extraUses }));
        else if (extraUses > 0) usesLine.setText(t("{n} per run, and {more} more per level", { n: uses, more: extraUses }));
        else usesLine.setText(t(uses > 1 ? "{n} uses in the whole run" : "{n} use in the whole run", { n: uses }));
      }
      // The description gets the room between the name and the lines below it, as large as fits.
      const top = NAME_Y + 22;
      const bottom = CARD_H - (upgrade.kind === "active" ? 76 : 52) - family.length * 24;
      let size = Math.round(forTouch(23, 20) / scale); // (as large as it can be: a small card is harder to read)
      const height = () => notes.reduce((sum, line) => sum + line.setFontSize(Math.max(12, size - 3)).height + 8, about.setFontSize(size).height);
      while (height() > bottom - top && size > 12) size--;
      let y = (top + bottom - height()) / 2;
      for (const line of [about, ...notes]) {
        line.setY(y + line.height / 2);
        y += line.height + 8;
      }
      familyLines.removeAll(true);
      family.forEach(({ text, ready }, k) => {
        const style = textStyle(17, ready ? "#ffd54f" : "#ce93d8", { fontStyle: ready ? "bold" : "normal" });
        familyLines.add(scene.add.text(mid, bottom + 12 + k * 24, `★ ${text}`, style).setOrigin(0.5));
      });
    };
  }

  /** Say what picking it costs. `asking`: it was picked once; once more and it's done. */
  warn(asking: boolean): void {
    const { scene } = this;
    this.ribbon?.destroy();
    const label = scene.add.text(0, 0, t(asking ? "Pick it again to give up {item}" : "Replaces your {item}", { item: this.loses }), textStyle(17, asking ? "#ffffff" : "#ffe3d8", { fontStyle: "bold", strokeThickness: 4 })).setOrigin(0.5);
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
  private levelMark(x: number, y: number, owned: number, max: number, once: boolean): void {
    const label = this.scene.add.text(x, y, once ? t("New: offered only once") : owned === 0 ? t("New") : t("Level {n}#of an item", { n: owned + 1 }), textStyle(17, once ? "#ffb74d" : "#a5d6a7", { fontStyle: "bold" })).setOrigin(0.5);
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
