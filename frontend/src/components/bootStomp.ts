import Phaser from "phaser";
import { ART_SCALE } from "../art/canvas";
import { strain, stompAt, tugAt, type StompPhase } from "../game/stomp";
import type { Point } from "./rope";

/** What the scene adds to it: sounds, dust and words. */
export interface StompEvents {
  thrown(): void;
  landed(x: number, y: number): void;
  /** The jolt has reached the snake's head. */
  ouch(): void;
  tugged(x: number, y: number): void;
  loose(x: number, y: number): void;
}

/** The picture (art/textures.ts "fx:boot"), px, and where the middle of the sole is in it. */
const PICTURE = { width: 130, height: 150 };
const SOLE = { x: 0.5, y: 140 / 150 };
/** How big it is in the miner's hand and on the tail. */
const SMALL = 0.32;
const BIG = 1.12;
/** It hangs this far above the tail before it comes down, px. */
const HOVER = 230;
/** The middle of the sole lands this far towards the body from the tip of the tail, px. */
const ONTO_BODY = 10;
/** In front of the miner's hand, then over the snake but under the hook. */
const HAND_DEPTH = 9.4;
const AIR_DEPTH = 10;
/** Cracks in the ground, under everything that lies on it. */
const GROUND_DEPTH = 4.6;
const TURNS = 2;

/**
 * Snake Boots: a boot goes from the miner's hand onto the tip of the boss snake's tail, stands there while the
 * snake pulls, and flies home. The snake (rockSnake.ts) says every frame where its tail is.
 */
