/**
 * Per-level underground scenery (looks only, nothing to grab): old mine supports with lanterns,
 * crystal veins, glowing mushrooms and small cave pockets. Seeded, so a level always looks the same.
 */
import type Phaser from "phaser";
import { GAME_HEIGHT, GAME_WIDTH } from "../config";
import { GROUND_Y } from "../game/layout";

type Ctx = CanvasRenderingContext2D;

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function glow(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function caveNook(ctx: Ctx, x: number, y: number, w: number, h: number, rand: () => number): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, w);
  g.addColorStop(0, "rgba(10,5,2,0.55)");
  g.addColorStop(0.7, "rgba(10,5,2,0.3)");
  g.addColorStop(1, "rgba(10,5,2,0)");
  ctx.save();
  ctx.scale(1, h / w);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, (y * w) / h, w, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // A few stalactites along the top
  ctx.fillStyle = "rgba(60,38,20,0.7)";
  for (let i = 0; i < 5; i++) {
    const sx = x - w * 0.6 + rand() * w * 1.2;
    const sy = y - h * 0.55;
    ctx.beginPath();
    ctx.moveTo(sx - 4, sy);
    ctx.lineTo(sx + 4, sy);
    ctx.lineTo(sx, sy + 8 + rand() * 14);
    ctx.fill();
  }
}

function mineSupport(ctx: Ctx, x: number, top: number, height: number, width: number): void {
  const wood = (x0: number, y0: number, w: number, h: number) => {
    const g = ctx.createLinearGradient(x0, 0, x0 + w, 0);
    g.addColorStop(0, "rgba(70,42,18,0.85)");
    g.addColorStop(0.5, "rgba(120,80,40,0.85)");
    g.addColorStop(1, "rgba(60,36,15,0.85)");
    ctx.fillStyle = g;
    ctx.fillRect(x0, y0, w, h);
    ctx.strokeStyle = "rgba(30,15,5,0.5)";
    ctx.lineWidth = 1;
    ctx.strokeRect(x0, y0, w, h);
  };
  wood(x, top, 12, height);
  wood(x + width - 12, top, 12, height);
  wood(x - 8, top - 10, width + 16, 14);
  // Lantern hanging from the beam
  const lx = x + width / 2;
  ctx.strokeStyle = "rgba(40,25,10,0.8)";
  ctx.beginPath();
  ctx.moveTo(lx, top + 4);
  ctx.lineTo(lx, top + 24);
  ctx.stroke();
  glow(ctx, lx, top + 32, 60, "rgba(255,200,90,0.35)");
  ctx.fillStyle = "rgba(255,220,120,0.95)";
  ctx.fillRect(lx - 5, top + 24, 10, 14);
  ctx.strokeStyle = "rgba(40,25,10,0.9)";
  ctx.strokeRect(lx - 5, top + 24, 10, 14);
}

function crystalVein(ctx: Ctx, x: number, y: number, len: number, angle: number, color: string, rand: () => number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.strokeStyle = color.replace("A", "0.35");
  ctx.lineWidth = 2;
  ctx.beginPath();
  let px = 0;
  let py = 0;
  ctx.moveTo(0, 0);
  while (px < len) {
    px += 10 + rand() * 18;
    py += (rand() - 0.5) * 14;
    ctx.lineTo(px, py);
    if (rand() < 0.45) {
      // A tiny crystal poking out of the vein
      ctx.save();
      ctx.fillStyle = color.replace("A", "0.3");
      ctx.translate(px, py);
      ctx.rotate((rand() - 0.5) * 1.6);
      ctx.beginPath();
      ctx.moveTo(-2, 0);
      ctx.lineTo(0, -5 - rand() * 4);
      ctx.lineTo(2, 0);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.stroke();
  ctx.restore();
}

function mushrooms(ctx: Ctx, x: number, y: number, rand: () => number): void {
  const hue = rand() < 0.5 ? "120,220,255" : "150,255,170";
  glow(ctx, x, y - 8, 34, `rgba(${hue},0.22)`);
  const n = 2 + Math.floor(rand() * 3);
  for (let i = 0; i < n; i++) {
    const mx = x + (i - (n - 1) / 2) * 9 + (rand() - 0.5) * 4;
    const h = 7 + rand() * 9;
    const cap = 4 + rand() * 4;
    ctx.fillStyle = "rgba(230,220,200,0.8)";
    ctx.fillRect(mx - 1.2, y - h, 2.4, h);
    ctx.fillStyle = `rgba(${hue},0.9)`;
    ctx.beginPath();
    ctx.ellipse(mx, y - h, cap, cap * 0.6, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.beginPath();
    ctx.arc(mx - cap * 0.3, y - h - cap * 0.25, 1, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Texture key for a level's decor layer (transparent except for the scenery bits). */
export function decorTexture(scene: Phaser.Scene, seed: number, level: number): string {
  for (const step of paintDecor(scene, seed, level)) void step;
  return decorKey(seed, level);
}

const decorKey = (seed: number, level: number) => `decor:${seed}:${level}`;

/** Paints a level's decor one bit at a time (see Slices); the texture appears once it's finished. */
export function* paintDecor(scene: Phaser.Scene, seed: number, level: number): Generator<void> {
  const key = decorKey(seed, level);
  if (scene.textures.exists(key)) return;
  const canvas = document.createElement("canvas");
  canvas.width = GAME_WIDTH;
  canvas.height = GAME_HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const rand = seeded(seed * 7919 + level * 104729);
  const top = GROUND_Y + 30;

  for (let i = 0; i < 3 + Math.floor(rand() * 3); i++) {
    caveNook(ctx, 80 + rand() * (GAME_WIDTH - 160), top + 80 + rand() * (GAME_HEIGHT - top - 120), 40 + rand() * 50, 22 + rand() * 18, rand);
    yield;
  }
  for (let i = 0; i < 3 + Math.floor(rand() * 3); i++) {
    const color = "rgba(150,200,230,A)"; // pale blue, so it never looks like a purple crystal shard
    crystalVein(ctx, rand() * GAME_WIDTH, top + rand() * (GAME_HEIGHT - top - 40), 80 + rand() * 160, (rand() - 0.5) * 0.8, color, rand);
    yield;
  }
  // Old mine supports near the surface, away from the winch in the middle
  const supports = 1 + Math.floor(rand() * 2);
  for (let i = 0; i < supports; i++) {
    const side = i === 0 ? (rand() < 0.5 ? -1 : 1) : -1;
    const x = GAME_WIDTH / 2 + side * (260 + rand() * 360);
    mineSupport(ctx, x, GROUND_Y + 14, 70 + rand() * 50, 70 + rand() * 30);
    yield;
  }
  for (let i = 0; i < 5 + Math.floor(rand() * 4); i++) {
    mushrooms(ctx, 30 + rand() * (GAME_WIDTH - 60), top + 60 + rand() * (GAME_HEIGHT - top - 80), rand);
    yield;
  }
  if (scene.textures.exists(key)) return; // painted in one go meanwhile
  // Only one level's decor is kept in memory.
  for (const old of scene.textures.getTextureKeys()) if (old.startsWith("decor:")) scene.textures.remove(old);
  scene.textures.addCanvas(key, canvas);
}
