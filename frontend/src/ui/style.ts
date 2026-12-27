import type Phaser from "phaser";
import { BoardImage } from "../art/plates";
import { addScenery } from "../art/scenery";
import { effectTextures } from "../art/textures";
import { UI_HEIGHT, UI_SCALE, UI_WIDTH } from "../config";
import { TITLE_FONT, UI_FONT } from "../i18n/fonts";
import { breakLines } from "../i18n/lines";
import { isDense, language } from "../i18n";
import { aim, sharpness } from "./screen";
import type { Grade } from "../game/types";

export { TITLE_FONT, UI_FONT };

export const GRADE_COLOR: Record<Grade, number> = { B: 0x9e9e9e, A: 0x42a5f5, S: 0xab47bc, SS: 0xffb300 };

type TextStyle = Phaser.Types.GameObjects.Text.TextStyle;

/** Chinese and Japanese in a Phaser text: breaks between words, and room for their taller letters. */
export function inLanguage(style: TextStyle): TextStyle {
  if (!isDense) return style;
  const { wordWrap, align } = style;
  const width = wordWrap?.width;
  return {
    ...style,
    testString: "|MÉqgy國", // (what Phaser measures to tell how high a line is)
    ...(width && {
      wordWrap: { callback: (text: string, { context }: Phaser.GameObjects.Text) => breakLines(text, width, (part) => context.measureText(part).width, language, align === "center") },
    }),
  };
}

/** Readable text over any background: light fill, dark outline, soft shadow. */
export function textStyle(size: number, color = "#fff3d6", extra: TextStyle = {}): TextStyle {
  return inLanguage({
    fontFamily: UI_FONT,
    fontSize: `${size}px`,
    color,
    stroke: "#2a1607",
    strokeThickness: Math.max(3, Math.round(size / 6)),
    shadow: { offsetX: 0, offsetY: 2, color: "rgba(0,0,0,0.45)", blur: 4, fill: true, stroke: true },
    resolution: UI_SCALE * sharpness(), // text is shown this much larger than its own pixels
    ...extra,
  });
}

export function titleStyle(size: number, color = "#ffd54f"): TextStyle {
  return textStyle(size, color, { fontFamily: TITLE_FONT, fontStyle: "bold", strokeThickness: Math.round(size / 8) });
}

/** A dark wooden panel with a brass rim. */
export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, alpha = 0.95): Phaser.GameObjects.Image {
  return new BoardImage(scene, x, y, w, h, "panel", undefined, alpha).image;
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
