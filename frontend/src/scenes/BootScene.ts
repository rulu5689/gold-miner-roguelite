import Phaser from "phaser";
import { fetchAchievements, fetchLevelPlan, fetchMinerals, fetchBosses, fetchThemes, fetchTransformations, fetchTrinkets, fetchUpgrades } from "../api/content";
import { GameApi } from "../api/game";
import { checkBackendHealth } from "../api/health";
import { ART_SCALE, mineralTexture } from "../art/textures";
import { API_BASE_URL, IS_DEV } from "../config";
import { sound } from "../audio/sound";
import { AchievementTracker } from "../game/achievements";
import { loadProfile, saveProfile } from "../game/profile";
import type { Mineral } from "../game/types";
import type { ToastScene } from "./ToastScene";
import { backendStatusLabel } from "../ui/statusText";
import { backdrop, uiCamera, textStyle, titleStyle } from "../ui/style";
import { GAME_TITLE, UI_HEIGHT, UI_WIDTH } from "../config";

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

    try {
      this.registry.set("minerals", await fetchMinerals(API_BASE_URL));
      this.registry.set("upgrades", await fetchUpgrades(API_BASE_URL));
      this.registry.set("trinkets", await fetchTrinkets(API_BASE_URL));
      this.registry.set("transformations", await fetchTransformations(API_BASE_URL));
      this.registry.set("themes", await fetchThemes(API_BASE_URL));
      this.registry.set("bosses", await fetchBosses(API_BASE_URL));
      this.registry.set("levels", await fetchLevelPlan(API_BASE_URL));
      if (!this.registry.get("tracker")) {
        // One tracker for the whole session; the profile (unlocks, lifetime stats) lives in browser storage.
        const toasts = () => this.scene.get("ToastScene") as ToastScene;
        const tracker = new AchievementTracker(await fetchAchievements(API_BASE_URL), loadProfile(), (p) => saveProfile(p), (a) => toasts().show(a));
        this.registry.set("tracker", tracker);
      }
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

    prompt.setText("Press SPACE or click to start");
    const api = new GameApi(API_BASE_URL);
    const tracker = this.registry.get("tracker") as AchievementTracker;
    const hint = `P  Practice a level      I  Items      A  Achievements ${tracker.unlockedIds().length}/${tracker.definitions.length}      Esc  pause in game`;
    this.add.text(UI_WIDTH / 2, UI_HEIGHT - 50, hint, textStyle(20, "#d7ccc8")).setOrigin(0.5);
    const openCollection = (view: "items" | "achievements") => {
      this.scene.pause();
      this.scene.launch("PauseScene", { view });
    };
    this.input.keyboard?.on("keydown-I", () => openCollection("items"));
    this.input.keyboard?.on("keydown-A", () => openCollection("achievements"));
    this.input.keyboard?.on("keydown-P", () => {
      this.registry.set("api", api);
      this.scene.start("PracticeScene");
    });
    this.tweens.add({ targets: prompt, alpha: 0.35, duration: 700, yoyo: true, repeat: -1 });
    this.registry.set("api", api);
    let starting = false;
    const start = async () => {
      if (starting) return;
      starting = true;
      try {
        const run = await api.createRun(undefined, tracker.unlockedIds());
        tracker.startRun();
        this.scene.start("GameScene", run);
      } catch {
        starting = false;
        prompt.setText(IS_DEV ? "Could not start a run. Is the backend running?" : "Could not start a run. Try again in a moment.").setColor("#ff8a80");
      }
    };
    this.input.keyboard?.on("keydown-SPACE", start);
    this.input.on("pointerdown", start);
  }
}
