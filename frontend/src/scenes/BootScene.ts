import Phaser from "phaser";
import { fetchAchievements, fetchLevelPlan, fetchMinerals, fetchBosses, fetchThemes, fetchTransformations, fetchTrinkets, fetchUpgrades } from "../api/content";
import { ApiError } from "../api/client";
import { GameApi } from "../api/game";
import { PlayerApi } from "../api/player";
import { checkBackendHealth } from "../api/health";
import { ART_SCALE, mineralTexture } from "../art/textures";
import { API_BASE_URL, IS_DEV } from "../config";
import { sound } from "../audio/sound";
import { AchievementTracker } from "../game/achievements";
import { loadProfile, saveProfile } from "../game/profile";
import { SaveCodes } from "../game/saveCode";
import { continueWith, loadSavedRun, storeSavedRun, type SavedRun } from "../game/savedRun";
import type { Mineral } from "../game/types";
import type { ToastScene } from "./ToastScene";
import { MenuButton } from "../ui/menu";
import { backendStatusLabel } from "../ui/statusText";
import { backdrop, uiCamera, textStyle, titleStyle } from "../ui/style";
import { forTouch } from "../ui/touch";
import { GAME_TITLE, UI_HEIGHT, UI_WIDTH } from "../config";

type MenuItem = [label: string, key: string, onPress: (button: MenuButton) => void];

/** The backend doesn't have it (any more), as opposed to being out of reach. */
const isGone = (e: unknown): boolean => e instanceof ApiError && e.status === 404;

export class BootScene extends Phaser.Scene {
  constructor() {
    super("BootScene");
  }

  create(): void {
    const { width, height } = uiCamera(this);
    backdrop(this, 0.45);
    this.cameras.main.fadeIn(300, 0, 0, 0);

    const title = this.add.text(width / 2, height / 2 - 150, GAME_TITLE, titleStyle(96)).setOrigin(0.5);
    this.add.text(width / 2, height / 2 - 70, "ROGUELITE", textStyle(40, "#ffe0b2", { fontStyle: "bold", letterSpacing: 12 })).setOrigin(0.5);
    this.tweens.add({ targets: title, y: title.y - 6, duration: 1600, yoyo: true, repeat: -1, ease: "Sine.inOut" });

    if (IS_DEV) this.add.text(width / 2, height / 2 + 120, "Frontend running", textStyle(22, "#e8e0d0")).setOrigin(0.5);
    const backendText = this.add.text(width / 2, height / 2 + 155, IS_DEV ? backendStatusLabel("checking") : "Loading...", textStyle(22, "#bdbdbd")).setOrigin(0.5);
    const prompt = this.add.text(width / 2, height / 2 + 230, "", textStyle(30, "#ffffff", { fontStyle: "bold" })).setOrigin(0.5);

    void this.connect(backendText, prompt);
  }

