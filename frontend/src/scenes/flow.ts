/** What goes where between levels. */
import type Phaser from "phaser";
import type { GameApi } from "../api/game";
import { isUnreachable, persist } from "../game/requestLine";
import type { RunState } from "../game/types";
import { fadeAway } from "../ui/style";
import type { ToastScene } from "./ToastScene";

/** The screen a run continues on: the market after a boss (the ending after the last one), choosing an upgrade after any other level, or the mine. */
export function nextScene(run: Pick<RunState, "status" | "market">): "EndingScene" | "MarketScene" | "UpgradeScene" | "GameScene" {
  if (run.status === "won") return "EndingScene";
  if (run.status !== "choosing_upgrade") return "GameScene";
  return run.market ? "MarketScene" : "UpgradeScene";
}

/** Ask the backend for something between levels: keeps trying, and says so when it takes long. */
export const ask = <T>(scene: Phaser.Scene, call: () => Promise<T>): Promise<T> => persist(call, (waiting) => (scene.scene.get("ToastScene") as ToastScene).waiting(waiting));

/**
 * Leave for the next screen: fade to black (`after` ms) while the backend is asked for what's needed there. The
 * screen stays dark for the next one to start, and ignores the player meanwhile. If it fails, the lights are back on.
 */
export async function leaveWith<T>(scene: Phaser.Scene, call: () => Promise<T>, after = 0): Promise<T> {
  const listen = (on: boolean) => {
    scene.input.enabled = on;
    if (scene.input.keyboard) scene.input.keyboard.enabled = on;
  };
  listen(false);
  const answer = ask(scene, call);
  answer.catch(() => undefined); // dealt with below
  if (after > 0) await new Promise<void>((done) => scene.time.delayedCall(after, done));
  await fadeAway(scene);
  try {
    return await answer;
  } catch (e) {
    scene.cameras.main.fadeIn(200, 0, 0, 0);
    throw e;
  } finally {
    listen(true);
  }
}

/**
 * A step between levels that may have to be tried again. When only the answer got lost, the backend refuses the
 * second try; if the run shows that the step was `done`, that's just as good.
 */
export async function takeStep(api: GameApi, runId: string, step: () => Promise<RunState>, done: (now: RunState) => boolean): Promise<RunState> {
  try {
    return await step();
  } catch (e) {
    if (isUnreachable(e)) throw e;
    const now = await api.getRun(runId);
    if (!done(now)) throw e;
    return now;
  }
}

/** The next level has begun. */
export const isPlaying = (run: RunState): boolean => run.status === "playing";

const NEW = "newUpgrades";

/** Something new to show when the next level starts (its icon hops). */
export function noteNewUpgrade(scene: Phaser.Scene, id: string): void {
  scene.registry.set(NEW, [...((scene.registry.get(NEW) as string[] | undefined) ?? []), id]);
}

export function takeNewUpgrades(scene: Phaser.Scene): string[] {
  const ids = (scene.registry.get(NEW) as string[] | undefined) ?? [];
  scene.registry.remove(NEW);
  return [...new Set(ids)];
}
