/**
 * Painting ahead of time. Textures are painted the first time they're used, which costs a moment each,
 * so the title screen paints what every level needs and the screens between levels paint the next one's
 * scenery, a few milliseconds per frame.
 */
import type Phaser from "phaser";
import type { Mineral } from "../game/types";
import { paintCompanions } from "./companionArt";
import { paintDecor } from "./decor";
import { paintHooks } from "./hookArt";
import { paintIcons } from "./icons";
import { paintMiner } from "./minerArt";
import { paintScenery } from "./scenery";
import { Slices } from "./slices";
import { effectTextures, golemTextures, mineralTexture, SHAPE_VARIANTS } from "./textures";

/** Time per frame for painting ahead, ms: leaves room for a smooth 60 fps. */
export const SLICE_MS = 6;

/** Everything a level can show, one texture per step. */
export function* paintItems(scene: Phaser.Scene, minerals: readonly Mineral[]): Generator<void> {
  for (const mineral of minerals) {
    for (let shape = 0; shape < SHAPE_VARIANTS; shape++) {
      mineralTexture(scene, mineral, shape); // round ones have several shapes; for the rest this is one texture
      yield;
    }
  }
  golemTextures(scene);
  yield;
  effectTextures(scene);
  yield* paintHooks(scene);
  yield* paintMiner(scene);
  yield* paintCompanions(scene);
  yield* paintIcons(scene);
}

/** Work through `slices` while `scene` runs, a few milliseconds per frame. Resolves when it's all done. */
export function workThrough(scene: Phaser.Scene, slices: Slices, msPerFrame = SLICE_MS, onFrame?: (steps: number) => void): Promise<void> {
  return new Promise((resolve) => {
    const work = () => {
      const done = slices.run(msPerFrame);
      onFrame?.(slices.steps);
      if (!done) return;
      scene.events.off("update", work);
      resolve();
    };
    scene.events.on("update", work);
    scene.events.once("shutdown", () => scene.events.off("update", work));
  });
}

/** A level's scenery, a step at a time. */
export function* paintLevel(scene: Phaser.Scene, { seed, level }: { seed: number; level: number }): Generator<void> {
  yield* paintScenery(scene, level);
  yield* paintDecor(scene, seed, level);
}

/** Paint this level's scenery while `scene` is showing (after `delayMs`, when it has finished moving in). */
export function paintAhead(scene: Phaser.Scene, level: { seed: number; level: number }, delayMs = 400): void {
  scene.time.delayedCall(delayMs, () => void workThrough(scene, new Slices(paintLevel(scene, level))));
}
