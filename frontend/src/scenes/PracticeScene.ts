import Phaser from "phaser";
import type { GameApi } from "../api/game";
import { sound } from "../audio/sound";
import { UI_WIDTH } from "../config";
import type { AchievementTracker } from "../game/achievements";
import { matchesFor } from "../game/against";
import { sampleEnding } from "../game/ending";
import { buildsFor, DEFAULT_PRACTICE, levelQuota, MAX_LEVEL, themesFor, type PracticeChoice } from "../game/practice";
import type { BossInfo, LevelPlan, Theme, Transformation, Trinket, Upgrade } from "../game/types";
import { ButtonList, MenuButton } from "../ui/menu";
import { backdrop, panel, textStyle, titleStyle, uiCamera } from "../ui/style";
import { forTouch } from "../ui/touch";

/**
 * Practice: pick a level, a theme and a build, and play that one level on a pre-tested field.
 * Practice doesn't count toward achievements.
 */
export class PracticeScene extends Phaser.Scene {
  private choice: PracticeChoice = { ...DEFAULT_PRACTICE };
  private list: ButtonList | null = null;
  private starting = false;

  constructor() {
    super("PracticeScene");
  }

  create(): void {
    this.starting = false;
    this.choice = { ...((this.registry.get("practiceChoice") as PracticeChoice | undefined) ?? DEFAULT_PRACTICE) };
    const { width } = uiCamera(this);
    backdrop(this, 0.7);
    this.cameras.main.fadeIn(200, 0, 0, 0);
    const themes = (this.registry.get("themes") as Theme[] | undefined) ?? [];
    const plan = this.registry.get("levels") as LevelPlan | undefined;
    const bosses = (this.registry.get("bosses") as BossInfo[] | undefined) ?? [];
    const bossAt = (level: number) => bosses.find((b) => b.levels.includes(level));
    const items = [...((this.registry.get("trinkets") as Trinket[] | undefined) ?? []), ...((this.registry.get("upgrades") as Upgrade[] | undefined) ?? [])];
    const BUILDS = { typical: "Typical for this level", matched: "Typical + the items against this boss", none: "None (plain hook)" };
    const cx = width / 2;

    panel(this, cx - 420, 70, 840, 660, 0.92);
    this.add.text(cx, 128, "Practice a level", titleStyle(54)).setOrigin(0.5);
    this.add.text(cx, 178, "Try any level on a pre-tested field. Doesn't count toward achievements.", textStyle(18, "#d7ccc8")).setOrigin(0.5);
    const layer = this.add.container(0, 0);
    const info = this.add.text(cx, 442, "", textStyle(19, "#f3e5c0", { align: "center", wordWrap: { width: 720 } })).setOrigin(0.5, 0);

    const themeName = (id: string) => (id ? (themes.find((t) => t.id === id)?.name ?? id) : "Any");
    const label = {
      level: () => `Level:  ${this.choice.level}${bossAt(this.choice.level) ? "  ·  BOSS" : ""}`,
      theme: () => (bossAt(this.choice.level) ? "Theme:  the boss's lair" : `Theme:  ${themeName(this.choice.theme)}`),
      build: () => `Upgrades:  ${BUILDS[this.choice.build]}`,
    };
    const refresh = () => {
      const options = themesFor(themes, this.choice.level);
      if (!options.includes(this.choice.theme)) this.choice.theme = "";
      const boss = bossAt(this.choice.level);
      if (!buildsFor(boss !== undefined).includes(this.choice.build)) this.choice.build = "typical";
      levelBtn.setText(label.level());
      themeBtn.setText(label.theme()).showArrows(!bossAt(this.choice.level));
      buildBtn.setText(label.build());
      const t = themes.find((x) => x.id === this.choice.theme);
      const quota = plan ? `Earn $${levelQuota(plan, this.choice.level).toLocaleString("en-US")} in 60 seconds.` : "";
      const about = t ? `${t.name}: ${t.blurb}` : "Theme: whatever the field rolls.";
      const typical = "You start with the upgrades a typical run has by now";
      const extras = matchesFor(items, boss?.id).map((item) => item.name).join(" and ");
      const build = { typical: `${typical}.`, matched: `${typical}, plus ${extras}.`, none: "You start with a plain hook." }[this.choice.build];
      info.setText(boss ? `Boss: ${boss.name}. ${boss.blurb}\nBeat it within 60 seconds.\n${build}` : `${quota}\n${about}\n${build}`);
      this.registry.set("practiceChoice", { ...this.choice });
    };
    const levelStep = (dir: -1 | 1) => {
      this.choice.level = ((this.choice.level - 1 + dir + MAX_LEVEL) % MAX_LEVEL) + 1;
      sound.click();
      refresh();
    };
    const themeStep = (dir: -1 | 1) => {
      const options = themesFor(themes, this.choice.level);
      this.choice.theme = options[(options.indexOf(this.choice.theme) + dir + options.length) % options.length];
      sound.click();
      refresh();
    };
    const buildStep = (dir: -1 | 1) => {
      const options = buildsFor(bossAt(this.choice.level) !== undefined);
      this.choice.build = options[(options.indexOf(this.choice.build) + dir + options.length) % options.length];
      sound.click();
      refresh();
    };
    const levelBtn = new MenuButton(this, layer, cx - 330, 220, 660, 56, "", () => levelStep(1), 24, levelStep);
    const themeBtn = new MenuButton(this, layer, cx - 330, 290, 660, 56, "", () => themeStep(1), 24, themeStep);
    const buildBtn = new MenuButton(this, layer, cx - 330, 360, 660, 56, "", () => buildStep(1), 24, buildStep);
    const start = new MenuButton(this, layer, cx - 330, 600, 320, 60, "Play", () => void this.start(), 26);
    const ending = new MenuButton(this, layer, cx - 110, 672, 220, 38, "See the ending", () => this.seeEnding(), 18);
    const back = new MenuButton(this, layer, cx + 10, 600, 320, 60, "Back", () => this.leave(), 26);
    this.add.text(cx, 752, forTouch("Tap ◀ or ▶ to change", "Up/Down to choose  ·  Left/Right to change  ·  Enter to play  ·  Esc to go back"), textStyle(15, "#a1887f")).setOrigin(0.5);
    this.list = new ButtonList(this, [levelBtn, themeBtn, buildBtn, start, back, ending]);
    this.list.focus(3);
    this.input.keyboard?.on("keydown-ESC", () => this.leave());
    refresh();
  }

  private leave(): void {
    this.list?.destroy();
    this.scene.start("BootScene");
  }

  /** The ending, without playing all the way to it. Nothing in it counts. */
  private seeEnding(): void {
    this.list?.destroy();
    const of = <T>(key: string) => (this.registry.get(key) as T[] | undefined) ?? [];
    this.scene.start("EndingScene", sampleEnding(of<Upgrade>("upgrades"), of<Trinket>("trinkets"), of<Transformation>("transformations"), this.registry.get("levels") as LevelPlan | undefined));
  }

  private async start(): Promise<void> {
    if (this.starting) return;
    this.starting = true;
    const api = this.registry.get("api") as GameApi;
    const tracker = this.registry.get("tracker") as AchievementTracker;
    try {
      const run = await api.createRun(undefined, tracker.unlockedIds(), {
        level: this.choice.level,
        archetype: this.choice.theme || null,
        build: this.choice.build,
      });
      this.list?.destroy();
      this.scene.start("GameScene", run);
    } catch {
      this.starting = false;
      this.add.text(UI_WIDTH / 2, 560, "Could not reach the game server. Try again.", textStyle(20, "#ff8a80")).setOrigin(0.5);
    }
  }
}
