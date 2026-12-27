import Phaser from "phaser";
import { checkBackendHealth } from "./api/health";
import { API_BASE_URL, IS_DEV } from "./config";
import { loadProfile } from "./game/profile";
import { BootScene } from "./scenes/BootScene";
import { GameScene } from "./scenes/GameScene";
import { LevelEndScene } from "./scenes/LevelEndScene";
import { MarketScene } from "./scenes/MarketScene";
import { PauseScene } from "./scenes/PauseScene";
import { PracticeScene } from "./scenes/PracticeScene";
import { ToastScene } from "./scenes/ToastScene";
import { UpgradeScene } from "./scenes/UpgradeScene";
import { canvasSize } from "./ui/screen";
import { attachGame, prepareScreen } from "./ui/sideways";
import { language } from "./i18n";

document.documentElement.lang = language; // which shapes of the letters Chinese and Japanese share
prepareScreen();

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  ...canvasSize(loadProfile().settings.graphics),
  backgroundColor: "#0b0603",
  antialias: true,
  // Phaser's smoothing counts every frame as at most 1/60 s for the first 120 frames (and again each time the
  // window gets the focus), so a browser drawing fewer frames than that plays the first seconds in slow motion.
  fps: { smoothStep: false },
  input: { activePointers: 3 }, // two thumbs: a second finger counts while the first is still down
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  // ToastScene last so achievement toasts draw over everything, the pause menu included.
  scene: [BootScene, GameScene, LevelEndScene, MarketScene, UpgradeScene, ...(IS_DEV ? [PracticeScene] : []), PauseScene, ToastScene],
});
attachGame(game);

// A server that has gone to sleep needs up to a minute to wake: that starts as soon as the player is back.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") void checkBackendHealth(API_BASE_URL);
});

// Development only: lets you inspect the game from the browser console (window.game).
if (import.meta.env.DEV) (window as unknown as { game: Phaser.Game }).game = game;
