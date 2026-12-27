import Phaser from "phaser";
import { sound } from "../audio/sound";
import type { Achievement } from "../game/types";
import { t } from "../i18n";
import { SKY_X } from "../ui/hud";
import { trophy } from "../ui/icon";
import { serverNotice } from "../ui/serverNotice";
import { panel, textStyle, uiCamera } from "../ui/style";
import { UI_HEIGHT, UI_WIDTH } from "../config";

const HOLD_MS = 2600;

/** Always-on-top overlay, over any scene: announces unlocked achievements, one at a time, and says when the server keeps the game waiting. */
export class ToastScene extends Phaser.Scene {
  private queue: Achievement[] = [];
  private showing = false;
  /** Answers that are overdue. */
  private overdue = 0;
  private notice: Phaser.GameObjects.Container | null = null;

  constructor() {
    super("ToastScene");
  }

  create(): void {
    uiCamera(this);
    this.queue = [];
    this.showing = false;
    this.overdue = 0;
    this.notice = null;
  }

  /** Between levels: an answer is overdue (true), or that's over (false). */
  waiting(waiting: boolean): void {
    this.overdue += waiting ? 1 : -1;
    if (this.overdue > 0) this.notice ??= serverNotice(this).setPosition(UI_WIDTH / 2, UI_HEIGHT / 2);
    else {
      this.notice?.destroy();
      this.notice = null;
    }
  }

  show(a: Achievement): void {
    this.queue.push(a);
    if (!this.showing) this.next();
  }

  private next(): void {
    const a = this.queue.shift();
    if (!a) {
      this.showing = false;
      return;
    }
    this.showing = true;
    sound.achievement();
    const w = 520;
    const h = a.reward ? 96 : 80;
    // During a level (also while it's being set up, or paused) keep clear of the buttons at the top
    const { status } = this.scene.get("GameScene").sys.settings;
    const x = status >= Phaser.Scenes.START && status <= Phaser.Scenes.PAUSED ? SKY_X : UI_WIDTH / 2;
    const box = this.add.container(x - w / 2, -h - 20);
    box.add(panel(this, 0, 0, w, h, 0.95));
    const cup = trophy(this, 48, h / 2, 30, true);
    box.add(cup);
    this.tweens.add({ targets: cup, scale: { from: 0, to: 1 }, angle: { from: -40, to: 0 }, delay: 260, duration: 380, ease: "Back.out" });
    box.add(this.add.text(94, 12, t("ACHIEVEMENT UNLOCKED"), textStyle(14, "#ffe0b2", { fontStyle: "bold", letterSpacing: 3 })));
    box.add(this.add.text(94, 32, a.name, textStyle(24, "#ffd54f", { fontStyle: "bold" })));
    if (a.reward) box.add(this.add.text(94, 64, `★ ${a.reward}`, textStyle(15, "#e1bee7")));
    this.tweens.add({ targets: box, y: 18, duration: 320, ease: "Back.out" });
    this.tweens.add({
      targets: box,
      y: -h - 20,
      delay: HOLD_MS,
      duration: 260,
      ease: "Quad.in",
      onComplete: () => {
        box.destroy();
        this.next();
      },
    });
  }
}
