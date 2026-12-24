import Phaser from "phaser";
import { ART_SCALE, lootSackTexture } from "../art/textures";
import { Heist, type HeistEvent } from "../game/burglar";
import type { BossState } from "../game/types";
import type { BossBody } from "./bossBody";

const HOLE = 0x120a05;
const RIM = 0x5b3d25;
const RIM_LIGHT = 0x8a6440;
const EYES = 0xffe066;
const BOOT = 0x3b2a1e;
const MARK = 0xff8a65;
const GHOST = 0xcfe8ff;
const LINED_UP = 0xa6ff6a;
/** Size of a burrow's mouth, px. */
const HOLE_W = 46;
const HOLE_H = 32;
/** Steps per px he runs. */
const STRIDE = 0.085;

/**
 * The Nugget Burglar on screen: his burrows, his eyes peering out of one, the sack on his back (as big as
 * what's in it), his boots, and the mark on the nugget he's after. The goblin himself is a field item whose
 * sprite the scene hands over every frame.
 */
export class Goblin implements BossBody {
  readonly heist: Heist;
  /** On the hook: no more running. */
  caught = false;
  private readonly holes: Phaser.GameObjects.Graphics;
  /** Eyes and the mark (over the loot), boots and sweat (under and over him). */
  private readonly marks: Phaser.GameObjects.Graphics;
  private readonly boots: Phaser.GameObjects.Graphics;
  private readonly sack: Phaser.GameObjects.Image;
  /** Lead Line: himself, where he'll be when a throw gets there. */
  private ghost: Phaser.GameObjects.Image | null = null;
  private clock = 0;
  private sackSize: number;
  private dead = false;

  constructor(
    private readonly scene: Phaser.Scene,
    boss: BossState,
    private readonly radius: number,
    itemDepth: number,
    ownDepth: number,
  ) {
    if (!boss.burglar) throw new Error(`${boss.name} is not a burglar`);
    this.heist = new Heist(boss.burglar);
    this.holes = scene.add.graphics().setDepth(itemDepth - 2);
    this.marks = scene.add.graphics().setDepth(itemDepth + 0.5);
    this.boots = scene.add.graphics().setDepth(ownDepth - 0.2);
    this.sack = scene.add.image(0, 0, lootSackTexture(scene, radius)).setDepth(ownDepth - 0.1).setVisible(false);
    this.sackSize = this.sackTarget;
    for (const [x, y] of boss.burglar.holes) this.drawHole(x, y);
  }

  /** Run on for `dt` and redraw. `him`: his sprite; `loot`: the nugget he's after, while it's still there. */
  update(dt: number, him: Phaser.GameObjects.Image | undefined, loot: { x: number; y: number; radius: number } | undefined): HeistEvent | null {
    if (this.dead) return null;
    this.clock += dt;
    const event = this.caught ? null : this.heist.update(dt, loot !== undefined);
    this.sackSize += (this.sackTarget - this.sackSize) * Math.min(1, dt * 8);
    this.marks.clear();
    this.ghost?.setVisible(false);
    if (this.heist.phase === "peeking" && !this.caught) this.drawEyes();
    if (loot && !this.caught && (!this.heist.tired || this.heist.baited) && this.heist.phase !== "hidden") this.drawMark(loot);
    this.drawHim(him);
    return event;
  }

  throwRock(): { x: number; y: number } {
    return this.heist.position;
  }

  hurt(): void {
    this.scene.tweens.add({ targets: this.sack, angle: { from: -14, to: 14 }, duration: 60, yoyo: true, repeat: 2, onComplete: () => this.sack.setAngle(0) });
  }

  regrow(): void {
    // His sack simply grows
  }

  setStaggered(on: boolean): void {
    this.heist.tired = on;
  }

  /** Caught for good: his burrows cave in. */
  crumble(onDust: (x: number, y: number) => void): void {
    if (this.dead) return;
    this.dead = true;
    this.marks.clear();
    this.boots.clear();
    this.sack.setVisible(false);
    this.ghost?.setVisible(false);
    this.heist.state.holes.forEach(([x, y], i) => this.scene.time.delayedCall(200 + i * 130, () => onDust(x, y)));
    this.scene.tweens.add({ targets: this.holes, alpha: 0, delay: 500, duration: 700 });
  }