  /** A row of treasure (and trouble) under the title, gently bobbing. */
  private showcase(minerals: Mineral[]): void {
    const { width, height } = { width: UI_WIDTH, height: UI_HEIGHT };
    const ids = ["gold_small", "gold_medium", "diamond", "gold_large", "ruby", "gold_chest", "rock_large", "tnt_barrel"];
    const shown = ids.map((id) => minerals.find((m) => m.id === id)).filter((m): m is Mineral => m !== undefined);
    const gap = 110;
    shown.forEach((m, i) => {
      const x = width / 2 + (i - (shown.length - 1) / 2) * gap;
      const y = height / 2 + 30;
      const img = this.add.image(x, y, mineralTexture(this, m, i)).setScale((1 / ART_SCALE) * 1.3).setAlpha(0);
      this.tweens.add({ targets: img, alpha: 1, delay: i * 70, duration: 300 });
      this.tweens.add({ targets: img, y: y - 8, duration: 1200 + i * 90, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    });
  }

  private async connect(backendText: Phaser.GameObjects.Text, prompt: Phaser.GameObjects.Text): Promise<void> {
    const status = await checkBackendHealth(API_BASE_URL);
    backendText.setText(IS_DEV ? backendStatusLabel(status) : "");
    backendText.setColor(status === "connected" ? "#a5d6a7" : "#ff8a80");
    if (status !== "connected") {
      prompt.setText(IS_DEV ? "Start the backend, then refresh this page" : "Can't reach the game server. Refresh the page in a minute.").setColor("#ff8a80");
      return;
    }

    const api = new GameApi(API_BASE_URL);
    this.registry.set("api", api);
    let going: { saved: SavedRun; level: number } | null = null;
    try {
      const data = { minerals: fetchMinerals, upgrades: fetchUpgrades, trinkets: fetchTrinkets, transformations: fetchTransformations, themes: fetchThemes, bosses: fetchBosses, levels: fetchLevelPlan };
      const load = async ([key, get]: [string, (url: string) => Promise<unknown>]) => this.registry.set(key, await get(API_BASE_URL));
      [going] = await Promise.all([this.addTracker().then(() => this.findSavedRun(api)), ...Object.entries(data).map(load)]);
      if (!this.scene.isActive("ToastScene")) this.scene.launch("ToastScene");
      // Sound uses Phaser's AudioContext, which Phaser unlocks on the first click or key press.
      const settings = (this.registry.get("tracker") as AchievementTracker).profile.settings;
      sound.attach("context" in this.sound ? (this.sound as Phaser.Sound.WebAudioSoundManager).context : null);
      sound.setVolumes({ master: settings.masterVolume, music: settings.musicVolume, sfx: settings.sfxVolume });
    } catch {
      prompt.setText(IS_DEV ? "Could not load game data from the backend" : "Could not load the game. Refresh the page to try again.").setColor("#ff8a80");
      return;
    }
    this.showcase(this.registry.get("minerals") as Mineral[]);

    const press = forTouch("Tap", "Press SPACE or click");
    prompt.setText(going ? `${press} to continue   ·   Level ${going.level}` : `${press} to start`);
    const saved = going?.saved ?? null;
    const tracker = this.registry.get("tracker") as AchievementTracker;
    const open = (view: "items" | "achievements" | "options") => {
      this.scene.pause();
      this.scene.launch("PauseScene", { view });
    };
    const practice = () => this.scene.start("PracticeScene");
    let sure = false;
    const newRun = (button: MenuButton) => {
      if (sure) return void start(null);
      sure = true;
      button.setText(`Give up level ${going?.level}?`);
    };
    this.addMenu([
      ...(saved ? [["New run", "N", newRun] as MenuItem] : []),
      ["Practice", "P", practice],
      ["Items", "I", () => open("items")],
      [`Achievements ${tracker.unlockedIds().length}/${tracker.definitions.length}`, "A", () => open("achievements")],
      ["Options", "O", () => open("options")],
    ]);
    this.tweens.add({ targets: prompt, alpha: 0.35, duration: 700, yoyo: true, repeat: -1 });
    let starting = false;
    const start = async (from: SavedRun | null) => {
      if (starting) return;
      starting = true;
      try {
        if (from) {
          const run = await api.resumeRun(from.run_id);
          tracker.continueRun(from);
          this.scene.start(run.status === "choosing_upgrade" ? "UpgradeScene" : "GameScene", continueWith(run, from));
          return;
        }
        const run = await api.createRun(undefined, tracker.unlockedIds());
        tracker.startRun();
        this.scene.start("GameScene", run);
      } catch (e) {
        starting = false;
        if (from && isGone(e)) {
          storeSavedRun(null);
          this.scene.restart();
          return;
        }
        prompt.setText(IS_DEV ? "Could not start a run. Is the backend running?" : "Could not start a run. Try again in a moment.").setColor("#ff8a80");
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
    const toasts = () => this.scene.get("ToastScene") as ToastScene;
    const tracker = new AchievementTracker(achievements, loadProfile(), (p) => saveProfile(p), (a) => toasts().show(a));
    this.registry.set("tracker", tracker);
    if (!savesKept) return;
    const saves = new SaveCodes(player, tracker.profile, () => tracker.flush());
    this.registry.set("saveCodes", saves);
    await saves.catchUp();
  }

  /** The run this browser was in the middle of, if the backend still has it. */
  private async findSavedRun(api: GameApi): Promise<{ saved: SavedRun; level: number } | null> {
    const saved = loadSavedRun();
    if (!saved) return null;
    try {
      const run = await api.getRun(saved.run_id);
      if (run.status !== "game_over") return { saved, level: run.level };
    } catch (e) {
      if (!isGone(e)) return { saved, level: saved.level }; // can't tell right now: offer it, and try again when it's picked
    }
    storeSavedRun(null);
    return null;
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
