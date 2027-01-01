import Phaser from "phaser";
import { fetchAchievements, fetchLevelPlan, fetchMinerals, fetchBosses, fetchThemes, fetchTransformations, fetchTrinkets, fetchUpgrades } from "../api/content";
import { ApiError } from "../api/client";
import { GameApi } from "../api/game";
import { PlayApi } from "../api/play";
import { PlayerApi } from "../api/player";
import { checkBackendHealth } from "../api/health";
import { BoardImage } from "../art/plates";
import { paintAhead, paintItems, paintLevel, workThrough } from "../art/preload";
import { Slices } from "../art/slices";
import { ART_SCALE, mineralTexture, SHAPE_VARIANTS } from "../art/textures";
import { TitleShow } from "../components/titleShow";
import { API_BASE_URL, IS_DEV, UI_HEIGHT, UI_SCALE, UI_WIDTH } from "../config";
import { sound } from "../audio/sound";
import { AchievementTracker } from "../game/achievements";
import { runsWon } from "../game/ending";
import { asksForPrivacy, loadPlayer, VisitLog, watchPlayer } from "../game/visitLog";
import { GROUND_Y } from "../game/layout";
import { browserStore, loadProfile, PROFILE_KEY, saveProfile } from "../game/profile";
import { arrival, luggage } from "../game/homeScreen";
import { SaveCodes } from "../game/saveCode";
import { continueWith, loadSavedRun, storeSavedRun, type SavedRun } from "../game/savedRun";
import type { Mineral } from "../game/types";
import { isDense, language, LANGUAGES, t } from "../i18n";
import type { ToastScene } from "./ToastScene";
import { FULL_SCREEN_W, fullScreenButton } from "../ui/fullScreenButton";
import { globe } from "../ui/globe";
import { askForCode, bringAlong, isSettled, offerHomeGuide, settle, welcomeAboard } from "../ui/homeGuide";
import { medal } from "../ui/icon";
import { MenuButton } from "../ui/menu";
import { isApp } from "../ui/sideways";
import { backendStatusLabel } from "../ui/statusText";
import { backdrop, uiCamera, textStyle } from "../ui/style";
import { forTouch, TOUCH } from "../ui/touch";
import { leaveWith, nextScene } from "./flow";

type MenuItem = [label: string, key: string, onPress: (button: MenuButton) => void];

/** Can't reach the backend: try again this often. */
const RETRY_MS = 2500;
/** Loading usually takes less: from here on it's the server that isn't answering. */
const LONG_MS = 4000;
/** Painting ahead on the title screen: time per frame, ms (nothing much moves there yet). */
const PAINT_MS = 12;

/** The backend doesn't have it (any more), as opposed to being out of reach. */
const isGone = (e: unknown): boolean => e instanceof ApiError && e.status === 404;

/** The run this browser was in the middle of, where it is now, and its seed. */
interface GoingOn {
  saved: SavedRun;
  level: number;
  seed: number;
}

/** A thin gold bar that fills up from left to right (never back). */
class LoadingBar {
  private readonly g: Phaser.GameObjects.Graphics;
  private share = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly x: number,
    private readonly y: number,
    private readonly w = 320,
  ) {
    this.g = scene.add.graphics();
    this.set(0);
  }

  set(share: number): void {
    this.share = Math.min(1, Math.max(this.share, share));
    const { x, y, w } = this;
    this.g.clear().fillStyle(0x000000, 0.5).fillRoundedRect(x - w / 2, y, w, 12, 6);
    this.g.fillStyle(0xffca28).fillRoundedRect(x - w / 2 + 2, y + 2, Math.max(8, (w - 4) * this.share), 8, 4);
  }

  destroy(): void {
    this.g.destroy();
  }
}

export class BootScene extends Phaser.Scene {
  /** The next new run's seed: picked here, so its first level can be painted before it starts. */
  private nextSeed = 0;
  /** Opened from the home screen for the first time: what to say once the menu is there. */
  private greet: (() => void) | null = null;

  constructor() {
    super("BootScene");
  }

