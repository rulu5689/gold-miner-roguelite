import type Phaser from "phaser";
import { addScenery } from "../art/scenery";
import { effectTextures } from "../art/textures";
import { UI_HEIGHT, UI_SCALE, UI_WIDTH } from "../config";
import { aim, sharpness } from "./screen";
import type { Trinket } from "../game/types";

export const UI_FONT = '"Trebuchet MS", "Segoe UI", Verdana, sans-serif';
export const TITLE_FONT = 'Georgia, "Times New Roman", serif';

export const RARITY_COLOR: Record<Trinket["rarity"], number> = { common: 0x9e9e9e, rare: 0x42a5f5, epic: 0xab47bc, legendary: 0xffb300 };

/** Readable text over any background: light fill, dark outline, soft shadow. */
export function textStyle(size: number, color = "#fff3d6", extra: Phaser.Types.GameObjects.Text.TextStyle = {}): Phaser.Types.GameObjects.Text.TextStyle {
  return {
    fontFamily: UI_FONT,
    fontSize: `${size}px`,
    color,
    stroke: "#2a1607",
    strokeThickness: Math.max(3, Math.round(size / 6)),
    shadow: { offsetX: 0, offsetY: 2, color: "rgba(0,0,0,0.45)", blur: 4, fill: true, stroke: true },
    resolution: UI_SCALE * sharpness(), // text is shown this much larger than its own pixels
    ...extra,
  };
}

export function titleStyle(size: number, color = "#ffd54f"): Phaser.Types.GameObjects.Text.TextStyle {
  return textStyle(size, color, { fontFamily: TITLE_FONT, fontStyle: "bold", strokeThickness: Math.round(size / 8) });
}

/** A dark wooden panel with a gold rim. */
export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, alpha = 0.82): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.25).fillRoundedRect(x + 3, y + 5, w, h, 14);
  g.fillStyle(0x2b1a0e, alpha).fillRoundedRect(x, y, w, h, 14);
  g.lineStyle(2, 0xd4a017, 0.9).strokeRoundedRect(x, y, w, h, 14);
  g.lineStyle(1, 0xffe9a8, 0.25).strokeRoundedRect(x + 4, y + 4, w - 8, h - 8, 11);
  return g;
}

/**
 * Menus are laid out in UI space (UI_WIDTH x UI_HEIGHT): zoom the camera so that space fills the screen.
 * Returns the UI size to lay out with.
 */
export function uiCamera(scene: Phaser.Scene): { width: number; height: number } {
  aim(scene, UI_SCALE, UI_WIDTH, UI_HEIGHT);
  return { width: UI_WIDTH, height: UI_HEIGHT };
}

/** Fade the scene to black. Resolves once it's dark. */
export function fadeAway(scene: Phaser.Scene, ms = 220): Promise<void> {
  return new Promise((resolve) => {
    scene.cameras.main.once("camerafadeoutcomplete", () => resolve());
    scene.cameras.main.fadeOut(ms, 0, 0, 0);
  });
}

/** The game's scenery, dimmed, as a backdrop for menus (call after uiCamera). */
export function backdrop(scene: Phaser.Scene, dim = 0.55, level = 1): void {
  effectTextures(scene);
  addScenery(scene, level, 1 / UI_SCALE);
  scene.add.rectangle(0, 0, UI_WIDTH, UI_HEIGHT, 0x0b0603, dim).setOrigin(0);
}
