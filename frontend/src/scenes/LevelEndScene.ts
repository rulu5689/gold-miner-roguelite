import Phaser from "phaser";
import type { LevelResult } from "../game/types";
import { backdrop, uiCamera, panel, textStyle, titleStyle } from "../ui/style";

export class LevelEndScene extends Phaser.Scene {
  constructor() {
    super("LevelEndScene");
  }

  create({ run, passed, money, target, shrine_trinket, heirloom }: LevelResult): void {
    const { width, height } = uiCamera(this);
    backdrop(this, 0.6);
    this.cameras.main.fadeIn(250, 0, 0, 0);

    const pw = 640;
    const ph = 400;
    panel(this, width / 2 - pw / 2, height / 2 - ph / 2, pw, ph, 0.9);

    const heading = passed ? `Level ${run.level - 1} complete!` : "Game Over";
    const title = this.add.text(width / 2, height / 2 - 100, heading, titleStyle(58, passed ? "#ffd54f" : "#ff8a80")).setOrigin(0.5).setScale(0.6);
    this.tweens.add({ targets: title, scale: 1, duration: 350, ease: "Back.out" });

    this.add.text(width / 2, height / 2 - 20, `$${money}  of  $${target}`, textStyle(34, "#fff3d6", { fontStyle: "bold" })).setOrigin(0.5);

    // How far past (or short of) the target the level ended
    const share = Math.min(1, money / Math.max(1, target));
    const bar = this.add.graphics();
    const bx = width / 2 - 240;
    const by = height / 2 + 25;
    bar.fillStyle(0x000000, 0.5).fillRoundedRect(bx, by, 480, 18, 9);
    bar.fillStyle(passed ? 0x66bb6a : 0xef5350).fillRoundedRect(bx, by, Math.max(18, 480 * share), 18, 9);
    const extras: { text: string; color: string }[] = [];
    if (passed && money > target) extras.push({ text: `+$${money - target} carried over`, color: "#a5d6a7" });
    if (shrine_trinket) extras.push({ text: `Tithe Shrine gave you ${shrine_trinket.name}!`, color: "#e1bee7" });
    if (heirloom > 0) extras.push({ text: `Family Heirloom: +${Math.round(heirloom * 100)}% to all values`, color: "#ffe082" });
    extras.forEach(({ text, color }, i) => this.add.text(width / 2, by + 40 + i * 26, text, textStyle(20, color)).setOrigin(0.5));

    const prompt = this.add
      .text(width / 2, height / 2 + 168, passed ? "Press SPACE or click to continue" : "Press SPACE or click to try again", textStyle(24))
      .setOrigin(0.5);
    this.tweens.add({ targets: prompt, alpha: 0.35, duration: 700, yoyo: true, repeat: -1 });

    let done = false;
    const next = () => {
      if (done) return;
      done = true;
      if (passed) this.scene.start(run.status === "choosing_upgrade" ? "UpgradeScene" : "GameScene", run);
      else this.scene.start("BootScene");
    };
    // Short delay so a key held at the end of the level doesn't skip this screen.
    this.time.delayedCall(400, () => {
      this.input.keyboard?.once("keydown-SPACE", next);
      this.input.once("pointerdown", next);
    });
  }
}
