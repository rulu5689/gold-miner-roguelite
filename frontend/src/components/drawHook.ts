import type Phaser from "phaser";

export interface HookPose {
  originX: number;
  originY: number;
  tipX: number;
  tipY: number;
  angle: number;
}

/** Default hook: a twisted rope and a steel claw with curved, shaded prongs. */
export function drawClaw(g: Phaser.GameObjects.Graphics, h: HookPose): void {
  const dx = Math.sin(h.angle);
  const dy = Math.cos(h.angle);
  const nx = -dy;
  const ny = dx;
  const length = Math.hypot(h.tipX - h.originX, h.tipY - h.originY);

  // Rope: dark core, light strand and diagonal twists
  g.lineStyle(4, 0x4e342e).lineBetween(h.originX, h.originY, h.tipX, h.tipY);
  g.lineStyle(1.5, 0xbcaaa4, 0.9).lineBetween(h.originX + nx, h.originY + ny, h.tipX + nx, h.tipY + ny);
  g.lineStyle(1.5, 0x3e2723, 0.8);
  for (let d = 4; d < length - 6; d += 7) {
    const x = h.originX + dx * d;
    const y = h.originY + dy * d;
    g.lineBetween(x - nx * 2 - dx * 2, y - ny * 2 - dy * 2, x + nx * 2 + dx * 2, y + ny * 2 + dy * 2);
  }

  // Claw: two curved prongs (dark body, light edge), then a hub
  const prong = 17;
  for (const side of [-1, 1]) {
    const out = h.angle + side * 0.75;
    const mx = h.tipX + Math.sin(out) * prong * 0.6;
    const my = h.tipY + Math.cos(out) * prong * 0.6;
    const back = h.angle - side * 0.35;
    const ex = mx + Math.sin(back) * prong * 0.65;
    const ey = my + Math.cos(back) * prong * 0.65;
    g.lineStyle(6, 0x37474f).lineBetween(h.tipX, h.tipY, mx, my).lineBetween(mx, my, ex, ey);
    g.lineStyle(2, 0xcfd8dc).lineBetween(h.tipX, h.tipY, mx, my).lineBetween(mx, my, ex, ey);
    g.fillStyle(0xeceff1).fillCircle(ex, ey, 2);
  }
  g.fillStyle(0x263238).fillCircle(h.tipX, h.tipY, 7);
  g.fillStyle(0x90a4ae).fillCircle(h.tipX, h.tipY, 5);
  g.fillStyle(0xffffff, 0.7).fillCircle(h.tipX - 1.5, h.tipY - 1.5, 1.8);
}

/** Midas Claw form: a gold chain and a gold claw that sparkles. */
export function drawMidasClaw(g: Phaser.GameObjects.Graphics, h: HookPose, time: number): void {
  g.lineStyle(3, 0xb8860b).lineBetween(h.originX, h.originY, h.tipX, h.tipY);
  g.lineStyle(1, 0xffe082).lineBetween(h.originX, h.originY, h.tipX, h.tipY);
  const prong = 17;
  const spread = 0.65;
  for (const side of [-1, 1]) {
    const a = h.angle + side * spread;
    const ex = h.tipX + Math.sin(a) * prong;
    const ey = h.tipY + Math.cos(a) * prong;
    g.lineStyle(6, 0xb8860b).lineBetween(h.tipX, h.tipY, ex, ey);
    g.lineStyle(2, 0xffe082).lineBetween(h.tipX, h.tipY, ex, ey);
  }
  g.fillStyle(0xffd34d).fillCircle(h.tipX, h.tipY, 5);
  // Sparkles: small four-point stars blinking around the claw
  for (let i = 0; i < 3; i++) {
    const phase = (time * 0.003 + i / 3) % 1;
    const a = i * 2.1 + time * 0.001;
    const sx = h.tipX + Math.cos(a) * 16;
    const sy = h.tipY + Math.sin(a) * 16;
    const r = 4 * Math.sin(phase * Math.PI);
    g.lineStyle(1.5, 0xfffde7, 0.9);
    g.lineBetween(sx - r, sy, sx + r, sy);
    g.lineBetween(sx, sy - r, sx, sy + r);
  }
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

/** Bore Drill form: a chain and a spinning conical drill bit. */
export function drawDrill(g: Phaser.GameObjects.Graphics, h: HookPose, time: number): void {
  const dx = Math.sin(h.angle);
  const dy = Math.cos(h.angle);
  const nx = -dy;
  const ny = dx;
  const length = Math.hypot(h.tipX - h.originX, h.tipY - h.originY);

  // Chain: a line with small links
  g.lineStyle(2, 0x607d8b).lineBetween(h.originX, h.originY, h.tipX, h.tipY);
  g.lineStyle(2, 0x90a4ae);
  for (let d = 6; d < length - 14; d += 10) g.strokeCircle(h.originX + dx * d, h.originY + dy * d, 3);

  // Bit: base collar behind the tip, cone point just past it
  const back = 14;
  const ahead = 8;
  const half = 10;
  const bx = h.tipX - dx * back;
  const by = h.tipY - dy * back;
  const px = h.tipX + dx * ahead;
  const py = h.tipY + dy * ahead;
  g.fillStyle(0x455a64).fillRect(bx - 6, by - 6, 12, 12);
  g.fillStyle(0xb0bec5).fillTriangle(bx + nx * half, by + ny * half, bx - nx * half, by - ny * half, px, py);
  // Spiral bands moving toward the point
  g.lineStyle(2, 0x546e7a);
  for (let k = 0; k < 4; k++) {
    const t = (k / 4 + time * 0.004) % 1;
    const cx = bx + (px - bx) * t;
    const cy = by + (py - by) * t;
    const w = half * (1 - t);
    g.lineBetween(cx + nx * w, cy + ny * w, cx - nx * w + dx * 4, cy - ny * w + dy * 4);
  }
}

/** Kraken form: a tapering, wavy tentacle with suckers and a curled tip. */
export function drawKraken(g: Phaser.GameObjects.Graphics, h: HookPose, time: number): void {
  const dx = Math.sin(h.angle);
  const dy = Math.cos(h.angle);
  const nx = -dy;
  const ny = dx;
  const length = Math.hypot(h.tipX - h.originX, h.tipY - h.originY);
  const step = 6;
  for (let d = 0; d <= length; d += step) {
    const t = length > 0 ? d / length : 1;
    const wave = Math.sin(d * 0.06 - time * 0.008) * 5 * t;
    const x = h.originX + dx * d + nx * wave;
    const y = h.originY + dy * d + ny * wave;
    const w = 8 - 4 * t;
    g.fillStyle(0x8e3a59).fillCircle(x, y, w);
    if (Math.round(d / step) % 2 === 0 && d > 10) {
      g.fillStyle(0xf8bbd0).fillCircle(x + nx * (w - 1.5), y + ny * (w - 1.5), 1.8);
    }
  }
  // Curled tip
  g.lineStyle(4, 0x8e3a59);
  g.beginPath();
  g.arc(h.tipX + nx * 5, h.tipY + ny * 5, 6, h.angle, h.angle + Math.PI * 1.3);
  g.strokePath();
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
