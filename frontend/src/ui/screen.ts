/**
 * How finely the game is drawn. The world is 1872 x 1053 units; on a Retina or 4K screen that many pixels
 * would look soft, so the canvas gets more pixels per unit there and every camera zooms in to match.
 */
import type Phaser from "phaser";
import { GAME_HEIGHT, GAME_WIDTH } from "../config";
import type { Settings } from "../game/profile";

/** More than this costs a lot and shows little. */
const MAX_SHARPNESS = 2;

/** Pixels per world unit that fit a screen of this size (CSS pixels, whichever way it's held) and pixel density. */
export function sharpnessFor(width: number, height: number, pixelRatio: number): number {
  const scale = Math.min(Math.max(width, height) / GAME_WIDTH, Math.min(width, height) / GAME_HEIGHT) * pixelRatio;
  return scale < 1.15 ? 1 : Math.min(MAX_SHARPNESS, Math.round(scale * 20) / 20);
}

let current = 1;

/** Canvas pixels per world unit right now. */
export const sharpness = (): number => current;

/** Work out how finely to draw on this screen; returns the canvas size. */
export function canvasSize(graphics: Settings["graphics"]): { width: number; height: number } {
  current = graphics === "fast" ? 1 : sharpnessFor(window.screen.width, window.screen.height, window.devicePixelRatio || 1);
  return { width: Math.round(GAME_WIDTH * current), height: Math.round(GAME_HEIGHT * current) };
}

/** Switch while the game runs (cameras follow, see `aim`). */
export function setGraphics(game: Phaser.Game, graphics: Settings["graphics"]): void {
  const { width, height } = canvasSize(graphics);
  if (width !== game.scale.gameSize.width) game.scale.setGameSize(width, height);
}

/** Point the scene's camera at a space of `width` x `height` units (`unit` world units each), however sharp the canvas is. */
export function aim(scene: Phaser.Scene, unit: number, width: number, height: number): void {
  const apply = () => scene.cameras.main?.setZoom(unit * current).centerOn(width / 2, height / 2);
  apply();
  scene.scale.on("resize", apply);
  scene.events.once("shutdown", () => scene.scale.off("resize", apply));
}

/** Notices when a computer can't keep up: true once the game has averaged under ~40 fps for a few seconds. */
export class FrameWatch {
  private frames = 0;
  private total = 0;

  constructor(
    private readonly slowMs = 25,
    private readonly over = 240,
  ) {}

  /** Call with every frame's length. Long gaps (another tab, a paused game) don't count. */
  tooSlow(deltaMs: number): boolean {
    if (deltaMs > 250) return false;
    this.frames++;
    this.total += deltaMs;
    if (this.frames < this.over) return false;
    const slow = this.total / this.frames > this.slowMs;
    this.frames = this.total = 0;
    return slow;
  }
}
