import Phaser from "phaser";
import { sound } from "../audio/sound";
import { UI_HEIGHT, UI_WIDTH } from "../config";
import type { AchievementTracker } from "../game/achievements";
import { newProfile, saveProfile, type Profile } from "../game/profile";
import type { Achievement, RunState, Transformation, Trinket, Upgrade } from "../game/types";
import { achievementsView } from "../ui/achievementsView";
import { itemsView } from "../ui/itemsView";
import { ButtonList, MenuButton } from "../ui/menu";
import { panel, textStyle, titleStyle, uiCamera } from "../ui/style";
import { forTouch } from "../ui/touch";

type View = "menu" | "items" | "achievements" | "options" | "quit";

export interface PauseData {
  /** The run in progress; absent when opened from the title screen. */
  run?: RunState;
  /** Open straight on this view (title screen shortcuts). */
  view?: View;
}

const CONTROLS: [string, string][] = forTouch<[string, string][]>(
  [
    ["Tap anywhere", "Throw the hook"],
    ["Buttons at the bottom right", "Use your active enhancements"],
    ["The ❚❚ button", "Pause menu"],
    ["Tap a card", "Pick that upgrade"],
  ],
  [
    ["Space / Down / Click", "Throw the hook"],
    ["Q  W  E  R", "Use your active enhancements"],
    ["Esc", "Pause menu (Esc again to go back)"],
    ["1  2  3", "Pick an upgrade card"],
  ],
);

/**
 * The Esc menu, drawn over the paused game: Resume, Items, Achievements, Options, Quit to title.
 * Opened from the title screen it shows the same screens without a run.
 */
export class PauseScene extends Phaser.Scene {
  private data_: PauseData = {};
  private layer!: Phaser.GameObjects.Container;
  private list: ButtonList | null = null;
  private view: View = "menu";
  private resetArmed = false;

  constructor() {
    super("PauseScene");
  }

  create(data: PauseData): void {
    this.data_ = data ?? {};
    uiCamera(this);
    this.add.rectangle(0, 0, UI_WIDTH, UI_HEIGHT, 0x0b0603, 0.85).setOrigin(0).setInteractive(); // swallow clicks
    this.layer = this.add.container(0, 0);
    sound.duck(true);
    this.input.keyboard?.on("keydown-ESC", () => (this.view === "menu" || this.data_.view === this.view ? this.close() : this.show("menu")));
    this.show(this.data_.view ?? "menu");
  }

  private get tracker(): AchievementTracker {
    return this.registry.get("tracker") as AchievementTracker;
  }

  private get profile(): Profile {
    return this.tracker.profile;
  }

  private show(view: View, tab = 0): void {
    this.view = view;
    this.list?.destroy();
    this.list = null;
    this.layer.removeAll(true);
    this.resetArmed = false;
    if (view === "menu") this.menu();
    else if (view === "options") this.options();
    else if (view === "quit") this.confirmQuit();
    else if (view === "achievements") {
      achievementsView(this, this.layer, this.tracker, tab, (i) => this.show("achievements", i), UI_WIDTH);
      this.backButton();
    } else {
      const ctx = {
        upgrades: (this.registry.get("upgrades") as Upgrade[] | undefined) ?? [],
        trinkets: (this.registry.get("trinkets") as Trinket[] | undefined) ?? [],
        transformations: (this.registry.get("transformations") as Transformation[] | undefined) ?? [],
        achievements: this.tracker.definitions as Achievement[],
        profile: this.profile,
        run: this.data_.run ?? null,
      };
      itemsView(this, this.layer, ctx, tab, (i) => this.show("items", i), UI_WIDTH);
      this.backButton();
    }
  }

  private menu(): void {
    const cx = UI_WIDTH / 2;
    const run = this.data_.run;
    this.layer.add(panel(this, cx - 260, 120, 520, 560, 0.92));
    this.layer.add(this.add.text(cx, 180, run ? "Paused" : "Collection", titleStyle(60)).setOrigin(0.5));
    if (run) this.layer.add(this.add.text(cx, 232, `Level ${run.level}   ·   $${run.money} of $${run.target}`, textStyle(22, "#f3e5c0")).setOrigin(0.5));
    const done = this.tracker.unlockedIds().length;
    const items: [string, () => void][] = [
      [run ? "Resume" : "Back", () => this.close()],
      ["Items", () => this.show("items")],
      [`Achievements  ${done}/${this.tracker.definitions.length}`, () => this.show("achievements")],
      ["Options", () => this.show("options")],
    ];
    if (run) items.push(["Quit to title", () => this.show("quit")]);
    const buttons = items.map(([label, fn], i) => new MenuButton(this, this.layer, cx - 190, 280 + i * 74, 380, 58, label, fn));
    this.list = new ButtonList(this, buttons);
  }

