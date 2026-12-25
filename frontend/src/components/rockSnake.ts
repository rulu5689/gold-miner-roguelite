import Phaser from "phaser";
import { ART_SCALE, SNAKE_GLOW } from "../art/textures";
import { UI_SCALE } from "../config";
import { LUMP_SPEED, Slither, type Charm } from "../game/snake";
import type { BossState } from "../game/types";
import { textStyle } from "../ui/style";
import { drawStunned, type BossBody } from "./bossBody";

const SPINE = 0x2b3324;
const SPINE_HURT = 0x8c3b2a;
const RIB = 0xcfc8a8;
/** Distance between the beads the spine is drawn with, px. */
const BEAD = 11;
/** The spine is this thick at the neck and at the tip of the tail, px. */
const NECK_WIDTH = 17;
const TAIL_WIDTH = 7;
const RATTLES = 4;
/** The spine sticks out this far past the middle of the last stone, px. */
const TAIL_END = 34;
const HURT_SECONDS = 0.16;
/** The spine follows the last stone in or out at this speed, px/s. */
const LENGTH_SPEED = 420;
/** Food closer than this to its mouth makes the ring around it glow brighter, px. */
const SMELLS = 420;
/** Snake Boots: the boot falls from this high, for this long, px and ms. */
const BOOT_DROP = 460;
const BOOT_MS = 170;
/** Snake Charmer: the question mark floats this far over its head, px (over the stars, when there are any), above the hook. */
const MARK_UP = 74;
const MARK_UP_STARS = 98;
const MARK_DEPTH = 12;

/**
 * The Rock Snake's body: the glowing spine its stones ride on, its tongue and its rattle, redrawn every
 * frame along its path. The head and the stones are field items the scene places with `slither.at`.
 */
