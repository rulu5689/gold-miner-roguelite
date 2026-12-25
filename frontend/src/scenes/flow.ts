/** What goes where between levels. */
import type Phaser from "phaser";
import type { RunState } from "../game/types";

/** The screen a run continues on: the market after a boss, choosing an upgrade after any other level, or the mine. */
export function nextScene(run: Pick<RunState, "status" | "market">): "MarketScene" | "UpgradeScene" | "GameScene" {
  if (run.status !== "choosing_upgrade") return "GameScene";
  return run.market ? "MarketScene" : "UpgradeScene";
}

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
