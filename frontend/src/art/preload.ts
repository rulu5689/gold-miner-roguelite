/**
 * Painting ahead of time. Textures are painted the first time they're used, which costs a moment each,
 * so the title screen paints what every level needs and the screens between levels paint the next one's
 * scenery, a few milliseconds per frame.
 */
import type Phaser from "phaser";
import type { BossState, Mineral } from "../game/types";
import { paintCompanions } from "./companionArt";
import { paintGround } from "./decor";
import { paintGus } from "./gusArt";
import { paintHooks } from "./hookArt";
import { paintIcons } from "./icons";
import { paintMiner } from "./minerArt";
import { paintRex } from "./rexArt";
import { hurriedSlice, Slices } from "./slices";
import { effectTextures, golemTextures, mineralTexture, SHAPE_VARIANTS } from "./textures";

/** Time per frame for painting ahead, ms: leaves room for a smooth 60 fps. */
export const SLICE_MS = 6;

/** Everything that can be in a level, one texture per step. (The pictures of items come later: a new run has none.) */
export function* paintItems(scene: Phaser.Scene, minerals: readonly Mineral[]): Generator<void> {
  for (const mineral of minerals) {
    if (mineral.shape.startsWith("rex_")) continue; // big pictures nobody needs before his level: see paintRest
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
}

/**
 * Work through `slices` while `scene` runs, a few milliseconds per frame. Resolves when it's all done.
 * `hurry`: on a slow computer, work as long as each frame takes anyway (for loading screens).
 */
export function workThrough(scene: Phaser.Scene, slices: Slices, msPerFrame = SLICE_MS, { onFrame, hurry = false }: { onFrame?: (steps: number) => void; hurry?: boolean } = {}): Promise<void> {
  return new Promise((resolve) => {
    let stopped = performance.now();
    const work = () => {
      const between = performance.now() - stopped;
      const done = slices.run(hurry ? hurriedSlice(msPerFrame, between) : msPerFrame);
      stopped = performance.now();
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
export const paintLevel = (scene: Phaser.Scene, { seed, level }: { seed: number; level: number }): Generator<void> => paintGround(scene, seed, level);

/** The level that's coming up (a run will do). */
interface NextLevel {
  seed: number;
  level: number;
  boss?: BossState | null;
}

/** What can wait until the player is looking at a menu: this level's scenery, its boss, then any item pictures still missing. */
function* paintRest(scene: Phaser.Scene, level: NextLevel): Generator<void> {
  yield* paintLevel(scene, level);
  if (level.boss?.fossil) yield* paintRex(scene);
  if (level.boss?.belt) yield* paintGus(scene);
  yield* paintIcons(scene);
}

/** Paint this level's scenery while `scene` is showing (after `delayMs`, when it has finished moving in). */
export function paintAhead(scene: Phaser.Scene, level: NextLevel, delayMs = 400): void {
  scene.time.delayedCall(delayMs, () => void workThrough(scene, new Slices(paintRest(scene, level))));
}
