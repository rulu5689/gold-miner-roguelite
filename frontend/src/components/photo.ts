import type Phaser from "phaser";
import type { EffectSettings } from "../art/effects";
import { GAME_HEIGHT, GAME_WIDTH } from "../config";
import { GROUND_Y } from "../game/layout";
import { sharpness } from "../ui/screen";

/** Over everything that lies or moves in the ground; what's still alive is drawn above it. */
export const PHOTO_DEPTH = 7.5;
/** For things in the ground that aren't part of the picture: the hook's load, the mole and its nugget. */
export const LIVE_DEPTH = 7.6;
/** The photo starts just below the grass. */
const TOP = GROUND_Y + 7;
const HEIGHT = GAME_HEIGHT - TOP;
/** The white edge of the print. */
const EDGE = 13;
const PAPER = 0xf4ecd8;
/** How brown the picture is (0 = in color, 1 = a very old photograph), and the warm light on it. */
const SEPIA = 0.85;
const WARM = 0xffd9ac;

/**
 * Old Camera: a photograph of the whole ground, laid over it. Whatever goes on underneath, the picture
 * stands still. The hook, its load, the miner and the companions carry on in front of it, in color.
 */
export class Photo {
  private readonly picture: Phaser.GameObjects.RenderTexture;
  private readonly all: Phaser.GameObjects.GameObject[];
  private seen: number;
  private away = false;

  /** `count`: how many things lie in the ground now (see `keepUp`). */
  constructor(
    private readonly scene: Phaser.Scene,
    settings: EffectSettings,
    count: number,
  ) {
    const sharp = sharpness();
    this.seen = count;
    this.picture = scene.add.renderTexture(0, TOP, Math.round(GAME_WIDTH * sharp), Math.round(HEIGHT * sharp)).setOrigin(0).setDepth(PHOTO_DEPTH);
    this.picture.setScale(1 / sharp).camera.setZoom(sharp).centerOn(GAME_WIDTH / 2, TOP + HEIGHT / 2);
    this.expose();
    const brown = this.picture.postFX?.addColorMatrix(); // (not there without WebGL: then it stays in color)
    if (brown) {
      brown.sepia();
      brown.alpha = SEPIA;
      this.picture.setTint(WARM);
    }

    const edge = scene.add.graphics().setDepth(PHOTO_DEPTH + 0.01);
    edge.fillStyle(0x1a0d05, 0.3).fillRect(EDGE, TOP + EDGE, GAME_WIDTH - 2 * EDGE, 5).fillRect(EDGE, TOP + EDGE + 5, 5, HEIGHT - 2 * EDGE - 5);
    edge.fillStyle(PAPER).fillRect(0, TOP, GAME_WIDTH, EDGE).fillRect(0, GAME_HEIGHT - EDGE, GAME_WIDTH, EDGE);
    edge.fillRect(0, TOP, EDGE, HEIGHT).fillRect(GAME_WIDTH - EDGE, TOP, EDGE, HEIGHT);
    this.all = [this.picture, edge];

    if (settings.effects === "full") {
      // The flash, and the picture comes up out of the white
      const flash = scene.add.rectangle(0, TOP, GAME_WIDTH, HEIGHT, 0xffffff).setOrigin(0).setDepth(PHOTO_DEPTH + 0.02);
      scene.tweens.add({ targets: flash, alpha: 0, duration: 650, ease: "Quad.out", onComplete: () => flash.destroy() });
    } else {
      scene.tweens.add({ targets: this.all, alpha: { from: 0, to: 1 }, duration: 250 });
    }
  }

  /** Something was taken out of the ground after all (the mole's nugget, the golem's rock): then it's gone from the picture too. */
  keepUp(count: number): void {
    if (this.away || count === this.seen) return;
    this.seen = count;
    this.expose();
  }

  /** Back to the living ground (a boss falls apart). */
  putAway(): void {
    this.away = true;
    this.scene.tweens.add({ targets: this.all, alpha: 0, duration: 250, onComplete: () => this.all.forEach((o) => o.destroy()) });
  }

  private expose(): void {
    this.scene.children.depthSort();
    const ground = this.scene.children.list.filter((o) => {
      const { depth, visible } = o as unknown as Phaser.GameObjects.Image;
      return visible && depth < PHOTO_DEPTH;
    });
    this.picture.clear().draw(ground);
  }
}
