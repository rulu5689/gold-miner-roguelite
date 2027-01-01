import Phaser from "phaser";
import { ApiError } from "../api/client";
import { sound } from "../audio/sound";
import { UI_HEIGHT, UI_WIDTH } from "../config";
import type { AchievementTracker } from "../game/achievements";
import { FINISH_KEY } from "../game/finish";
import { newProfile, saveProfile, type Profile } from "../game/profile";
import { showCode, storeCode, tidyCode, type SaveCodes } from "../game/saveCode";
import type { VisitLog } from "../game/visitLog";
import type { BossInfo, Achievement, RunState, Transformation, Trinket, Upgrade } from "../game/types";
import { chooseLanguage, language, LANGUAGES, t, type Language } from "../i18n";
import { achievementsView } from "../ui/achievementsView";
import { askText } from "../ui/askText";
import { fullScreenButton } from "../ui/fullScreenButton";
import { globe } from "../ui/globe";
import { itemsView } from "../ui/itemsView";
import { ButtonList, MenuButton } from "../ui/menu";
import { setGraphics } from "../ui/screen";
import { isApp, onRelease, screenChoice, setSideways, toggleFull } from "../ui/sideways";
import { panel, textStyle, titleStyle, uiCamera } from "../ui/style";
import { forTouch, TOUCH } from "../ui/touch";

type View = "menu" | "items" | "achievements" | "options" | "controls" | "save" | "language" | "finish";

export interface PauseData {
  /** The run in progress; absent when opened from the title screen. */
  run?: RunState;
  /** Open straight on this view (title screen shortcuts, "finish the level?"). */
  view?: View;
  /** For the "items" view: the item to begin with. */
  item?: string;
  /** For the "finish" view: the seconds that would be given up, and what a yes does. */
  finish?: { secondsLeft: number; go: () => void };
}

