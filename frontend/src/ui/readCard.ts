import type Phaser from "phaser";
import { UI_HEIGHT, UI_WIDTH } from "../config";
import type { Grade } from "../game/types";
import { t } from "../i18n";
import { gradeBadge, medal } from "./icon";
import { MenuButton } from "./menu";
import { panel, textStyle } from "./style";

const W = 760;
const PAD = 26;
const BUTTON_H = 78;

export interface ReadCardContent {
  id: string;
  name: string;
  grade?: Grade;
  color: number;
  /** Where it is now ("In use"). */
  state: string;
  text: string;
}

/**
 * Touch screens have no hover: tap something and this says what it does, in large words, with a button for what
 * can be done with it. A tap beside it closes it. `above`: stay above this height if there's room.
 */
export function readCard(scene: Phaser.Scene, about: ReadCardContent, action: { label: string; go: () => void }, above = UI_HEIGHT): void {
  const root = scene.add.container(0, 0).setDepth(60);
  const close = () => root.destroy(); // with everything on it
  const cover = scene.add.rectangle(0, 0, UI_WIDTH, UI_HEIGHT, 0x0b0603, 0.6).setOrigin(0).setInteractive();
  cover.on("pointerdown", close);
  const words = scene.add.text(0, 0, about.text, textStyle(27, "#f7ecd2", { wordWrap: { width: W - 2 * PAD } }));
  const h = 118 + words.height + 24 + BUTTON_H + PAD;
  const x = (UI_WIDTH - W) / 2;
  const y = Math.max(16, Math.min(above, UI_HEIGHT) - h - 14);
  const board = panel(scene, x, y, W, h, 1).setInteractive(); // a tap on it isn't a tap beside it
  const picture = medal(scene, about.id, x + PAD + 40, y + 62, 40, about.color);
  const name = scene.add.text(x + PAD + 96, y + 26, about.name, textStyle(32, "#ffd54f", { fontStyle: "bold" }));
  const state = scene.add.text(x + PAD + 96 + (about.grade ? 48 : 0), y + 80, about.state, textStyle(21, "#d7ccc8")).setOrigin(0, 0.5);
  words.setPosition(x + PAD, y + 118);
  root.add([cover, board, picture, name, state, words]);
  if (about.grade) root.add(gradeBadge(scene, about.grade, x + PAD + 96, y + 80, 28));
  const w = (W - 2 * PAD - 20) / 2;
  const row = y + h - PAD - BUTTON_H;
  new MenuButton(scene, root, x + PAD, row, w, BUTTON_H, action.label, () => {
    close();
    action.go();
  }, 27).setFocus(true);
  new MenuButton(scene, root, x + PAD + w + 20, row, w, BUTTON_H, t("Close"), close, 27);
}
