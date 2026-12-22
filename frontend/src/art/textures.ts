/**
 * Procedural art: every texture is painted once with the Canvas 2D API (gradients, soft shadows,
 * facets) and then reused as an image. No image files are needed.
 *
 * Textures are painted at ART_SCALE x size and shown at 1 / ART_SCALE, so they stay sharp when the
 * canvas is scaled up to fit a large window.
 */
import type Phaser from "phaser";
import { GAME_HEIGHT, GAME_WIDTH } from "../config";
import { GROUND_Y } from "../game/layout";
import type { Mineral } from "../game/types";

export const ART_SCALE = 2;

type Ctx = CanvasRenderingContext2D;

// --- Small helpers ---------------------------------------------------------------------------

function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Lighten (amount > 0) or darken (amount < 0) a #rrggbb color; returns rgb(). */
function shade(hex: string, amount: number, alpha = 1): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(amount >= 0 ? c + (255 - c) * amount : c * (1 + amount));
  return `rgba(${mix((n >> 16) & 255)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)}, ${alpha})`;
}

function paint(scene: Phaser.Scene, key: string, width: number, height: number, draw: (ctx: Ctx) => void): void {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, Math.ceil(width), Math.ceil(height));
  if (!texture) return;
  draw(texture.getContext());
  texture.refresh();
}

/** A rounded, irregular closed shape (nuggets, rocks). */
function blobPath(cx: number, cy: number, r: number, rand: () => number, points: number, rough: number): Path2D {
  const pts = Array.from({ length: points }, (_, i) => {
    const a = (i / points) * Math.PI * 2 + rand() * 0.3;
    const d = r * (1 - rough * rand());
    return [cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.92] as const;
  });
  const path = new Path2D();
  const mid = (i: number) => {
    const [x1, y1] = pts[i % points];
    const [x2, y2] = pts[(i + 1) % points];
    return [(x1 + x2) / 2, (y1 + y2) / 2] as const;
  };
  const [sx, sy] = mid(0);
  path.moveTo(sx, sy);
  for (let i = 1; i <= points; i++) {
    const [px, py] = pts[i % points];
    const [mx, my] = mid(i);
    path.quadraticCurveTo(px, py, mx, my);
  }
  path.closePath();
  return path;
}

function withShadow(ctx: Ctx, r: number, draw: () => void): void {
  ctx.save();
  ctx.shadowColor = "rgba(0, 4, 20, 0.6)";
  ctx.shadowBlur = r * 0.35;
  ctx.shadowOffsetY = r * 0.18;
  draw();
  ctx.restore();
}

function polygon(cx: number, cy: number, r: number, sides: number, rotation: number): [number, number][] {
  return Array.from({ length: sides }, (_, i) => {
    const a = rotation + (i / sides) * Math.PI * 2;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });
}

function fillPoly(ctx: Ctx, pts: [number, number][], style: string | CanvasGradient): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = style;
  ctx.fill();
}

function sparkle(ctx: Ctx, x: number, y: number, size: number, alpha = 0.95): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  const glow = ctx.createRadialGradient(x, y, 0, x, y, size);
  glow.addColorStop(0, "rgba(255,255,255,0.9)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(x - size, y - size, size * 2, size * 2);
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.quadraticCurveTo(x, y, x + size, y);
  ctx.quadraticCurveTo(x, y, x, y + size);
  ctx.quadraticCurveTo(x, y, x - size, y);
  ctx.quadraticCurveTo(x, y, x, y - size);
  ctx.fill();
  ctx.restore();
}

// --- Items -----------------------------------------------------------------------------------

const GOLD = "#f5c022";

