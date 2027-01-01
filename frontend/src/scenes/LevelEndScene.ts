import Phaser from "phaser";
import { paintAhead } from "../art/preload";
import { sound } from "../audio/sound";
import { levelQuota } from "../game/practice";
import type { AchievementTracker } from "../game/achievements";
import type { LevelPlan, LevelResult } from "../game/types";
import { t } from "../i18n";
import { fillBar } from "../ui/hud";
import { icon, medal } from "../ui/icon";
import { MenuButton } from "../ui/menu";
import { backdrop, uiCamera, panel, textStyle, titleStyle } from "../ui/style";
import { forTouch } from "../ui/touch";
import { nextScene } from "./flow";

export class LevelEndScene extends Phaser.Scene {
  constructor() {
    super("LevelEndScene");
  }

  create({ run, passed, money, target, shrine_trinket, heirloom, interest, insured, boss_name, boss_defeated, pot, pot_lost, caved_in }: LevelResult): void {
    const { width, height } = uiCamera(this);
    backdrop(this, 0.6);
    this.cameras.main.fadeIn(250, 0, 0, 0);
    if (passed && !run.practice) paintAhead(this, run); // the next level's scenery
    if (passed) sound.levelPassed();
    else sound.gameOver();

    const pw = 720;
    const ph = 430;
    const top = height / 2 - ph / 2 + 6;
    panel(this, width / 2 - pw / 2, top, pw, ph);

    // A badge on top: gold for a level won, a stopped clock for one lost
    if (passed) {
      const rays = this.add.image(width / 2, top + 4, "fx:rays").setBlendMode("ADD").setTint(0xffd76a).setAlpha(0).setScale(0.6);
      this.tweens.add({ targets: rays, alpha: 0.55, scale: 2.6, duration: 500, ease: "Cubic.out" });
      this.tweens.add({ targets: rays, angle: 360, duration: 26000, repeat: -1 });
    }
    const seal = medal(this, boss_defeated ? "midas_crown" : passed ? "trophy" : "rush_hour", width / 2, top + 4, 56, passed ? 0xffc933 : 0x9a5a4a).setScale(0);
    this.tweens.add({ targets: seal, scale: 1, delay: 80, duration: 420, ease: "Back.out" });

    const heading = boss_name
      ? boss_defeated
        ? t("{boss} defeated!", { boss: boss_name })
        : t("{boss} wins", { boss: boss_name })
      : run.practice
      ? passed
        ? t("Level {n}: passed!", { n: run.level })
        : t("Level {n}: not this time", { n: run.level })
      : passed
        ? t("Level {n} complete!", { n: run.level - 1 })
        : t("Game Over");
    const title = this.add.text(width / 2, top + 106, heading, titleStyle(54, passed ? "#ffd54f" : "#ff8a80")).setOrigin(0.5).setScale(0.6);
    const fits = Math.min(1, (pw - 80) / title.width); // boss names can be long
    this.tweens.add({ targets: title, scale: fits, duration: 350, ease: "Back.out" });

    // Practice: just this level (earned vs its quota); a run: the cumulative money vs target.
    const plan = this.registry.get("levels") as LevelPlan | undefined;
    const quota = run.practice && plan ? levelQuota(plan, run.level) : 0;
    const shown = quota ? { have: money - (target - quota), need: quota } : { have: money, need: target };
    const fmt = (n: number) => `$${Math.max(0, Math.round(n)).toLocaleString("en-US")}`;
    const total = this.add.text(width / 2, top + 178, "", textStyle(36, "#fff3d6", { fontStyle: "bold" })).setOrigin(0.5);

    // The money counts up while the bar fills: past the target, or short of it. A beaten boss counts as reaching it.
    let share = boss_defeated ? 1 : Math.min(1, Math.max(0, shown.have) / Math.max(1, shown.need));
    const bar = this.add.graphics();
    const count = { k: 0 };
    let ticks = 0;
    const paint = () => {
      total.setText(t(quota ? "{money}  of  {target}  this level" : "{money}  of  {target}", { money: fmt(Math.max(0, shown.have) * count.k), target: fmt(shown.need) }));
      fillBar(bar.clear(), width / 2 - 260, top + 210, 520, 20, share * count.k, passed && shown.have >= shown.need || boss_defeated ? 0x66bb6a : 0xef5350);
      if (count.k < 1 && Math.floor(count.k * 9) > ticks) {
        ticks++;
        sound.coin(60 + ticks * 20);
      }
    };
    // A little short, but there was an Insurance Policy: PAID, and the rest of the bar fills up
    const payUp = () => {
      const stamp = medal(this, "insurance_policy", width / 2 + 300, top + 196, 40, 0x66bb6a).setScale(2.2).setAlpha(0);
      this.tweens.add({ targets: stamp, scale: 1, alpha: 1, angle: { from: 30, to: -10 }, delay: 180, duration: 240, ease: "Quad.in", onComplete: () => {
        sound.stomp();
        shown.have = shown.need;
        share = 1;
        count.k = (shown.need - insured) / shown.need;
        this.tweens.add({ targets: count, k: 1, duration: 420, ease: "Cubic.out", onUpdate: paint, onComplete: () => {
          paint();
          sound.fanfare([72, 79]);
          this.coinShower(width / 2, top);
        } });
      } });
    };
    paint();
    this.tweens.add({
      targets: count,
      k: 1,
      delay: 260,
      duration: 900,
      ease: "Cubic.out",
      onUpdate: paint,
      onComplete: () => {
        paint();
        if (insured > 0 && shown.have < shown.need) return payUp();
        if (!passed) return;
        this.tweens.add({ targets: total, scale: { from: 1.18, to: 1 }, duration: 260, ease: "Back.out" });
        this.coinShower(width / 2, top);
      },
    });

    const extras: { text: string; color: string; icon?: string }[] = [];
    if (!passed && run.won) extras.push({ text: t("This run was won already. You dug on to level {n}.", { n: run.level }), color: "#ffe082" });
    if (pot > 0) extras.push({ text: t("One more rock: +{money}", { money: fmt(pot) }), color: "#ffe082" });
    if (caved_in) extras.push({ text: pot_lost > 0 ? t("Cave-in: {money} lost", { money: fmt(pot_lost) }) : t("The roof fell in, but the pot was empty"), color: "#ffab91" });
    if (passed && money > target) extras.push({ text: t("+{money} carried over", { money: fmt(money - target) }), color: "#a5d6a7" });
    if (boss_defeated && money < target) extras.push({ text: t("Beating the boss covers the target"), color: "#a5d6a7" });
    if (boss_name && !boss_defeated) extras.push({ text: t("Only beating the boss wins a boss level"), color: "#ffab91" });
    if (insured > 0) extras.push({ text: t("Insurance Policy: it paid the missing {money}", { money: fmt(insured) }), color: "#a5d6a7", icon: "insurance_policy" });
    if (interest > 0) extras.push({ text: t("Interest: +{money}", { money: fmt(interest) }), color: "#ffe082", icon: "interest" });
    if (shrine_trinket) extras.push({ text: t(run.equipped.includes(shrine_trinket.id) ? "Tithe Shrine gave you {trinket}!" : "Tithe Shrine gave you {trinket}! It's in your bag.", { trinket: shrine_trinket.name }), color: "#e1bee7", icon: shrine_trinket.id });
    if (heirloom > 0) extras.push({ text: t("Family Heirloom: +{n}% to all values", { n: Math.round(heirloom * 100) }), color: "#ffe082", icon: "family_heirloom" });
    const gap = Math.min(34, 124 / Math.max(1, extras.length));
    extras.forEach(({ text, color, icon: id }, i) => {
      const y = top + 262 + i * gap;
      const line = this.add.text(width / 2 + (id ? 18 : 0), y, text, textStyle(20, color)).setOrigin(0.5);
      const parts = id ? [line, icon(this, id, line.x - line.width / 2 - 22, y, 32)] : [line];
      for (const part of parts) this.tweens.add({ targets: part.setAlpha(0), alpha: 1, x: { from: part.x - 24, to: part.x }, delay: 620 + i * 160, duration: 260, ease: "Quad.out" });
    });

    const prompt = this.add
      .text(
        width / 2,
        top + ph - 34,
        t(
          run.practice
            ? forTouch("Tap to practice again", "Press SPACE or click to practice again")
            : passed
              ? forTouch("Tap to continue", "Press SPACE or click to continue")
              : forTouch("Tap to try again", "Press SPACE or click to try again"),
        ),
        textStyle(24),
      )
      .setOrigin(0.5);
    this.tweens.add({ targets: prompt, alpha: 0.35, duration: 700, yoyo: true, repeat: -1 });

    let done = false;
    const next = () => {
      if (done) return;
      done = true;
      if (run.practice) this.scene.start("PracticeScene");
      else if (passed) this.scene.start(nextScene(run), run);
      else this.scene.start("BootScene");
    };
    // Short delay so a key held at the end of the level doesn't skip this screen.
    this.time.delayedCall(400, () => {
      this.input.keyboard?.once("keydown-SPACE", next);
      if (run.practice) {
        const toTitle = () => this.scene.start("BootScene");
        this.input.keyboard?.once("keydown-ESC", toTitle);
        new MenuButton(this, this.add.container(0, 0), width / 2 - 150, top + ph + 18, 300, forTouch(76, 54), forTouch(t("Back to title"), `${t("Back to title")}  (Esc)`), toTitle, 22);
      }
      this.input.on("pointerdown", (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
        if (over.length === 0) next();
      });
    });
  }

  /** Coins rain down behind the panel's edge. */
  private coinShower(x: number, y: number): void {
    const reduced = (this.registry.get("tracker") as AchievementTracker | undefined)?.profile.settings.effects === "reduced";
    this.add.particles(0, 0, "fx:coin", {
      x: { min: x - 380, max: x + 380 },
      y: y - 160,
      speedY: { min: 120, max: 320 },
      speedX: { min: -40, max: 40 },
      gravityY: 520,
      scale: { min: 0.24, max: 0.5 },
      rotate: { start: 0, end: 540 },
      alpha: { start: 1, end: 0, ease: "Expo.in" },
      lifespan: 1700,
      frequency: 38,
      quantity: 1,
      duration: reduced ? 250 : 1100,
    });
  }
}
