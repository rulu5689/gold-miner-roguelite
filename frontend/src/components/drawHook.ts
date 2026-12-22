import type Phaser from "phaser";

export interface Point {
  x: number;
  y: number;
}

export interface HookPose {
  originX: number;
  originY: number;
  tipX: number;
  tipY: number;
  /** Direction the tip is facing (the swing angle, or the travel heading while out). */
  angle: number;
  /** The rope from the winch to the tip; a straight line when omitted. */
  path?: Point[];
  /** Claw: 0 = wide open (flying out), 1 = shut on a load. */
  grip?: number;
}

/** Claw grip when none is given (resting). */
const DEFAULT_GRIP = 0.55;

interface Sample extends Point {
  /** Direction along the rope (unit vector) and its normal. */
  dx: number;
  dy: number;
  nx: number;
  ny: number;
  /** Distance from the winch, and the same as a share of the rope's length. */
  d: number;
  t: number;
}

function ropeOf(h: HookPose): Point[] {
  return h.path && h.path.length >= 2 ? h.path : [{ x: h.originX, y: h.originY }, { x: h.tipX, y: h.tipY }];
}

function ropeLength(points: Point[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) len += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  return len;
}

/** Points every `step` px along the rope (curved paths included), with direction and normal. */
function samples(h: HookPose, step: number, from = 0, to = Infinity): Sample[] {
  const pts = ropeOf(h);
  const total = ropeLength(pts);
  const out: Sample[] = [];
  let seg = 1;
  let segStart = 0;
  for (let d = from; d <= Math.min(total, to); d += step) {
    while (seg < pts.length - 1 && segStart + Math.hypot(pts[seg].x - pts[seg - 1].x, pts[seg].y - pts[seg - 1].y) < d) {
      segStart += Math.hypot(pts[seg].x - pts[seg - 1].x, pts[seg].y - pts[seg - 1].y);
      seg++;
    }
    const a = pts[seg - 1];
    const b = pts[seg];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const dx = (b.x - a.x) / len;
    const dy = (b.y - a.y) / len;
    const k = Math.min(1, Math.max(0, (d - segStart) / len));
    out.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, dx, dy, nx: -dy, ny: dx, d, t: total > 0 ? d / total : 1 });
  }
  return out;
}

function stroke(g: Phaser.GameObjects.Graphics, h: HookPose, width: number, color: number, alpha = 1, offset = 0): void {
  const pts = ropeOf(h);
  const shifted = offset ? samples(h, 6).map((s) => ({ x: s.x + s.nx * offset, y: s.y + s.ny * offset })) : pts;
  g.lineStyle(width, color, alpha).strokePoints(shifted, false, false);
}

