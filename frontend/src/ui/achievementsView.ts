import type Phaser from "phaser";
import type { AchievementTracker } from "../game/achievements";
import type { Achievement } from "../game/types";
import { shortNumber, tabs, trophy } from "./menu";
import { textStyle, titleStyle } from "./style";

const CATEGORIES: { key: Achievement["category"]; label: string }[] = [
  { key: "progress", label: "Progress" },
  { key: "skill", label: "Skill" },
  { key: "build", label: "Builds" },
  { key: "fun", label: "Odd Jobs" },
];
const TILE_W = 600;
const TILE_H = 84;

/** The Achievements screen: unlocked count, category tabs, and a tile per achievement with progress. */
export function achievementsView(
  scene: Phaser.Scene,
  parent: Phaser.GameObjects.Container,
  tracker: AchievementTracker,
  tab: number,
  onTab: (i: number) => void,
  width: number,
): void {
  const all = tracker.definitions;
  const done = all.filter((a) => tracker.isUnlocked(a.id)).length;
  parent.add(scene.add.text(width / 2, 62, "Achievements", titleStyle(54)).setOrigin(0.5));
  parent.add(scene.add.text(width / 2, 112, `${done} / ${all.length} unlocked`, textStyle(22, "#f3e5c0")).setOrigin(0.5));
  const bar = scene.add.graphics();
  bar.fillStyle(0x000000, 0.5).fillRoundedRect(width / 2 - 200, 134, 400, 10, 5);
  if (done > 0) bar.fillStyle(0xffc107).fillRoundedRect(width / 2 - 200, 134, Math.max(10, (400 * done) / Math.max(1, all.length)), 10, 5);
  parent.add(bar);

  const labels = CATEGORIES.map((c) => {
    const list = all.filter((a) => a.category === c.key);
    return `${c.label} ${list.filter((a) => tracker.isUnlocked(a.id)).length}/${list.length}`;
  });
  const tabsWidth = labels.reduce((w, l) => w + l.length * 11 + 46, 0);
  tabs(scene, parent, width / 2 - tabsWidth / 2, 162, labels, tab, onTab);

  const list = all.filter((a) => a.category === CATEGORIES[tab].key);
  const left = width / 2 - TILE_W - 10;
  list.forEach((a, i) => tile(scene, parent, tracker, a, left + (i % 2) * (TILE_W + 20), 220 + Math.floor(i / 2) * (TILE_H + 12)));
}

function tile(scene: Phaser.Scene, parent: Phaser.GameObjects.Container, tracker: AchievementTracker, a: Achievement, x: number, y: number): void {
  const p = tracker.progress(a);
  const secret = a.hidden && !p.unlocked;
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.3).fillRoundedRect(x + 2, y + 4, TILE_W, TILE_H, 12);
  g.fillStyle(p.unlocked ? 0x4a3019 : 0x2b1a0e, 0.95).fillRoundedRect(x, y, TILE_W, TILE_H, 12);
  g.lineStyle(2, p.unlocked ? 0xffc107 : 0x5d4037).strokeRoundedRect(x, y, TILE_W, TILE_H, 12);
  trophy(g, x + 42, y + TILE_H / 2, 34, p.unlocked);
  parent.add(g);

  parent.add(scene.add.text(x + 80, y + 12, secret ? "???" : a.name, textStyle(21, p.unlocked ? "#ffe082" : "#e0d6c8", { fontStyle: "bold" })));
  parent.add(
    scene.add.text(x + 80, y + 40, secret ? "Hidden achievement: keep playing to find it" : a.description, textStyle(15, "#cfc3b4", { wordWrap: { width: TILE_W - 100 } })),
  );

  if (p.unlocked) {
    parent.add(scene.add.text(x + TILE_W - 14, y + 12, "UNLOCKED", textStyle(14, "#a5d6a7", { fontStyle: "bold" })).setOrigin(1, 0));
  } else if (a.compare === "at_least" && !secret) {
    // Progress bar: lifetime total, or the best single level / run so far
    const share = Math.min(1, p.value / Math.max(1, a.goal));
    const bx = x + TILE_W - 170;
    const by = y + 18;
    const pg = scene.add.graphics();
    pg.fillStyle(0x000000, 0.5).fillRoundedRect(bx, by, 120, 8, 4);
    if (share > 0) pg.fillStyle(0x8bc34a).fillRoundedRect(bx, by, Math.max(8, 120 * share), 8, 4);
    parent.add(pg);
    const label = a.scope === "lifetime" ? "" : a.scope === "level" ? " best" : " best run";
    const text = `${shortNumber(Math.min(p.value, a.goal))}/${shortNumber(a.goal)}${label}`;
    parent.add(scene.add.text(bx - 8, y + 12, text, textStyle(13, "#c5e1a5")).setOrigin(1, 0));
  }
  if (a.reward && !secret) {
    parent.add(scene.add.text(x + TILE_W - 14, y + TILE_H - 10, `★ ${a.reward}`, textStyle(13, p.unlocked ? "#ffd54f" : "#bcaaa4")).setOrigin(1, 1));
  }
}