  private options(): void {
    const cx = UI_WIDTH / 2;
    const s = this.profile.settings;
    this.layer.add(panel(this, cx - 560, 60, 1120, 700, 0.92));
    this.layer.add(this.add.text(cx, 112, "Options", titleStyle(54)).setOrigin(0.5));
    const save = () => {
      saveProfile(this.profile);
      sound.setVolumes({ master: s.masterVolume, music: s.musicVolume, sfx: s.sfxVolume });
    };
    const left = cx - 530;
    const w = 520;
    const row = (i: number) => 170 + i * 64;

    // Volume: Left/Right in 10% steps; Enter or a press in the middle cycles up and wraps to 0 after 100%
    const volume = (i: number, label: string, key: "masterVolume" | "musicVolume" | "sfxVolume") => {
      const text = () => `${label}:  ${Math.round(s[key] * 100)}%`;
      const set = (v: number) => {
        s[key] = Math.round(Math.max(0, Math.min(1, v)) * 10) / 10;
        save();
        button.setText(text());
      };
      const cycle = () => set(s[key] >= 1 ? 0 : s[key] + 0.1);
      const step = (dir: -1 | 1) => {
        set(s[key] + dir * 0.1);
        sound.click();
      };
      const button = new MenuButton(this, this.layer, left, row(i), w, 52, text(), cycle, 22, step);
      return button;
    };
    const master = volume(0, "Volume", "masterVolume");
    const music = volume(1, "Music", "musicVolume");
    const sfx = volume(2, "Sound effects", "sfxVolume");

    const shakeText = () => `Screen shake:  ${s.screenShake ? "On" : "Off"}`;
    const shake = new MenuButton(this, this.layer, left, row(3), w, 52, shakeText(), () => {
      s.screenShake = !s.screenShake;
      save();
      shake.setText(shakeText());
    }, 22);
    const fxText = () => `Particle effects:  ${s.effects === "full" ? "Full" : "Reduced"}`;
    const fx = new MenuButton(this, this.layer, left, row(4), w, 52, fxText(), () => {
      s.effects = s.effects === "full" ? "reduced" : "full";
      save();
      fx.setText(fxText());
    }, 22);
    const reset = new MenuButton(this, this.layer, left, row(5), w, 52, "Reset all progress", () => {
      if (!this.resetArmed) {
        this.resetArmed = true;
        reset.setText("Really erase achievements and items? Again");
        return;
      }
      Object.assign(this.profile, { ...newProfile(), settings: this.profile.settings });
      save();
      reset.setText("Progress erased");
      this.resetArmed = false;
    }, 22);
    this.layer.add(this.add.text(left + w / 2, row(6) + 14, forTouch("Tap ◀ or ▶ to change volume", "Up/Down to choose, Left/Right to change volume"), textStyle(15, "#a1887f")).setOrigin(0.5, 0));

    const rx = cx + 40;
    this.layer.add(this.add.text(rx + 230, 170, "Controls", textStyle(28, "#ffe082", { fontStyle: "bold" })).setOrigin(0.5, 0));
    CONTROLS.forEach(([keys, what], i) => {
      this.layer.add(this.add.text(rx, 230 + i * 70, keys, textStyle(20, "#ffe0b2", { fontStyle: "bold" })));
      this.layer.add(this.add.text(rx, 258 + i * 70, what, textStyle(18, "#f3e5c0")));
    });
    const back = new MenuButton(this, this.layer, cx - 150, 680, 300, 54, "Back", () => this.back());
    this.list = new ButtonList(this, [master, music, sfx, shake, fx, reset, back]);
  }

  private confirmQuit(): void {
    const cx = UI_WIDTH / 2;
    this.layer.add(panel(this, cx - 330, 240, 660, 300, 0.95));
    this.layer.add(this.add.text(cx, 300, "Quit this run?", titleStyle(46)).setOrigin(0.5));
    this.layer.add(this.add.text(cx, 360, "The run ends here. Achievements and items you found are kept.", textStyle(19, "#f3e5c0", { align: "center", wordWrap: { width: 580 } })).setOrigin(0.5));
    const stay = new MenuButton(this, this.layer, cx - 280, 430, 260, 58, "Keep playing", () => this.show("menu"));
    const quit = new MenuButton(this, this.layer, cx + 20, 430, 260, 58, "Quit", () => this.quitToTitle());
    this.list = new ButtonList(this, [stay, quit]);
  }

  private backButton(): void {
    const b = new MenuButton(this, this.layer, UI_WIDTH - 200, 30, 170, 48, "Back", () => this.back(), 22);
    this.list = new ButtonList(this, [b]);
  }

  private back(): void {
    if (this.data_.view && this.data_.view === this.view) this.close();
    else this.show("menu");
  }

  private close(): void {
    this.list?.destroy();
    sound.duck(false);
    this.scene.stop();
    this.scene.resume(this.data_.run ? "GameScene" : "BootScene");
  }

  private quitToTitle(): void {
    this.list?.destroy();
    sound.duck(false);
    sound.stopMusic();
    this.tracker.flush();
    this.scene.stop("GameScene");
    this.scene.stop();
    this.scene.start("BootScene");
  }
}