/** Default hook: a braided steel cable and a grapple claw with curved, shaded prongs. */
export function drawClaw(g: Phaser.GameObjects.Graphics, h: HookPose): void {
  // Rope: dark core, light strand and diagonal twists, following the path
  stroke(g, h, 4, 0x3a4560);
  stroke(g, h, 1.5, 0xc9d3e4, 0.9, 1);
  g.lineStyle(1.5, 0x1c2233, 0.8);
  const all = samples(h, 7, 4);
  for (const s of all.slice(0, -1)) {
    g.lineBetween(s.x - s.nx * 2 - s.dx * 2, s.y - s.ny * 2 - s.dy * 2, s.x + s.nx * 2 + s.dx * 2, s.y + s.ny * 2 + s.dy * 2);
  }

  // Claw: two curved prongs (dark body, light edge), then a hub
  const prong = 17;
  const grip = h.grip ?? DEFAULT_GRIP;
  for (const side of [-1, 1]) {
    const out = h.angle + side * (1.0 - 0.45 * grip);
    const mx = h.tipX + Math.sin(out) * prong * 0.6;
    const my = h.tipY + Math.cos(out) * prong * 0.6;
    const back = h.angle - side * (0.1 + 0.45 * grip);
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
  stroke(g, h, 3, 0xb8860b);
  stroke(g, h, 1, 0xffe082);
  const prong = 17;
  const spread = 0.92 - 0.5 * (h.grip ?? DEFAULT_GRIP);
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
  stroke(g, h, 3, 0x4a148c, 0.9);
  stroke(g, h, 1, 0xce93d8, 0.8);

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
  const total = ropeLength(ropeOf(h));

  // Chain: a line with small links
  stroke(g, h, 2, 0x607d8b);
  g.lineStyle(2, 0x90a4ae);
  for (const s of samples(h, 10, 6, total - 14)) g.strokeCircle(s.x, s.y, 3);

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
  const step = 6;
  for (const s of samples(h, step)) {
    const wave = Math.sin(s.d * 0.06 - time * 0.008) * 5 * s.t;
    const x = s.x + s.nx * wave;
    const y = s.y + s.ny * wave;
    const w = 8 - 4 * s.t;
    g.fillStyle(0x8e3a59).fillCircle(x, y, w);
    if (Math.round(s.d / step) % 2 === 0 && s.d > 10) g.fillStyle(0xf8bbd0).fillCircle(x + s.nx * (w - 1.5), y + s.ny * (w - 1.5), 1.8);
  }
  // Curled tip
  const nx = -Math.cos(h.angle);
  const ny = Math.sin(h.angle);
  g.lineStyle(4, 0x8e3a59);
  g.beginPath();
  g.arc(h.tipX + nx * 5, h.tipY + ny * 5, 6, h.angle, h.angle + Math.PI * 1.3);
  g.strokePath();
}

/**
 * Kraken lash: a thin tentacle whipping from the tip to `to`. `wiggle` fades the wave out as it
 * pulls taut; suckers line the inner side.
 */
export function drawLash(g: Phaser.GameObjects.Graphics, from: Point, to: Point, time: number, wiggle = 1): void {
  const len = Math.hypot(to.x - from.x, to.y - from.y);
  if (len < 2) return;
  const dx = (to.x - from.x) / len;
  const dy = (to.y - from.y) / len;
  const steps = Math.max(3, Math.ceil(len / 4));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const wave = Math.sin(t * Math.PI) * Math.sin(t * 9 - time * 0.03) * 4 * wiggle;
    const x = from.x + dx * len * t - dy * wave;
    const y = from.y + dy * len * t + dx * wave;
    const w = 4.5 - 3 * t;
    g.fillStyle(0x8e3a59).fillCircle(x, y, w);
    if (i % 2 === 0 && i > 0 && i < steps) g.fillStyle(0xf8bbd0).fillCircle(x + dy * (w - 1), y - dx * (w - 1), 1.2);
  }
  // Curled tip wrapped around the loot
  g.lineStyle(2.5, 0x8e3a59).strokeCircle(to.x, to.y, 5);
}

/** Sandworm form: a thick ringed body with a round toothed mouth at the tip. */
export function drawSandworm(g: Phaser.GameObjects.Graphics, h: HookPose, time: number): void {
  // Body: thick ringed segments that wiggle slightly, following the path
  for (const s of samples(h, 9)) {
    const wiggle = Math.sin(s.d * 0.08 - time * 0.012) * Math.min(4, s.d * 0.05);
    const x = s.x + s.nx * wiggle;
    const y = s.y + s.ny * wiggle;
    const width = 5 + Math.min(4, s.d * 0.04);
    g.fillStyle(0xc9a46b).fillCircle(x, y, width);
    g.lineStyle(1.5, 0x8a6a3c).lineBetween(x + s.nx * width, y + s.ny * width, x - s.nx * width, y - s.ny * width);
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

/** Orbiting Pebbles: little stones circling the tip. */
export function drawPebbles(g: Phaser.GameObjects.Graphics, pebbles: Point[]): void {
  for (const p of pebbles) {
    g.fillStyle(0x000000, 0.3).fillCircle(p.x + 1, p.y + 2, 6);
    g.fillStyle(0x9e9e9e).fillCircle(p.x, p.y, 6);
    g.fillStyle(0xe0e0e0).fillCircle(p.x - 2, p.y - 2, 2.2);
  }
}