  create(): void {
    document.getElementById("loading")?.remove(); // index.html showed it until now
    const { width, height } = uiCamera(this);
    backdrop(this, 0.3);
    this.cameras.main.fadeIn(300, 0, 0, 0);
    this.nextSeed = Math.floor(Math.random() * 2 ** 31);

    new TitleShow(this, width / 2, 298, GROUND_Y / UI_SCALE);
    const sign = new BoardImage(this, width / 2 - 205, 432, 410, 46, "panel").image.setDepth(12);
    const label = this.add.text(width / 2 + 3, 455, t("A ROGUELITE GAME"), textStyle(24, "#ffe0b2", { fontStyle: "bold", letterSpacing: isDense ? 5 : 7 })).setOrigin(0.5).setDepth(12);
    for (const part of [sign, label]) this.tweens.add({ targets: part, alpha: { from: 0, to: 1 }, duration: 500 });

    const prompt = this.add.text(width / 2, height / 2 + 232, t("Loading..."), textStyle(30, "#ffffff", { fontStyle: "bold" })).setOrigin(0.5);
    void this.open(prompt);
  }

  /** Load everything (however long it takes the server to be there), paint what the levels need, then show the menu. */
  private async open(prompt: Phaser.GameObjects.Text): Promise<void> {
    const status = IS_DEV ? this.add.text(16, UI_HEIGHT - 14, backendStatusLabel("checking"), textStyle(15, "#bdbdbd")).setOrigin(0, 1) : null;
    const bar = new LoadingBar(this, UI_WIDTH / 2, UI_HEIGHT / 2 + 268);
    for (;;) {
      const fetched = this.fetchAll((share) => bar.set(0.4 * share));
      const long = setTimeout(() => prompt.active && prompt.setText(t("Waiting for the game server...")), LONG_MS);
      if (status) void checkBackendHealth(API_BASE_URL).then((s) => status.active && status.setText(backendStatusLabel(s)).setColor(s === "connected" ? "#a5d6a7" : "#ff8a80"));
      try {
        const going = await fetched.finally(() => clearTimeout(long));
        if (!this.scene.isActive()) return;
        prompt.setText(t("Loading...")).setColor("#ffffff");
        await this.paintAll(going, (share) => bar.set(0.4 + 0.6 * share));
        bar.destroy();
        status?.destroy();
        this.showMenu(going, prompt);
        return;
      } catch {
        if (!this.scene.isActive()) return;
        prompt.setText(IS_DEV ? "Start the backend: this page is waiting for it" : t("Can't reach the game server. Trying again...")).setColor("#ffcc80");
        await new Promise((done) => setTimeout(done, RETRY_MS));
        if (!this.scene.isActive()) return;
      }
    }
  }

  /** The items of every level, and the scenery of the one that's about to start. */
  private async paintAll(going: GoingOn | null, onProgress: (share: number) => void): Promise<void> {
    const minerals = this.registry.get("minerals") as Mineral[];
    const total = minerals.length * SHAPE_VARIANTS;
    await workThrough(this, new Slices(paintItems(this, minerals)), PAINT_MS, { hurry: true, onFrame: (steps) => onProgress(steps / total) });
    const next = going ?? { seed: this.nextSeed, level: 1 };
    await workThrough(this, new Slices(paintLevel(this, next)), PAINT_MS, { hurry: true });
  }

