/** Helpers for painting textures with the Canvas 2D API, shared by everything in art/. */
import type Phaser from "phaser";

/** Items and effects are painted at this size and shown at 1 / ART_SCALE, so they stay sharp on a large window. */
export const ART_SCALE = 2;

export type Ctx = CanvasRenderingContext2D;
export function hashString(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Lighten (amount > 0) or darken (amount < 0) a #rrggbb color; returns rgb(). */
export function shade(hex: string, amount: number, alpha = 1): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(amount >= 0 ? c + (255 - c) * amount : c * (1 + amount));
  return `rgba(${mix((n >> 16) & 255)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)}, ${alpha})`;
}

export function paint(scene: Phaser.Scene, key: string, width: number, height: number, draw: (ctx: Ctx) => void): void {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, Math.ceil(width), Math.ceil(height));
  if (!texture) return;
  draw(texture.getContext());
  texture.refresh();
}

export function withShadow(ctx: Ctx, r: number, draw: () => void): void {
  ctx.save();
  ctx.shadowColor = "rgba(20, 10, 0, 0.55)";
  ctx.shadowBlur = r * 0.35;
  ctx.shadowOffsetY = r * 0.18;
  draw();
  ctx.restore();
}

export function polygon(cx: number, cy: number, r: number, sides: number, rotation: number): [number, number][] {
  return Array.from({ length: sides }, (_, i) => {
    const a = rotation + (i / sides) * Math.PI * 2;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });
}

export function fillPoly(ctx: Ctx, pts: [number, number][], style: string | CanvasGradient): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = style;
  ctx.fill();
}

export function sparkle(ctx: Ctx, x: number, y: number, size: number, alpha = 0.95): void {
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


/** The dark outline of everything drawn like a cartoon: miner, companions, icons. */
export const LINE = "#2a1408";

/** Fill a shape, with a dark outline around it. */
export function solid(ctx: Ctx, path: Path2D, style: string | CanvasGradient, line = 2.4): void {
  ctx.lineJoin = "round";
  ctx.lineWidth = line;
  ctx.strokeStyle = LINE;
  ctx.stroke(path);
  ctx.fillStyle = style;
  ctx.fill(path);
}

export const rounded = (x: number, y: number, w: number, h: number, r: number | number[]): Path2D => {
  const p = new Path2D();
  p.roundRect(x, y, w, h, r);
  return p;
};

export const oval = (x: number, y: number, rx: number, ry: number, turn = 0): Path2D => {
  const p = new Path2D();
  p.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  return p;
};

/** A soft round light, brightest in the middle. */
export function glow(ctx: Ctx, x: number, y: number, r: number, color: string, middle = 0): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  if (middle > 0) g.addColorStop(middle, color);
  g.addColorStop(1, color.replace(/[\d.]+\)$/, "0)"));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** A gradient from top to bottom (or left to right) with evenly spread colors. */
export function ramp(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, ...colors: string[]): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  colors.forEach((c, i) => g.addColorStop(colors.length === 1 ? 0 : i / (colors.length - 1), c));
  return g;
}

/** Fills the region with fine light and dark grain, so big gradients look like earth instead of plastic. */
export function grain(ctx: Ctx, x: number, y: number, w: number, h: number, strength: number, rand: () => number): void {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 160;
  const t = tile.getContext("2d")!;
  const pixels = t.createImageData(160, 160);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const light = rand() < 0.5;
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = light ? 255 : 0;
    pixels.data[i + 3] = rand() ** 2 * strength * 255 * (light ? 0.7 : 1);
  }
  t.putImageData(pixels, 0, 0);
  ctx.save();
  ctx.fillStyle = ctx.createPattern(tile, "repeat")!;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}
