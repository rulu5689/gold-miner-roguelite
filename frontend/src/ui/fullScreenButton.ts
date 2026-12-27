import type Phaser from "phaser";
import { BoardImage } from "../art/plates";
import { sound } from "../audio/sound";
import { UI_WIDTH } from "../config";
import { t } from "../i18n";
import { isApp, isFull, onRelease, toggleFull } from "./sideways";
import { textStyle } from "./style";
import { TOUCH } from "./touch";

export const FULL_SCREEN_W = 246;
const W = FULL_SCREEN_W;
const H = 72;

/** Phones, at the top right of the title and the pause menu: hide the browser's bars (or bring them back). */
export function fullScreenButton(scene: Phaser.Scene, parent: Phaser.GameObjects.Container): void {
  if (!TOUCH || isApp()) return;
  const x = UI_WIDTH - 18 - W;
  const y = 18;
  const board = new BoardImage(scene, x, y, W, H, "button");
  const sign = scene.add.graphics();
  const words = scene.add.text(x + 74, y + H / 2, "", textStyle(24, "#fff3d6", { fontStyle: "bold" })).setOrigin(0, 0.5);
  const paint = () => {
    const full = isFull();
    words.setText(t(full ? "Show bars" : "Full screen"));
    // Four corners: pointing out to fill the screen, in to leave it
    sign.clear();
    const [cx, cy, far, arm] = [x + 42, y + H / 2, 16, 9];
    for (const [color, width] of [[0x1a0c04, 9], [0xffd54f, 4.5]] as const) {
      sign.lineStyle(width, color);
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          const at = full ? far - arm : far;
          const to = full ? far : far - arm;
          sign.beginPath().moveTo(cx + sx * to, cy + sy * at).lineTo(cx + sx * at, cy + sy * at).lineTo(cx + sx * at, cy + sy * to).strokePath();
        }
      }
    }
  };
  paint();
  const zone = scene.add.zone(x - 8, 0, W + 26, y + H + 10).setOrigin(0).setInteractive({ useHandCursor: true });
  zone.on("pointerdown", () => {
    sound.click();
    onRelease(toggleFull);
  });
  parent.add([board.image, sign, words, zone]);
  const events = ["fullscreenchange", "webkitfullscreenchange"];
  for (const event of events) document.addEventListener(event, paint);
  sign.once("destroy", () => events.forEach((event) => document.removeEventListener(event, paint)));
}
