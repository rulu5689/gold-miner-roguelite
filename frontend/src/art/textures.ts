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
  ctx.shadowColor = "rgba(20, 10, 0, 0.55)";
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

function drawNugget(ctx: Ctx, cx: number, cy: number, r: number, base: string, rand: () => number): void {
  const path = blobPath(cx, cy, r, rand, 11, 0.2);
  withShadow(ctx, r, () => {
    ctx.fillStyle = shade(base, -0.35);
    ctx.fill(path);
  });
  const body = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.05, cx, cy, r * 1.1);
  body.addColorStop(0, "#fff7cc");
  body.addColorStop(0.3, shade(base, 0.35));
  body.addColorStop(0.7, base);
  body.addColorStop(1, shade(base, -0.45));
  ctx.fillStyle = body;
  ctx.fill(path);
  // Bumps catch the light
  ctx.save();
  ctx.clip(path);
  for (let i = 0; i < 6; i++) {
    const bx = cx + (rand() - 0.5) * r * 1.3;
    const by = cy + (rand() - 0.5) * r * 1.2;
    const br = r * (0.18 + rand() * 0.2);
    const bump = ctx.createRadialGradient(bx - br * 0.3, by - br * 0.3, 0, bx, by, br);
    bump.addColorStop(0, shade(base, 0.55, 0.8));
    bump.addColorStop(0.6, shade(base, 0.1, 0.25));
    bump.addColorStop(1, shade(base, -0.4, 0.35));
    ctx.fillStyle = bump;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.lineWidth = Math.max(1, r * 0.06);
  ctx.strokeStyle = shade(base, -0.55, 0.7);
  ctx.stroke(path);
  ctx.save();
  ctx.translate(cx - r * 0.38, cy - r * 0.42);
  ctx.rotate(-0.6);
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.26, r * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawRock(ctx: Ctx, cx: number, cy: number, r: number, base: string, rand: () => number): void {
  const path = blobPath(cx, cy, r, rand, 9, 0.28);
  withShadow(ctx, r, () => {
    ctx.fillStyle = shade(base, -0.3);
    ctx.fill(path);
  });
  const body = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  body.addColorStop(0, shade(base, 0.35));
  body.addColorStop(0.45, base);
  body.addColorStop(1, shade(base, -0.5));
  ctx.fillStyle = body;
  ctx.fill(path);
  ctx.save();
  ctx.clip(path);
  // Speckles and flat facets
  for (let i = 0; i < Math.round(r * 1.2); i++) {
    ctx.fillStyle = rand() < 0.5 ? shade(base, 0.4, 0.35) : shade(base, -0.5, 0.35);
    ctx.beginPath();
    ctx.arc(cx + (rand() - 0.5) * r * 2, cy + (rand() - 0.5) * r * 2, Math.max(0.8, r * 0.04 * (1 + rand())), 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = shade(base, 0.25, 0.18);
    const fx = cx + (rand() - 0.6) * r;
    const fy = cy + (rand() - 0.7) * r;
    fillPoly(ctx, polygon(fx, fy, r * (0.25 + rand() * 0.2), 5, rand() * 6), shade(base, 0.25, 0.16));
  }
  // Cracks
  ctx.strokeStyle = shade(base, -0.65, 0.8);
  ctx.lineWidth = Math.max(1, r * 0.05);
  for (let i = 0; i < 2; i++) {
    let x = cx + (rand() - 0.5) * r * 0.8;
    let y = cy + (rand() - 0.5) * r * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 3; k++) {
      x += (rand() - 0.5) * r * 0.6;
      y += (rand() - 0.3) * r * 0.5;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
  ctx.lineWidth = Math.max(1, r * 0.06);
  ctx.strokeStyle = shade(base, -0.6, 0.8);
  ctx.stroke(path);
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

function drawChest(ctx: Ctx, cx: number, cy: number, r: number): void {
  const w = r * 2.3;
  const h = r * 1.75;
  const x = cx - w / 2;
  const y = cy - h / 2 + r * 0.1;
  const lidH = h * 0.42;
  withShadow(ctx, r, () => {
    ctx.fillStyle = "#3e2410";
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r * 0.18);
    ctx.fill();
  });
  // Box: wooden planks
  const wood = ctx.createLinearGradient(x, y, x, y + h);
  wood.addColorStop(0, "#9c6a35");
  wood.addColorStop(1, "#5a3615");
  ctx.fillStyle = wood;
  ctx.beginPath();
  ctx.roundRect(x, y + lidH, w, h - lidH, r * 0.12);
  ctx.fill();
  ctx.strokeStyle = "rgba(40,20,5,0.6)";
  ctx.lineWidth = Math.max(1, r * 0.05);
  for (let k = 1; k < 3; k++) {
    const py = y + lidH + ((h - lidH) * k) / 3;
    ctx.beginPath();
    ctx.moveTo(x + 2, py);
    ctx.lineTo(x + w - 2, py);
    ctx.stroke();
  }
  // Lid: rounded top
  const lid = ctx.createLinearGradient(x, y, x, y + lidH);
  lid.addColorStop(0, "#c08548");
  lid.addColorStop(1, "#7a4a1e");
  ctx.fillStyle = lid;
  ctx.beginPath();
  ctx.moveTo(x, y + lidH);
  ctx.lineTo(x, y + lidH * 0.45);
  ctx.quadraticCurveTo(cx, y - lidH * 0.35, x + w, y + lidH * 0.45);
  ctx.lineTo(x + w, y + lidH);
  ctx.closePath();
  ctx.fill();
  // Gold bands and lock
  const band = ctx.createLinearGradient(0, y, 0, y + h);
  band.addColorStop(0, "#fff1a8");
  band.addColorStop(0.5, GOLD);
  band.addColorStop(1, "#a87400");
  ctx.fillStyle = band;
  const bw = w * 0.11;
  for (const bx of [x + w * 0.12, x + w * 0.77]) ctx.fillRect(bx, y + lidH * 0.25, bw, h - lidH * 0.25);
  ctx.fillRect(x, y + lidH - r * 0.08, w, r * 0.16);
  ctx.fillStyle = band;
  ctx.beginPath();
  ctx.roundRect(cx - r * 0.25, y + lidH - r * 0.2, r * 0.5, r * 0.6, r * 0.08);
  ctx.fill();
  ctx.fillStyle = "#3b2410";
  ctx.beginPath();
  ctx.arc(cx, y + lidH + r * 0.05, r * 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(cx - r * 0.03, y + lidH + r * 0.05, r * 0.06, r * 0.18);
  sparkle(ctx, x + w * 0.85, y + lidH * 0.3, r * 0.35, 0.8);
}

function drawBarrel(ctx: Ctx, cx: number, cy: number, r: number, base: string): void {
  const w = r * 1.7;
  const h = r * 2.1;
  const x = cx - w / 2;
  const y = cy - h / 2 + r * 0.1;
  const body = new Path2D();
  body.moveTo(x + w * 0.1, y);
  body.lineTo(x + w * 0.9, y);
  body.quadraticCurveTo(x + w * 1.06, cy, x + w * 0.9, y + h);
  body.lineTo(x + w * 0.1, y + h);
  body.quadraticCurveTo(x - w * 0.06, cy, x + w * 0.1, y);
  body.closePath();
  withShadow(ctx, r, () => {
    ctx.fillStyle = shade(base, -0.4);
    ctx.fill(body);
  });
  const paintGrad = ctx.createLinearGradient(x, 0, x + w, 0);
  paintGrad.addColorStop(0, shade(base, -0.45));
  paintGrad.addColorStop(0.4, shade(base, 0.25));
  paintGrad.addColorStop(1, shade(base, -0.5));
  ctx.fillStyle = paintGrad;
  ctx.fill(body);
  ctx.save();
  ctx.clip(body);
  ctx.strokeStyle = shade(base, -0.55, 0.6);
  ctx.lineWidth = Math.max(1, r * 0.04);
  for (let k = 1; k < 5; k++) {
    const sx = x + (w * k) / 5;
    ctx.beginPath();
    ctx.moveTo(sx, y);
    ctx.quadraticCurveTo(sx + (sx - cx) * 0.15, cy, sx, y + h);
    ctx.stroke();
  }
  // Metal hoops
  for (const hy of [y + h * 0.16, y + h * 0.84]) {
    const hoop = ctx.createLinearGradient(0, hy - r * 0.1, 0, hy + r * 0.1);
    hoop.addColorStop(0, "#cfd8dc");
    hoop.addColorStop(1, "#37474f");
    ctx.fillStyle = hoop;
    ctx.fillRect(x - 4, hy - r * 0.09, w + 8, r * 0.18);
  }
  ctx.restore();
  // Label
  ctx.fillStyle = "#fff3d6";
  ctx.beginPath();
  ctx.roundRect(x + w * 0.18, cy - r * 0.28, w * 0.64, r * 0.62, r * 0.08);
  ctx.fill();
  ctx.fillStyle = "#8e1b10";
  ctx.font = `bold ${Math.round(r * 0.46)}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("TNT", cx, cy + r * 0.04);
  // Fuse and spark
  ctx.strokeStyle = "#5d4037";
  ctx.lineWidth = Math.max(1.5, r * 0.08);
  ctx.beginPath();
  ctx.moveTo(cx + w * 0.15, y);
  ctx.quadraticCurveTo(cx + w * 0.35, y - r * 0.35, cx + w * 0.2, y - r * 0.55);
  ctx.stroke();
  sparkle(ctx, cx + w * 0.2, y - r * 0.6, r * 0.32);
}

// --- Creatures and new loot (all face right; the scene flips them) ----------------------------

function drawMole(ctx: Ctx, cx: number, cy: number, r: number, withGem: boolean): void {
  const bw = r * 1.15;
  const bh = r * 0.82;
  withShadow(ctx, r, () => {
    ctx.fillStyle = "#3e2723";
    ctx.beginPath();
    ctx.ellipse(cx, cy + r * 0.1, bw, bh, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  // Tail and back feet
  ctx.strokeStyle = "#f8bbd0";
  ctx.lineWidth = Math.max(1.5, r * 0.08);
  ctx.beginPath();
  ctx.moveTo(cx - bw * 0.9, cy + r * 0.2);
  ctx.quadraticCurveTo(cx - bw * 1.25, cy + r * 0.05, cx - bw * 1.3, cy + r * 0.35);
  ctx.stroke();
  ctx.fillStyle = "#f48fb1";
  for (const fx of [-0.45, 0.35]) {
    ctx.beginPath();
    ctx.ellipse(cx + bw * fx, cy + bh * 0.95, r * 0.22, r * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Furry body
  const fur = ctx.createRadialGradient(cx - bw * 0.2, cy - bh * 0.5, r * 0.1, cx, cy + r * 0.1, bw * 1.1);
  fur.addColorStop(0, "#a1887f");
  fur.addColorStop(0.55, "#6d4c41");
  fur.addColorStop(1, "#3e2723");
  ctx.fillStyle = fur;
  ctx.beginPath();
  ctx.ellipse(cx, cy + r * 0.1, bw, bh, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 1;
  for (let i = 0; i < 14; i++) {
    const a = Math.PI * (1.1 + (i / 14) * 0.8);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * bw * 0.7, cy + r * 0.1 + Math.sin(a) * bh * 0.7);
    ctx.lineTo(cx + Math.cos(a) * bw * 0.95, cy + r * 0.1 + Math.sin(a) * bh * 0.95);
    ctx.stroke();
  }
  // Snout with a pink star nose, a sleepy eye, digging claws
  ctx.fillStyle = "#8d6e63";
  ctx.beginPath();
  ctx.ellipse(cx + bw * 0.85, cy + r * 0.12, r * 0.42, r * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f06292";
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.ellipse(cx + bw * 1.18 + Math.cos(a) * r * 0.1, cy + r * 0.1 + Math.sin(a) * r * 0.1, r * 0.09, r * 0.05, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#1b0f0a";
  ctx.beginPath();
  ctx.ellipse(cx + bw * 0.55, cy - r * 0.15, r * 0.09, r * 0.05, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffccbc";
  for (const fx of [0.55, 0.75]) {
    ctx.beginPath();
    ctx.ellipse(cx + bw * fx, cy + bh * 0.85, r * 0.2, r * 0.1, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  if (withGem) drawGem(ctx, cx + bw * 0.35, cy - bh * 0.95, r * 0.5, "#9ff3ff", 8);
}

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
  withShadow(ctx, r, () => body(r * 0.62, shade(base, -0.4)));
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
  ctx.fillStyle = "#ffee58";
  ctx.beginPath();
  ctx.arc(hx + r * 0.22, hy - r * 0.1, r * 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#000";
  ctx.fillRect(hx + r * 0.2, hy - r * 0.18, r * 0.04, r * 0.16);
  ctx.strokeStyle = "#e53935";
  ctx.lineWidth = Math.max(1, r * 0.06);
  ctx.beginPath();
  ctx.moveTo(hx + r * 0.5, hy + r * 0.05);
  ctx.lineTo(hx + r * 0.78, hy + r * 0.05);
  ctx.lineTo(hx + r * 0.92, hy - r * 0.06);
  ctx.moveTo(hx + r * 0.78, hy + r * 0.05);
  ctx.lineTo(hx + r * 0.92, hy + r * 0.16);
  ctx.stroke();
}

function drawScarab(ctx: Ctx, cx: number, cy: number, r: number, base: string): void {
  ctx.strokeStyle = "#3e2723";
  ctx.lineWidth = Math.max(1.2, r * 0.1);
  for (const side of [-1, 1]) {
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.moveTo(cx + k * r * 0.45, cy + side * r * 0.5);
      ctx.lineTo(cx + k * r * 0.6, cy + side * r * 1.0);
      ctx.lineTo(cx + k * r * 0.4 + r * 0.25, cy + side * r * 1.15);
      ctx.stroke();
    }
  }
  withShadow(ctx, r, () => {
    ctx.fillStyle = shade(base, -0.5);
    ctx.beginPath();
    ctx.ellipse(cx - r * 0.1, cy, r * 0.95, r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  const shell = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.35, r * 0.05, cx, cy, r * 1.1);
  shell.addColorStop(0, "#fffde7");
  shell.addColorStop(0.35, shade(base, 0.2));
  shell.addColorStop(0.8, base);
  shell.addColorStop(1, shade(base, -0.55));
  ctx.fillStyle = shell;
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.1, cy, r * 0.95, r * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = shade(base, -0.6, 0.9);
  ctx.lineWidth = Math.max(1, r * 0.07);
  ctx.beginPath();
  ctx.moveTo(cx - r * 1.0, cy);
  ctx.lineTo(cx + r * 0.55, cy);
  ctx.stroke();
  ctx.fillStyle = "#4e342e";
  ctx.beginPath();
  ctx.ellipse(cx + r * 0.95, cy, r * 0.32, r * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
  sparkle(ctx, cx - r * 0.4, cy - r * 0.35, r * 0.5);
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

function drawPot(ctx: Ctx, cx: number, cy: number, r: number, base: string): void {
  const body = new Path2D();
  body.moveTo(cx - r * 0.45, cy - r * 0.75);
  body.quadraticCurveTo(cx - r * 1.15, cy - r * 0.1, cx - r * 0.75, cy + r * 0.75);
  body.quadraticCurveTo(cx, cy + r * 1.05, cx + r * 0.75, cy + r * 0.75);
  body.quadraticCurveTo(cx + r * 1.15, cy - r * 0.1, cx + r * 0.45, cy - r * 0.75);
  body.closePath();
  withShadow(ctx, r, () => {
    ctx.fillStyle = shade(base, -0.4);
    ctx.fill(body);
  });
  const clay = ctx.createLinearGradient(cx - r, 0, cx + r, 0);
  clay.addColorStop(0, shade(base, -0.35));
  clay.addColorStop(0.4, shade(base, 0.25));
  clay.addColorStop(1, shade(base, -0.5));
  ctx.fillStyle = clay;
  ctx.fill(body);
  // Painted band
  ctx.save();
  ctx.clip(body);
  ctx.fillStyle = shade(base, -0.55, 0.8);
  ctx.fillRect(cx - r * 1.2, cy - r * 0.05, r * 2.4, r * 0.28);
  ctx.fillStyle = "#ffe0b2";
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.arc(cx + i * r * 0.3, cy + r * 0.09, r * 0.06, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Rim with coins peeking out
  ctx.fillStyle = shade(base, -0.2);
  ctx.beginPath();
  ctx.ellipse(cx, cy - r * 0.78, r * 0.55, r * 0.18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#3e2010";
  ctx.beginPath();
  ctx.ellipse(cx, cy - r * 0.78, r * 0.4, r * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.ellipse(cx - r * 0.1, cy - r * 0.82, r * 0.16, r * 0.07, 0.2, 0, Math.PI * 2);
  ctx.fill();
  sparkle(ctx, cx + r * 0.15, cy - r * 0.85, r * 0.3, 0.8);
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
// --- Boss: the Rock Golem --------------------------------------------------------------------

/** An armour plate: a chunky bevelled slab with a faint gold rune. */
function drawPlate(ctx: Ctx, cx: number, cy: number, r: number, base: string, rand: () => number): void {
  const pts = polygon(cx, cy, r, 6, -Math.PI / 2).map(([x, y]) => [x + (rand() - 0.5) * r * 0.18, y + (rand() - 0.5) * r * 0.18] as [number, number]);
  withShadow(ctx, r, () => fillPoly(ctx, pts, shade(base, -0.45)));
  const body = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
  body.addColorStop(0, shade(base, 0.35));
  body.addColorStop(0.5, base);
  body.addColorStop(1, shade(base, -0.45));
  fillPoly(ctx, pts, body);
  // Bevel: a lighter inner face
  const inner = pts.map(([x, y]) => [cx + (x - cx) * 0.7, cy + (y - cy) * 0.7] as [number, number]);
  fillPoly(ctx, inner, shade(base, 0.12, 0.85));
  ctx.strokeStyle = shade(base, -0.55, 0.7);
  ctx.lineWidth = Math.max(1, r * 0.05);
  for (let i = 0; i < pts.length; i++) {
    ctx.beginPath();
    ctx.moveTo(...pts[i]);
    ctx.lineTo(...inner[i]);
    ctx.stroke();
  }
  // Rune
  ctx.save();
  ctx.strokeStyle = "rgba(255, 200, 70, 0.75)";
  ctx.shadowColor = "rgba(255, 190, 60, 0.9)";
  ctx.shadowBlur = r * 0.25;
  ctx.lineWidth = Math.max(1.2, r * 0.07);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.22, cy - r * 0.28);
  ctx.lineTo(cx, cy + r * 0.05);
  ctx.lineTo(cx + r * 0.22, cy - r * 0.28);
  ctx.moveTo(cx, cy + r * 0.05);
  ctx.lineTo(cx, cy + r * 0.32);
  ctx.stroke();
  ctx.restore();
  ctx.lineWidth = Math.max(1, r * 0.06);
  ctx.strokeStyle = shade(base, -0.65, 0.85);
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.stroke();
}

/** The golem's heart: a glowing, faceted gold heart. */
function drawGolemHeart(ctx: Ctx, cx: number, cy: number, r: number, base: string): void {
  const glow = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 1.5);
  glow.addColorStop(0, shade(base, 0.3, 0.75));
  glow.addColorStop(1, shade(base, 0, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(cx - r * 1.6, cy - r * 1.6, r * 3.2, r * 3.2);
  const heart = new Path2D();
  const top = cy - r * 0.45;
  heart.moveTo(cx, cy + r * 0.95);
  heart.bezierCurveTo(cx - r * 1.25, cy + r * 0.05, cx - r * 0.95, top - r * 0.75, cx, top);
  heart.bezierCurveTo(cx + r * 0.95, top - r * 0.75, cx + r * 1.25, cy + r * 0.05, cx, cy + r * 0.95);
  withShadow(ctx, r, () => {
    ctx.fillStyle = shade(base, -0.4);
    ctx.fill(heart);
  });
  const body = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.1, cx, cy, r * 1.1);
  body.addColorStop(0, "#fff6c8");
  body.addColorStop(0.35, shade(base, 0.2));
  body.addColorStop(1, shade(base, -0.45));
  ctx.fillStyle = body;
  ctx.fill(heart);
  // Facets
  ctx.save();
  ctx.clip(heart);
  ctx.strokeStyle = "rgba(120, 70, 0, 0.35)";
  ctx.lineWidth = Math.max(1, r * 0.05);
  for (const [x1, y1, x2, y2] of [[0, -0.45, 0, 0.95], [-0.7, -0.4, 0.35, 0.6], [0.7, -0.4, -0.35, 0.6], [-1, 0.05, 1, 0.05]]) {
    ctx.beginPath();
    ctx.moveTo(cx + x1 * r, cy + y1 * r);
    ctx.lineTo(cx + x2 * r, cy + y2 * r);
    ctx.stroke();
  }
  ctx.restore();
  ctx.lineWidth = Math.max(1, r * 0.06);
  ctx.strokeStyle = shade(base, -0.55, 0.9);
  ctx.stroke(heart);
  sparkle(ctx, cx - r * 0.38, cy - r * 0.35, r * 0.28);
}

const GOLEM_STONE = "#7b7168";

/** A boulder with glowing gold cracks (golem body parts). */
function golemBoulder(ctx: Ctx, cx: number, cy: number, r: number, rand: () => number, veins = 2): void {
  drawRock(ctx, cx, cy, r, GOLEM_STONE, rand);
  ctx.save();
  ctx.strokeStyle = "rgba(255, 190, 60, 0.85)";
  ctx.shadowColor = "rgba(255, 170, 40, 1)";
  ctx.shadowBlur = r * 0.18;
  ctx.lineWidth = Math.max(1.5, r * 0.045);
  ctx.lineCap = "round";
  for (let i = 0; i < veins; i++) {
    const a = rand() * Math.PI * 2;
    let x = cx + Math.cos(a) * r * 0.25;
    let y = cy + Math.sin(a) * r * 0.25;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 3; k++) {
      x += Math.cos(a + (rand() - 0.5)) * r * 0.22;
      y += Math.sin(a + (rand() - 0.5)) * r * 0.22;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

// --- Boss: the Rock Snake --------------------------------------------------------------------

/** What glows inside the snake: its eyes, its seams and its spine. */
export const SNAKE_GLOW = 0xb6ff5c;
const SNAKE_GLOW_CSS = "#b6ff5c";

function glowing(ctx: Ctx, blur: number, draw: () => void): void {
  ctx.save();
  ctx.strokeStyle = SNAKE_GLOW_CSS;
  ctx.fillStyle = SNAKE_GLOW_CSS;
  ctx.shadowColor = SNAKE_GLOW_CSS;
  ctx.shadowBlur = blur;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  draw();
  ctx.restore();
}

/** The Nugget Burglar, facing right: big ears, a mask, a striped jersey and a crooked grin. (Boots are drawn live.) */
function drawGoblin(ctx: Ctx, cx: number, cy: number, r: number, skin: string): void {
  const at = (x: number, y: number): [number, number] => [cx + x * r, cy + y * r];
  const oval = (x: number, y: number, w: number, h: number, turn = 0) => {
    ctx.beginPath();
    ctx.ellipse(cx + x * r, cy + y * r, w * r, h * r, turn, 0, Math.PI * 2);
  };
  const ear = (side: number, tip: [number, number], a: [number, number], b: [number, number], inner: boolean) => {
    ctx.beginPath();
    ctx.moveTo(...at(...a));
    ctx.quadraticCurveTo(...at((a[0] + tip[0]) / 2, tip[1] - 0.16), ...at(...tip));
    ctx.quadraticCurveTo(...at((b[0] + tip[0]) / 2 - side * 0.05, tip[1] + 0.32), ...at(...b));
    ctx.closePath();
    ctx.fillStyle = inner ? "#c98b6b" : shade(skin, -0.18);
    ctx.fill();
  };
  // Jersey: a round belly with charcoal stripes
  withShadow(ctx, r, () => {
    ctx.fillStyle = "#efe6d0";
    oval(0, 0.56, 0.56, 0.52);
    ctx.fill();
  });
  ctx.save();
  oval(0, 0.56, 0.56, 0.52);
  ctx.clip();
  ctx.strokeStyle = "#2f3136";
  ctx.lineWidth = r * 0.13;
  for (const y of [0.22, 0.48, 0.74, 1.0]) {
    ctx.beginPath();
    ctx.moveTo(...at(-0.7, y));
    ctx.quadraticCurveTo(...at(0, y + 0.16), ...at(0.7, y));
    ctx.stroke();
  }
  const round = ctx.createLinearGradient(cx - r * 0.6, 0, cx + r * 0.6, 0);
  round.addColorStop(0, "rgba(0,0,0,0.4)");
  round.addColorStop(0.45, "rgba(0,0,0,0)");
  round.addColorStop(1, "rgba(0,0,0,0.28)");
  ctx.fillStyle = round;
  ctx.fillRect(cx - r, cy, r * 2, r * 1.2);
  ctx.restore();
  // Arms: one back to hold the sack, one grabbing ahead
  ctx.lineCap = "round";
  for (const [from, bend, to] of [
    [[-0.38, 0.34], [-0.72, 0.42], [-0.82, 0.1]],
    [[0.36, 0.42], [0.72, 0.62], [0.96, 0.36]],
  ] as [number, number][][]) {
    ctx.strokeStyle = "#2f3136";
    ctx.lineWidth = r * 0.24;
    ctx.beginPath();
    ctx.moveTo(...at(...from));
    ctx.quadraticCurveTo(...at(...bend), ...at(...to));
    ctx.stroke();
    ctx.fillStyle = shade(skin, 0.05);
    oval(to[0], to[1], 0.16, 0.15);
    ctx.fill();
  }
  // Ears behind the head
  ear(-1, [-1.34, -0.62], [-0.42, -0.62], [-0.42, -0.14], false);
  ear(-1, [-1.14, -0.56], [-0.46, -0.52], [-0.46, -0.24], true);
  ear(1, [1.3, -0.84], [0.5, -0.66], [0.56, -0.24], false);
  ear(1, [1.12, -0.75], [0.56, -0.58], [0.6, -0.34], true);
  // Head
  withShadow(ctx, r * 0.6, () => {
    const face = ctx.createRadialGradient(cx + r * 0.2, cy - r * 0.62, r * 0.1, cx + r * 0.08, cy - r * 0.32, r * 0.8);
    face.addColorStop(0, shade(skin, 0.32));
    face.addColorStop(0.6, skin);
    face.addColorStop(1, shade(skin, -0.38));
    ctx.fillStyle = face;
    oval(0.08, -0.32, 0.62, 0.56);
    ctx.fill();
  });
  // Woolly hat, pulled down, with a turned-up rim
  ctx.fillStyle = "#3a3f58";
  ctx.beginPath();
  ctx.moveTo(...at(-0.52, -0.58));
  ctx.bezierCurveTo(...at(-0.46, -1.3), ...at(0.52, -1.36), ...at(0.66, -0.62));
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#565d80";
  ctx.lineWidth = r * 0.17;
  ctx.beginPath();
  ctx.moveTo(...at(-0.5, -0.6));
  ctx.quadraticCurveTo(...at(0.1, -0.86), ...at(0.65, -0.64));
  ctx.stroke();
  // Mask and eyes
  ctx.strokeStyle = "#191a1f";
  ctx.lineWidth = r * 0.3;
  ctx.beginPath();
  ctx.moveTo(...at(-0.36, -0.36));
  ctx.quadraticCurveTo(...at(0.12, -0.5), ...at(0.58, -0.4));
  ctx.stroke();
  for (const [x, w] of [[0.0, 0.14], [0.42, 0.13]]) {
    ctx.fillStyle = "#ffe066";
    oval(x, -0.42, w, 0.12);
    ctx.fill();
    ctx.fillStyle = "#1b1204";
    oval(x + 0.05, -0.41, 0.05, 0.065);
    ctx.fill();
  }
  // Long nose, crooked grin, one tooth
  ctx.fillStyle = shade(skin, 0.12);
  ctx.beginPath();
  ctx.moveTo(...at(0.2, -0.34));
  ctx.quadraticCurveTo(...at(0.78, -0.36), ...at(0.92, -0.12));
  ctx.quadraticCurveTo(...at(0.62, 0.02), ...at(0.2, -0.12));
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = shade(skin, -0.5, 0.7);
  ctx.lineWidth = Math.max(1, r * 0.04);
  ctx.stroke();
  ctx.strokeStyle = "#2b1810";
  ctx.lineWidth = r * 0.07;
  ctx.beginPath();
  ctx.moveTo(...at(-0.18, 0));
  ctx.quadraticCurveTo(...at(0.2, 0.2), ...at(0.52, 0.02));
  ctx.stroke();
  fillPoly(ctx, [at(0.02, 0.07), at(0.15, 0.1), at(0.09, 0.22)], "#fff6d8");
}

/** A burlap sack tied at the neck, patched, with gold peeping out. */
function drawLootSack(ctx: Ctx, cx: number, cy: number, r: number): void {
  const at = (x: number, y: number): [number, number] => [cx + x * r, cy + y * r];
  for (const [x, y, s] of [[-0.12, -0.82, 0.17], [0.16, -0.88, 0.2], [0.03, -1.0, 0.16]]) {
    const gold = ctx.createRadialGradient(cx + (x - 0.05) * r, cy + (y - 0.06) * r, 0, cx + x * r, cy + y * r, s * r);
    gold.addColorStop(0, "#fff3b0");
    gold.addColorStop(0.5, "#f5c022");
    gold.addColorStop(1, "#b67d00");
    ctx.fillStyle = gold;
    ctx.beginPath();
    ctx.arc(cx + x * r, cy + y * r, s * r, 0, Math.PI * 2);
    ctx.fill();
  }
  const outline = () => {
    ctx.beginPath();
    ctx.moveTo(...at(-0.24, -0.72));
    ctx.bezierCurveTo(...at(-0.34, -0.5), ...at(-1.02, -0.3), ...at(-0.98, 0.34));
    ctx.bezierCurveTo(...at(-0.94, 0.98), ...at(0.94, 0.98), ...at(0.98, 0.34));
    ctx.bezierCurveTo(...at(1.02, -0.3), ...at(0.36, -0.5), ...at(0.26, -0.72));
    ctx.closePath();
  };
  withShadow(ctx, r, () => {
    const cloth = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.2, r * 0.1, cx, cy + r * 0.2, r * 1.15);
    cloth.addColorStop(0, "#d3ac74");
    cloth.addColorStop(0.55, "#a87f4a");
    cloth.addColorStop(1, "#5f4322");
    ctx.fillStyle = cloth;
    outline();
    ctx.fill();
  });
  ctx.save();
  outline();
  ctx.clip();
  ctx.strokeStyle = "rgba(70, 45, 20, 0.28)";
  ctx.lineWidth = Math.max(1, r * 0.03);
  for (let k = -8; k <= 8; k++) {
    ctx.beginPath();
    ctx.moveTo(...at(k * 0.14 - 0.5, -0.8));
    ctx.lineTo(...at(k * 0.14 + 0.5, 1));
    ctx.moveTo(...at(k * 0.14 + 0.5, -0.8));
    ctx.lineTo(...at(k * 0.14 - 0.5, 1));
    ctx.stroke();
  }
  ctx.restore();
  // Rope round the neck, a stitched patch
  ctx.strokeStyle = "#e4cf9c";
  ctx.lineWidth = r * 0.1;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(...at(-0.29, -0.6));
  ctx.quadraticCurveTo(...at(0, -0.5), ...at(0.31, -0.6));
  ctx.stroke();
  fillPoly(ctx, [at(0.18, 0.14), at(0.6, 0.06), at(0.66, 0.44), at(0.24, 0.52)], "#8c5a3c");
  ctx.strokeStyle = "#e9d8ae";
  ctx.lineWidth = Math.max(1, r * 0.045);
  ctx.setLineDash([r * 0.09, r * 0.07]);
  ctx.beginPath();
  [at(0.18, 0.14), at(0.6, 0.06), at(0.66, 0.44), at(0.24, 0.52), at(0.18, 0.14)].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
  ctx.setLineDash([]);
}

/** One stone of the snake's back, seen from above and heading right: a boulder with a ridge and a glowing seam. */
function drawStoneScale(ctx: Ctx, cx: number, cy: number, r: number, base: string, rand: () => number): void {
  // Shield shape: a blunt front, sides that sweep back to a point
  const outline: [number, number][] = [
    [0.92, -0.3], [0.92, 0.3], [0.5, 0.86], [-0.25, 0.96], [-0.72, 0.6], [-1, 0], [-0.72, -0.6], [-0.25, -0.96], [0.5, -0.86],
  ];
  const pts = outline.map(([x, y]) => [cx + (x + (rand() - 0.5) * 0.1) * r, cy + (y + (rand() - 0.5) * 0.1) * r] as [number, number]);
  withShadow(ctx, r, () => fillPoly(ctx, pts, shade(base, -0.45)));
  const body = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
  body.addColorStop(0, shade(base, -0.4));
  body.addColorStop(0.35, shade(base, 0.12));
  body.addColorStop(0.5, shade(base, 0.38));
  body.addColorStop(0.65, shade(base, 0.12));
  body.addColorStop(1, shade(base, -0.5));
  fillPoly(ctx, pts, body);
  ctx.save();
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.clip();
  // Chips and moss
  for (let i = 0; i < 7; i++) {
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand()) * r * 0.85;
    ctx.fillStyle = i % 3 ? shade(base, rand() * 0.5 - 0.35, 0.55) : "rgba(122, 160, 70, 0.5)";
    ctx.beginPath();
    ctx.ellipse(cx + Math.cos(a) * d, cy + Math.sin(a) * d, r * (0.08 + rand() * 0.13), r * (0.05 + rand() * 0.09), rand() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Two facets that sweep back from the ridge
  ctx.strokeStyle = shade(base, -0.6, 0.6);
  ctx.lineWidth = Math.max(1, r * 0.06);
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + r * 0.55, cy);
    ctx.lineTo(cx - r * 0.1, cy + side * r * 0.95);
    ctx.stroke();
  }
  ctx.restore();
  // Glowing chevron: points the way it's going
  glowing(ctx, r * 0.3, () => {
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = Math.max(1.4, r * 0.08);
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.42, cy - r * 0.34);
    ctx.lineTo(cx - r * 0.02, cy);
    ctx.lineTo(cx - r * 0.42, cy + r * 0.34);
    ctx.stroke();
  });
  ctx.lineWidth = Math.max(1, r * 0.07);
  ctx.strokeStyle = shade(base, -0.7, 0.85);
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.stroke();
}

/** The snake's head from above, heading right: a rocky wedge with brow ridges, glowing slit eyes and fangs. */
function drawSnakeHead(ctx: Ctx, cx: number, cy: number, r: number, base: string, rand: () => number): void {
  const half: [number, number][] = [[1.28, 0.16], [1.12, 0.42], [0.62, 0.62], [0.2, 0.98], [-0.35, 1.02], [-0.82, 0.72], [-1.02, 0.3]];
  const pts = [...half, ...half.map(([x, y]) => [x, -y] as [number, number]).reverse()].map(([x, y]) => [cx + x * r, cy + y * r] as [number, number]);
  // Fangs stick out from under the snout
  ctx.fillStyle = "#f4ecd2";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + r * 0.98, cy + side * r * 0.4);
    ctx.lineTo(cx + r * 1.42, cy + side * r * 0.44);
    ctx.lineTo(cx + r * 1.08, cy + side * r * 0.2);
    ctx.fill();
  }
  withShadow(ctx, r, () => fillPoly(ctx, pts, shade(base, -0.45)));
  const body = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
  body.addColorStop(0, shade(base, -0.35));
  body.addColorStop(0.4, shade(base, 0.22));
  body.addColorStop(0.5, shade(base, 0.45));
  body.addColorStop(0.6, shade(base, 0.22));
  body.addColorStop(1, shade(base, -0.45));
  fillPoly(ctx, pts, body);
  // Plates on the skull
  ctx.strokeStyle = shade(base, -0.6, 0.65);
  ctx.lineWidth = Math.max(1, r * 0.05);
  const line = (...p: [number, number][]) => {
    ctx.beginPath();
    p.forEach(([x, y], i) => (i ? ctx.lineTo(cx + x * r, cy + y * r) : ctx.moveTo(cx + x * r, cy + y * r)));
    ctx.stroke();
  };
  line([1.2, 0], [0.55, 0], [-0.1, -0.4], [-0.75, -0.62]);
  line([0.55, 0], [-0.1, 0.4], [-0.75, 0.62]);
  line([-0.1, -0.4], [-0.35, 0], [-0.1, 0.4]);
  line([-0.35, 0], [-0.98, 0]);
  for (let i = 0; i < 9; i++) {
    ctx.fillStyle = shade(base, rand() * 0.5 - 0.35, 0.5);
    ctx.beginPath();
    ctx.ellipse(cx + (rand() * 1.5 - 0.8) * r, cy + (rand() - 0.5) * 1.3 * r, r * (0.04 + rand() * 0.07), r * (0.03 + rand() * 0.05), rand() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Eyes under heavy brows, with slit pupils
  for (const side of [-1, 1]) {
    const ex = cx + r * 0.42;
    const ey = cy + side * r * 0.45;
    ctx.fillStyle = "#1c2217";
    ctx.beginPath();
    ctx.ellipse(ex, ey, r * 0.27, r * 0.17, side * 0.4, 0, Math.PI * 2);
    ctx.fill();
    glowing(ctx, r * 0.4, () => {
      ctx.beginPath();
      ctx.ellipse(ex + r * 0.02, ey, r * 0.19, r * 0.11, side * 0.4, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.fillStyle = "#10150b";
    ctx.beginPath();
    ctx.ellipse(ex + r * 0.05, ey, r * 0.035, r * 0.1, side * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = shade(base, -0.55);
    ctx.lineWidth = r * 0.11;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx + r * 0.12, cy + side * r * 0.66);
    ctx.lineTo(cx + r * 0.72, cy + side * r * 0.35);
    ctx.stroke();
    // Nostril
    ctx.fillStyle = "#171c12";
    ctx.beginPath();
    ctx.ellipse(cx + r * 1.08, cy + side * r * 0.14, r * 0.07, r * 0.04, side * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.lineWidth = Math.max(1, r * 0.06);
  ctx.strokeStyle = shade(base, -0.7, 0.9);
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.stroke();
}

/** World-size layout of the golem's parts, relative to its heart (the frontend positions them). */
export const GOLEM_PARTS = {
  torso: { width: 380, height: 390, originY: 0.46 },
  head: { width: 130, height: 120, offsetY: -178 },
  arm: { width: 100, height: 200, offsetX: 168, offsetY: -82 },
};

/** The golem's torso (with legs and a glowing chest cavity), head and one arm (flip it for the other). */
export function golemTextures(scene: Phaser.Scene): { torso: string; head: string; arm: string } {
  const s = ART_SCALE;
  const t = GOLEM_PARTS.torso;
  paint(scene, "golem:torso", t.width * s, t.height * s, (ctx) => {
    const cx = (t.width / 2) * s;
    const cy = t.height * t.originY * s;
    const rand = seeded(91);
    golemBoulder(ctx, cx - 72 * s, cy + 150 * s, 50 * s, rand, 1);
    golemBoulder(ctx, cx + 72 * s, cy + 150 * s, 50 * s, rand, 1);
    golemBoulder(ctx, cx, cy + 10 * s, 150 * s, rand, 6);
    // The chest cavity the plates cover: dark, with the heart's glow inside
    const cavity = ctx.createRadialGradient(cx, cy, 10 * s, cx, cy, 105 * s);
    cavity.addColorStop(0, "rgba(255, 170, 40, 0.75)");
    cavity.addColorStop(0.45, "rgba(120, 50, 10, 0.85)");
    cavity.addColorStop(1, "rgba(30, 18, 10, 0.95)");
    ctx.fillStyle = cavity;
    ctx.beginPath();
    ctx.arc(cx, cy, 100 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = shade(GOLEM_STONE, -0.6, 0.9);
    ctx.lineWidth = 4 * s;
    ctx.stroke();
  });
  const h = GOLEM_PARTS.head;
  paint(scene, "golem:head", h.width * s, h.height * s, (ctx) => {
    const cx = (h.width / 2) * s;
    const cy = (h.height / 2) * s;
    golemBoulder(ctx, cx, cy, 52 * s, seeded(17), 2);
    // Brow and glowing eyes
    ctx.fillStyle = shade(GOLEM_STONE, -0.55, 0.9);
    ctx.fillRect(cx - 40 * s, cy - 14 * s, 80 * s, 9 * s);
    for (const dx of [-20, 20]) {
      const eye = ctx.createRadialGradient(cx + dx * s, cy + 2 * s, 0, cx + dx * s, cy + 2 * s, 13 * s);
      eye.addColorStop(0, "#fff3b0");
      eye.addColorStop(0.35, "rgba(255, 160, 30, 0.95)");
      eye.addColorStop(1, "rgba(255, 120, 0, 0)");
      ctx.fillStyle = eye;
      ctx.fillRect(cx + (dx - 14) * s, cy - 12 * s, 28 * s, 28 * s);
    }
    // A cracked mouth
    ctx.strokeStyle = shade(GOLEM_STONE, -0.7, 0.9);
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.moveTo(cx - 18 * s, cy + 24 * s);
    ctx.lineTo(cx - 6 * s, cy + 20 * s);
    ctx.lineTo(cx + 5 * s, cy + 26 * s);
    ctx.lineTo(cx + 18 * s, cy + 21 * s);
    ctx.stroke();
  });
  const a = GOLEM_PARTS.arm;
  paint(scene, "golem:arm", a.width * s, a.height * s, (ctx) => {
    const cx = (a.width / 2) * s;
    const rand = seeded(53);
    golemBoulder(ctx, cx, 150 * s, 40 * s, rand, 2); // fist
    golemBoulder(ctx, cx, 95 * s, 30 * s, rand, 1); // forearm
    golemBoulder(ctx, cx, 42 * s, 40 * s, rand, 2); // shoulder
  });
  return { torso: "golem:torso", head: "golem:head", arm: "golem:arm" };
}

export function mineralTexture(scene: Phaser.Scene, mineral: Mineral, shape = 0, variant?: "gold" | "gem" | "rock"): string {
  const irregular = mineral.shape === "circle" || mineral.shape === "stone_scale";
  const v = irregular ? shape % SHAPE_VARIANTS : 0;
  const key = `mineral:${mineral.id}:${v}${variant ? `:${variant}` : ""}`;
  const r = mineral.radius * ART_SCALE;
  const size = Math.ceil(r * (mineral.shape === "snake" ? 5 : 3.2) + 16); // the snake is long
  paint(scene, key, size, size, (ctx) => {
    const c = size / 2;
    const rand = seeded(hashString(`${mineral.id}:${v}`));
    if (variant === "gold") return drawNugget(ctx, c, c, r, GOLD, seeded(hashString(`${mineral.id}:${v}`)));
    if (variant === "gem") return drawGem(ctx, c, c, r * 1.15, TRANSMUTED_GEM, 8);
    if (variant === "rock") return drawRock(ctx, c, c, r, STONE, rand);
    switch (mineral.shape) {
      case "diamond":
        return drawGem(ctx, c, c, r * 1.25, mineral.color, 8);
      case "ruby":
        return drawGem(ctx, c, c, r * 1.2, mineral.color, 6);
      case "chest":
        return drawChest(ctx, c, c, r);
      case "barrel":
        return drawBarrel(ctx, c, c, r, mineral.color);
      case "mole":
        return drawMole(ctx, c, c, r, false);
      case "mole_gem":
        return drawMole(ctx, c, c, r, true);
      case "snake":
        return drawSnake(ctx, c, c, r, mineral.color);
      case "scarab":
        return drawScarab(ctx, c, c, r, mineral.color);
      case "crystal":
        return drawCrystalCluster(ctx, c, c, r, mineral.color);
      case "shard":
        return drawCrystalPrism(ctx, c, c + r * 0.9, r * 0.9, r * 2, 0.25, mineral.color);
      case "pot":
        return drawPot(ctx, c, c, r, mineral.color);
      case "plate":
        return drawPlate(ctx, c, c, r, mineral.color, rand);
      case "heart":
        return drawGolemHeart(ctx, c, c, r, mineral.color);
      case "stone_scale":
        return drawStoneScale(ctx, c, c, r, mineral.color, rand);
      case "snake_head":
        return drawSnakeHead(ctx, c, c, r, mineral.color, rand);
      case "goblin":
        return drawGoblin(ctx, c, c, r, mineral.color);
      default:
        return mineral.category === "rock" ? drawRock(ctx, c, c, r, mineral.color, rand) : drawNugget(ctx, c, c, r, mineral.color, rand);
    }
  });
  return key;
}

/** The Nugget Burglar's sack of loot, for a goblin of this radius (the scene scales it with what's in it). */
export function lootSackTexture(scene: Phaser.Scene, radius: number): string {
  const key = "boss:loot-sack";
  const r = radius * ART_SCALE;
  const size = Math.ceil(r * 3.2);
  paint(scene, key, size, size, (ctx) => drawLootSack(ctx, size / 2, size / 2, r));
  return key;
}

// --- Scenery ---------------------------------------------------------------------------------

/** Sky, hills, grass and layered soil, painted once at world size. */
export function backgroundTexture(scene: Phaser.Scene): string {
  const key = "scenery";
  paint(scene, key, GAME_WIDTH, GAME_HEIGHT, (ctx) => {
    const rand = seeded(12345);
    const W = GAME_WIDTH;
    const H = GAME_HEIGHT;
    const G = GROUND_Y;

    const sky = ctx.createLinearGradient(0, 0, 0, G);
    sky.addColorStop(0, "#4f9bd9");
    sky.addColorStop(0.65, "#9fd0f0");
    sky.addColorStop(1, "#f5ddb0");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, G);

    // Sun with a soft halo
    const sun = ctx.createRadialGradient(W * 0.82, 48, 6, W * 0.82, 48, 90);
    sun.addColorStop(0, "rgba(255,250,220,1)");
    sun.addColorStop(0.25, "rgba(255,236,170,0.9)");
    sun.addColorStop(1, "rgba(255,236,170,0)");
    ctx.fillStyle = sun;
    ctx.fillRect(W * 0.82 - 90, 0, 180, 140);

    // Clouds
    for (let i = 0; i < 7; i++) {
      const cx = rand() * W;
      const cy = 18 + rand() * 50;
      const s = 0.6 + rand() * 0.8;
      ctx.fillStyle = "rgba(255,255,255,0.82)";
      for (let k = 0; k < 5; k++) {
        ctx.beginPath();
        ctx.ellipse(cx + (k - 2) * 16 * s, cy + Math.sin(k * 1.7) * 4 * s, 22 * s, 11 * s, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Two layers of hills
    const hills = (color: string, base: number, amp: number, freq: number, phase: number) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, G);
      for (let x = 0; x <= W; x += 10) {
        ctx.lineTo(x, base - amp * (0.5 + 0.5 * Math.sin(x * freq + phase)) - amp * 0.3 * Math.sin(x * freq * 2.7 + phase));
      }
      ctx.lineTo(W, G);
      ctx.closePath();
      ctx.fill();
    };
    hills("rgba(110,150,170,0.55)", G - 8, 42, 0.006, 1.3);
    hills("rgba(96,140,84,0.85)", G - 2, 22, 0.011, 4.1);

    // Soil
    const soil = ctx.createLinearGradient(0, G, 0, H);
    soil.addColorStop(0, "#8f6136");
    soil.addColorStop(0.35, "#6d4527");
    soil.addColorStop(1, "#33200f");
    ctx.fillStyle = soil;
    ctx.fillRect(0, G, W, H - G);

    // Strata: wavy darker and lighter layers
    for (let band = 0; band < 7; band++) {
      const y0 = G + 40 + band * ((H - G - 40) / 7) + rand() * 20;
      const thick = 10 + rand() * 26;
      ctx.fillStyle = band % 2 ? "rgba(0,0,0,0.10)" : "rgba(255,220,170,0.06)";
      ctx.beginPath();
      for (let x = 0; x <= W; x += 12) ctx.lineTo(x, y0 + Math.sin(x * 0.01 + band) * 8 + Math.sin(x * 0.037 + band * 3) * 3);
      for (let x = W; x >= 0; x -= 12) ctx.lineTo(x, y0 + thick + Math.sin(x * 0.012 + band * 2) * 7);
      ctx.closePath();
      ctx.fill();
    }

    // Pebbles
    for (let i = 0; i < 520; i++) {
      const x = rand() * W;
      const y = G + 12 + rand() * (H - G - 12);
      const r = 1 + rand() * 3.5;
      ctx.fillStyle = rand() < 0.5 ? `rgba(40,25,12,${0.25 + rand() * 0.3})` : `rgba(200,170,130,${0.12 + rand() * 0.18})`;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 1.3, r, rand() * 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Roots hanging from the surface
    ctx.strokeStyle = "rgba(55,32,14,0.45)";
    for (let i = 0; i < 16; i++) {
      let x = rand() * W;
      let y = G + 6;
      ctx.lineWidth = 1 + rand() * 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < 4; k++) {
        const nx = x + (rand() - 0.5) * 30;
        const ny = y + 8 + rand() * 16;
        ctx.quadraticCurveTo(x + (rand() - 0.5) * 20, (y + ny) / 2, nx, ny);
        x = nx;
        y = ny;
      }
      ctx.stroke();
    }

    // Grass along the surface
    const grass = ctx.createLinearGradient(0, G - 8, 0, G + 12);
    grass.addColorStop(0, "#7cc35a");
    grass.addColorStop(1, "#3f7a2e");
    ctx.fillStyle = grass;
    ctx.fillRect(0, G - 4, W, 14);
    for (let x = 0; x < W; x += 4) {
      const h = 4 + rand() * 9;
      ctx.fillStyle = rand() < 0.5 ? "#5fa847" : "#8fd36a";
      ctx.beginPath();
      ctx.moveTo(x, G);
      ctx.lineTo(x + 2, G - h);
      ctx.lineTo(x + 4, G);
      ctx.fill();
    }
    ctx.fillStyle = "rgba(30,15,5,0.35)";
    ctx.fillRect(0, G + 9, W, 3);

    // Darker toward the bottom corners
    const vignette = ctx.createRadialGradient(W / 2, G, H * 0.3, W / 2, G, H * 1.05);
    vignette.addColorStop(0, "rgba(0,0,0,0)");
    vignette.addColorStop(1, "rgba(0,0,0,0.45)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, G + 12, W, H - G - 12);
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
