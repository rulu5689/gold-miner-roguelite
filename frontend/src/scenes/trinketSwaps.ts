import type Phaser from "phaser";
import type { GameApi } from "../api/game";
import { sound } from "../audio/sound";
import { matchesFor, matchNote, theBoss } from "../game/against";
import type { BossInfo, RunState, Transformation, Trinket } from "../game/types";
import { TrinketBar, type TrinketBarOptions } from "../ui/trinketBar";
import { comboNotes } from "./comboNotes";
import { ask } from "./flow";

interface Hooks {
  shape?: TrinketBarOptions["shape"];
  /** No swaps right now. */
  locked: () => boolean;
  /** The run after a swap, as the backend confirmed it. */
  onRun: (run: RunState) => void;
  /** Nothing newer is on its way: time to show what the swap did. */
  onSaved: () => void;
  onError: () => void;
  onKeys?: () => void;
}

export interface TrinketSwaps {
  bar: TrinketBar;
  /** Settles once every change so far has reached the backend. */
  saved: () => Promise<void>;
}

/** The trinket slots and the bag, between levels. Every change goes to the backend, one at a time; ← → step through them. */
export function trinketSwaps(scene: Phaser.Scene, x: number, y: number, run: RunState, hooks: Hooks): TrinketSwaps {
  const { registry } = scene;
  const api = registry.get("api") as GameApi;
  const { run_id, trinkets, boss } = run;
  const seen = registry.get("trinketsSeen") as { run: string; ids: string[] } | undefined;
  const known = new Set(seen?.run === run_id ? seen.ids : []);
  registry.set("trinketsSeen", { run: run_id, ids: [...trinkets] });
  const bosses = (registry.get("bosses") as BossInfo[] | undefined) ?? [];
  const names = new Map(((registry.get("transformations") as Transformation[] | undefined) ?? []).map((t) => [t.id, t.name]));
  const defs = new Map(((registry.get("trinkets") as Trinket[] | undefined) ?? []).map((t) => [t.id, t]));
  const combos = comboNotes(registry, run);
  let saving = Promise.resolve();
  let changes = 0;
  const bar = new TrinketBar(scene, x, y, run, {
    shape: hooks.shape,
    defs,
    note: (id) => [matchNote(defs.get(id), bosses), combos(id)].filter(Boolean).join("\n"),
    wanted: boss ? { ids: matchesFor(defs.values(), boss.id).map((t) => t.id), boss: theBoss(boss.name) } : null,
    transformationNames: (now) => now.transformations.map((id) => names.get(id) ?? id),
    fresh: new Set(trinkets.filter((id) => !known.has(id))),
    locked: hooks.locked,
    onKeys: hooks.onKeys,
    onChange: (equipped) => {
      sound.click();
      const change = ++changes;
      saving = saving.then(async () => {
        try {
          run = await ask(scene, () => api.equipTrinkets(run_id, equipped));
          hooks.onRun(run);
        } catch {
          hooks.onError();
        }
        if (change !== changes || !scene.scene.isActive()) return; // a newer click is on its way
        bar.update(run);
        hooks.onSaved();
      });
    },
  });
  scene.input.keyboard?.on("keydown-LEFT", () => bar.move(-1));
  scene.input.keyboard?.on("keydown-RIGHT", () => bar.move(1));
  return { bar, saved: () => saving };
}
