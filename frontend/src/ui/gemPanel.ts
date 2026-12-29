import type Phaser from "phaser";
import { ART_SCALE, mineralTexture } from "../art/textures";
import { GEM_COLOR, gemLine, gemRows, gemRule } from "../game/gems";
import type { Mineral, RunState } from "../game/types";
import { t } from "../i18n";
import { panel, textStyle, titleStyle } from "./style";
import { forTouch } from "./touch";

const ICON = 40;

/** Pause menu: what the gems of this run add up to, and what each kind can still give. */
export function gemPanel(scene: Phaser.Scene, layer: Phaser.GameObjects.Container, run: RunState, x: number, y: number): void {
  const at = forTouch({ w: 390, row: 92, title: 36, main: 25, small: 19, head: 118 }, { w: 390, row: 76, title: 32, main: 21, small: 16, head: 104 });
  const rows = gemRows(run.gem_bonuses);
  const minerals = new Map((scene.registry.get("minerals") as Mineral[]).map((m) => [m.id, m]));
  layer.add(panel(scene, x, y, at.w, at.head + rows.length * at.row + 14, 0.92));
  layer.add(scene.add.text(x + at.w / 2, y + 40, t("Your gems"), titleStyle(at.title)).setOrigin(0.5));
  layer.add(scene.add.text(x + at.w / 2, y + 76, t("They help all run long."), textStyle(at.small, "#d7ccc8", { align: "center", wordWrap: { width: at.w - 40 } })).setOrigin(0.5));
  rows.forEach((bonus, i) => {
    const top = y + at.head + i * at.row;
    const have = bonus.now > 0;
    bonus.gems.forEach((gem, k) => {
      const mineral = minerals.get(gem)!;
      // Two kinds share a place: the second one looks out from behind the first
      const image = scene.add.image(x + 48 + k * 17, top + 26 + k * 13, mineralTexture(scene, mineral, 0));
      image.setScale(((k > 0 ? 0.62 : 1) * ICON) / (2 * mineral.radius * ART_SCALE)).setAlpha(bonus.count > 0 ? 1 : 0.45);
      layer.add(image);
    });
    const main = bonus.stat === "crit_chance" && run.crits_disabled ? t("No crits") : gemLine(bonus, bonus.now);
    layer.add(scene.add.text(x + 92, top, main, textStyle(at.main, have ? GEM_COLOR[bonus.stat] : "#bcaaa4")));
    layer.add(scene.add.text(x + 92, top + at.main + 10, gemRule(bonus), textStyle(at.small, "#d7ccc8")));
    layer.add(scene.add.text(x + at.w - 24, top, `×${bonus.count}`, textStyle(at.main, have ? "#fff3d6" : "#bcaaa4")).setOrigin(1, 0));
  });
}
