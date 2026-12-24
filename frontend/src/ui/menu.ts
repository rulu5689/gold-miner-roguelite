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
  ) {
    this.board = new BoardImage(scene, x, y, w, h, "button");
    this.label = scene.add.text(x + w / 2, y + h / 2, text, textStyle(size, "#fff3d6", { fontStyle: "bold" })).setOrigin(0.5);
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
    this.label.setText(text);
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

/** A row of tabs; the active one is highlighted. Returns nothing: rebuild the view to switch. */
export function tabs(
  scene: Phaser.Scene,
  parent: Phaser.GameObjects.Container,
  x: number,
  y: number,
  labels: string[],
  active: number,
  onPick: (i: number) => void,
): void {
  let cx = x;
  labels.forEach((label, i) => {
    const text = scene.add.text(0, 0, label, textStyle(20, i === active ? "#2a1607" : "#f3e5c0", { fontStyle: "bold", strokeThickness: i === active ? 0 : 3 }));
    const w = text.width + 36;
    const g = scene.add.graphics();
    g.fillStyle(0x000000, 0.35).fillRoundedRect(cx + 1, y + 4, w, 38, 19);
    g.fillStyle(i === active ? 0xffca28 : 0x4d2e16, 1).fillRoundedRect(cx, y, w, 38, 19);
    g.fillStyle(0xffffff, i === active ? 0.35 : 0.08).fillRoundedRect(cx + 4, y + 3, w - 8, 14, 9);
    g.lineStyle(2, i === active ? 0xfff0b0 : 0x8d6e63).strokeRoundedRect(cx, y, w, 38, 19);
    text.setPosition(cx + w / 2, y + 19).setOrigin(0.5);
    const zone = scene.add.zone(cx, y - 2 * REACH, w, 38 + 4 * REACH).setOrigin(0).setInteractive({ useHandCursor: true });
    zone.on("pointerdown", () => {
      sound.click();
      onPick(i);
    });
    parent.add([g, text, zone]);
    cx += w + 10;
  });
}

/** A little trophy cup (gold when unlocked, grey when not). */
export function trophy(g: Phaser.GameObjects.Graphics, x: number, y: number, size: number, unlocked: boolean): void {
  const main = unlocked ? 0xffc107 : 0x5d5048;
  const light = unlocked ? 0xfff59d : 0x7a6d64;
  const s = size / 2;
  g.fillStyle(unlocked ? 0x5d3a00 : 0x2a211c, 0.9).fillCircle(x, y, s + 4);
  g.lineStyle(3, main).strokeCircle(x - s * 0.55, y - s * 0.2, s * 0.32).strokeCircle(x + s * 0.55, y - s * 0.2, s * 0.32);
  g.fillStyle(main).fillRoundedRect(x - s * 0.55, y - s * 0.6, s * 1.1, s * 0.9, { tl: 2, tr: 2, bl: s * 0.5, br: s * 0.5 });
  g.fillRect(x - s * 0.12, y + s * 0.25, s * 0.24, s * 0.3).fillRoundedRect(x - s * 0.45, y + s * 0.5, s * 0.9, s * 0.18, 2);
  g.fillStyle(light, 0.8).fillRect(x - s * 0.35, y - s * 0.5, s * 0.14, s * 0.55);
}

/** Short money-ish number: 1200 -> "1.2k", 100000 -> "100k". */
export function shortNumber(n: number): string {
  if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${Math.round(n / 1000)}k`;
  if (n >= 1000) return `${+(n / 1000).toFixed(1)}k`;
  return String(Math.round(n));
}
