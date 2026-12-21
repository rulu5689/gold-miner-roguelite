/** Practice menu helpers (no Phaser, so they can be tested). */

import type { LevelPlan, Theme } from "./types";

export interface PracticeChoice {
  level: number;
  /** Theme id, or "" for any. */
  theme: string;
  build: "typical" | "none";
}

/** Highest level the practice menu offers. */
export const MAX_LEVEL = 15;
export const DEFAULT_PRACTICE: PracticeChoice = { level: 1, theme: "", build: "typical" };

/** Money a level asks for (mirrors backend app/schemas/level_plan.py LevelPlan.quota). */
export function levelQuota(plan: LevelPlan, level: number): number {
  if (level <= plan.levels.length) return plan.levels[level - 1].quota;
  const last = plan.levels[plan.levels.length - 1].quota;
  return Math.round((last * plan.quota_growth ** (level - plan.levels.length)) / 10) * 10;
}

/** Themes you can pick on a level ("" = any). */
export function themesFor(themes: readonly Theme[], level: number): string[] {
  return ["", ...themes.filter((t) => t.min_level <= level).map((t) => t.id)];
}
