import type Phaser from "phaser";
import { BoardImage } from "../art/plates";
import type { AchievementTracker } from "../game/achievements";
import type { Achievement } from "../game/types";
import { t } from "../i18n";
import { fillBar } from "./hud";
import { trophy } from "./icon";
import { shortNumber, tabs } from "./menu";
import { textStyle, titleStyle } from "./style";
import { forTouch } from "./touch";

const CATEGORIES: { key: Achievement["category"]; label: string }[] = [
  { key: "progress", label: t("Progress") },
  { key: "skill", label: t("Skill") },
  { key: "build", label: t("Builds") },
  { key: "boss", label: t("Bosses") },
  { key: "fun", label: t("Odd Jobs") },
];
const TILE_W = forTouch(650, 600);
const TILE_H = forTouch(100, 84);
const WORDS = forTouch(20, 15);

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
  parent.add(scene.add.text(width / 2, 62, t("Achievements"), titleStyle(54)).setOrigin(0.5));
  parent.add(scene.add.text(width / 2, 112, t("{n} / {all} unlocked", { n: done, all: all.length }), textStyle(22, "#f3e5c0")).setOrigin(0.5));
  const bar = scene.add.graphics();
  fillBar(bar, width / 2 - 200, 132, 400, 12, done / Math.max(1, all.length), 0xffc107);
  parent.add(bar);

  const labels = CATEGORIES.map((c) => {
    const list = all.filter((a) => a.category === c.key);
    return `${c.label} ${list.filter((a) => tracker.isUnlocked(a.id)).length}/${list.length}`;
  });
  tabs(scene, parent, width / 2, forTouch(154, 162), labels, tab, onTab);

  const list = all.filter((a) => a.category === CATEGORIES[tab].key);
  const left = width / 2 - TILE_W - 10;
  list.forEach((a, i) => tile(scene, parent, tracker, a, left + (i % 2) * (TILE_W + 20), forTouch(226, 220) + Math.floor(i / 2) * (TILE_H + forTouch(10, 12))));
}

function tile(scene: Phaser.Scene, parent: Phaser.GameObjects.Container, tracker: AchievementTracker, a: Achievement, x: number, y: number): void {
  const p = tracker.progress(a);
  const secret = a.hidden && !p.unlocked;
  parent.add(new BoardImage(scene, x, y, TILE_W, TILE_H, p.unlocked ? "buttonLit" : "buttonOff").image);
  parent.add(trophy(scene, x + 42, y + TILE_H / 2, 30, p.unlocked));

  parent.add(scene.add.text(x + 86, y + 12, secret ? "???" : a.name, textStyle(forTouch(25, 21), p.unlocked ? "#ffe082" : "#e0d6c8", { fontStyle: "bold" })));
  parent.add(
    scene.add.text(x + 86, y + forTouch(45, 40), secret ? t("Hidden achievement: keep playing to find it") : a.description, textStyle(WORDS, "#cfc3b4", { wordWrap: { width: TILE_W - 106 } })),
  );

  if (p.unlocked) {
    parent.add(scene.add.text(x + TILE_W - 14, y + 12, t("UNLOCKED"), textStyle(forTouch(18, 14), "#a5d6a7", { fontStyle: "bold" })).setOrigin(1, 0));
  } else if (a.compare === "at_least" && !secret) {
    // Progress bar: lifetime total, or the best single level / run so far
    const share = Math.min(1, p.value / Math.max(1, a.goal));
    const bx = x + TILE_W - 166;
    const by = y + 18;
    const pg = scene.add.graphics();
    fillBar(pg, bx, by, 150, 9, share, 0x8bc34a);
    parent.add(pg);
    const count = `${shortNumber(Math.min(p.value, a.goal))}/${shortNumber(a.goal)}`;
    const text = a.scope === "lifetime" ? count : t(a.scope === "level" ? "{count} best" : "{count} best run", { count });
    parent.add(scene.add.text(bx - 8, y + 12, text, textStyle(forTouch(18, 13), "#c5e1a5")).setOrigin(1, 0));
  }
  if (a.reward && !secret) {
    parent.add(scene.add.text(x + TILE_W - 14, y + TILE_H - forTouch(6, 10), `★ ${a.reward}`, textStyle(forTouch(17, 13), p.unlocked ? "#ffd54f" : "#bcaaa4")).setOrigin(1, 1));
  }
}
