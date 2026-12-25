import type Phaser from "phaser";
import { iconTexture } from "../art/icons";
import { medalScale, medalTexture } from "../art/plates";
import type { Grade, Upgrade } from "../game/types";
import { GRADE_COLOR, textStyle } from "./style";

export const TRANSFORMATION_COLOR = 0xffc933;

/** The color an enhancement goes by: hook form gold, active orange, passive blue. */
export function kindColor(upgrade: Pick<Upgrade, "kind" | "hook_form">): number {
  return upgrade.hook_form ? 0xffb300 : upgrade.kind === "active" ? 0xff7043 : 0x4f9fdc;
}

export const gradeColor = (item: { grade: Grade } | undefined): number => GRADE_COLOR[item?.grade ?? "B"];

/** How strong an item is, as a badge `h` high with its left edge at x and its middle at y. */
export function gradeBadge(scene: Phaser.Scene, grade: Grade, x: number, y: number, h: number): Phaser.GameObjects.Container {
  const w = h * (grade.length > 1 ? 1.45 : 1.1);
  const r = h * 0.24;
  const plate = scene.add.graphics();
  plate.fillStyle(0x140a04, 0.65).fillRoundedRect(-1, 1, w + 2, h + 1, r + 1);
  plate.fillStyle(GRADE_COLOR[grade]).fillRoundedRect(0, 0, w, h, r).fillStyle(0xffffff, 0.28).fillRoundedRect(w * 0.06, h * 0.07, w * 0.88, h * 0.36, r * 0.7);
  const letters = scene.add.text(w / 2, h / 2, grade, textStyle(Math.round(h * 0.66), "#ffffff", { fontStyle: "bold" })).setOrigin(0.5);
  return scene.add.container(x, y - h / 2, [plate, letters]);
}

/** Bigger than this (UI units across), an icon is drawn from the large picture. */
const SMALL_UP_TO = 40;

/** An item's picture, `size` across, its middle at (x, y). */
export function icon(scene: Phaser.Scene, id: string, x: number, y: number, size: number): Phaser.GameObjects.Image {
  const image = scene.add.image(x, y, iconTexture(scene, id, size > SMALL_UP_TO ? "large" : "small"));
  return image.setScale(size / image.width);
}

/** The trophy of an achievement: gold once it's unlocked. */
export function trophy(scene: Phaser.Scene, x: number, y: number, r: number, unlocked: boolean): Phaser.GameObjects.Container {
  const box = medal(scene, "trophy", x, y, r, unlocked ? TRANSFORMATION_COLOR : 0x6d5a4c);
  if (!unlocked) (box.list[1] as Phaser.GameObjects.Image).setTint(0x4a3c33);
  return box;
}

/** An item's picture in a round metal frame, `r` in radius. */
export function medal(scene: Phaser.Scene, id: string, x: number, y: number, r: number, color: number): Phaser.GameObjects.Container {
  return scene.add.container(x, y, [scene.add.image(0, 0, medalTexture(scene, color)).setScale(medalScale(r)), icon(scene, id, 0, 0, r * 1.5)]);
}