  /** Lead Line: his ghost at `spot` (null: none), with sights around it that light up when the aim is right. Call it after `update`. */
  drawGhost(spot: { x: number; y: number; facing: 1 | -1 } | null, texture: string, onTarget: boolean): void {
    if (!spot || this.dead) return;
    this.ghost ??= this.scene.add.image(0, 0, texture).setDepth(this.boots.depth - 0.1);
    this.ghost.setVisible(true).setPosition(spot.x, spot.y).setFlipX(spot.facing < 0).setScale(1 / ART_SCALE);
    this.ghost.setTintFill(onTarget ? LINED_UP : GHOST).setAlpha(onTarget ? 0.6 : 0.34);
    const r = this.radius + (onTarget ? 10 + 3 * Math.sin(this.clock * 20) : 15);
    const g = this.marks.lineStyle(onTarget ? 4.5 : 3, onTarget ? LINED_UP : GHOST, onTarget ? 1 : 0.6);
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      g.beginPath().arc(spot.x, spot.y, r, a - 0.42, a + 0.42).strokePath();
    }
  }

  private get sackTarget(): number {
    const { sack, sack_max } = this.heist.state;
    return sack.length === 0 ? 0.42 : 0.62 + 0.75 * (sack.length / sack_max);
  }

  private drawHim(him: Phaser.GameObjects.Image | undefined): void {
    const g = this.boots.clear();
    const out = him !== undefined && (this.caught || !this.heist.hidden);
    this.sack.setVisible(out);
    if (!him) return;
    him.setVisible(out);
    if (!out) return;
    const r = this.radius;
    if (!this.caught) {
      // He bounces along with a waddle; stuffing his sack he bobs up and down over the nugget
      const { x, y, facing } = this.heist.position;
      const step = this.heist.travelled * STRIDE;
      const running = this.heist.speed > 0;
      const busy = this.heist.phase === "stuffing";
      const hop = running ? Math.abs(Math.sin(step)) * 9 : busy ? Math.abs(Math.sin(this.clock * 13)) * 6 : 0;
      const lean = running ? Math.sin(step) * 0.1 + facing * 0.1 : busy ? facing * 0.3 : Math.sin(this.clock * 5) * 0.04;
      him.setPosition(x, y - hop).setFlipX(facing < 0).setRotation(lean);
    }
    const facing = him.flipX ? -1 : 1;
    const breath = this.heist.tired ? 1 + 0.06 * Math.sin(this.clock * 9) : 1;
    this.sack
      .setPosition(him.x - facing * r * (0.55 + 0.42 * this.sackSize), him.y + r * (0.45 - 0.35 * this.sackSize))
      .setScale((this.sackSize / ART_SCALE) * breath, this.sackSize / ART_SCALE)
      .setFlipX(him.flipX);
    // Boots under him
    const swing = this.caught ? Math.sin(this.clock * 14) * 5 : this.heist.speed > 0 ? Math.sin(this.heist.travelled * STRIDE) * 11 : 0;
    const ground = this.caught ? him.y + r * 1.12 : this.heist.position.y + r * 1.05;
    for (const side of [-1, 1]) {
      const bx = him.x + side * r * 0.3 + side * swing;
      const by = ground - Math.max(0, side * swing) * 0.5;
      g.fillStyle(0x5c4632, 1).fillRect(bx - 4, by - r * 0.36, 8, r * 0.3);
      g.fillStyle(BOOT, 1).fillEllipse(bx + facing * 5, by, r * 0.62, r * 0.32);
    }
    if (this.heist.tired && !this.caught) {
      // Drops of sweat
      for (let k = 0; k < 3; k++) {
        const t = (this.clock * 1.4 + k / 3) % 1;
        g.fillStyle(0x90caf9, 1 - t).fillCircle(him.x - facing * (8 + t * 26) + k * 7, him.y - r * 0.95 - Math.sin(t * Math.PI) * 14, 3.4);
      }
    }
  }

  /** Two eyes looking out of the burrow he's about to leave; they blink. */
  private drawEyes(): void {
    const [x, y] = this.heist.state.route[0];
    const open = (this.clock * 1.7) % 1 > 0.12 ? 1 : 0.15;
    for (const side of [-1, 1]) {
      this.marks.fillStyle(EYES, 0.25).fillCircle(x + side * 11, y, 12);
      this.marks.fillStyle(EYES, 1).fillEllipse(x + side * 11, y, 13, 11 * open);
      if (open === 1) this.marks.fillStyle(0x1b1204, 1).fillCircle(x + side * 11 + 2 * this.heist.pointAt(1).facing, y + 1, 2.6);
    }
  }

  /** The nugget he's after: a shrinking ring and an arrow bouncing over it. */
  private drawMark(loot: { x: number; y: number; radius: number }): void {
    const beat = 0.5 + 0.5 * Math.sin(this.clock * 7);
    const r = loot.radius + 9 + beat * 5;
    this.marks.lineStyle(3.5, MARK, 0.65 + 0.35 * beat).strokeCircle(loot.x, loot.y, r);
    const top = loot.y - loot.radius - 24 - beat * 8;
    this.marks.fillStyle(MARK, 1).fillTriangle(loot.x - 9, top - 12, loot.x + 9, top - 12, loot.x, top);
  }

  private drawHole(x: number, y: number): void {
    const g = this.holes;
    // Dug-out earth, then the mouth with a stone rim
    g.fillStyle(0x3a2616, 0.9).fillEllipse(x, y + HOLE_H * 0.55, HOLE_W * 2.7, HOLE_H * 1.1);
    g.fillStyle(RIM, 1).fillEllipse(x, y, HOLE_W * 2 + 16, HOLE_H * 2 + 14);
    // Stones and clods of all sizes, heaped up at the bottom where he digs them out
    const stones = 17;
    for (let k = 0; k < stones; k++) {
      const bump = Math.abs(Math.sin(k * 12.9898 + x * 0.37) * 43758.5453) % 1;
      const a = ((k + bump * 0.7) / stones) * Math.PI * 2;
      const low = Math.max(0, Math.sin(a));
      const size = 5 + bump * 8 + low * 5;
      const out = 5 + bump * 7 + low * 5;
      g.fillStyle([RIM, RIM_LIGHT, 0x6f6a63, 0x48311e][k % 4], 1);
      g.fillEllipse(x + Math.cos(a) * (HOLE_W + out), y + Math.sin(a) * (HOLE_H + out), size * 2.1, size * 1.5);
    }
    g.fillStyle(0x24140a, 1).fillEllipse(x, y, HOLE_W * 2, HOLE_H * 2);
    g.fillStyle(HOLE, 1).fillEllipse(x, y - 3, HOLE_W * 1.75, HOLE_H * 1.65);
  }
}
