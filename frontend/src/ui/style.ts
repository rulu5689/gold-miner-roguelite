import type Phaser from "phaser";
import { prepareArt } from "../art/textures";

export const UI_FONT = '"Trebuchet MS", "Segoe UI", Verdana, sans-serif';
export const TITLE_FONT = 'Georgia, "Times New Roman", serif';

/** Readable text over any background: light fill, dark outline, soft shadow. */
export function textStyle(size: number, color = "#fff3d6", extra: Phaser.Types.GameObjects.Text.TextStyle = {}): Phaser.Types.GameObjects.Text.TextStyle {
  return {
    fontFamily: UI_FONT,
    fontSize: `${size}px`,
    color,
    stroke: "#2a1607",
    strokeThickness: Math.max(3, Math.round(size / 6)),
    shadow: { offsetX: 0, offsetY: 2, color: "rgba(0,0,0,0.45)", blur: 4, fill: true, stroke: true },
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

/** The game's scenery, dimmed, as a backdrop for menus. */
export function backdrop(scene: Phaser.Scene, dim = 0.55): void {
  prepareArt(scene);
  scene.add.image(0, 0, "scenery").setOrigin(0);
  scene.add.rectangle(0, 0, scene.scale.width, scene.scale.height, 0x0b0603, dim).setOrigin(0);
}