export class RockSnake implements BossBody {
  readonly slither: Slither;
  private readonly g: Phaser.GameObjects.Graphics;
  /** Over its head while the charm has it confused. */
  private readonly mark: Phaser.GameObjects.Text;
  /** How much of the question mark there is: 0 = none, 1 = all of it. */
  private wonder = 0;
  /** Length of the body as drawn, head to tail: it follows the last stone. */
  private length: number;
  /** Where the lump of a swallowed rock is, px behind the head (none: Infinity). */
  private lump = Infinity;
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
    charm: Charm,
  ) {
    if (!boss.snake) throw new Error(`${boss.name} is not a snake`);
    this.slither = new Slither(boss.snake, charm);
    this.length = boss.snake.head_gap + boss.layers.reduce((sum, layer) => sum + layer.plates * layer.spacing, 0) - boss.layers[boss.layers.length - 1].spacing + TAIL_END;
    this.g = scene.add.graphics().setDepth(depth);
    this.mark = scene.add.text(0, 0, "?", textStyle(62, "#ffe082", { fontStyle: "bold" })).setOrigin(0.5).setDepth(MARK_DEPTH).setVisible(false);
    this.draw();
  }

  /**
   * Slide on and redraw. `tail`: how far behind the head the last stone is; `food`: what it's going to swallow.
   * Returns how far it got (px).
   */
  update(dt: number, tail: number, food: readonly { x: number; y: number; radius: number }[] = []): number {
    if (this.dead) return 0;
    this.clock += dt;
    this.hurtLeft -= dt;
    this.shimmerLeft -= dt;
    this.lump += LUMP_SPEED * dt;
    const target = tail + TAIL_END;
    this.length += Phaser.Math.Clamp(target - this.length, -LENGTH_SPEED * dt, LENGTH_SPEED * dt);
    const moved = this.headless ? 0 : this.slither.update(dt);
    this.draw();
    this.drawFood(food);
    this.drawMark(dt);
    return moved;
  }

  /** It swallowed a rock: a lump runs down its body. */
  gulp(): void {
    this.lump = 0;
  }

  /** How much a part this far behind the head bulges as the lump passes (1 = not at all). */
  bulge(behind: number): number {
    return 1 + 0.32 * Math.exp(-(((behind - this.lump) / 42) ** 2));
  }

  /** Confused, it cocks its head one way and the other (radians). */
  get tilt(): number {
    return this.wonder * 0.3 * Math.sin(this.clock * 3.4);
  }

  /** Snake Boots: a boot comes down on the tip of its tail and stays there. `onLand` gets the spot. */
  stampOn(seconds: number, onLand: (x: number, y: number) => void): void {
    if (this.dead) return;
    const tip = this.slither.at(this.length);
    const boot = this.scene.add.image(tip.x, tip.y - BOOT_DROP, "fx:boot").setOrigin(28 / 80, 72 / 80).setScale(1.75 / ART_SCALE).setDepth(this.g.depth + 1.3).setAlpha(0);
    this.scene.tweens.add({ targets: boot, alpha: 1, duration: BOOT_MS * 0.6 });
    this.scene.tweens.add({
      targets: boot,
      y: tip.y,
      duration: BOOT_MS,
      ease: "Quad.in",
      onComplete: () => {
        this.slither.pin(seconds);
        onLand(tip.x, tip.y);
        // It pulls and pulls
        this.scene.tweens.add({ targets: boot, angle: { from: -3, to: 3 }, duration: 70, yoyo: true, repeat: Math.floor((seconds * 1000) / 140) });
        this.scene.tweens.add({ targets: boot, y: tip.y - 160, alpha: 0, delay: seconds * 1000, duration: 260, ease: "Quad.in", onComplete: () => boot.destroy() });
      },
    });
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
    this.scene.tweens.add({ targets: [this.g, this.mark], alpha: 0, delay: 300, duration: 800 });
  }

  /** A spot this far in front of the head. */
  private ahead(distance: number): { x: number; y: number } {
    const head = this.slither.at(0);
    return { x: head.x + Math.cos(head.heading) * distance, y: head.y + Math.sin(head.heading) * distance };
  }

  private draw(): void {
    const g = this.g.clear();
    const hurt = this.hurtLeft > 0;
    const width = (behind: number) => (NECK_WIDTH + (TAIL_WIDTH - NECK_WIDTH) * (behind / this.length)) * this.bulge(behind);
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
    if (this.slither.staggered) {
      const { x, y } = this.slither.at(0);
      drawStunned(g, x, y, this.clock, 44);
    } else if (!this.slither.confused) this.drawTongue(g);
  }

  /** Snake Charmer: a question mark pops up over its head, sways, and is gone when it remembers where it was going. */
  private drawMark(dt: number): void {
    const confused = this.slither.confused && !this.headless;
    this.wonder = Phaser.Math.Clamp(this.wonder + (confused ? dt : -dt) / 0.16, 0, 1);
    this.mark.setVisible(this.wonder > 0);
    if (this.wonder === 0) return;
    const { x, y } = this.slither.at(0);
    const up = this.slither.staggered ? MARK_UP_STARS : MARK_UP;
    this.mark
      .setPosition(x, y - up + 5 * Math.sin(this.clock * 5))
      .setRotation(0.16 * Math.sin(this.clock * 3.4))
      .setScale(UI_SCALE * (confused ? Phaser.Math.Easing.Back.Out(this.wonder) : this.wonder));
  }

  /** A ring around every rock it's going to swallow, brighter as it gets close. */
  private drawFood(food: readonly { x: number; y: number; radius: number }[]): void {
    if (this.slither.staggered || this.headless) return; // no appetite
    const mouth = this.ahead(30);
    const beat = 0.5 + 0.5 * Math.sin(this.clock * 5);
    for (const rock of food) {
      const near = Math.max(0, 1 - Math.hypot(rock.x - mouth.x, rock.y - mouth.y) / SMELLS);
      this.g.lineStyle(3, SNAKE_GLOW, 0.3 + 0.25 * beat + 0.4 * near).strokeCircle(rock.x, rock.y, rock.radius + 7 + beat * 3);
    }
  }

  /** Amber beads at the tip of the tail, shaking (harder while it dashes). */
  private drawRattle(g: Phaser.GameObjects.Graphics): void {
    const tip = this.slither.at(this.length);
    const wild = this.slither.dashing || this.slither.pinned;
    const shake = this.headless ? 0 : Math.sin(this.clock * (wild ? 60 : 24)) * (wild ? 0.35 : 0.14);
    const a = tip.heading + Math.PI + shake;
    for (let k = 0; k < RATTLES; k++) {
      const x = tip.x + Math.cos(a) * (6 + k * 9);
      const y = tip.y + Math.sin(a) * (6 + k * 9);
      const r = 8 - k * 1.3;
      g.fillStyle(0x6b4a1c, 1).fillCircle(x, y, r);
      g.fillStyle(0xe0a94a, 1).fillCircle(x - 1, y - 1.5, r * 0.68);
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