const CONTROLS: [string, string][] = forTouch<[string, string][]>(
  [
    [t("Tap anywhere"), t("Throw the hook")],
    [t("Button at the bottom right"), t("Use your active enhancement")],
    [t("The ▶❚❚ button"), t("Finish the level, once you've reached the target")],
    [t("The ❚❚ button"), t("Pause menu")],
    [t("Tap an item's picture"), t("See what it does (the game waits)")],
    [t("Tap a card"), t("Pick that upgrade")],
  ],
  [
    [t("Space / Down / Click"), t("Throw the hook")],
    ["Q", t("Use your active enhancement")],
    ["F", t("Finish the level, once you've reached the target")],
    ["Esc", t("Pause menu (Esc again to go back)")],
    [t("Click a card"), t("Pick that upgrade")],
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
    else if (view === "controls") this.controls();
    else if (view === "save") this.saveCode();
    else if (view === "language") this.languages();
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
      const { item } = this.data_;
      this.data_ = { ...this.data_, item: undefined }; // only the first time
      itemsView(this, this.layer, ctx, tab, (i) => this.show("items", i), UI_WIDTH, item);
      this.backButton();
    }
  }

  private menu(): void {
    const cx = UI_WIDTH / 2;
    const run = this.data_.run;
    fullScreenButton(this, this.layer);
    const at = forTouch({ y: 50, h: 710, title: 112, line: 166, first: 208, step: 104, bw: 440, bh: 84, size: 32 }, { y: 120, h: 560, title: 180, line: 232, first: 280, step: 74, bw: 380, bh: 58, size: 26 });
    this.layer.add(panel(this, cx - at.bw / 2 - 70, at.y, at.bw + 140, at.h, 0.92));
    this.layer.add(this.add.text(cx, at.title, t(run ? "Paused" : "Collection"), titleStyle(60)).setOrigin(0.5));
    if (run) this.layer.add(this.add.text(cx, at.line, `${t("Level {n}", { n: run.level })}   ·   ${t("{money} of {target}", { money: `$${run.money}`, target: `$${run.target}` })}`, textStyle(forTouch(26, 22), "#f3e5c0")).setOrigin(0.5));
    const done = this.tracker.unlockedIds().length;
    const items: [string, () => void][] = [
      [t(run ? "Resume" : "Back"), () => this.close()],
      [t("Items"), () => this.show("items")],
      [`${t("Achievements")}  ${done}/${this.tracker.definitions.length}`, () => this.show("achievements")],
      [t("Options"), () => this.show("options")],
    ];
    if (run) items.push([t(run.practice ? "Quit to title" : "Save and quit"), () => this.quitToTitle()]);
    const buttons = items.map(([label, fn], i) => new MenuButton(this, this.layer, cx - at.bw / 2, at.first + i * at.step, at.bw, at.bh, label, fn, at.size));
    this.list = new ButtonList(this, buttons);
  }

  /** The finish button sits right next to pause: make sure it was meant. "Keep digging" comes first, so a stray Space or Enter does no harm. */
  private askToFinish(): void {
    const cx = UI_WIDTH / 2;
    const run = this.data_.run!;
    const seconds = Math.ceil(this.data_.finish!.secondsLeft);
    const over = run.money - run.target;
    const reached = over > 0 ? t("Target reached, with ${n} to spare.", { n: over }) : t("Target reached.");
    const at = forTouch({ first: 392, step: 104, h: 84, size: 30, board: 410 }, { first: 404, step: 82, h: 58, size: 26, board: 400 });
    this.layer.add(panel(this, cx - 290, 200, 580, at.board, 0.95));
    this.layer.add(this.add.text(cx, 258, t("Finish the level?"), titleStyle(48)).setOrigin(0.5));
    this.layer.add(this.add.text(cx, 318, reached, textStyle(22, "#a5d6a7")).setOrigin(0.5));
    this.layer.add(this.add.text(cx, 352, t(seconds === 1 ? "You'd give up the last second." : "You'd give up the last {n} seconds.", { n: seconds }), textStyle(22, "#f3e5c0")).setOrigin(0.5));
    const items: [string, () => void][] = [
      [forTouch(t("Keep digging"), `${t("Keep digging")}  (Esc)`), () => this.close()],
      [forTouch(t("Finish level"), `${t("Finish level")}  (${FINISH_KEY})`), () => this.finish()],
    ];
    this.list = new ButtonList(this, items.map(([label, fn], i) => new MenuButton(this, this.layer, cx - 210, at.first + i * at.step, 420, at.h, label, fn, at.size)));
  }

  private finish(): void {
    this.data_.finish?.go();
    this.close();
  }

  private options(): void {
    const cx = UI_WIDTH / 2;
    const s = this.profile.settings;
    // On a phone: large buttons in two columns, and the controls on a page of their own
    this.layer.add(TOUCH ? panel(this, cx - 640, 24, 1280, 762, 0.92) : panel(this, cx - 560, 60, 1120, 700, 0.92));
    this.layer.add(this.add.text(cx, forTouch(76, 112), t("Options"), titleStyle(54)).setOrigin(0.5));
    const save = () => {
      saveProfile(this.profile);
      sound.setVolumes({ master: s.masterVolume, music: s.musicVolume, sfx: s.sfxVolume });
    };
    const left = cx - 530;
    const w = forTouch(596, 520);
    const row = (i: number) => 164 + i * 52;
    const buttons: MenuButton[] = [];
    const add = (text: string, press: () => void, step?: (dir: -1 | 1) => void) => {
      const i = buttons.length;
      const [x, y] = TOUCH ? [cx - 606 + (i % 2) * 616, 130 + Math.floor(i / 2) * 89] : [left, row(i)];
      const button = new MenuButton(this, this.layer, x, y, w, forTouch(78, 46), text, press, forTouch(27, 21), step);
      buttons.push(button);
      return button;
    };

    // Volume: Left/Right in 10% steps; Enter or a press in the middle cycles up and wraps to 0 after 100%
    const volume = (label: string, key: "masterVolume" | "musicVolume" | "sfxVolume") => {
      const text = () => t("{option}:  {value}", { option: label, value: `${Math.round(s[key] * 100)}%` });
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
      const button = add(text(), cycle, step);
    };
    volume(t("Volume"), "masterVolume");
    volume(t("Music"), "musicVolume");
    volume(t("Sound effects"), "sfxVolume");

    const shakeText = () => t("{option}:  {value}", { option: t("Screen shake"), value: t(s.screenShake ? "On" : "Off") });
    const shake = add(shakeText(), () => {
      s.screenShake = !s.screenShake;
      save();
      shake.setText(shakeText());
    });
    const fxText = () => t("{option}:  {value}", { option: t("Particle effects"), value: t(s.effects === "full" ? "Full" : "Reduced") });
    const fx = add(fxText(), () => {
      s.effects = s.effects === "full" ? "reduced" : "full";
      save();
      fx.setText(fxText());
    });
    const sharpText = () => t("{option}:  {value}", { option: t("Graphics"), value: t(s.graphics === "sharp" ? "Sharp" : forTouch("Fast (for slower phones)", "Fast (for slower computers)")) });
    const sharp = add(sharpText(), () => {
      s.graphics = s.graphics === "sharp" ? "fast" : "sharp";
      save();
      setGraphics(this.game, s.graphics);
      sharp.setText(sharpText());
    });
    if (TOUCH) {
      const wideText = () => t("{option}:  {value}", { option: t("Play sideways"), value: t(screenChoice().sideways ? "Always" : "As I hold it") });
      const wide = add(wideText(), () => {
        setSideways(!screenChoice().sideways);
        wide.setText(wideText());
      });
      if (!isApp()) add(t("Full screen"), () => onRelease(toggleFull));
    }
    const { visitLog } = this;
    const note = t("Play statistics: how long and how far you play, under a random number. Switched off, they're deleted.");
    if (visitLog) {
      const statsText = () => t("{option}:  {value}", { option: t("Play statistics (anonymous)"), value: t(s.playStats ? "On" : "Off") });
      const stats = add(statsText(), () => {
        s.playStats = !s.playStats;
        save();
        stats.setText(statsText());
        if (!s.playStats) void visitLog.forget();
      });
    }
    const reset = add(t("Reset all progress"), () => {
      if (!this.resetArmed) {
        this.resetArmed = true;
        reset.setText(t("Erase achievements and items? Press again"));
        return;
      }
      Object.assign(this.profile, { ...newProfile(), settings: this.profile.settings });
      storeCode(null); // or the save code would bring it all back
      save();
      reset.setText(t("Progress erased"));
      this.resetArmed = false;
    });
    if (this.saveCodes) add(t("Save code: play on another device"), () => this.show("save"));
    if (TOUCH) {
      const controls = new MenuButton(this, this.layer, cx - 340, 672, 330, 84, t("Controls"), () => this.show("controls"), 28);
      const back = new MenuButton(this, this.layer, cx + 10, 672, 330, 84, t("Back"), () => this.back(), 28);
      if (visitLog) this.layer.add(this.add.text(cx, 771, note, textStyle(16, "#a1887f")).setOrigin(0.5));
      this.list = new ButtonList(this, [...buttons, controls, back, this.languageButton()]);
      return;
    }
    this.layer.add(this.add.text(left + w / 2, row(buttons.length) + 4, t("Up/Down to choose, Left/Right to change volume"), textStyle(15, "#a1887f")).setOrigin(0.5, 0));

    if (visitLog) this.layer.add(this.add.text(cx, 744, note, textStyle(14, "#a1887f")).setOrigin(0.5));

    const rx = cx + 40;
    this.layer.add(this.add.text(rx + 230, 170, t("Controls"), textStyle(28, "#ffe082", { fontStyle: "bold" })).setOrigin(0.5, 0));
    this.listControls(rx, 230, 70, 20);
    const back = new MenuButton(this, this.layer, cx - 150, 680, 300, 54, t("Back"), () => this.back());
    this.list = new ButtonList(this, [...buttons, back, this.languageButton()]);
  }

  /** At the top right of the options, where it's found without reading. */
  private languageButton(): MenuButton {
    const cx = UI_WIDTH / 2;
    const at = forTouch({ x: cx + 388, y: 34, w: 236, h: 80, size: 26, r: 17 }, { x: cx + 344, y: 78, w: 196, h: 52, size: 22, r: 13 });
    const button = new MenuButton(this, this.layer, at.x, at.y, at.w, at.h, LANGUAGES.find((l) => l.id === language)!.name, () => this.show("language"), at.size, undefined, at.r * 2 + 8);
    this.layer.add(globe(this, at.x + at.r + 18, at.y + at.h / 2, at.r));
    return button;
  }

  private languages(): void {
    const cx = UI_WIDTH / 2;
    const at = forTouch({ y: 110, h: 590, title: 176, first: 244, step: 100, bw: 440, bh: 84, size: 32 }, { y: 150, h: 500, title: 216, first: 274, step: 76, bw: 380, bh: 58, size: 26 });
    this.layer.add(panel(this, cx - at.bw / 2 - 90, at.y, at.bw + 180, at.h, 0.95));
    this.layer.add(this.add.text(cx, at.title, t("Language"), titleStyle(50)).setOrigin(0.5));
    const buttons = LANGUAGES.map(({ id, name }, i) => new MenuButton(this, this.layer, cx - at.bw / 2, at.first + i * at.step, at.bw, at.bh, id === language ? `✓  ${name}` : name, () => this.speak(id), at.size));
    const below = at.first + LANGUAGES.length * at.step;
    if (this.data_.run) this.layer.add(this.add.text(cx, below + 10, t("Your run is saved: go on from the start screen."), textStyle(forTouch(24, 18), "#d7ccc8")).setOrigin(0.5));
    buttons.push(new MenuButton(this, this.layer, cx - 130, below + forTouch(40, 36), 260, forTouch(80, 54), t("Back"), () => this.back(), forTouch(28, 22)));
    this.list = new ButtonList(this, buttons);
    this.list.focus(LANGUAGES.findIndex((l) => l.id === language));
  }

  /** The whole page starts again in another language. */
  private speak(id: Language): void {
    if (id === language) return this.back();
    this.tracker.flush();
    chooseLanguage(id);
  }

  private listControls(x: number, y: number, step: number, size: number): void {
    CONTROLS.forEach(([keys, what], i) => {
      this.layer.add(this.add.text(x, y + i * step, keys, textStyle(size, "#ffe0b2", { fontStyle: "bold" })));
      this.layer.add(this.add.text(x, y + i * step + size * 1.4, what, textStyle(size - 2, "#f3e5c0")));
    });
  }

  /** Phones: the controls on a page of their own. */
  private controls(): void {
    const cx = UI_WIDTH / 2;
    this.layer.add(panel(this, cx - 480, 24, 960, 762, 0.92));
    this.layer.add(this.add.text(cx, 76, t("Controls"), titleStyle(54)).setOrigin(0.5));
    this.listControls(cx - 360, 128, 88, 28);
    this.list = new ButtonList(this, [new MenuButton(this, this.layer, cx - 165, 672, 330, 84, t("Back"), () => this.back(), 28)]);
  }

  /** Undefined when the server has nowhere to keep saves. */
  private get visitLog(): VisitLog | undefined {
    return this.registry.get("visitLog") as VisitLog | undefined;
  }

  private get saveCodes(): SaveCodes | undefined {
    return this.registry.get("saveCodes") as SaveCodes | undefined;
  }

  private saveCode(): void {
    const cx = UI_WIDTH / 2;
    const saves = this.saveCodes!;
    const { code } = saves;
    const top = code ? 440 : 320;
    this.layer.add(panel(this, cx - 400, 90, 800, top + forTouch(150, 230), 0.95));
    this.layer.add(this.add.text(cx, 146, t("Save code"), titleStyle(50)).setOrigin(0.5));
    const about = code
      ? t("Enter this code on another device to go on there with your achievements, the items you found and your run. This browser keeps it up to date after every level.")
      : t("Get a code to go on with your achievements, the items you found and your run on another device. No account needed.");
    this.layer.add(this.add.text(cx, forTouch(180, 190), about, textStyle(forTouch(25, 20), "#f3e5c0", { align: "center", wordWrap: { width: forTouch(740, 700) } })).setOrigin(0.5, 0));
    if (code) {
      this.layer.add(this.add.text(cx, 324, showCode(code), textStyle(60, "#ffe082", { fontStyle: "bold", fontFamily: "monospace" })).setOrigin(0.5));
      this.layer.add(this.add.text(cx, 376, t("Keep it to yourself: whoever has it can load your progress."), textStyle(forTouch(22, 17), "#bcaaa4")).setOrigin(0.5));
    }
    this.layer.add(this.add.text(cx, top - 28, this.note, textStyle(forTouch(24, 20), "#a5d6a7")).setOrigin(0.5));
    const items: [string, () => void][] = [[t(code ? "Save now" : "Get a save code"), () => void this.useCode(t("Saved."), () => saves.save())]];
    if (code && navigator.clipboard) items.push([t("Copy the code"), () => void this.useCode(t("Copied."), () => navigator.clipboard.writeText(showCode(code)))]);
    // Only from the title: loading replaces the run that's being played.
    if (!this.data_.run) items.push([t("Enter a code"), () => void this.enterCode()]);
    items.push([t("Back"), () => this.back()]);
    const at = (i: number) => (TOUCH ? ([cx - 370 + (i % 2) * 375, top + Math.floor(i / 2) * 100, 365, 84, 28] as const) : ([cx - 190, top + i * 66, 380, 54, 24] as const));
    this.list = new ButtonList(this, items.map(([label, fn], i) => {
      const [x, y, w, h, size] = at(i);
      return new MenuButton(this, this.layer, x, y, w, h, label, fn, size);
    }));
  }

  /** Do something with the save code and say how it went. True if it worked. */
  private async useCode(done: string, work: () => Promise<unknown>): Promise<boolean> {
    let worked = false;
    try {
      await work();
      worked = true;
      this.note = done;
    } catch (e) {
      this.note = t(e instanceof ApiError && e.status === 404 ? "There's no save with that code." : "That didn't work. Try again in a moment.");
    }
    if (this.scene.isActive() && this.view === "save") this.show("save");
    this.note = "";
    return worked;
  }

  private async enterCode(): Promise<void> {
    const typed = await askText(t("Enter your save code"), t("Load"), 12);
    if (typed === null) return;
    const code = tidyCode(typed);
    const worked = await this.useCode(t("Loaded."), () => (code ? this.saveCodes!.load(code) : Promise.reject(new ApiError("not a code", 404))));
    if (!worked) return;
    this.list?.destroy();
    sound.duck(false);
    this.scene.stop();
    this.scene.get("BootScene").scene.restart(); // the title shows the run and achievements it brought
  }

  private backButton(): void {
    const label = this.data_.run && this.data_.view === this.view ? t("Dig on") : t("Back");
    const b = TOUCH ? new MenuButton(this, this.layer, UI_WIDTH - 236, 18, 216, 80, label, () => this.back(), 28) : new MenuButton(this, this.layer, UI_WIDTH - 200, 30, 170, 48, label, () => this.back(), 22);
    this.list = new ButtonList(this, [b]);
  }

  private back(): void {
    if (this.data_.view && this.data_.view === this.view) this.close();
    else if (this.view === "save" || this.view === "controls" || this.view === "language") this.show("options");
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
