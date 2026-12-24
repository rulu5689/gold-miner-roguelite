import Phaser from "phaser";
import { paintAhead } from "../art/preload";
import { sound } from "../audio/sound";
import { levelQuota } from "../game/practice";
import type { LevelPlan, LevelResult } from "../game/types";
import { MenuButton } from "../ui/menu";
import { backdrop, uiCamera, panel, textStyle, titleStyle } from "../ui/style";
import { forTouch } from "../ui/touch";

export class LevelEndScene extends Phaser.Scene {
  constructor() {
    super("LevelEndScene");
  }

  create({ run, passed, money, target, shrine_trinket, heirloom, boss_name, boss_defeated }: LevelResult): void {
    const { width, height } = uiCamera(this);
    backdrop(this, 0.6);
    this.cameras.main.fadeIn(250, 0, 0, 0);
    if (passed && !run.practice) paintAhead(this, run); // the next level's scenery
    if (passed) sound.levelPassed();
    else sound.gameOver();

    const pw = 640;
    const ph = 400;
    panel(this, width / 2 - pw / 2, height / 2 - ph / 2, pw, ph, 0.9);

    const heading = boss_name
      ? boss_defeated
        ? `${boss_name} defeated!`
        : `The ${boss_name} wins`
      : run.practice
      ? passed
        ? `Level ${run.level}: passed!`
        : `Level ${run.level}: not this time`
      : passed
        ? `Level ${run.level - 1} complete!`
        : "Game Over";
    const title = this.add.text(width / 2, height / 2 - 100, heading, titleStyle(58, passed ? "#ffd54f" : "#ff8a80")).setOrigin(0.5).setScale(0.6);
    const fits = Math.min(1, (pw - 80) / title.width); // boss names can be long
    this.tweens.add({ targets: title, scale: fits, duration: 350, ease: "Back.out" });

    // Practice: just this level (earned vs its quota); a run: the cumulative money vs target.
    const plan = this.registry.get("levels") as LevelPlan | undefined;
    const quota = run.practice && plan ? levelQuota(plan, run.level) : 0;
    const shown = quota ? { have: money - (target - quota), need: quota } : { have: money, need: target };
    const fmt = (n: number) => `$${Math.max(0, n).toLocaleString("en-US")}`;
    this.add
      .text(width / 2, height / 2 - 20, `${fmt(shown.have)}  of  ${fmt(shown.need)}${quota ? "  this level" : ""}`, textStyle(34, "#fff3d6", { fontStyle: "bold" }))
      .setOrigin(0.5);

    // How far past (or short of) the target the level ended
    // A beaten boss counts as reaching the target.
    const share = boss_defeated ? 1 : Math.min(1, Math.max(0, shown.have) / Math.max(1, shown.need));
    const bar = this.add.graphics();
    const bx = width / 2 - 240;
    const by = height / 2 + 25;
    bar.fillStyle(0x000000, 0.5).fillRoundedRect(bx, by, 480, 18, 9);
    bar.fillStyle(passed ? 0x66bb6a : 0xef5350).fillRoundedRect(bx, by, Math.max(18, 480 * share), 18, 9);
    const extras: { text: string; color: string }[] = [];
    if (passed && money > target) extras.push({ text: `+$${money - target} carried over`, color: "#a5d6a7" });
    if (boss_defeated && money < target) extras.push({ text: "Beating the boss covers the target", color: "#a5d6a7" });
    if (boss_name && !boss_defeated) extras.push({ text: "Only beating the boss wins a boss level", color: "#ffab91" });
    if (shrine_trinket) extras.push({ text: `Tithe Shrine gave you ${shrine_trinket.name}!${run.equipped.includes(shrine_trinket.id) ? "" : " It's in your bag."}`, color: "#e1bee7" });
    if (heirloom > 0) extras.push({ text: `Family Heirloom: +${Math.round(heirloom * 100)}% to all values`, color: "#ffe082" });
    extras.forEach(({ text, color }, i) => this.add.text(width / 2, by + 40 + i * 26, text, textStyle(20, color)).setOrigin(0.5));

    const prompt = this.add
      .text(
        width / 2,
        height / 2 + 168,
        `${forTouch("Tap", "Press SPACE or click")} to ${run.practice ? "practice again" : passed ? "continue" : "try again"}`,
        textStyle(24),
      )
      .setOrigin(0.5);
    this.tweens.add({ targets: prompt, alpha: 0.35, duration: 700, yoyo: true, repeat: -1 });

    let done = false;
    const next = () => {
      if (done) return;
      done = true;
      if (run.practice) this.scene.start("PracticeScene");
      else if (passed) this.scene.start(run.status === "choosing_upgrade" ? "UpgradeScene" : "GameScene", run);
      else this.scene.start("BootScene");
    };
    // Short delay so a key held at the end of the level doesn't skip this screen.
    this.time.delayedCall(400, () => {
      this.input.keyboard?.once("keydown-SPACE", next);
      if (run.practice) {
        const toTitle = () => this.scene.start("BootScene");
        this.input.keyboard?.once("keydown-ESC", toTitle);
        new MenuButton(this, this.add.container(0, 0), width / 2 - 150, height / 2 + ph / 2 + 24, 300, forTouch(76, 54), forTouch("Back to title", "Back to title  (Esc)"), toTitle, 22);
      }
      this.input.on("pointerdown", (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
        if (over.length === 0) next();
      });
    });
  }
}
