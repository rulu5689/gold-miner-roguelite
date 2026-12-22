/**
 * Per-level space scenery (looks only, nothing to grab): small distant planets and moons, a comet or
 * two, faint asteroid dust and antenna masts hanging under the station deck. Seeded, so a level
 * always looks the same. Kept faint so the items stand out.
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

const PLANET_COLORS: [string, string][] = [
  ["#e0a070", "#5a2d1a"],
  ["#8fd3c7", "#1d4a52"],
  ["#c9a6f0", "#3b2270"],
  ["#f0d890", "#6b4a1a"],
  ["#9ab0e8", "#22305e"],
];

/** A small far-away planet, sometimes with a ring, half in shadow. */
function farPlanet(ctx: Ctx, x: number, y: number, r: number, rand: () => number): void {
  const [light, dark] = PLANET_COLORS[Math.floor(rand() * PLANET_COLORS.length)];
  ctx.save();
  ctx.globalAlpha = 0.55;
  glow(ctx, x, y, r * 1.6, "rgba(150,180,255,0.18)");
  const body = ctx.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.1, x, y, r);
  body.addColorStop(0, light);
  body.addColorStop(1, dark);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = Math.max(1, r * 0.12);
  for (let k = -1; k <= 1; k++) {
    ctx.beginPath();
    ctx.ellipse(x, y + k * r * 0.35, r * 0.95, r * 0.08, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (rand() < 0.45) {
    ctx.strokeStyle = "rgba(255,240,210,0.5)";
    ctx.lineWidth = Math.max(1.5, r * 0.1);
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.8, r * 0.4, -0.25 + rand() * 0.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** A comet streaking across: a bright head and a fading tail. */
function comet(ctx: Ctx, x: number, y: number, len: number, angle: number): void {
  const tx = x - Math.cos(angle) * len;
  const ty = y - Math.sin(angle) * len;
  const tail = ctx.createLinearGradient(x, y, tx, ty);
  tail.addColorStop(0, "rgba(200,240,255,0.5)");
  tail.addColorStop(1, "rgba(200,240,255,0)");
  ctx.strokeStyle = tail;
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(tx, ty);
  ctx.stroke();
  glow(ctx, x, y, 8, "rgba(230,250,255,0.8)");
}

/** A faint band of asteroid dust. */
function dustBelt(ctx: Ctx, x: number, y: number, len: number, angle: number, rand: () => number): void {
  for (let i = 0; i < 60; i++) {
    const t = rand();
    const off = (rand() - 0.5) * 30;
    const px = x + Math.cos(angle) * len * t - Math.sin(angle) * off;
    const py = y + Math.sin(angle) * len * t + Math.cos(angle) * off;
    ctx.fillStyle = `rgba(170,160,190,${0.12 + rand() * 0.2})`;
    ctx.beginPath();
    ctx.arc(px, py, 0.8 + rand() * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** An antenna mast hanging under the station deck, with a blinking-light tip. */
function antennaMast(ctx: Ctx, x: number, top: number, height: number, rand: () => number): void {
  ctx.strokeStyle = "rgba(140,155,185,0.7)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.lineTo(x, top + height);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  for (let y = top + 10; y < top + height - 10; y += 14) {
    ctx.beginPath();
    ctx.moveTo(x - 6, y);
    ctx.lineTo(x + 6, y + 7);
    ctx.stroke();
  }
  if (rand() < 0.6) {
    // a small dish
    ctx.fillStyle = "rgba(190,200,220,0.65)";
    ctx.beginPath();
    ctx.ellipse(x + 10, top + height * 0.55, 10, 4, -0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  glow(ctx, x, top + height, 9, rand() < 0.5 ? "rgba(255,90,90,0.9)" : "rgba(80,220,255,0.9)");
}

/** Texture key for a level's decor layer (transparent except for the scenery bits). */
export function decorTexture(scene: Phaser.Scene, seed: number, level: number): string {
  const key = `decor:${seed}:${level}`;
  if (scene.textures.exists(key)) return key;
  // Only one level's decor is kept in memory.
  for (const old of scene.textures.getTextureKeys()) if (old.startsWith("decor:")) scene.textures.remove(old);
  const texture = scene.textures.createCanvas(key, GAME_WIDTH, GAME_HEIGHT);
  if (!texture) return key;
  const ctx = texture.getContext();
  const rand = seeded(seed * 7919 + level * 104729);
  const top = GROUND_Y + 40;

  for (let i = 0; i < 2 + Math.floor(rand() * 2); i++) {
    farPlanet(ctx, 80 + rand() * (GAME_WIDTH - 160), top + 60 + rand() * (GAME_HEIGHT - top - 120), 12 + rand() * 26, rand);
  }
  for (let i = 0; i < 1 + Math.floor(rand() * 2); i++) {
    comet(ctx, rand() * GAME_WIDTH, top + rand() * (GAME_HEIGHT - top - 60), 120 + rand() * 160, 0.2 + rand() * 0.5);
  }
  for (let i = 0; i < 2 + Math.floor(rand() * 2); i++) {
    dustBelt(ctx, rand() * GAME_WIDTH * 0.7, top + rand() * (GAME_HEIGHT - top - 60), 300 + rand() * 400, (rand() - 0.5) * 0.4, rand);
  }
  // Antenna masts under the deck, away from the winch in the middle
  for (let i = 0; i < 1 + Math.floor(rand() * 2); i++) {
    const side = i === 0 ? (rand() < 0.5 ? -1 : 1) : -1;
    antennaMast(ctx, GAME_WIDTH / 2 + side * (260 + rand() * 380), GROUND_Y + 30, 50 + rand() * 50, rand);
  }
  texture.refresh();
  return key;
}