export class BootStomp {
  private readonly boot: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private readonly cracks: Phaser.GameObjects.Graphics;
  private t = 0;
  private phase: StompPhase = "hand";
  /** Where it left the hand, and where it stands. */
  private from: Point;
  private spot: Point = { x: 0, y: 0 };
  /** 1 = the toe points right. */
  private facing = 1;
  private standing = 0;
  private tug = -1;
  /** Squashed by a landing or a tug: how much, and how long ago. */
  private squash = 0;
  private squashed = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly hold: number,
    private readonly hand: () => Point,
    private readonly events: StompEvents,
    private readonly onLand: () => void,
  ) {
    this.from = hand();
    this.shadow = scene.add.ellipse(0, 0, 130, 34, 0x000000).setDepth(GROUND_DEPTH + 0.1).setAlpha(0);
    this.cracks = scene.add.graphics().setDepth(GROUND_DEPTH);
    this.boot = scene.add.image(this.from.x, this.from.y, "fx:boot").setDepth(HAND_DEPTH);
  }

  get over(): boolean {
    return this.phase === "over";
  }

  /** It's on the tail right now. */
  get stands(): boolean {
    return this.phase === "stand";
  }

  /** How hard the snake is pulling (0..1). */
  get strain(): number {
    return this.stands ? strain(this.standing, this.hold) : 0;
  }

  /** `tail`: the tip of the snake's tail, and which way its body goes from there (radians). */
  update(dt: number, tail: Point & { heading: number }): void {
    if (this.over) return;
    this.t += dt;
    this.squashed += dt;
    const { phase, k } = stompAt(this.t, this.hold);
    // Every step gets its turn, however long this frame was
    const before = this.phase;
    this.phase = phase;
    if (before === "hand" && phase !== "hand") {
      this.facing = Math.cos(tail.heading) < 0 ? -1 : 1;
      this.from = this.hand();
      this.boot.setDepth(AIR_DEPTH);
      this.events.thrown();
    }
    if (["hand", "flight", "hang", "slam"].includes(before)) {
      this.spot = { x: tail.x + this.facing * ONTO_BODY, y: tail.y + 16 };
      if (["stand", "loose", "home", "over"].includes(phase)) this.land();
    }
    const above = { x: this.spot.x, y: this.spot.y - HOVER };
    const drop = Math.max(0, this.t);
    switch (phase) {
      case "hand": {
        const { x, y } = this.hand();
        const out = Phaser.Math.Easing.Back.Out(Math.min(1, k * 2.4));
        return void this.boot.setOrigin(0.5).setPosition(x, y - 10).setScale((SMALL * out) / ART_SCALE).setRotation(-0.5 + 0.3 * Math.sin(drop * 20));
      }
      case "flight":
        return this.fly(this.from, above, k, SMALL, BIG, 1);
      case "hang": {
        // It leans back and gets ready
        const lift = Math.sin((k * Math.PI) / 2);
        this.shadow.setPosition(this.spot.x, this.spot.y).setAlpha(0.3).setScale(0.75);
        return void this.stand(above.x, above.y - 22 * lift, -0.3 * lift, 1 - 0.06 * lift, 1 + 0.08 * lift);
      }
      case "slam": {
        this.shadow.setAlpha(0.42).setScale(1);
        return void this.stand(this.spot.x, this.spot.y - (HOVER + 22) * (1 - k * k), -0.3 * (1 - k), 0.84, 1.28);
      }
      case "stand": {
        this.standing += dt;
        const n = tugAt(this.standing);
        if (n > this.tug) {
          this.tug = n;
          if (n > 0) this.squeeze(0.35); // it sprang back
          this.events.tugged(this.spot.x + this.facing * 40, this.spot.y);
        }
        const pull = this.strain;
        return void this.stand(this.spot.x + this.facing * 4 * pull, this.spot.y - 2 * pull, 0.11 * pull);
      }
      case "loose":
        if (before !== "loose") this.events.loose(this.spot.x, this.spot.y);
        this.cracks.setAlpha(1 - k * 0.3);
        this.shadow.setAlpha(0.42 * (1 - k));
        return void this.stand(this.spot.x, this.spot.y - 60 * k, 0.35 * k, 1 + 0.12 * (1 - k), 1 - 0.14 * (1 - k));
      case "home":
        this.cracks.setAlpha(0.7 * (1 - k));
        this.boot.setAlpha(Math.min(1, (1 - k) * 6));
        return this.fly({ x: this.spot.x, y: this.spot.y - 60 }, this.hand(), k, BIG, SMALL, -1);
      case "over":
        this.destroy();
    }
  }

  /** The fight is over: it's not needed any more. */
  vanish(): void {
    if (this.over) return;
    this.phase = "over";
    this.scene.tweens.add({ targets: [this.boot, this.shadow, this.cracks], alpha: 0, duration: 300, onComplete: () => this.destroy() });
  }

  private destroy(): void {
    this.boot.destroy();
    this.shadow.destroy();
    this.cracks.destroy();
  }

  /** Tumbling through the air, in a bow. */
  private fly(from: Point, to: Point, k: number, scale: number, scaleTo: number, spin: number): void {
    const x = Phaser.Math.Linear(from.x, to.x, k);
    const y = Phaser.Math.Linear(from.y, to.y, k) - 4 * k * (1 - k) * 80;
    const settle = spin > 0 ? 1 - (1 - k) ** 1.8 : k;
    const size = Phaser.Math.Linear(scale, scaleTo, spin > 0 ? k * k : 1 - (1 - k) ** 2);
    const middle = PICTURE.height * (SOLE.y - 0.5) * size;
    this.boot
      .setOrigin(0.5)
      .setPosition(x, y - middle * (spin > 0 ? k : 1 - k))
      .setScale(size / ART_SCALE)
      .setFlipX(this.facing < 0)
      .setRotation(this.facing * spin * TURNS * Math.PI * 2 * (settle - (spin > 0 ? 1 : 0)));
    if (spin > 0) this.shadow.setPosition(this.spot.x, this.spot.y).setAlpha(0.22 * k).setScale(0.3 + 0.45 * k);
  }

  /** Upright, its sole at (x, y); `lean`: this far over towards the toe (radians). */
  private stand(x: number, y: number, lean: number, wide = 1, tall = 1): void {
    const give = this.squash * Math.exp(-this.squashed * 9) * Math.cos(this.squashed * 30);
    this.boot
      .setOrigin(SOLE.x, SOLE.y)
      .setPosition(x, y)
      .setFlipX(this.facing < 0)
      .setRotation(this.facing * lean)
      .setScale((BIG * wide * (1 + 0.26 * give)) / ART_SCALE, (BIG * tall * (1 - 0.34 * give)) / ART_SCALE);
  }

  private squeeze(much: number): void {
    this.squash = much;
    this.squashed = 0;
  }

  /** Down it comes. */
  private land(): void {
    const { x, y } = this.spot;
    this.squeeze(1);
    this.crack(x, y);
    this.flash(x, y);
    // Dust rolls away along the ground on both sides
    for (let i = 0; i < 8; i++) {
      const side = i % 2 ? 1 : -1;
      const puff = this.scene.add.image(x + side * 40, y - 4, "fx:smoke").setDepth(AIR_DEPTH + 0.1).setTint(0xc9a47c).setAlpha(0.8).setScale(0.35);
      const far = 70 + i * 13;
      this.scene.tweens.add({ targets: puff, x: puff.x + side * far, y: y - 8 - (i % 3) * 11, scale: 1 + (i % 3) * 0.16, angle: side * 80, duration: 420 + i * 45, ease: "Cubic.out" });
      this.scene.tweens.add({ targets: puff, alpha: 0, duration: 420 + i * 45, ease: "Quad.in", onComplete: () => puff.destroy() });
    }
    const wave = this.scene.add.image(x, y, "fx:ring").setDepth(GROUND_DEPTH + 0.2).setTint(0xffe0b0).setAlpha(0.85).setScale(0.6, 0.22);
    this.scene.tweens.add({ targets: wave, scaleX: 3.6, scaleY: 1.3, alpha: 0, duration: 380, ease: "Cubic.out", onComplete: () => wave.destroy() });
    this.onLand();
    this.events.landed(x, y);
  }

  /** A jagged flash behind the boot, as in a comic. */
  private flash(x: number, y: number): void {
    const star = (outer: number, inner: number, turn: number) =>
      Array.from({ length: 22 }, (_, i) => {
        const a = turn + (i / 22) * Math.PI * 2;
        const r = i % 2 ? inner : outer * (i % 4 ? 0.8 : 1);
        return new Phaser.Math.Vector2(Math.cos(a) * r, Math.sin(a) * r * 0.62);
      });
    const g = this.scene.add.graphics({ x, y: y - 26 }).setDepth(AIR_DEPTH - 0.1).setScale(0.45);
    g.fillStyle(0xffb347, 1).fillPoints(star(168, 92, 0.1), true);
    g.fillStyle(0xfff1c2, 1).fillPoints(star(128, 70, 0.1), true);
    this.scene.tweens.add({ targets: g, scale: 1, duration: 90, ease: "Quad.out" });
    this.scene.tweens.add({ targets: g, scale: 1.12, alpha: 0, delay: 90, duration: 150, onComplete: () => g.destroy() });
  }

  /** The ground gives way under it: jagged cracks, seen from an angle. */
  private crack(x: number, y: number): void {
    const g = this.cracks.clear().setPosition(x, y);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + Math.random() * 0.4;
      const far = 90 + Math.random() * 70;
      const points = [0.25, 0.5, 0.75, 1].map((k) => {
        const bend = a + (Math.random() - 0.5) * 0.5;
        return { x: Math.cos(bend) * far * k, y: Math.sin(bend) * far * k * 0.45 };
      });
      points.forEach((p, k) => {
        const last = k ? points[k - 1] : { x: Math.cos(a) * 14, y: Math.sin(a) * 6 };
        g.lineStyle(6 - k * 1.4, 0x1c0c05, 0.75).lineBetween(last.x, last.y, p.x, p.y);
        g.lineStyle(1.5, 0xd9a676, 0.3).lineBetween(last.x, last.y + 3, p.x, p.y + 2);
      });
    }
  }
}
