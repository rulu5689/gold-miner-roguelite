import Phaser from "phaser";
import type { Effects } from "../art/effects";
import { ART_SCALE } from "../art/textures";
import { sound } from "../audio/sound";
import { GAME_HEIGHT, GAME_WIDTH } from "../config";
import { GROUND_Y } from "../game/layout";
import { cracksFor, type Crack } from "../game/oneMoreRock";

const TOP = GROUND_Y + 6;
/** How dark the mine gets when the clock has run out. */
const GLOOM = 0.34;
/** The widest crack, px. */
const WIDEST = 13;
/** How fast new cracks open, per second. */
const OPENING = 0.55;
/** Rubble: how far apart the rocks lie, px. */
const ACROSS = 104;
const UP = 92;
/** From the first rock falling to the last one lying still, ms. */
export const COLLAPSE_MS = 1500;

/** The roof of the mine while you go on after time is up: it cracks from throw to throw, earth trickles down, and in the end it may all come down. */
export class Roof {
  private readonly cracks: Crack[];
  private readonly drawing: Phaser.GameObjects.Graphics;
  private readonly gloom: Phaser.GameObjects.Rectangle;
  /** How far the cracks have opened, 0..1, and how far that was when they were last drawn. */
  private open = 0;
  private drawn = -1;
  private beat = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly effects: Effects,
    seed: string,
    depth: number,
  ) {
    const random = new Phaser.Math.RandomDataGenerator([seed]);
    this.cracks = cracksFor(() => random.frac(), GAME_WIDTH, TOP, GAME_HEIGHT - 30);
    this.gloom = scene.add.rectangle(0, TOP, GAME_WIDTH, GAME_HEIGHT - TOP, 0x0c0402).setOrigin(0).setDepth(depth).setAlpha(0);
    scene.tweens.add({ targets: this.gloom, alpha: GLOOM, duration: 700 });
    this.drawing = scene.add.graphics().setDepth(depth + 0.05);
  }

  /** `strain`: how badly it's cracked, 0..1. `lifting`: something is on its way up right now, and that shakes it (0: nothing, 1: it's about to fall). */
  update(dt: number, strain: number, lifting: number): void {
    if (this.open < strain) this.open = Math.min(strain, this.open + dt * OPENING * (0.4 + lifting));
    if (Math.abs(this.open - this.drawn) > 0.004) this.draw();

    if (Math.random() < dt * (0.5 + 3 * strain + 9 * lifting)) {
      const { x, y } = this.tip();
      this.effects.dust(x, y, 0x8d6e63, lifting > 0 ? 4 : 2);
      if (lifting > 0.3 && Math.random() < 0.5) this.effects.chips(x, TOP + 8, 0x6b5346, 3);
    }
    if (lifting <= 0) return void (this.beat = 0);
    this.beat -= dt;
    if (this.beat > 0) return;
    this.beat = 0.95 - 0.5 * lifting;
    sound.heartbeat(lifting);
    if (Math.random() < 0.35 + lifting * 0.4) sound.groan(lifting);
  }

  /** The end of a crack that's open. */
  private tip(): { x: number; y: number } {
    const open = this.cracks.filter((crack) => crack.points[0].at <= this.open);
    const { points } = open.length > 0 ? Phaser.Utils.Array.GetRandom(open) : this.cracks[0];
    return points.filter((p) => p.at <= this.open).pop() ?? points[0];
  }

  private draw(): void {
    this.drawn = this.open;
    const g = this.drawing.clear();
    for (const [grow, shift, color, alpha] of [[2.5, 1.6, 0xe0a877, 0.2], [0, 0, 0x0e0502, 0.92]] as const) {
      g.fillStyle(color, alpha);
      for (const { points, size } of this.cracks) {
        const end = points.filter((p) => p.at <= this.open).length;
        if (end === 0) continue;
        const shown = points.slice(0, end);
        const next = points[end];
        if (next) {
          const last = shown[end - 1];
          const k = (this.open - last.at) / Math.max(1e-6, next.at - last.at);
          shown.push({ x: last.x + (next.x - last.x) * k, y: last.y + (next.y - last.y) * k, at: this.open });
        }
        const wide = (at: number) => (WIDEST * size * Math.min(1, 0.25 + (this.open - at) * 1.5) + (this.open > at ? grow : 0)) / 2;
        for (let i = 1; i < shown.length; i++) {
          const [a, b] = [shown[i - 1], shown[i]];
          const [wa, wb] = [wide(a.at), i === shown.length - 1 ? 0.4 : wide(b.at)];
          const long = Math.hypot(b.x - a.x, b.y - a.y) || 1;
          const [nx, ny] = [-(b.y - a.y) / long, (b.x - a.x) / long];
          g.fillTriangle(a.x + nx * wa + shift, a.y + ny * wa + shift, a.x - nx * wa + shift, a.y - ny * wa + shift, b.x + nx * wb + shift, b.y + ny * wb + shift);
          g.fillTriangle(a.x - nx * wa + shift, a.y - ny * wa + shift, b.x + nx * wb + shift, b.y + ny * wb + shift, b.x - nx * wb + shift, b.y - ny * wb + shift);
          if (i > 1) g.fillCircle(a.x + shift, a.y + shift, wa);
        }
      }
    }
  }

  /** It all comes down. `rocks`: textures of rocks with the size they're drawn for. Takes COLLAPSE_MS. */
  collapse(rocks: readonly { texture: string; radius: number }[], depth: number): void {
    const { scene, effects } = this;
    this.open = 1;
    this.draw();
    sound.collapse();
    effects.shake(650, 0.009);
    const rows = Math.ceil((GAME_HEIGHT - TOP) / UP);
    for (let row = 0; row < rows; row++) {
      for (let x = (row % 2) * (ACROSS / 2) - 10; x < GAME_WIDTH + ACROSS / 2; x += ACROSS) {
        const rock = Phaser.Utils.Array.GetRandom([...rocks]);
        const size = ((ACROSS * (0.56 + Math.random() * 0.2)) / rock.radius) * (1 / ART_SCALE);
        const [toX, toY] = [x + (Math.random() - 0.5) * 34, GAME_HEIGHT - 22 - row * UP + (Math.random() - 0.5) * 26];
        const from = TOP + 12 + Math.random() * 40;
        const delay = (row / rows) * COLLAPSE_MS * 0.5 + Math.random() * 190;
        const stone = scene.add.image(toX, from, rock.texture).setDepth(depth + row * 0.01).setScale(0).setTint(Phaser.Display.Color.GetColor(176 + row * 6, 150 + row * 6, 132 + row * 5)).setRotation(Math.random() * 6);
        scene.tweens.add({ targets: stone, scale: size, delay, duration: 110 });
        scene.tweens.add({
          targets: stone,
          y: toY,
          rotation: stone.rotation + (Math.random() - 0.5) * 2.4,
          delay,
          duration: 200 + Math.max(0, toY - from) * 0.5,
          ease: "Quad.in",
          onComplete: () => Math.random() < 0.3 && effects.dust(toX, toY + 20, 0xa1887f, 6),
        });
      }
    }
    const cloud = scene.add.rectangle(0, TOP, GAME_WIDTH, GAME_HEIGHT - TOP, 0x7a5a48).setOrigin(0).setDepth(depth + 1).setAlpha(0);
    scene.tweens.add({ targets: cloud, alpha: 0.62, duration: COLLAPSE_MS * 0.45, ease: "Quad.out" });
    scene.tweens.add({ targets: cloud, alpha: 0.16, delay: COLLAPSE_MS * 0.6, duration: 1300 });
    for (let i = 0; i < 16; i++) scene.time.delayedCall(i * 55, () => effects.dust(Math.random() * GAME_WIDTH, TOP + 10 + Math.random() * 60, 0xbcaaa4, 12));
  }
}
