import type Phaser from "phaser";
import { iconTexture } from "../art/icons";
import { medalScale, medalTexture } from "../art/plates";
import type { Trinket, Upgrade } from "../game/types";
import { RARITY_COLOR } from "./style";

export const TRANSFORMATION_COLOR = 0xffc933;

/** The color an enhancement goes by: hook form gold, active orange, passive blue. */
export function kindColor(upgrade: Pick<Upgrade, "kind" | "hook_form">): number {
  return upgrade.hook_form ? 0xffb300 : upgrade.kind === "active" ? 0xff7043 : 0x4f9fdc;
}

export const rarityColor = (trinket: Trinket | undefined): number => RARITY_COLOR[trinket?.rarity ?? "common"];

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