/** A soft round glow (for lights, ore crystals, engines). */
function halo(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/**
 * Ore asteroid: a dark rock bristling with glowing crystals of `glow` (gold ore, or what Midas Claw
 * turns junk into). `lit` false = burnt-out stone (Alchemist's Touch gone wrong): no crystals.
 */
function drawOre(ctx: Ctx, cx: number, cy: number, r: number, glow: string, rand: () => number, lit = true): void {
  const path = blobPath(cx, cy, r, rand, 10, 0.24);
  if (lit) halo(ctx, cx, cy, r * 1.45, shade(glow, 0, 0.28));
  withShadow(ctx, r, () => {
    ctx.fillStyle = "#1b1824";
    ctx.fill(path);
  });
  const body = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.45, r * 0.1, cx, cy, r * 1.05);
  body.addColorStop(0, lit ? "#6d6478" : "#8f8a98");
  body.addColorStop(0.6, lit ? "#3f3949" : "#5c5866");
  body.addColorStop(1, "#1d1a24");
  ctx.fillStyle = body;
  ctx.fill(path);
  ctx.save();
  ctx.clip(path);
  // Craters
  for (let i = 0; i < 4; i++) {
    const x = cx + (rand() - 0.5) * r * 1.4;
    const y = cy + (rand() - 0.5) * r * 1.4;
    const cr = r * (0.12 + rand() * 0.16);
    ctx.fillStyle = "rgba(0,0,0,0.28)";
    ctx.beginPath();
    ctx.arc(x, y, cr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
    ctx.lineWidth = Math.max(1, r * 0.03);
    ctx.beginPath();
    ctx.arc(x, y, cr, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  }
  ctx.restore();
  if (lit) {
    // Crystals poking out of the rock, brightest on the top-left
    const count = 3 + Math.round(r / 12);
    for (let i = 0; i < count; i++) {
      const a = rand() * Math.PI * 2;
      const d = r * (0.1 + rand() * 0.55);
      const x = cx + Math.cos(a) * d;
      const y = cy + Math.sin(a) * d;
      const s = r * (0.18 + rand() * 0.22);
      halo(ctx, x, y, s * 1.8, shade(glow, 0.2, 0.35));
      const tilt = rand() * Math.PI;
      const shard: [number, number][] = [
        [x + Math.cos(tilt) * s, y + Math.sin(tilt) * s],
        [x + Math.cos(tilt + 2.2) * s * 0.55, y + Math.sin(tilt + 2.2) * s * 0.55],
        [x - Math.cos(tilt) * s * 0.7, y - Math.sin(tilt) * s * 0.7],
        [x + Math.cos(tilt - 2.2) * s * 0.55, y + Math.sin(tilt - 2.2) * s * 0.55],
      ];
      const g = ctx.createLinearGradient(shard[2][0], shard[2][1], shard[0][0], shard[0][1]);
      g.addColorStop(0, shade(glow, -0.35));
      g.addColorStop(0.6, glow);
      g.addColorStop(1, shade(glow, 0.6));
      fillPoly(ctx, shard, g);
    }
    sparkle(ctx, cx - r * 0.35, cy - r * 0.4, r * 0.32, 0.85);
  }
  ctx.lineWidth = Math.max(1, r * 0.05);
  ctx.strokeStyle = "rgba(10,8,16,0.8)";
  ctx.stroke(path);
}

/** Space junk: a bent, riveted steel plate with a dangling wire. */
function drawScrap(ctx: Ctx, cx: number, cy: number, r: number, rand: () => number): void {
  const pts: [number, number][] = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2 + rand() * 0.5;
    const d = r * (0.65 + rand() * 0.35);
    return [cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8];
  });
  withShadow(ctx, r, () => fillPoly(ctx, pts, "#2a3040"));
  const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  g.addColorStop(0, "#c3cad8");
  g.addColorStop(0.5, "#7e889c");
  g.addColorStop(1, "#3c4456");
  fillPoly(ctx, pts, g);
  // A bend line, rivets, a scorch mark
  ctx.strokeStyle = "rgba(30,34,48,0.7)";
  ctx.lineWidth = Math.max(1, r * 0.08);
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  ctx.lineTo(pts[3][0], pts[3][1]);
  ctx.stroke();
  ctx.fillStyle = "#e3e8f0";
  for (let i = 0; i < 4; i++) {
    const [x, y] = pts[i];
    ctx.beginPath();
    ctx.arc(cx + (x - cx) * 0.7, cy + (y - cy) * 0.7, Math.max(1, r * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }
  halo(ctx, cx + r * 0.2, cy + r * 0.15, r * 0.45, "rgba(20,14,10,0.45)");
  ctx.strokeStyle = "#ff7043";
  ctx.lineWidth = Math.max(1, r * 0.06);
  ctx.beginPath();
  ctx.moveTo(pts[4][0], pts[4][1]);
  ctx.quadraticCurveTo(pts[4][0] - r * 0.3, pts[4][1] + r * 0.5, pts[4][0] + r * 0.1, pts[4][1] + r * 0.7);
  ctx.stroke();
  ctx.strokeStyle = "rgba(15,18,28,0.85)";
  ctx.lineWidth = Math.max(1, r * 0.05);
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.stroke();
}

/** A dead satellite: a dark body with two blue solar wings and a bent antenna. */
function drawSatellite(ctx: Ctx, cx: number, cy: number, r: number, rand: () => number): void {
  const tilt = (rand() - 0.5) * 0.6;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);
  const bw = r * 0.55;
  const bh = r * 0.62;
  const wing = (side: number) => {
    const x0 = side * (bw * 0.5 + r * 0.08);
    const w = r * 0.78;
    ctx.fillStyle = "#4b556c";
    ctx.fillRect(x0, -r * 0.04, side * r * 0.1, r * 0.08);
    const px = side > 0 ? x0 + r * 0.1 : x0 - r * 0.1 - w;
    const g = ctx.createLinearGradient(px, -bh * 0.5, px + w, bh * 0.5);
    g.addColorStop(0, "#5b8ee8");
    g.addColorStop(1, "#1d3a7a");
    ctx.fillStyle = g;
    ctx.fillRect(px, -bh * 0.42, w, bh * 0.84);
    ctx.strokeStyle = "rgba(200,220,255,0.35)";
    ctx.lineWidth = Math.max(1, r * 0.03);
    for (let k = 1; k < 4; k++) {
      ctx.beginPath();
      ctx.moveTo(px + (w * k) / 4, -bh * 0.42);
      ctx.lineTo(px + (w * k) / 4, bh * 0.42);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px + w, 0);
    ctx.stroke();
    // one wing is cracked
    if (side < 0) {
      ctx.strokeStyle = "rgba(20,20,30,0.8)";
      ctx.beginPath();
      ctx.moveTo(px + w * 0.2, -bh * 0.42);
      ctx.lineTo(px + w * 0.45, 0);
      ctx.lineTo(px + w * 0.3, bh * 0.42);
      ctx.stroke();
    }
  };
  wing(-1);
  wing(1);
  withShadow(ctx, r, () => {
    ctx.fillStyle = "#2a3040";
    ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
  });
  const body = ctx.createLinearGradient(-bw / 2, -bh / 2, bw / 2, bh / 2);
  body.addColorStop(0, "#aeb6c6");
  body.addColorStop(1, "#495268");
  ctx.fillStyle = body;
  ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
  ctx.fillStyle = "#2c3346";
  ctx.fillRect(-bw * 0.3, -bh * 0.3, bw * 0.6, bh * 0.25);
  ctx.fillStyle = "#3a1c1c";
  ctx.beginPath();
  ctx.arc(0, bh * 0.2, r * 0.07, 0, Math.PI * 2);
  ctx.fill();
  // Bent antenna and dish
  ctx.strokeStyle = "#c9d3e4";
  ctx.lineWidth = Math.max(1, r * 0.04);
  ctx.beginPath();
  ctx.moveTo(0, -bh / 2);
  ctx.lineTo(r * 0.12, -bh / 2 - r * 0.28);
  ctx.lineTo(r * 0.3, -bh / 2 - r * 0.34);
  ctx.stroke();
  ctx.fillStyle = "#d8dee8";
  ctx.beginPath();
  ctx.ellipse(r * 0.34, -bh / 2 - r * 0.36, r * 0.12, r * 0.06, 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** A derelict hull chunk: a jagged slab of armor plating with dark windows and a torn edge. */
function drawHull(ctx: Ctx, cx: number, cy: number, r: number, rand: () => number): void {
  const pts: [number, number][] = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const d = r * (i % 2 ? 0.78 + rand() * 0.2 : 0.92 + rand() * 0.1);
    pts.push([cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.85]);
  }
  withShadow(ctx, r, () => fillPoly(ctx, pts, "#1e2330"));
  const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  g.addColorStop(0, "#9aa3b5");
  g.addColorStop(0.55, "#5a6378");
  g.addColorStop(1, "#262c3a");
  fillPoly(ctx, pts, g);
  ctx.save();
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.clip();
  // Plate seams
  ctx.strokeStyle = "rgba(20,24,34,0.55)";
  ctx.lineWidth = Math.max(1, r * 0.03);
  for (let k = -2; k <= 2; k++) {
    ctx.beginPath();
    ctx.moveTo(cx - r, cy + k * r * 0.35);
    ctx.lineTo(cx + r, cy + k * r * 0.35 + r * 0.1);
    ctx.stroke();
  }
  // A row of dark windows, one faintly lit
  for (let k = 0; k < 4; k++) {
    const wx = cx - r * 0.5 + k * r * 0.3;
    const wy = cy - r * 0.12;
    ctx.fillStyle = k === 2 ? "rgba(255,190,90,0.55)" : "#0d111b";
    ctx.beginPath();
    ctx.ellipse(wx, wy, r * 0.08, r * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Hazard stripe and a scorched hole
  for (let k = 0; k < 6; k++) {
    ctx.fillStyle = k % 2 ? "#1c2233" : "#e0a020";
    ctx.fillRect(cx - r * 0.6 + k * r * 0.2, cy + r * 0.28, r * 0.2, r * 0.1);
  }
  halo(ctx, cx + r * 0.45, cy - r * 0.4, r * 0.35, "rgba(10,6,4,0.75)");
  ctx.restore();
  ctx.strokeStyle = "rgba(12,14,22,0.9)";
  ctx.lineWidth = Math.max(1, r * 0.04);
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.stroke();
}

/** Cargo pod: an amber capsule with gold trim and a green status light (worth opening). */
function drawCargoPod(ctx: Ctx, cx: number, cy: number, r: number): void {
  const w = r * 1.7;
  const h = r * 1.15;
  const round = (x: number, y: number, ww: number, hh: number, rr: number) => {
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + ww, y, x + ww, y + hh, rr);
    ctx.arcTo(x + ww, y + hh, x, y + hh, rr);
    ctx.arcTo(x, y + hh, x, y, rr);
    ctx.arcTo(x, y, x + ww, y, rr);
    ctx.closePath();
  };
  halo(ctx, cx, cy, r * 1.5, "rgba(255,200,80,0.22)");
  withShadow(ctx, r, () => {
    ctx.fillStyle = "#3a2a10";
    round(cx - w / 2, cy - h / 2, w, h, h * 0.45);
    ctx.fill();
  });
  const g = ctx.createLinearGradient(0, cy - h / 2, 0, cy + h / 2);
  g.addColorStop(0, "#ffd27a");
  g.addColorStop(0.5, "#e09a2c");
  g.addColorStop(1, "#8a5512");
  ctx.fillStyle = g;
  round(cx - w / 2, cy - h / 2, w, h, h * 0.45);
  ctx.fill();
  ctx.fillStyle = "#3a4560";
  ctx.fillRect(cx - w * 0.08, cy - h / 2, w * 0.16, h);
  ctx.strokeStyle = "#ffe9a8";
  ctx.lineWidth = Math.max(1, r * 0.06);
  round(cx - w / 2 + r * 0.08, cy - h / 2 + r * 0.08, w - r * 0.16, h - r * 0.16, h * 0.38);
  ctx.stroke();
  ctx.fillStyle = "#69f0ae";
  ctx.beginPath();
  ctx.arc(cx, cy - h * 0.12, r * 0.09, 0, Math.PI * 2);
  ctx.fill();
  halo(ctx, cx, cy - h * 0.12, r * 0.3, "rgba(105,240,174,0.6)");
  sparkle(ctx, cx + w * 0.3, cy - h * 0.3, r * 0.3, 0.9);
}

/** Fuel cell: a canister with hazard stripes and a glowing red core. It explodes. */
function drawFuelCell(ctx: Ctx, cx: number, cy: number, r: number): void {
  const w = r * 1.15;
  const h = r * 1.7;
  withShadow(ctx, r, () => {
    ctx.fillStyle = "#1c2233";
    ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
  });
  const g = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
  g.addColorStop(0, "#4b556c");
  g.addColorStop(0.45, "#c9d3e4");
  g.addColorStop(1, "#3a4258");
  ctx.fillStyle = g;
  ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
  for (const y of [cy - h / 2, cy + h / 2 - h * 0.18]) {
    for (let k = 0; k < 4; k++) {
      ctx.fillStyle = k % 2 ? "#1c2233" : "#ffc107";
      ctx.fillRect(cx - w / 2 + (k * w) / 4, y, w / 4, h * 0.18);
    }
  }
  halo(ctx, cx, cy, r * 0.9, "rgba(255,60,40,0.55)");
  ctx.fillStyle = "#ff5233";
  ctx.fillRect(cx - w * 0.22, cy - h * 0.2, w * 0.44, h * 0.4);
  ctx.fillStyle = "#ffe0d0";
  ctx.font = `bold ${Math.round(r * 0.8)}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("!", cx, cy + r * 0.04);
}

/** Scout drone (faces right): a metal sphere with a cyan eye and little thrusters. With a gem: a mini UFO. */
function drawDrone(ctx: Ctx, cx: number, cy: number, r: number, ufo: boolean): void {
  if (ufo) {
    // Saucer with a glass dome and a gem inside
    halo(ctx, cx, cy + r * 0.35, r * 1.2, "rgba(120,255,200,0.25)");
    ctx.fillStyle = "rgba(170,240,255,0.35)";
    ctx.beginPath();
    ctx.ellipse(cx, cy - r * 0.15, r * 0.55, r * 0.5, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    drawGem(ctx, cx, cy - r * 0.32, r * 0.32, "#9ff3ff", 8);
    withShadow(ctx, r, () => {
      ctx.fillStyle = "#3a4258";
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 1.2, r * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
    });
    const g = ctx.createLinearGradient(0, cy - r * 0.38, 0, cy + r * 0.38);
    g.addColorStop(0, "#e8edf5");
    g.addColorStop(0.5, "#9aa4b8");
    g.addColorStop(1, "#4b556c");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 1.2, r * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let k = -2; k <= 2; k++) {
      ctx.fillStyle = k % 2 ? "#69f0ae" : "#ffd740";
      ctx.beginPath();
      ctx.arc(cx + k * r * 0.42, cy + r * 0.08, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  // Thruster glow behind (left), antenna on top
  halo(ctx, cx - r * 0.95, cy + r * 0.1, r * 0.55, "rgba(120,200,255,0.55)");
  ctx.strokeStyle = "#9aa4b8";
  ctx.lineWidth = Math.max(1, r * 0.08);
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.1, cy - r * 0.8);
  ctx.lineTo(cx - r * 0.25, cy - r * 1.15);
  ctx.stroke();
  ctx.fillStyle = "#ff5252";
  ctx.beginPath();
  ctx.arc(cx - r * 0.25, cy - r * 1.15, r * 0.1, 0, Math.PI * 2);
  ctx.fill();
  withShadow(ctx, r, () => {
    ctx.fillStyle = "#2a3040";
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.85, 0, Math.PI * 2);
    ctx.fill();
  });
  const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.1, cx, cy, r * 0.9);
  g.addColorStop(0, "#f0f3f8");
  g.addColorStop(0.6, "#9aa4b8");
  g.addColorStop(1, "#4b556c");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.85, 0, Math.PI * 2);
  ctx.fill();
  // Side thrusters
  ctx.fillStyle = "#56627d";
  ctx.fillRect(cx - r * 1.05, cy - r * 0.15, r * 0.3, r * 0.3);
  // The eye
  ctx.fillStyle = "#101826";
  ctx.beginPath();
  ctx.ellipse(cx + r * 0.38, cy - r * 0.05, r * 0.34, r * 0.26, 0, 0, Math.PI * 2);
  ctx.fill();
  halo(ctx, cx + r * 0.45, cy - r * 0.05, r * 0.4, "rgba(77,208,225,0.8)");
  ctx.fillStyle = "#b2ebf2";
  ctx.beginPath();
  ctx.arc(cx + r * 0.45, cy - r * 0.05, r * 0.13, 0, Math.PI * 2);
  ctx.fill();
}

/** Golden comet (faces right): a bright gold core with a glowing tail behind it. */
function drawComet(ctx: Ctx, cx: number, cy: number, r: number, base: string): void {
  const tail = ctx.createLinearGradient(cx + r * 0.3, cy, cx - r * 1.5, cy);
  tail.addColorStop(0, shade(base, 0.2, 0.85));
  tail.addColorStop(1, shade(base, 0, 0));
  ctx.fillStyle = tail;
  ctx.beginPath();
  ctx.moveTo(cx + r * 0.2, cy - r * 0.55);
  ctx.quadraticCurveTo(cx - r * 0.8, cy - r * 0.5, cx - r * 1.55, cy);
  ctx.quadraticCurveTo(cx - r * 0.8, cy + r * 0.5, cx + r * 0.2, cy + r * 0.55);
  ctx.closePath();
  ctx.fill();
  halo(ctx, cx + r * 0.3, cy, r * 1.1, shade(base, 0.3, 0.6));
  const core = ctx.createRadialGradient(cx + r * 0.15, cy - r * 0.15, r * 0.05, cx + r * 0.3, cy, r * 0.6);
  core.addColorStop(0, "#fffbe6");
  core.addColorStop(0.5, base);
  core.addColorStop(1, shade(base, -0.4));
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(cx + r * 0.3, cy, r * 0.55, 0, Math.PI * 2);
  ctx.fill();
  sparkle(ctx, cx + r * 0.15, cy - r * 0.2, r * 0.35, 0.9);
}

/** Supply capsule: a small white canister with a teal band and a porthole. */
function drawCapsule(ctx: Ctx, cx: number, cy: number, r: number, base: string): void {
  const w = r * 1.0;
  const h = r * 1.55;
  withShadow(ctx, r, () => {
    ctx.fillStyle = "#2a3040";
    ctx.beginPath();
    ctx.ellipse(cx, cy, w * 0.55, h * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  const g = ctx.createLinearGradient(cx - w / 2, 0, cx + w / 2, 0);
  g.addColorStop(0, "#9aa4b8");
  g.addColorStop(0.45, "#f4f7fb");
  g.addColorStop(1, "#7e889c");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, cy, w * 0.55, h * 0.55, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = base;
  ctx.fillRect(cx - w * 0.55, cy + h * 0.1, w * 1.1, h * 0.14);
  ctx.fillStyle = "#1f5f7a";
  ctx.beginPath();
  ctx.arc(cx, cy - h * 0.15, w * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.beginPath();
  ctx.arc(cx - w * 0.06, cy - h * 0.2, w * 0.07, 0, Math.PI * 2);
  ctx.fill();
}

function drawGem(ctx: Ctx, cx: number, cy: number, r: number, base: string, sides: number): void {
  const outer = polygon(cx, cy, r, sides, -Math.PI / 2);
  const inner = polygon(cx, cy, r * 0.52, sides, -Math.PI / 2 + Math.PI / sides);
  withShadow(ctx, r, () => fillPoly(ctx, outer, shade(base, -0.4)));
  const body = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  body.addColorStop(0, shade(base, 0.6));
  body.addColorStop(0.5, base);
  body.addColorStop(1, shade(base, -0.45));
  fillPoly(ctx, outer, body);
  // Crown facets: alternating light and dark triangles between the table and the girdle
  for (let i = 0; i < sides; i++) {
    const a = outer[i];
    const b = outer[(i + 1) % sides];
    const c = inner[i];
    fillPoly(ctx, [a, b, c], i % 2 ? shade(base, 0.45, 0.55) : shade(base, -0.3, 0.45));
    const d = inner[(i + sides - 1) % sides];
    fillPoly(ctx, [a, c, d], i % 2 ? shade(base, -0.15, 0.4) : shade(base, 0.3, 0.45));
  }
  const table = ctx.createLinearGradient(cx - r * 0.5, cy - r * 0.5, cx + r * 0.5, cy + r * 0.5);
  table.addColorStop(0, "rgba(255,255,255,0.85)");
  table.addColorStop(1, shade(base, 0.2, 0.7));
  fillPoly(ctx, inner, table);
  ctx.strokeStyle = shade(base, 0.7, 0.9);
  ctx.lineWidth = Math.max(1, r * 0.05);
  ctx.beginPath();
  outer.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.stroke();
  sparkle(ctx, cx - r * 0.3, cy - r * 0.35, r * 0.55);
}


function drawCrystalPrism(ctx: Ctx, x: number, y: number, w: number, h: number, angle: number, base: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const pts: [number, number][] = [[-w / 2, 0], [-w / 2, -h * 0.75], [0, -h], [w / 2, -h * 0.75], [w / 2, 0]];
  const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  g.addColorStop(0, shade(base, 0.55));
  g.addColorStop(0.45, base);
  g.addColorStop(1, shade(base, -0.45));
  fillPoly(ctx, pts, g);
  fillPoly(ctx, [[0, -h], [w / 2, -h * 0.75], [w / 2, 0], [0, 0]], shade(base, -0.3, 0.35));
  ctx.strokeStyle = shade(base, 0.7, 0.8);
  ctx.lineWidth = 1;
  ctx.beginPath();
  pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
  ctx.stroke();
  ctx.restore();
}


function drawCrystalCluster(ctx: Ctx, cx: number, cy: number, r: number, base: string): void {
  withShadow(ctx, r, () => {
    ctx.fillStyle = "#5d4037";
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.55, r * 0.95, r * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  const by = cy + r * 0.55;
  drawCrystalPrism(ctx, cx - r * 0.55, by, r * 0.42, r * 1.0, -0.55, base);
  drawCrystalPrism(ctx, cx + r * 0.55, by, r * 0.42, r * 1.05, 0.5, base);
  drawCrystalPrism(ctx, cx - r * 0.2, by, r * 0.5, r * 1.5, -0.15, base);
  drawCrystalPrism(ctx, cx + r * 0.22, by, r * 0.46, r * 1.3, 0.2, base);
  sparkle(ctx, cx - r * 0.25, cy - r * 0.7, r * 0.45);
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 1.4);
  glow.addColorStop(0, shade(base, 0.3, 0.25));
  glow.addColorStop(1, shade(base, 0.3, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(cx - r * 1.4, cy - r * 1.4, r * 2.8, r * 2.8);
}


/** Void eel: a glowing, segmented space eel that zaps (the old snake hazard). */
function drawSnake(ctx: Ctx, cx: number, cy: number, r: number, base: string): void {
  const len = r * 2.6;
  const amp = r * 0.45;
  const pts: [number, number][] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    pts.push([cx - len / 2 + t * len, cy + Math.sin(t * Math.PI * 2.2) * amp * (0.4 + t * 0.6)]);
  }
  const body = (width: number, style: string | CanvasGradient) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  };
  ctx.save();
  ctx.shadowColor = shade(base, 0.3, 0.9);
  ctx.shadowBlur = r * 0.8;
  body(r * 0.62, shade(base, -0.4));
  ctx.restore();
  const skin = ctx.createLinearGradient(0, cy - amp - r * 0.3, 0, cy + amp + r * 0.3);
  skin.addColorStop(0, shade(base, 0.35));
  skin.addColorStop(0.5, base);
  skin.addColorStop(1, shade(base, -0.4));
  body(r * 0.55, skin);
  // Diamond pattern along the back
  ctx.fillStyle = shade(base, -0.5, 0.8);
  for (let i = 2; i < pts.length - 2; i += 3) {
    const [x, y] = pts[i];
    ctx.beginPath();
    ctx.moveTo(x - r * 0.14, y);
    ctx.lineTo(x, y - r * 0.12);
    ctx.lineTo(x + r * 0.14, y);
    ctx.lineTo(x, y + r * 0.12);
    ctx.fill();
  }
  // Head with eye and forked tongue
  const [hx, hy] = pts[pts.length - 1];
  ctx.fillStyle = shade(base, -0.15);
  ctx.beginPath();
  ctx.ellipse(hx + r * 0.12, hy, r * 0.42, r * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#b2ffff";
  ctx.beginPath();
  ctx.arc(hx + r * 0.22, hy - r * 0.1, r * 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#000";
  ctx.fillRect(hx + r * 0.2, hy - r * 0.18, r * 0.04, r * 0.16);
  ctx.strokeStyle = "#80deea";
  ctx.lineWidth = Math.max(1, r * 0.06);
  ctx.beginPath();
  ctx.moveTo(hx + r * 0.5, hy + r * 0.05);
  ctx.lineTo(hx + r * 0.78, hy + r * 0.05);
  ctx.lineTo(hx + r * 0.92, hy - r * 0.06);
  ctx.moveTo(hx + r * 0.78, hy + r * 0.05);
  ctx.lineTo(hx + r * 0.92, hy + r * 0.16);
  ctx.stroke();
}


/** How many shape variants nuggets and rocks get, so a full field doesn't look copy-pasted. */
export const SHAPE_VARIANTS = 3;

/** Alchemist's Touch: what a transmuted nugget looks like. */
const TRANSMUTED_GEM = "#4dd0e1";

/** Alchemist's Touch: what a nugget turned to stone looks like. */
const STONE = "#8a8580";

/**
 * Texture key for a mineral. `shape` picks one of SHAPE_VARIANTS outlines for nuggets and rocks;
 * variant "gold" paints it as gold (Midas Claw), "gem" as a cut gem and "rock" as stone (Alchemist's Touch).
 */
export function mineralTexture(scene: Phaser.Scene, mineral: Mineral, shape = 0, variant?: "gold" | "gem" | "rock"): string {
  const irregular = mineral.shape === "circle";
  const v = irregular ? shape % SHAPE_VARIANTS : 0;
  const key = `mineral:${mineral.id}:${v}${variant ? `:${variant}` : ""}`;
  const r = mineral.radius * ART_SCALE;
  const size = Math.ceil(r * (mineral.shape === "snake" ? 5 : 3.2) + 16); // the snake is long
  paint(scene, key, size, size, (ctx) => {
    const c = size / 2;
    const rand = seeded(hashString(`${mineral.id}:${v}`));
    if (variant === "gold") return drawOre(ctx, c, c, r, GOLD, rand); // Midas Claw: junk turned to gold ore
    if (variant === "gem") return drawGem(ctx, c, c, r * 1.15, TRANSMUTED_GEM, 8);
    if (variant === "rock") return drawOre(ctx, c, c, r, STONE, rand, false); // burnt-out stone
    switch (mineral.shape) {
      case "diamond":
        return drawGem(ctx, c, c, r * 1.25, mineral.color, 8);
      case "ruby":
        return drawGem(ctx, c, c, r * 1.2, mineral.color, 6);
      case "chest":
        return drawCargoPod(ctx, c, c, r);
      case "barrel":
        return drawFuelCell(ctx, c, c, r);
      case "mole":
        return drawDrone(ctx, c, c, r, false);
      case "mole_gem":
        return drawDrone(ctx, c, c, r, true);
      case "snake":
        return drawSnake(ctx, c, c, r, mineral.color);
      case "scarab":
        return drawComet(ctx, c, c, r, mineral.color);
      case "crystal":
        return drawCrystalCluster(ctx, c, c, r, mineral.color);
      case "shard":
        return drawCrystalPrism(ctx, c, c + r * 0.9, r * 0.9, r * 2, 0.25, mineral.color);
      case "pot":
        return drawCapsule(ctx, c, c, r, mineral.color);
      default:
        if (mineral.category !== "rock") return drawOre(ctx, c, c, r, mineral.color, rand);
        // Space junk by size: scrap, a dead satellite, a hull wreck
        if (mineral.size === "small") return drawScrap(ctx, c, c, r, rand);
        if (mineral.size === "large") return drawSatellite(ctx, c, c, r, rand);
        return drawHull(ctx, c, c, r, rand);
    }
  });
  return key;
}

// --- Scenery ---------------------------------------------------------------------------------

/** Space: a ringed planet above the station deck, then deep space with nebulae and stars, painted once. */
export function backgroundTexture(scene: Phaser.Scene): string {
  const key = "scenery";
  paint(scene, key, GAME_WIDTH, GAME_HEIGHT, (ctx) => {
    const rand = seeded(12345);
    const W = GAME_WIDTH;
    const H = GAME_HEIGHT;
    const G = GROUND_Y;

    // Deep space: indigo near the station, almost black at the bottom
    const space = ctx.createLinearGradient(0, 0, 0, H);
    space.addColorStop(0, "#0b1030");
    space.addColorStop(0.18, "#141a46");
    space.addColorStop(0.55, "#0c1030");
    space.addColorStop(1, "#04050e");
    ctx.fillStyle = space;
    ctx.fillRect(0, 0, W, H);

    // Nebula clouds: big soft blobs of violet, teal and rose, very faint
    const nebula = (x: number, y: number, r: number, rgb: string, alpha: number) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${rgb},${alpha})`);
      g.addColorStop(0.5, `rgba(${rgb},${alpha * 0.45})`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };
    const hues = ["140,80,220", "40,170,200", "220,80,160", "90,110,240"];
    for (let i = 0; i < 14; i++) {
      nebula(rand() * W, G + 60 + rand() * (H - G), 140 + rand() * 260, hues[i % hues.length], 0.05 + rand() * 0.07);
    }

    // Stars: many faint dots, some bright ones with a soft glow and a few with spikes
    for (let i = 0; i < 900; i++) {
      const x = rand() * W;
      const y = rand() * H;
      const b = rand();
      ctx.fillStyle = `rgba(${200 + Math.floor(rand() * 55)},${210 + Math.floor(rand() * 45)},255,${0.25 + b * 0.6})`;
      ctx.fillRect(x, y, b > 0.92 ? 2 : 1, b > 0.92 ? 2 : 1);
    }
    for (let i = 0; i < 26; i++) {
      const x = rand() * W;
      const y = rand() * H;
      const r = 3 + rand() * 5;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
      g.addColorStop(0, "rgba(255,255,255,0.9)");
      g.addColorStop(0.2, "rgba(190,220,255,0.35)");
      g.addColorStop(1, "rgba(190,220,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
      if (rand() < 0.4) sparkle(ctx, x, y, r * 2.2, 0.6);
    }

    // Distant spiral galaxies
    for (let i = 0; i < 3; i++) {
      const gx = 120 + rand() * (W - 240);
      const gy = G + 160 + rand() * (H - G - 220);
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(rand() * Math.PI);
      ctx.scale(1, 0.45);
      const core = ctx.createRadialGradient(0, 0, 0, 0, 0, 40);
      core.addColorStop(0, "rgba(255,240,220,0.55)");
      core.addColorStop(1, "rgba(160,140,255,0)");
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, 0, 40, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(180,170,255,0.18)";
      ctx.lineWidth = 3;
      for (let arm = 0; arm < 2; arm++) {
        ctx.beginPath();
        for (let t = 0; t < 4.5; t += 0.1) {
          const rr = 6 + t * 9;
          const a = t + arm * Math.PI;
          ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // A ringed planet rising behind the station (upper right) and a small moon (upper left)
    const px = W * 0.3;
    const py = G + 30;
    const pr = 150;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, G);
    ctx.clip();
    const glowP = ctx.createRadialGradient(px, py, pr * 0.9, px, py, pr * 1.35);
    glowP.addColorStop(0, "rgba(120,180,255,0.35)");
    glowP.addColorStop(1, "rgba(120,180,255,0)");
    ctx.fillStyle = glowP;
    ctx.fillRect(px - pr * 1.4, py - pr * 1.4, pr * 2.8, pr * 2.8);
    const body = ctx.createRadialGradient(px - pr * 0.4, py - pr * 0.5, pr * 0.1, px, py, pr);
    body.addColorStop(0, "#9fc6ff");
    body.addColorStop(0.55, "#4a63c9");
    body.addColorStop(1, "#1a1f5c");
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(220,230,255,0.15)";
    for (let k = 0; k < 6; k++) {
      ctx.lineWidth = 6 + k * 2;
      ctx.beginPath();
      ctx.ellipse(px, py - 60 + k * 22, pr * 0.95, 8, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(255,225,180,0.55)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(px, py, pr * 1.7, pr * 0.28, -0.12, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
    ctx.restore();
    const mx = W * 0.64;
    const my = 62;
    const moon = ctx.createRadialGradient(mx - 10, my - 10, 4, mx, my, 34);
    moon.addColorStop(0, "#e8e6f2");
    moon.addColorStop(1, "#6e6b85");
    ctx.fillStyle = moon;
    ctx.beginPath();
    ctx.arc(mx, my, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(60,55,80,0.35)";
    for (const [cx, cy, cr] of [[-10, 6, 7], [8, -8, 5], [12, 12, 4]]) {
      ctx.beginPath();
      ctx.arc(mx + cx, my + cy, cr, 0, Math.PI * 2);
      ctx.fill();
    }

    // The station deck: a long metal girder with panels, hazard stripes and lights
    const deck = ctx.createLinearGradient(0, G - 8, 0, G + 16);
    deck.addColorStop(0, "#c9d3e4");
    deck.addColorStop(0.35, "#7a879f");
    deck.addColorStop(1, "#2c3448");
    ctx.fillStyle = deck;
    ctx.fillRect(0, G - 6, W, 20);
    ctx.fillStyle = "rgba(255,255,255,0.25)";
    ctx.fillRect(0, G - 6, W, 2);
    for (let x = 0; x < W; x += 64) {
      ctx.fillStyle = "rgba(20,26,40,0.55)";
      ctx.fillRect(x, G - 4, 2, 16);
      ctx.fillStyle = rand() < 0.5 ? "rgba(77,208,225,0.9)" : "rgba(255,183,77,0.9)";
      ctx.beginPath();
      ctx.arc(x + 32, G + 6, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Truss underneath
    ctx.strokeStyle = "rgba(120,135,165,0.55)";
    ctx.lineWidth = 2;
    for (let x = 0; x < W; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, G + 14);
      ctx.lineTo(x + 24, G + 30);
      ctx.lineTo(x + 48, G + 14);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0, G + 30);
    ctx.lineTo(W, G + 30);
    ctx.stroke();

    // Darker toward the bottom corners
    const vignette = ctx.createRadialGradient(W / 2, G, H * 0.3, W / 2, G, H * 1.05);
    vignette.addColorStop(0, "rgba(0,0,0,0)");
    vignette.addColorStop(1, "rgba(0,0,0,0.5)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, G + 32, W, H - G - 32);
  });
  return key;
}

// --- Effects and icons -----------------------------------------------------------------------

export function effectTextures(scene: Phaser.Scene): void {
  paint(scene, "fx:spark", 32, 32, (ctx) => sparkle(ctx, 16, 16, 15));
  paint(scene, "fx:dust", 32, 32, (ctx) => {
    const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, "rgba(255,255,255,0.9)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
  });
  paint(scene, "fx:coin", 40, 40, (ctx) => {
    const g = ctx.createRadialGradient(15, 13, 2, 20, 20, 19);
    g.addColorStop(0, "#fff6c4");
    g.addColorStop(0.5, GOLD);
    g.addColorStop(1, "#9c6a00");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(20, 20, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#7a5200";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(20, 20, 12, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(122,82,0,0.6)";
    ctx.stroke();
    ctx.fillStyle = "#7a5200";
    ctx.font = 'bold 16px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("$", 20, 21);
  });
}

/** Paints everything that doesn't depend on backend data. Safe to call more than once. */
export function prepareArt(scene: Phaser.Scene): void {
  backgroundTexture(scene);
  effectTextures(scene);
}
