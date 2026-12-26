import Phaser from "phaser";
import { ApiError } from "../api/client";
import { sound } from "../audio/sound";
import { UI_HEIGHT, UI_WIDTH } from "../config";
import type { AchievementTracker } from "../game/achievements";
import { FINISH_KEY } from "../game/finish";
import { newProfile, saveProfile, type Profile } from "../game/profile";
import { showCode, storeCode, tidyCode, type SaveCodes } from "../game/saveCode";
import type { BossInfo, Achievement, RunState, Transformation, Trinket, Upgrade } from "../game/types";
import { achievementsView } from "../ui/achievementsView";
import { askText } from "../ui/askText";
import { itemsView } from "../ui/itemsView";
import { ButtonList, MenuButton } from "../ui/menu";
import { setGraphics } from "../ui/screen";
import { panel, textStyle, titleStyle, uiCamera } from "../ui/style";
import { forTouch } from "../ui/touch";

type View = "menu" | "items" | "achievements" | "options" | "save" | "finish";

export interface PauseData {
  /** The run in progress; absent when opened from the title screen. */
  run?: RunState;
  /** Open straight on this view (title screen shortcuts, "finish the level?"). */
  view?: View;
  /** For the "finish" view: the seconds that would be given up, and what a yes does. */
  finish?: { secondsLeft: number; go: () => void };
}

const CONTROLS: [string, string][] = forTouch<[string, string][]>(
  [
    ["Tap anywhere", "Throw the hook"],
    ["Button at the bottom right", "Use your active enhancement"],
    ["The ▶❚❚ button", "Finish the level, once you've reached the target"],
    ["The ❚❚ button", "Pause menu"],
    ["Tap a card", "Pick that upgrade"],
  ],
  [
    ["Space / Down / Click", "Throw the hook"],
    ["Q", "Use your active enhancement"],
    ["F", "Finish the level, once you've reached the target"],
    ["Esc", "Pause menu (Esc again to go back)"],
    ["Click a card", "Pick that upgrade"],
  ],
);

/**
 * The Esc menu, drawn over the paused game: Resume, Items, Achievements, Options, Save and quit. Also asks "Finish the level?".
 * Opened from the title screen it shows the same screens without a run.
 */
export class PauseScene extends Phaser.Scene {
  private data_: PauseData = {};
  private layer!: Phaser.GameObjects.Container;
  private list: ButtonList | null = null;
  private view: View = "menu";
  private resetArmed = false;
  /** What came of the last thing done on the save code page. */
  private note = "";

  constructor() {
    super("PauseScene");
  }

