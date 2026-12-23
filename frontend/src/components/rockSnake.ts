import Phaser from "phaser";
import { SNAKE_GLOW } from "../art/textures";
import { Slither } from "../game/snake";
import type { BossState } from "../game/types";
import type { BossBody } from "./bossBody";

const SPINE = 0x2b3324;
const SPINE_HURT = 0x8c3b2a;
const RIB = 0xcfc8a8;
/** Distance between the beads the spine is drawn with, px. */
const BEAD = 11;
/** The spine is this thick at the neck and at the tip of the tail, px. */
const NECK_WIDTH = 17;
const TAIL_WIDTH = 7;
const RATTLES = 4;
const HURT_SECONDS = 0.16;

/**
 * The Rock Snake's body: the glowing spine its stones ride on, its tongue and its rattle, redrawn every
 * frame along its path. The head and the stones are field items the scene places with `slither.at`.
 */
export class RockSnake implements BossBody {
  readonly slither: Slither;
  private readonly g: Phaser.GameObjects.Graphics;
  /** Length of the body, head to the last stone. */
  private readonly length: number;
  private clock = 0;
  private hurtLeft = 0;
  private shimmerLeft = 0;
  private dead = false;
  /** The head is on the hook: the body goes limp and stops. */
  headless = false;

  constructor(
    private readonly scene: Phaser.Scene,
    boss: BossState,
    depth: number,
  ) {
    if (!boss.snake) throw new Error(`${boss.name} is not a snake`);
    this.slither = new Slither(boss.snake);
    this.length = boss.snake.head_gap + boss.layers.reduce((sum, layer) => sum + layer.plates * layer.spacing, 0);
    this.g = scene.add.graphics().setDepth(depth);
    this.draw();
  }

  update(dt: number): void {
    if (this.dead) return;
    this.clock += dt;
    this.hurtLeft -= dt;
    this.shimmerLeft -= dt;
    if (!this.headless) this.slither.update(dt);
    this.draw();
  }

  /** It rears back and spits from its mouth. */
  throwRock(): { x: number; y: number } {
    return this.ahead(40);
  }

  hurt(): void {
    this.hurtLeft = HURT_SECONDS;
    this.slither.flinch();
  }

  regrow(): void {
    this.shimmerLeft = 0.35;
  }

  setStaggered(on: boolean): void {
    this.slither.staggered = on;
  }

  crumble(onDust: (x: number, y: number) => void): void {
    if (this.dead) return;
    this.dead = true;
    for (let k = 0; k < 6; k++) {
      const p = this.slither.at((k / 5) * this.length);
      this.scene.time.delayedCall(200 + k * 110, () => onDust(p.x, p.y));
    }
    this.scene.tweens.add({ targets: this.g, alpha: 0, delay: 300, duration: 800 });
  }

  /** A spot this far in front of the head. */
  private ahead(distance: number): { x: number; y: number } {
    const head = this.slither.at(0);
    return { x: head.x + Math.cos(head.heading) * distance, y: head.y + Math.sin(head.heading) * distance };
  }

