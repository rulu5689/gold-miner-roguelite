import type Phaser from "phaser";

/** The sign for languages: a globe with its lines, for whoever can't read what's written beside it. */
export function globe(scene: Phaser.Scene, x: number, y: number, r: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  const w = Math.max(2, r / 7);
  for (const [color, width] of [[0x1a0c04, w * 2.3], [0xffd54f, w]] as const) {
    g.lineStyle(width, color).strokeCircle(x, y, r).strokeEllipse(x, y, r * 0.95, r * 2, 40);
    g.lineBetween(x, y - r, x, y + r).lineBetween(x - r, y, x + r, y);
    const [dy, dx] = [r * 0.5, r * 0.86];
    g.lineBetween(x - dx, y - dy, x + dx, y - dy).lineBetween(x - dx, y + dy, x + dx, y + dy);
  }
  return g;
}
