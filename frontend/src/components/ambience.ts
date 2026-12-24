import type Phaser from "phaser";
import type { Light } from "../art/decor";
import { GAME_HEIGHT, GAME_WIDTH } from "../config";
import { GROUND_Y } from "../game/layout";
import { SpritePool } from "./spritePool";

/** In front of the earth, behind everything that can be grabbed. */
const DEPTH = 2;
const MOTES = 22;

/** The mine breathes: lanterns flicker, mushrooms pulse, dust drifts through the light. */
export class Ambience {
  private readonly light: SpritePool;
  private readonly motes: { x: number; y: number; phase: number; speed: number; size: number }[];
  private time = Math.random() * 100;

  constructor(
    scene: Phaser.Scene,
    private readonly lights: readonly Light[],
  ) {
    this.light = new SpritePool(scene, DEPTH, "ADD");
    this.motes = Array.from({ length: MOTES }, () => ({
      x: Math.random() * GAME_WIDTH,
      y: GROUND_Y + 40 + Math.random() * (GAME_HEIGHT - GROUND_Y - 60),
      phase: Math.random() * 7,
      speed: 4 + Math.random() * 9,
      size: 0.05 + Math.random() * 0.07,
    }));
  }

  update(dt: number): void {
    this.time += dt;
    const t = this.time;
    this.light.begin();
    this.lights.forEach((l, i) => {
      // A flame jumps about, a mushroom breathes
      const k = l.kind === "lantern" ? 0.72 + 0.16 * Math.sin(t * 9 + i) * Math.sin(t * 5.3 + i * 2) + 0.12 * Math.sin(t * 23 + i) : 0.6 + 0.4 * Math.sin(t * 1.3 + i * 1.9);
      this.light.put("fx:glow", l.x, l.y, 0, (l.radius / 32) * (0.92 + 0.08 * k), undefined, (l.kind === "lantern" ? 0.3 : 0.26) * k, l.color);
    });
    for (const m of this.motes) {
      m.x += m.speed * dt;
      m.y += Math.sin(t * 0.7 + m.phase) * 5 * dt;
      if (m.x > GAME_WIDTH + 10) m.x = -10;
      this.light.put("fx:glow", m.x, m.y, 0, m.size, undefined, 0.35 + 0.25 * Math.sin(t * 0.9 + m.phase), 0xffdcaa);
    }
    this.light.end();
  }
}
