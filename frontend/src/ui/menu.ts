import type Phaser from "phaser";
import { BoardImage } from "../art/plates";
import { sound } from "../audio/sound";
import { textStyle } from "./style";
import { forTouch, tapStep } from "./touch";

/** Fingers may land this far outside a button. */
const REACH = forTouch(7, 0);

/** A wide menu button: wooden plate, gold rim when focused. Lives inside `parent`. */
export class MenuButton {
  private board: BoardImage;
  private label: Phaser.GameObjects.Text;
  private arrows: Phaser.GameObjects.Text[] = [];
  private focused = false;
  /** For the words. */
  private readonly room: number;
  readonly zone: Phaser.GameObjects.Zone;

  constructor(
    scene: Phaser.Scene,
    parent: Phaser.GameObjects.Container,
    readonly x: number,
    readonly y: number,
    readonly w: number,
    readonly h: number,
    text: string,
    readonly onPress: () => void,
    size = 26,
    /** Stepping a value: Left / Right arrow keys, or pressing the ◀ ▶ ends of the button. */
    readonly onAdjust?: (dir: -1 | 1) => void,
    /** Room on the left for a sign. */
    sign = 0,
  ) {
    this.board = new BoardImage(scene, x, y, w, h, "button");
    this.label = scene.add.text(x + (w + sign) / 2, y + h / 2, text, textStyle(size, "#fff3d6", { fontStyle: "bold" })).setOrigin(0.5);
    this.room = w - sign - (onAdjust ? 100 : 28);
    this.setText(text);
    if (onAdjust) this.arrows = ["◀", "▶"].map((a, i) => scene.add.text(i ? x + w - 28 : x + 28, y + h / 2, a, textStyle(size, "#ffca28")).setOrigin(0.5));
    this.zone = scene.add.zone(x - REACH, y - REACH, w + 2 * REACH, h + 2 * REACH).setOrigin(0).setInteractive({ useHandCursor: true });
    this.zone.on("pointerdown", (_p: Phaser.Input.Pointer, localX: number) => {
      const step = onAdjust ? tapStep(localX, this.zone.width) : 0;
      if (step) return onAdjust?.(step);
      sound.click();
      onPress();
    });
    parent.add([this.board.image, this.label, ...this.arrows, this.zone]);
  }

  setFocus(on: boolean): this {
    if (on === this.focused) return this;
    this.focused = on;
    this.board.look(on ? "buttonLit" : "button");
    this.label.setColor(on ? "#ffe9a8" : "#fff3d6");
    return this;
  }

  setText(text: string): this {
    this.label.setText(text).setScale(1);
    this.label.setScale(Math.min(1, this.room / this.label.width));
    return this;
  }

  /** Hide the ◀ ▶ ends while there's nothing to choose. */
  showArrows(on: boolean): this {
    this.arrows.forEach((a) => a.setVisible(on));
    return this;
  }
}

/**
 * A vertical list of buttons you can drive with the mouse or the arrow keys + Enter.
 * Call `destroy` when the view it belongs to goes away (it removes its key handlers).
 */
export class ButtonList {
  private index = 0;
  private readonly onKey: (e: KeyboardEvent) => void;

  constructor(
    private scene: Phaser.Scene,
    readonly buttons: MenuButton[],
  ) {
    buttons.forEach((b, i) => b.zone.on("pointerover", () => this.focus(i)));
    this.focus(0);
    this.onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        this.focus((this.index + (e.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length);
      } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        buttons[this.index]?.onAdjust?.(e.key === "ArrowRight" ? 1 : -1);
      } else if (e.key === "Enter" || e.key === " ") {
        sound.click();
        buttons[this.index]?.onPress();
      }
    };
    scene.input.keyboard?.on("keydown", this.onKey);
  }

  focus(i: number): void {
    if (i !== this.index) sound.hover();
    this.index = i;
    this.buttons.forEach((b, k) => b.setFocus(k === i));
  }

  destroy(): void {
    this.scene.input.keyboard?.off("keydown", this.onKey);
  }
}

const TAB_H = forTouch(54, 38);

/** A row of tabs around `cx`; the active one is highlighted. Returns nothing: rebuild the view to switch. */
export function tabs(
  scene: Phaser.Scene,
  parent: Phaser.GameObjects.Container,
  cx: number,
  y: number,
  labels: string[],
  active: number,
  onPick: (i: number) => void,
): void {
  const texts = labels.map((label, i) => scene.add.text(0, 0, label, textStyle(forTouch(24, 20), i === active ? "#2a1607" : "#f3e5c0", { fontStyle: "bold", strokeThickness: i === active ? 0 : 3 })));
  const h = TAB_H;
  const r = h / 2;
  let x = cx - (texts.reduce((sum, text) => sum + text.width + 46, 0) - 10) / 2;
  texts.forEach((text, i) => {
    const w = text.width + 36;
    const g = scene.add.graphics();
    g.fillStyle(0x000000, 0.35).fillRoundedRect(x + 1, y + 4, w, h, r);
    g.fillStyle(i === active ? 0xffca28 : 0x4d2e16, 1).fillRoundedRect(x, y, w, h, r);
    g.fillStyle(0xffffff, i === active ? 0.35 : 0.08).fillRoundedRect(x + 4, y + 3, w - 8, h * 0.37, r / 2);
    g.lineStyle(2, i === active ? 0xfff0b0 : 0x8d6e63).strokeRoundedRect(x, y, w, h, r);
    text.setPosition(x + w / 2, y + r).setOrigin(0.5);
    const zone = scene.add.zone(x, y - REACH, w, h + 2 * REACH).setOrigin(0).setInteractive({ useHandCursor: true });
    zone.on("pointerdown", () => {
      sound.click();
      onPick(i);
    });
    parent.add([g, text, zone]);
    x += w + 10;
  });
}

/** Short money-ish number: 1200 -> "1.2k", 100000 -> "100k". */
export function shortNumber(n: number): string {
  if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${Math.round(n / 1000)}k`;
  if (n >= 1000) return `${+(n / 1000).toFixed(1)}k`;
  return String(Math.round(n));
}