  private draw(): void {
    const g = this.g.clear();
    const hurt = this.hurtLeft > 0;
    const width = (behind: number) => NECK_WIDTH + (TAIL_WIDTH - NECK_WIDTH) * (behind / this.length);
    const beads: { x: number; y: number; heading: number; behind: number }[] = [];
    for (let behind = this.length; behind >= 14; behind -= BEAD) beads.push({ ...this.slither.at(behind), behind });
    // Shadow, spine, ribs, then the light running along it
    g.fillStyle(0x000000, 0.22);
    for (const b of beads) g.fillCircle(b.x + 3, b.y + 7, width(b.behind) + 2);
    g.fillStyle(hurt ? SPINE_HURT : SPINE, 1);
    for (const b of beads) g.fillCircle(b.x, b.y, width(b.behind));
    g.lineStyle(3, RIB, 0.75);
    beads.forEach((b, i) => {
      if (i % 2) return;
      const w = width(b.behind) + 3;
      const nx = -Math.sin(b.heading) * w;
      const ny = Math.cos(b.heading) * w;
      // Ribs sweep back a little
      const bx = -Math.cos(b.heading) * 5;
      const by = -Math.sin(b.heading) * 5;
      g.beginPath().moveTo(b.x + nx + bx, b.y + ny + by).lineTo(b.x, b.y).lineTo(b.x - nx + bx, b.y - ny + by).strokePath();
    });
    for (const b of beads) {
      const pulse = this.headless ? 0.15 : 0.45 + 0.35 * Math.sin(b.behind * 0.03 + this.clock * 6);
      g.fillStyle(SNAKE_GLOW, this.shimmerLeft > 0 ? 1 : pulse);
      g.fillCircle(b.x, b.y, width(b.behind) * 0.36);
    }
    this.drawRattle(g);
    if (this.headless) return;
    if (this.slither.staggered) this.drawStunned(g);
    else this.drawTongue(g);
  }

  /** Amber beads at the tip of the tail, shaking (harder while it dashes). */
  private drawRattle(g: Phaser.GameObjects.Graphics): void {
    const tip = this.slither.at(this.length);
    const shake = this.headless ? 0 : Math.sin(this.clock * (this.slither.dashing ? 60 : 24)) * (this.slither.dashing ? 0.35 : 0.14);
    const a = tip.heading + Math.PI + shake;
    for (let k = 0; k < RATTLES; k++) {
      const x = tip.x + Math.cos(a) * (6 + k * 9);
      const y = tip.y + Math.sin(a) * (6 + k * 9);
      const r = 8 - k * 1.3;
      g.fillStyle(0x6b4a1c, 1).fillCircle(x, y, r);
      g.fillStyle(0xe0a94a, 1).fillCircle(x - 1, y - 1.5, r * 0.68);
    }
  }

  /** The head can be taken: a golden glow around it, and stars circling it. */
  private drawStunned(g: Phaser.GameObjects.Graphics): void {
    const { x, y } = this.slither.at(0);
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 7);
    for (let k = 0; k < 4; k++) g.fillStyle(0xffd54f, 0.1 + 0.05 * pulse).fillCircle(x, y, 44 + k * 8 + pulse * 6);
    for (let k = 0; k < 4; k++) {
      const a = this.clock * 3.2 + (k * Math.PI) / 2;
      const sx = x + Math.cos(a) * 62;
      const sy = y + Math.sin(a) * 50;
      g.fillStyle(0xfff3b0, 1);
      g.fillTriangle(sx - 9, sy, sx + 9, sy, sx, sy - 3.5).fillTriangle(sx - 9, sy, sx + 9, sy, sx, sy + 3.5);
      g.fillTriangle(sx, sy - 9, sx, sy + 9, sx - 3.5, sy).fillTriangle(sx, sy - 9, sx, sy + 9, sx + 3.5, sy);
    }
  }

  /** The forked tongue flicks out now and then. */
  private drawTongue(g: Phaser.GameObjects.Graphics): void {
    const beat = this.clock % 1.7;
    if (beat > 0.42) return;
    const out = Math.sin((beat / 0.42) * Math.PI);
    const head = this.slither.at(0);
    const wag = head.heading + Math.sin(this.clock * 34) * 0.14;
    const root = this.ahead(38);
    const len = 26 * out;
    const mid = { x: root.x + Math.cos(wag) * len, y: root.y + Math.sin(wag) * len };
    g.lineStyle(3, 0xd6455d, 1);
    g.beginPath().moveTo(root.x, root.y).lineTo(mid.x, mid.y).strokePath();
    for (const side of [-0.45, 0.45]) {
      g.beginPath().moveTo(mid.x, mid.y).lineTo(mid.x + Math.cos(wag + side) * 11 * out, mid.y + Math.sin(wag + side) * 11 * out).strokePath();
    }
  }
}
