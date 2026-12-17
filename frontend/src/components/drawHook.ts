import type Phaser from "phaser";

export interface HookPose {
  originX: number;
  originY: number;
  tipX: number;
  tipY: number;
  angle: number;
}

/** Default hook: thin rope and a two-pronged claw. */
export function drawClaw(g: Phaser.GameObjects.Graphics, h: HookPose): void {
  g.lineStyle(2, 0x2a1d10).lineBetween(h.originX, h.originY, h.tipX, h.tipY);
  const prong = 14;
  const spread = 0.6;
  g.lineStyle(4, 0x9e9e9e);
  for (const side of [-1, 1]) {
    const a = h.angle + side * spread;
    g.lineBetween(h.tipX, h.tipY, h.tipX + Math.sin(a) * prong, h.tipY + Math.cos(a) * prong);
  }
  g.fillStyle(0x616161).fillCircle(h.tipX, h.tipY, 4);
}

/** Black Hole form: a dark energy tether and a swirling disc with a glowing ring. */
export function drawBlackHole(g: Phaser.GameObjects.Graphics, h: HookPose, time: number, pullRadius: number, pulling: boolean): void {
  g.lineStyle(3, 0x4a148c, 0.9).lineBetween(h.originX, h.originY, h.tipX, h.tipY);
  g.lineStyle(1, 0xce93d8, 0.8).lineBetween(h.originX, h.originY, h.tipX, h.tipY);

  if (pulling) {
    // Pull range, with faint rings drifting inward
    g.lineStyle(1, 0x9c27b0, 0.35).strokeCircle(h.tipX, h.tipY, pullRadius);
    const phase = (time * 0.002) % 1;
    for (const k of [0, 0.5]) {
      const r = pullRadius * (1 - ((phase + k) % 1));
      g.lineStyle(1, 0xce93d8, 0.4 * (1 - r / pullRadius)).strokeCircle(h.tipX, h.tipY, r);
    }
  }

  // Accretion disc: two-tone arcs spinning around a black core
  const spin = time * 0.006;
  g.fillStyle(0xff9800, 0.25).fillCircle(h.tipX, h.tipY, 15);
  for (let i = 0; i < 6; i++) {
    const a = spin + (i * Math.PI) / 3;
    g.lineStyle(3, i % 2 ? 0xffb74d : 0xab47bc, 0.9);
    g.beginPath();
    g.arc(h.tipX, h.tipY, 12, a, a + 0.7);
    g.strokePath();
  }
  g.fillStyle(0x000000).fillCircle(h.tipX, h.tipY, 8);
}

/** Sandworm form: a thick ringed body with a round toothed mouth at the tip. */
export function drawSandworm(g: Phaser.GameObjects.Graphics, h: HookPose, time: number): void {
  const dx = Math.sin(h.angle);
  const dy = Math.cos(h.angle);
  const length = Math.hypot(h.tipX - h.originX, h.tipY - h.originY);
  const nx = -dy; // normal, for the body's width and wiggle
  const ny = dx;

  // Body: thick ringed segments that wiggle slightly
  const step = 9;
  for (let d = 0; d < length; d += step) {
    const wiggle = Math.sin(d * 0.08 - time * 0.012) * Math.min(4, d * 0.05);
    const x = h.originX + dx * d + nx * wiggle;
    const y = h.originY + dy * d + ny * wiggle;
    const width = 5 + Math.min(4, d * 0.04);
    g.fillStyle(0xc9a46b).fillCircle(x, y, width);
    g.lineStyle(1.5, 0x8a6a3c).lineBetween(x + nx * width, y + ny * width, x - nx * width, y - ny * width);
  }

  // Mouth: open ring with teeth pointing inward
  const r = 11;
  g.fillStyle(0xb48a52).fillCircle(h.tipX, h.tipY, r + 3);
  g.fillStyle(0x3b1d12).fillCircle(h.tipX, h.tipY, r - 2);
  g.fillStyle(0xf3ead2);
  const teeth = 10;
  for (let i = 0; i < teeth; i++) {
    const a = (Math.PI * 2 * i) / teeth + time * 0.002;
    const ox = h.tipX + Math.cos(a) * (r - 1);
    const oy = h.tipY + Math.sin(a) * (r - 1);
    const ix = h.tipX + Math.cos(a) * (r - 6);
    const iy = h.tipY + Math.sin(a) * (r - 6);
    const px = -Math.sin(a) * 2;
    const py = Math.cos(a) * 2;
    g.fillTriangle(ox + px, oy + py, ox - px, oy - py, ix, iy);
  }
}