  /** A row of treasure (and trouble) under the title, gently bobbing. */
  private showcase(minerals: Mineral[]): void {
    const { width, height } = { width: UI_WIDTH, height: UI_HEIGHT };
    const ids = ["gold_small", "gold_medium", "diamond", "gold_large", "ruby", "gold_chest", "rock_large", "tnt_barrel"];
    const shown = ids.map((id) => minerals.find((m) => m.id === id)).filter((m): m is Mineral => m !== undefined);
    const gap = 110;
    shown.forEach((m, i) => {
      const x = width / 2 + (i - (shown.length - 1) / 2) * gap;
      const y = height / 2 + 146;
      const img = this.add.image(x, y, mineralTexture(this, m, i)).setScale((1 / ART_SCALE) * 1.3).setAlpha(0);
      this.tweens.add({ targets: img, alpha: 1, delay: i * 70, duration: 300 });
      this.tweens.add({ targets: img, y: y - 8, duration: 1200 + i * 90, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    });
  }

  /** The game's content, the player's achievements and the run they were in the middle of. Fails if the backend can't be reached. */
  private async fetchAll(onProgress: (share: number) => void): Promise<GoingOn | null> {
    const api = new GameApi(API_BASE_URL);
    this.registry.set("api", api);
    const data: Record<string, (url: string) => Promise<unknown>> = {
      minerals: fetchMinerals, upgrades: fetchUpgrades, trinkets: fetchTrinkets, transformations: fetchTransformations, bosses: fetchBosses, levels: fetchLevelPlan,
      ...(IS_DEV && { themes: fetchThemes }), // for Practice
    };
    let loaded = 0;
    const total = Object.keys(data).length + 1;
    const count = () => onProgress(++loaded / total);
    const load = async ([key, get]: [string, (url: string) => Promise<unknown>]) => {
      if (!this.registry.has(key)) this.registry.set(key, await get(API_BASE_URL)); // once per visit
      count();
    };
    const player = async () => {
      await this.addTracker();
      const going = await this.findSavedRun(api);
      count();
      return going;
    };
    const [going] = await Promise.all([player(), ...Object.entries(data).map(load)]);
    if (!this.scene.isActive("ToastScene")) this.scene.launch("ToastScene");
    // Sound uses Phaser's AudioContext, which Phaser unlocks on the first click or key press.
    const settings = (this.registry.get("tracker") as AchievementTracker).profile.settings;
    sound.attach("context" in this.sound ? (this.sound as Phaser.Sound.WebAudioSoundManager).context : null);
    sound.setVolumes({ master: settings.masterVolume, music: settings.musicVolume, sfx: settings.sfxVolume });
    return going;
  }

  private showMenu(going: GoingOn | null, prompt: Phaser.GameObjects.Text): void {
    const api = this.registry.get("api") as GameApi;
    this.showcase(this.registry.get("minerals") as Mineral[]);
    const corner = this.add.container(0, 0);
    fullScreenButton(this, corner);
    paintAhead(this, going ?? { seed: this.nextSeed, level: 1 }); // the pictures of items: not needed to start

    prompt.setText(
      going
        ? `${t(forTouch("Tap to continue", "Press SPACE or click to continue"))}   ·   ${t("Level {n}", { n: going.level })}`
        : t(forTouch("Tap to start", "Press SPACE or click to start")),
    );
    const saved = going?.saved ?? null;
    const tracker = this.registry.get("tracker") as AchievementTracker;
    const open = (view: "items" | "achievements" | "options" | "language") => {
      this.scene.pause();
      this.scene.launch("PauseScene", { view });
    };
    let sure = false;
    const newRun = (button: MenuButton) => {
      if (sure) return void start(null);
      sure = true;
      button.setText(t("Give up level {n}?", { n: going?.level ?? 1 }));
    };
    this.addMenu([
      ...(saved ? [[t("New run"), "N", newRun] as MenuItem] : []),
      ...(IS_DEV ? [["Practice", "P", () => this.scene.start("PracticeScene")] as MenuItem] : []),
      [t("Items"), "I", () => open("items")],
      [`${t("Achievements")} ${tracker.unlockedIds().length}/${tracker.definitions.length}`, "A", () => open("achievements")],
      [t("Options"), "O", () => open("options")],
    ]);
    this.languageButton(corner, () => open("language"));
    const won = runsWon(tracker.profile);
    if (won > 0) {
      corner.add(medal(this, "trophy", 46, 44, 27, 0xffc933));
      corner.add(this.add.text(84, 44, t("Runs won: {n}", { n: won }), textStyle(22, "#ffe082", { fontStyle: "bold" })).setOrigin(0, 0.5));
    }
    if (this.registry.has("visitLog") && tracker.profile.settings.playStats && !loadPlayer()) {
      const note = t("The game counts how long and how far people play, under a random number: no names, no addresses. You can switch it off in Options.");
      this.add.text(UI_WIDTH / 2, forTouch(682, 690), note, textStyle(forTouch(20, 16), "#d9c8ae")).setOrigin(0.5);
    }
    this.tweens.add({ targets: prompt, alpha: 0.35, duration: 700, yoyo: true, repeat: -1 });
    if (this.greet) this.greet();
    else if (!isApp()) offerHomeGuide();
    this.greet = null;
    let starting = false;
    const start = async (from: SavedRun | null) => {
      if (starting) return;
      starting = true;
      try {
        if (from) {
          const run = await leaveWith(this, () => api.resumeRun(from.run_id));
          tracker.continueRun(from);
          this.scene.start(nextScene(run), continueWith(run, from));
          return;
        }
        const run = await leaveWith(this, () => api.createRun(this.nextSeed, tracker.unlockedIds()));
        tracker.startRun();
        this.scene.start("GameScene", run);
      } catch (e) {
        starting = false;
        if (from && isGone(e)) {
          storeSavedRun(null);
          this.scene.restart();
          return;
        }
        prompt.setText(IS_DEV ? "Could not start a run. Is the backend running?" : t("Could not start a run. Try again in a moment.")).setColor("#ff8a80");
      }
    };
    this.input.keyboard?.on("keydown-SPACE", () => void start(saved));
    // Anywhere but a button starts or continues a run.
    this.input.on("pointerdown", (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length === 0) void start(saved);
    });
  }

  /** One achievement tracker for the whole session; the profile (unlocks, lifetime stats) lives in browser storage. */
  private async addTracker(): Promise<void> {
    if (this.registry.get("tracker")) return;
    const player = new PlayerApi(API_BASE_URL);
    const [achievements, savesKept] = await Promise.all([fetchAchievements(API_BASE_URL), player.available()]);
    const isNew = browserStore()?.getItem(PROFILE_KEY) == null;
    const toasts = () => this.scene.get("ToastScene") as ToastScene;
    const profile = loadProfile();
    if (isNew && asksForPrivacy()) profile.settings.playStats = false;
    const tracker = new AchievementTracker(achievements, profile, (p) => saveProfile(p), (a) => toasts().show(a));
    this.registry.set("tracker", tracker);
    if (!savesKept) return;
    const play = new PlayApi(API_BASE_URL);
    const log = new VisitLog({ wanted: () => tracker.profile.settings.playStats, send: (visit) => play.record(visit), forget: (id) => play.forget(id), device: TOUCH ? "touch" : "desktop", language });
    this.registry.set("visitLog", log);
    watchPlayer(log);
    const saves = new SaveCodes(player, tracker.profile, () => tracker.flush());
    this.registry.set("saveCodes", saves);
    const what = () => luggage(tracker.profile, loadSavedRun());
    bringAlong({ what, pack: () => saves.save() });
    await this.arrive(saves, what);
    await saves.catchUp();
  }

  /** On a home screen the game has storage of its own: the first time there, bring the player's progress in. */
  private async arrive(saves: SaveCodes, what: () => string | null): Promise<void> {
    const load = (code: string) =>
      saves.load(code).then(
        () => "loaded" as const,
        (e) => (isGone(e) ? "unknown" : "failed"),
      );
    const how = arrival(location.search, isApp(), { settled: isSettled(), code: saves.code, progress: what() !== null });
    if (how === "ask") this.greet = () => askForCode(load, () => this.scene.restart());
    if (how === null || how === "ask") return;
    if ((await load(how.bring)) !== "loaded") return; // out of reach: it tries again next time
    settle();
    const brought = what();
    if (brought) this.greet = () => welcomeAboard(brought);
  }

  /** The run this browser was in the middle of, if the backend still has it. */
  private async findSavedRun(api: GameApi): Promise<GoingOn | null> {
    const saved = loadSavedRun();
    if (!saved) return null;
    try {
      const run = await api.getRun(saved.run_id);
      if (run.status !== "game_over") return { saved, level: run.level, seed: run.seed };
    } catch (e) {
      if (!isGone(e)) return { saved, level: saved.level, seed: this.nextSeed }; // can't tell right now: offer it, and try again when it's picked
    }
    storeSavedRun(null);
    return null;
  }

  /** At the top right (on a phone beside the full screen button): the language, in that language. */
  private languageButton(corner: Phaser.GameObjects.Container, onPress: () => void): void {
    const [w, h, r] = forTouch([204, 72, 16], [172, 48, 12]);
    const x = UI_WIDTH - 18 - w - (TOUCH && !isApp() ? FULL_SCREEN_W + 14 : 0);
    const button = new MenuButton(this, corner, x, 18, w, h, LANGUAGES.find((l) => l.id === language)!.name, onPress, forTouch(24, 20), undefined, r * 2 + 8);
    corner.add(globe(this, x + r + 17, 18 + h / 2, r));
    button.zone.on("pointerover", () => button.setFocus(true));
    button.zone.on("pointerout", () => button.setFocus(false));
    this.input.keyboard?.on("keydown-L", onPress);
  }

  /** The row of buttons along the bottom; each one has a key too. */
  private addMenu(items: MenuItem[]): void {
    const w = items.length > 4 ? 256 : 300;
    const h = forTouch(76, 54);
    const gap = 22;
    const left = (UI_WIDTH - items.length * w - (items.length - 1) * gap) / 2;
    const layer = this.add.container(0, 0);
    items.forEach(([label, key, onPress], i) => {
      const press = () => onPress(button);
      const button: MenuButton = new MenuButton(this, layer, left + i * (w + gap), UI_HEIGHT - 24 - h, w, h, forTouch(label, `${label}  (${key})`), press, w < 300 ? 19 : 22);
      button.zone.on("pointerover", () => button.setFocus(true));
      button.zone.on("pointerout", () => button.setFocus(false));
      this.input.keyboard?.on(`keydown-${key}`, press);
    });
  }
}