  create(data: PauseData): void {
    this.data_ = data ?? {};
    uiCamera(this);
    // (what's left in the ground helps to decide whether to finish)
    this.add.rectangle(0, 0, UI_WIDTH, UI_HEIGHT, 0x0b0603, this.data_.view === "finish" ? 0.6 : 0.85).setOrigin(0).setInteractive(); // swallow clicks
    this.layer = this.add.container(0, 0);
    sound.duck(true);
    this.input.keyboard?.on("keydown-ESC", () => (this.view === "menu" ? this.close() : this.back()));
    this.input.keyboard?.on(`keydown-${FINISH_KEY}`, (event: KeyboardEvent) => !event.repeat && this.view === "finish" && this.finish());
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
    else if (view === "save") this.saveCode();
    else if (view === "finish") this.askToFinish();
    else if (view === "achievements") {
      achievementsView(this, this.layer, this.tracker, tab, (i) => this.show("achievements", i), UI_WIDTH);
      this.backButton();
    } else {
      const ctx = {
        upgrades: (this.registry.get("upgrades") as Upgrade[] | undefined) ?? [],
        trinkets: (this.registry.get("trinkets") as Trinket[] | undefined) ?? [],
        transformations: (this.registry.get("transformations") as Transformation[] | undefined) ?? [],
        bosses: (this.registry.get("bosses") as BossInfo[] | undefined) ?? [],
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
    if (run) items.push([run.practice ? "Quit to title" : "Save and quit", () => this.quitToTitle()]);
    const buttons = items.map(([label, fn], i) => new MenuButton(this, this.layer, cx - 190, 280 + i * 74, 380, 58, label, fn));
    this.list = new ButtonList(this, buttons);
  }

  /** The finish button sits right next to pause: make sure it was meant. "Keep digging" comes first, so a stray Space or Enter does no harm. */
  private askToFinish(): void {
    const cx = UI_WIDTH / 2;
    const run = this.data_.run!;
    const seconds = Math.ceil(this.data_.finish!.secondsLeft);
    const over = run.money - run.target;
    const reached = over > 0 ? `Target reached, with $${over} to spare.` : "Target reached.";
    this.layer.add(panel(this, cx - 290, 200, 580, 400, 0.95));
    this.layer.add(this.add.text(cx, 258, "Finish the level?", titleStyle(48)).setOrigin(0.5));
    this.layer.add(this.add.text(cx, 318, reached, textStyle(22, "#a5d6a7")).setOrigin(0.5));
    this.layer.add(this.add.text(cx, 352, `You'd give up the last ${seconds} second${seconds === 1 ? "" : "s"}.`, textStyle(22, "#f3e5c0")).setOrigin(0.5));
    const items: [string, () => void][] = [
      [forTouch("Keep digging", "Keep digging  (Esc)"), () => this.close()],
      [forTouch("Finish level", `Finish level  (${FINISH_KEY})`), () => this.finish()],
    ];
    this.list = new ButtonList(this, items.map(([label, fn], i) => new MenuButton(this, this.layer, cx - 190, 404 + i * 82, 380, 58, label, fn)));
  }

  private finish(): void {
    this.data_.finish?.go();
    this.close();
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
    const row = (i: number) => 164 + i * 58;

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
    const sharpText = () => `Graphics:  ${s.graphics === "sharp" ? "Sharp" : "Fast (for slower computers)"}`;
    const sharp = new MenuButton(this, this.layer, left, row(5), w, 52, sharpText(), () => {
      s.graphics = s.graphics === "sharp" ? "fast" : "sharp";
      save();
      setGraphics(this.game, s.graphics);
      sharp.setText(sharpText());
    }, 22);
    const reset = new MenuButton(this, this.layer, left, row(6), w, 52, "Reset all progress", () => {
      if (!this.resetArmed) {
        this.resetArmed = true;
        reset.setText("Really erase achievements and items? Again");
        return;
      }
      Object.assign(this.profile, { ...newProfile(), settings: this.profile.settings });
      storeCode(null); // or the save code would bring it all back
      save();
      reset.setText("Progress erased");
      this.resetArmed = false;
    }, 22);
    const buttons = [master, music, sfx, shake, fx, sharp, reset];
    if (this.saveCodes) buttons.push(new MenuButton(this, this.layer, left, row(7), w, 52, "Save code: play on another device", () => this.show("save"), 22));
    this.layer.add(this.add.text(left + w / 2, row(buttons.length) + 4, forTouch("Tap ◀ or ▶ to change volume", "Up/Down to choose, Left/Right to change volume"), textStyle(15, "#a1887f")).setOrigin(0.5, 0));

    const rx = cx + 40;
    this.layer.add(this.add.text(rx + 230, 170, "Controls", textStyle(28, "#ffe082", { fontStyle: "bold" })).setOrigin(0.5, 0));
    CONTROLS.forEach(([keys, what], i) => {
      this.layer.add(this.add.text(rx, 230 + i * 70, keys, textStyle(20, "#ffe0b2", { fontStyle: "bold" })));
      this.layer.add(this.add.text(rx, 258 + i * 70, what, textStyle(18, "#f3e5c0")));
    });
    const back = new MenuButton(this, this.layer, cx - 150, 680, 300, 54, "Back", () => this.back());
    this.list = new ButtonList(this, [...buttons, back]);
  }

  /** Undefined when the server has nowhere to keep saves. */
  private get saveCodes(): SaveCodes | undefined {
    return this.registry.get("saveCodes") as SaveCodes | undefined;
  }

  private saveCode(): void {
    const cx = UI_WIDTH / 2;
    const saves = this.saveCodes!;
    const { code } = saves;
    const top = code ? 440 : 320;
    this.layer.add(panel(this, cx - 400, 90, 800, top + 230, 0.95));
    this.layer.add(this.add.text(cx, 146, "Save code", titleStyle(50)).setOrigin(0.5));
    const about = code
      ? "Enter this code on another device to go on there with your achievements, the items you found and your run. This browser keeps it up to date after every level."
      : "Get a code to go on with your achievements, the items you found and your run on another device. No account needed.";
    this.layer.add(this.add.text(cx, 190, about, textStyle(20, "#f3e5c0", { align: "center", wordWrap: { width: 700 } })).setOrigin(0.5, 0));
    if (code) {
      this.layer.add(this.add.text(cx, 324, showCode(code), textStyle(60, "#ffe082", { fontStyle: "bold", fontFamily: "monospace" })).setOrigin(0.5));
      this.layer.add(this.add.text(cx, 376, "Keep it to yourself: whoever has it can load your progress.", textStyle(17, "#bcaaa4")).setOrigin(0.5));
    }
    this.layer.add(this.add.text(cx, top - 28, this.note, textStyle(20, "#a5d6a7")).setOrigin(0.5));
    const items: [string, () => void][] = [[code ? "Save now" : "Get a save code", () => void this.useCode("Saved.", () => saves.save())]];
    if (code && navigator.clipboard) items.push(["Copy the code", () => void this.useCode("Copied.", () => navigator.clipboard.writeText(showCode(code)))]);
    // Only from the title: loading replaces the run that's being played.
    if (!this.data_.run) items.push(["Enter a code", () => void this.enterCode()]);
    items.push(["Back", () => this.back()]);
    this.list = new ButtonList(this, items.map(([label, fn], i) => new MenuButton(this, this.layer, cx - 190, top + i * 66, 380, 54, label, fn, 24)));
  }

  /** Do something with the save code and say how it went. True if it worked. */
  private async useCode(done: string, work: () => Promise<unknown>): Promise<boolean> {
    let worked = false;
    try {
      await work();
      worked = true;
      this.note = done;
    } catch (e) {
      this.note = e instanceof ApiError && e.status === 404 ? "There's no save with that code." : "That didn't work. Try again in a moment.";
    }
    if (this.scene.isActive() && this.view === "save") this.show("save");
    this.note = "";
    return worked;
  }

  private async enterCode(): Promise<void> {
    const typed = await askText("Enter your save code", "Load", 12);
    if (typed === null) return;
    const code = tidyCode(typed);
    const worked = await this.useCode("Loaded.", () => (code ? this.saveCodes!.load(code) : Promise.reject(new ApiError("not a code", 404))));
    if (!worked) return;
    this.list?.destroy();
    sound.duck(false);
    this.scene.stop();
    this.scene.get("BootScene").scene.restart(); // the title shows the run and achievements it brought
  }

  private backButton(): void {
    const b = new MenuButton(this, this.layer, UI_WIDTH - 200, 30, 170, 48, "Back", () => this.back(), 22);
    this.list = new ButtonList(this, [b]);
  }

  private back(): void {
    if (this.view === "save") this.show("options");
    else if (this.data_.view && this.data_.view === this.view) this.close();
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
    if (!this.data_.run?.practice) this.saveCodes?.refresh();
    this.scene.stop("GameScene");
    this.scene.stop();
    this.scene.start("BootScene");
  }
}
