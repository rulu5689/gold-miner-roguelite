import type Phaser from "phaser";
import type { Effects } from "../art/effects";
import { drawStars } from "./bossBody";

/** The wave runs through the ground this fast, px per millisecond. */
const WAVE_SPEED = 1.15;
/** The needle's trace along the surface: how long it stays, ms, and how far it swings, px. */
const TRACE_MS = 1500;
const SWING = 34;
/** How long something takes to get to its new place, ms. */
const MOVE_MS = 620;

export interface Shaken {
  x: number;
  y: number;
}

/**
 * Seismograph: a wave runs out from the winch through the ground, and everything it reaches jumps to where it
 * belongs. Along the surface the needle writes it all down. A boss it knocks off balance sees stars.
 */
export class Tremor {
  private readonly trace: Phaser.GameObjects.Graphics;
  private readonly stars: Phaser.GameObjects.Graphics;
  private dizzyLeft = 0;
  private clock = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly origin: { x: number; y: number },
    private readonly width: number,
    depth: number,
    private readonly effects: Effects,
  ) {
    this.trace = scene.add.graphics().setDepth(depth);
    this.stars = scene.add.graphics().setDepth(depth + 1);
  }

  /** Whether the boss is still looking for its feet. */
  get dizzy(): boolean {
    return this.dizzyLeft > 0;
  }

  /** The boss has lost its balance for so many seconds. */
  daze(seconds: number): void {
    this.dizzyLeft = seconds;
  }

  /** `head`: where to draw the stars while a boss is dizzy (null: it's nowhere to be seen, or has stars of its own; then the seconds still count unless `hidden`). */
  update(dt: number, head: { x: number; y: number; reach: number } | null, hidden: boolean): void {
    this.stars.clear();
    if (!this.dizzy) return;
    this.clock += dt;
    if (!hidden) this.dizzyLeft -= dt;
    if (head) drawStars(this.stars, head.x, head.y, this.clock, head.reach);
  }

  /** Off it goes. */
  start(): void {
    const { scene, origin, trace } = this;
    this.effects.shake(900, 0.0045);
    const far = this.width * 0.72;
    for (const delay of [0, 170, 340]) {
      scene.time.delayedCall(delay, () => this.effects.ring(origin.x, origin.y, 30, far, 0xffd9a0, far / WAVE_SPEED, 0.5 - delay / 1100));
    }
    scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: TRACE_MS,
      onUpdate: (tween) => this.write(tween.getValue() ?? 1),
      onComplete: () => trace.clear(),
    });
    for (let x = 60; x < this.width; x += 118) {
      scene.time.delayedCall(Math.abs(x - origin.x) / WAVE_SPEED, () => this.effects.dust(x, origin.y + 26, 0x8d6e63, 7));
    }
  }

  /** The needle's line: it runs outward on both sides with the wave, and calms down again behind it. */
  private write(t: number): void {
    const { trace, origin } = this;
    const front = t * TRACE_MS * WAVE_SPEED;
    const fade = Math.min(1, (1 - t) * 3);
    trace.clear();
    for (const [width, color, alpha] of [[7, 0x2a0a08, 0.5], [3.4, 0xff5a48, 1]] as const) {
      trace.lineStyle(width, color, alpha * fade);
      for (const side of [-1, 1]) {
        trace.beginPath().moveTo(origin.x, origin.y + 26);
        for (let d = 7, k = 1; d < Math.min(front, this.width * 0.55); d += 11, k++) {
          const swing = Math.exp(-(((front - d) / 330) ** 2)) * (0.45 + 0.55 * Math.abs(Math.sin(k * 2.3)));
          trace.lineTo(origin.x + side * d, origin.y + 26 + (k % 2 ? -1 : 1) * SWING * swing);
        }
        trace.strokePath();
      }
    }
  }

  /**
   * The wave reaches `item` and moves it to (x, y): treasure hops up, a rock drops with a thump.
   * `follow` puts its picture where it is; it says false once someone took it.
   */
  move(item: Shaken, to: Shaken, follow: () => boolean): void {
    const from = { x: item.x, y: item.y };
    const up = to.y < from.y;
    this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      delay: Math.hypot(from.x - this.origin.x, from.y - this.origin.y) / WAVE_SPEED,
      duration: MOVE_MS,
      ease: up ? "Back.out" : "Bounce.out",
      onStart: () => this.effects.dust(from.x, from.y, 0x8d6e63, up ? 5 : 8),
      onUpdate: (tween) => {
        const t = tween.getValue() ?? 1;
        const before = { x: item.x, y: item.y };
        item.x = from.x + (to.x - from.x) * t;
        item.y = from.y + (to.y - from.y) * t;
        if (follow()) return;
        [item.x, item.y] = [before.x, before.y]; // it's on its way up already
        tween.stop();
      },
      onComplete: () => up && this.effects.sparkle(to.x, to.y),
    });
  }
}
