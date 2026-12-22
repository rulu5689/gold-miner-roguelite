import Phaser from "phaser";
import { sound } from "./audio/sound";
import { GAME_HEIGHT, GAME_WIDTH } from "./config";
import { BootScene } from "./scenes/BootScene";
import { GameScene } from "./scenes/GameScene";
import { LevelEndScene } from "./scenes/LevelEndScene";
import { PauseScene } from "./scenes/PauseScene";
import { PracticeScene } from "./scenes/PracticeScene";
import { ToastScene } from "./scenes/ToastScene";
import { UpgradeScene } from "./scenes/UpgradeScene";

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: "game",
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  backgroundColor: "#0b0603",
  antialias: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  // ToastScene last so achievement toasts draw over everything, the pause menu included.
  scene: [BootScene, GameScene, LevelEndScene, UpgradeScene, PracticeScene, PauseScene, ToastScene],
});

// Development only: lets you inspect the game and its sound from the browser console (window.game, window.sound).
if (import.meta.env.DEV) Object.assign(window as unknown as Record<string, unknown>, { game, sound });
