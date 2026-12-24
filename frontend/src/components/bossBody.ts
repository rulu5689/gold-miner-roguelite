import type Phaser from "phaser";

/** What a boss's body can do on screen. Its armour and heart are field items the hook grabs. */
export interface BossBody {
  /** Wind up and hurl rocks: returns where they fly from. */
  throwRock(): { x: number; y: number };
  /** Lost some armour. */
  hurt(): void;
  /** Grew some armour back. */
  regrow(): void;
  /** The heart is exposed (true) or covered again (false). */
  setStaggered(on: boolean): void;
  /** Defeated: fall apart. `onDust` gets spots for dust clouds. */
  crumble(onDust: (x: number, y: number) => void): void;
}

/** The heart can be taken: a golden glow this far around it (drawn on `glow`), and stars circling it. */
export function drawStunned(g: Phaser.GameObjects.Graphics, x: number, y: number, clock: number, reach: number, glow = g): void {
  const pulse = 0.5 + 0.5 * Math.sin(clock * 7);
  for (let k = 0; k < 4; k++) glow.fillStyle(0xffd54f, 0.1 + 0.05 * pulse).fillCircle(x, y, reach + k * 8 + pulse * 6);
  drawStars(g, x, y, clock, reach);
}

/** Stars circling this far around a head that took a knock. */
export function drawStars(g: Phaser.GameObjects.Graphics, x: number, y: number, clock: number, reach: number): void {
  for (let k = 0; k < 4; k++) {
    const a = clock * 3.2 + (k * Math.PI) / 2;
    const sx = x + Math.cos(a) * (reach + 18);
    const sy = y + Math.sin(a) * (reach + 6);
    g.fillStyle(0xfff3b0, 1);
    g.fillTriangle(sx - 9, sy, sx + 9, sy, sx, sy - 3.5).fillTriangle(sx - 9, sy, sx + 9, sy, sx, sy + 3.5);
    g.fillTriangle(sx, sy - 9, sx, sy + 9, sx - 3.5, sy).fillTriangle(sx, sy - 9, sx, sy + 9, sx + 3.5, sy);
  }
}
