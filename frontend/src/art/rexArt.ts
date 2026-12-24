/**
 * King Rex: a T-rex skeleton that has been in the ground for far too long. Every bone that comes off is a
 * picture of its own, so the hook can pull him apart and he can put himself back together.
 *
 * Everything is drawn in the skeleton's own units, facing right, with the hip joint at (0, 0) for the parts
 * that stay on him; REX_SCALE turns them into world px. Bones that come off are drawn around their middle.
 */
import type Phaser from "phaser";
import { ART_SCALE, glow, hashString, LINE, oval, paint, ramp, seeded, solid, sparkle, type Ctx } from "./canvas";

export const REX_SCALE = 0.95;

/** Green ghost fire: his eye, and what pulls his bones back on. */
export const GHOST_FIRE = 0x5dff8f;

type Shades = readonly [string, string, string];
const NEAR: Shades = ["#e6cc9a", "#b58c58", "#6b4728"];
const FAR: Shades = ["#8b6b47", "#69492d", "#452d19"];
const IRON: Shades = ["#b0714a", "#7d4526", "#472413"];
const OLD_GOLD: Shades = ["#ecca6b", "#b8842a", "#6d4512"];
const SOCKET = "#1f150c";

/** Half the width and height of each part's picture, in the skeleton's units. */
const HALF = {
  back: [330, 240],
  front: [330, 240],
  tail: [86, 62],
  tail_tip: [44, 30],
  rib: [52, 100],
  leg: [112, 172],
  arm: [62, 62],
  jaw: [138, 74],
  skull: [190, 176],
  amber: [100, 100],
} as const;

export type RexPart = keyof typeof HALF;

/** Where the middle of a bone is when he's whole; the pictures below are drawn from the same numbers. */
export const REX_PIVOTS = {
  /** The legs swing from here. */
  hip: { x: -6, y: 16 },
  /** The tail starts here... */
  tail: { x: -50, y: 2 },
  /** ...and the skull and the jaw nod here. */
  neck: { x: 296, y: -196 },
} as const;

const path = (d: string) => new Path2D(d);
const rad = (degrees: number) => (degrees * Math.PI) / 180;

// --- Bones ------------------------------------------------------------------------------------

/** A cartoon bone: a shaft with two knobs on each end. */
function bone(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, w: number, k: number, c: Shades): void {
  const length = Math.hypot(x1 - x0, y1 - y0);
  ctx.save();
  ctx.translate(x0, y0);
  ctx.rotate(Math.atan2(y1 - y0, x1 - x0));
  const p = new Path2D();
  p.moveTo(k * 0.7, -w / 2);
  p.quadraticCurveTo(length / 2, -w * 0.34, length - k * 0.7, -w / 2);
  p.arc(length - k * 0.1, -k * 0.62, k * 0.72, rad(200), rad(50));
  p.arc(length - k * 0.1, k * 0.62, k * 0.72, rad(-50), rad(160));
  p.quadraticCurveTo(length / 2, w * 0.34, k * 0.7, w / 2);
  p.arc(k * 0.1, k * 0.62, k * 0.72, rad(20), rad(230));
  p.arc(k * 0.1, -k * 0.62, k * 0.72, rad(130), rad(-20));
  p.closePath();
  solid(ctx, p, ramp(ctx, 0, -k * 1.3, 0, k * 1.3, ...c), 5);
  ctx.lineCap = "round";
  ctx.strokeStyle = c === NEAR ? "rgba(255, 246, 220, 0.55)" : "rgba(255, 246, 220, 0.14)";
  ctx.lineWidth = Math.max(2, w * 0.14);
  ctx.stroke(path(`M${k * 1.2} ${-w * 0.22} Q${length / 2} ${-w * 0.12} ${length * 0.62} ${-w * 0.18}`));
  crack(ctx, length * 0.66, w * 0.05, w * 0.95);
  ctx.restore();
}

function crack(ctx: Ctx, x: number, y: number, size: number, turn = 0): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(48, 24, 8, 0.75)";
  ctx.lineWidth = Math.max(1.8, size * 0.1);
  ctx.stroke(path(`M0 0 l${size * 0.26} ${-size * 0.22} l${size * 0.12} ${size * 0.32} l${size * 0.32} ${-size * 0.13} l${size * 0.14} ${size * 0.2}`));
  ctx.restore();
}

/** A bite out of an edge: dark inside, so it reads as broken off. Only on what's already painted. */
function chip(ctx: Ctx, x: number, y: number, size: number, turn: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.globalCompositeOperation = "source-atop";
  solid(ctx, path(`M${-size} ${-size * 0.7} L${-size * 0.55} ${size * 0.35} L${-size * 0.1} ${-size * 0.05} L${size * 0.3} ${size * 0.55} L${size} ${-size * 0.7} Z`), "#3a2413", 3);
  ctx.restore();
}

function claw(ctx: Ctx, x: number, y: number, turn: number, length: number, w: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  solid(ctx, path(`M0 ${-w / 2} Q${length * 0.6} ${-w * 0.75} ${length} ${w * 0.55} Q${length * 0.45} ${w * 0.35} 0 ${w / 2} Z`), ramp(ctx, 0, -w, 0, w, "#7c6957", "#4a3b2e", "#271d15"), 4);
  ctx.restore();
}

function vertebra(ctx: Ctx, x: number, y: number, turn: number, s: number, spine: number, under: number, c: Shades, snapped = false): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  const top = snapped ? spine * 0.15 : spine;
  const tip = snapped
    ? `L${-s * 0.42} ${-s * 0.6 - top} L${-s * 0.22} ${-s * 0.5 - top} L${-s * 0.05} ${-s * 0.72 - top} L${s * 0.14} ${-s * 0.5 - top}`
    : `L${-s * 0.42} ${-s * 0.55 - top} Q${-s * 0.1} ${-s * 0.8 - top} ${s * 0.12} ${-s * 0.55 - top}`;
  solid(ctx, path(`M${-s * 0.3} ${-s * 0.3} ${tip} L${s * 0.32} ${-s * 0.3} Z`), ramp(ctx, 0, -s - spine, 0, 0, ...c), 4.5);
  if (under > 0) solid(ctx, path(`M${-s * 0.18} ${s * 0.3} L${-s * 0.34} ${s * 0.5 + under} Q${-s * 0.1} ${s * 0.72 + under} ${s * 0.06} ${s * 0.45 + under} L${s * 0.24} ${s * 0.3} Z`), ramp(ctx, 0, 0, 0, s + under, c[1], c[2]), 4.5);
  const body = new Path2D();
  body.roundRect(-s * 0.56, -s * 0.5, s * 1.12, s, s * 0.36);
  solid(ctx, body, ramp(ctx, 0, -s * 0.6, 0, s * 0.6, ...c), 5);
  ctx.fillStyle = "rgba(255, 246, 220, 0.4)";
  ctx.fill(oval(-s * 0.1, -s * 0.24, s * 0.26, s * 0.09));
  ctx.restore();
}

/** One rib around (0, 0). `broken`: it ends in splinters (0 = whole, 0.5 = half of it is gone). */
function rib(ctx: Ctx, length: number, broken: number, c: Shades): void {
  const y0 = -length / 2;
  const full = path(`M-24 ${y0} C${22} ${y0 + length * 0.2} ${16} ${y0 + length * 0.78} -40 ${y0 + length}`);
  ctx.save();
  if (broken > 0) {
    // Snapped off: a jagged edge
    const cut = y0 + length * (1 - broken);
    ctx.beginPath();
    ctx.moveTo(-90, y0 - 30);
    ctx.lineTo(90, y0 - 30);
    ctx.lineTo(90, cut);
    ctx.lineTo(16, cut + 6);
    ctx.lineTo(9, cut - 9);
    ctx.lineTo(3, cut + 9);
    ctx.lineTo(-4, cut - 5);
    ctx.lineTo(-12, cut + 8);
    ctx.lineTo(-90, cut);
    ctx.closePath();
    ctx.clip();
  }
  ctx.lineCap = "round";
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 20;
  ctx.stroke(full);
  ctx.strokeStyle = ramp(ctx, 0, y0, 0, y0 + length, ...c);
  ctx.lineWidth = 12.5;
  ctx.stroke(full);
  if (c === NEAR) {
    ctx.strokeStyle = "rgba(255, 246, 220, 0.45)";
    ctx.lineWidth = 2.6;
    ctx.stroke(path(`M-10 ${y0 + length * 0.14} Q8 ${y0 + length * 0.36} 3 ${y0 + length * 0.56}`));
  }
  ctx.restore();
}

/** A rusty iron strap somebody bolted on to hold him together. */
function strap(ctx: Ctx, x: number, y: number, w: number, h: number, turn: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  const p = new Path2D();
  p.roundRect(-w / 2, -h / 2, w, h, 3);
  solid(ctx, p, ramp(ctx, 0, -h / 2, 0, h / 2, ...IRON), 4);
  for (const side of [-1, 1]) {
    const by = side * (h / 2 - w * 0.42);
    solid(ctx, oval(0, by, w * 0.2, w * 0.2), "#c98d63", 2.2);
  }
  ctx.restore();
}

/**
 * Centuries in wet ground: rust, stains and pits, only where something is already painted. The picture is
 * `w` x `h` around (0, 0).
 */
function weather(ctx: Ctx, w: number, h: number, seed: string, rust: number): void {
  const rand = seeded(hashString(seed));
  const spot = () => [(rand() - 0.5) * w, (rand() - 0.5) * h] as const;
  const area = (w * h) / 10000;
  ctx.save();
  ctx.globalCompositeOperation = "source-atop";
  for (let i = 0; i < area * 1.5 * rust; i++) {
    const [x, y] = spot();
    const r = 12 + rand() * 26;
    glow(ctx, x, y, r, rand() < 0.65 ? `rgba(150, 62, 18, ${0.3 + rand() * 0.3})` : `rgba(58, 32, 14, ${0.25 + rand() * 0.25})`, 0.25);
  }
  // Rust runs down in streaks
  for (let i = 0; i < area * 0.8 * rust; i++) {
    const [x, y] = spot();
    const length = 14 + rand() * 34;
    ctx.fillStyle = ramp(ctx, 0, y, 0, y + length, "rgba(140, 58, 16, 0.42)", "rgba(140, 58, 16, 0)");
    ctx.fillRect(x, y, 2 + rand() * 4, length);
  }
  for (let i = 0; i < area * 9; i++) {
    const [x, y] = spot();
    ctx.fillStyle = rand() < 0.7 ? `rgba(52, 26, 8, ${0.25 + rand() * 0.35})` : "rgba(255, 240, 205, 0.3)";
    ctx.beginPath();
    ctx.arc(x, y, 0.7 + rand() * 1.7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// --- The parts that stay on him ----------------------------------------------------------------

const bezier = (p: readonly (readonly [number, number])[], t: number) => {
  const u = 1 - t;
  const at = (i: 0 | 1) => u * u * u * p[0][i] + 3 * u * u * t * p[1][i] + 3 * u * t * t * p[2][i] + t * t * t * p[3][i];
  const slope = (i: 0 | 1) => 3 * u * u * (p[1][i] - p[0][i]) + 6 * u * t * (p[2][i] - p[1][i]) + 3 * t * t * (p[3][i] - p[2][i]);
  return { x: at(0), y: at(1), turn: Math.atan2(slope(1), slope(0)) };
};
const BACK = [[-10, -8], [70, -58], [150, -66], [212, -92]] as const;
const NECK = [[212, -92], [262, -112], [262, -176], [306, -216]] as const;

/** Behind everything: the ribs on his far side (one snapped, one gone). */
function drawBack(ctx: Ctx): void {
  const ribs = [[0.26, 100, 0], [0.42, 122, 0.45], [0.72, 122, 0], [0.88, 104, 0.3]] as const;
  for (const [t, length, broken] of ribs) {
    const p = bezier(BACK, t);
    ctx.save();
    ctx.translate(p.x + 38, p.y + 12 + length / 2);
    rib(ctx, length, broken, FAR);
    ctx.restore();
  }
  // All that's left of his other arm
  bone(ctx, 196, 26, 214, 54, 11, 7, FAR);
  weather(ctx, 660, 480, "rex:back", 0.7);
}

/** Spine, neck, shoulder and hip, with a pickaxe that has been in his back for ages. */
function drawFront(ctx: Ctx): void {
  vertebra(ctx, -46, 0, Math.PI, 38, 12, 10, NEAR);
  for (let i = 8; i >= 0; i--) {
    const p = bezier(BACK, i / 8);
    vertebra(ctx, p.x, p.y, p.turn, 38, 24 - 6 * Math.abs(i / 8 - 0.4), 0, NEAR, i === 5 || i === 7);
  }
  // Two ribs are long gone: only the stumps are left
  for (const [t, turn] of [[0.12, 0.3], [0.98, 0.15]] as const) {
    const p = bezier(BACK, t);
    ctx.save();
    ctx.translate(p.x + 18, p.y + 46);
    ctx.rotate(turn);
    rib(ctx, 78, 0.55, NEAR);
    ctx.restore();
  }
  drawOldPickaxe(ctx);
  solid(ctx, path("M150 -52 Q166 -66 178 -50 L206 18 Q210 38 194 36 Q180 34 176 18 Z"), ramp(ctx, 150, -50, 210, 30, ...NEAR), 5);
  crack(ctx, 172, -18, 20, 1);
  solid(ctx, path("M-74 -40 Q-60 -76 -6 -74 Q56 -72 66 -34 Q58 -10 34 -2 Q30 34 58 74 Q62 92 44 88 Q14 66 4 24 Q-14 26 -34 62 Q-52 88 -66 78 Q-70 66 -50 38 Q-34 14 -34 -6 Q-66 -14 -74 -40 Z"), ramp(ctx, 0, -76, 0, 90, ...NEAR), 5.5);
  ctx.fillStyle = "#2c1a0c";
  ctx.fill(oval(-6, 8, 13, 12));
  chip(ctx, -34, -68, 13, -0.35);
  chip(ctx, 52, 82, 9, 2.4);
  crack(ctx, 14, -52, 30, 0.5);
  // The neck; one of its bones went missing
  for (let i = 0; i <= 5; i++) {
    if (i === 2) continue;
    const p = bezier(NECK, i / 5.6);
    vertebra(ctx, p.x, p.y, p.turn, 36 - i, 14, 0, NEAR, i === 3);
  }
  weather(ctx, 660, 480, "rex:front", 1.05);
  const joint = bezier(NECK, 2 / 5.6);
  strap(ctx, joint.x, joint.y, 13, 44, joint.turn - 0.2); // iron where the bone was
  strap(ctx, 112, -66, 14, 50, -0.12);
}

function drawOldPickaxe(ctx: Ctx): void {
  ctx.save();
  ctx.translate(18, -92);
  ctx.rotate(-0.5);
  solid(ctx, path("M-6 -96 L-2 -88 L1 -98 L6 -90 L8 34 Q0 40 -8 34 Z"), ramp(ctx, -8, 0, 8, 0, "#8d6a45", "#5f4227", "#3a2614"), 4.5);
  ctx.translate(0, 28);
  solid(ctx, path("M-62 22 Q-40 -10 0 -12 Q40 -10 62 22 Q34 6 0 8 Q-34 6 -62 22 Z"), ramp(ctx, 0, -12, 0, 22, ...IRON), 4.5);
  solid(ctx, path("M-11 -15 h22 v25 h-22 Z"), ramp(ctx, 0, -14, 0, 10, IRON[1], IRON[2]), 4);
  ctx.restore();
}

// --- The parts that come off --------------------------------------------------------------------

/** A stretch of tail, thicker on the right. Every one is worn in its own way. */
function drawTail(ctx: Ctx, variant: number): void {
  const spots = [-46, -16, 15, 46];
  const missing = variant === 1 ? 1 : -1;
  spots.forEach((x, i) => {
    if (i === missing) return;
    vertebra(ctx, x, 0, Math.PI + 0.02 * (i - 1.5), 30 + i * 3, 11 + i * 2, 9 + i * 2, NEAR, variant === 2 ? i === 1 : i === 3 && variant === 0);
  });
  weather(ctx, 172, 124, `rex:tail:${variant}`, 1.5);
  if (missing >= 0) strap(ctx, spots[missing], 0, 34, 11, 0); // held together with a strip of iron
}

function drawTailTip(ctx: Ctx): void {
  for (const [x, s] of [[-26, 9], [-6, 13], [18, 18]] as const) vertebra(ctx, x, 0, Math.PI, s, s * 0.4, 0, NEAR);
  weather(ctx, 88, 60, "rex:tip", 1.5);
}

function drawRib(ctx: Ctx, variant: number): void {
  rib(ctx, 150, variant === 1 ? 0.22 : 0, NEAR);
  if (variant === 2) crack(ctx, 2, -8, 15, 1.3);
  weather(ctx, 104, 200, `rex:rib:${variant}`, 1.7);
  if (variant === 0) strap(ctx, 7, 14, 24, 9, 0.1);
}

/** Thigh, shin and foot in one; the hip joint is at (-20, -114). */
function drawLeg(ctx: Ctx): void {
  bone(ctx, 32, -4, -58, 66, 28, 16, NEAR);
  bone(ctx, 14, 10, -70, 56, 10, 6, NEAR);
  bone(ctx, -58, 66, -26, 114, 25, 13.5, NEAR);
  // The foot has lost a claw
  bone(ctx, -26, 114, -52, 138, 12, 7.5, NEAR);
  bone(ctx, -26, 114, -14, 138, 13, 8.5, NEAR);
  bone(ctx, -26, 114, 12, 136, 13.5, 8.5, NEAR);
  claw(ctx, -55, 139, rad(150), 24, 13);
  claw(ctx, 16, 137, rad(10), 32, 16);
  bone(ctx, -20, -114, 32, -4, 40, 23, NEAR);
  chip(ctx, 22, -52, 9, 1.9);
  crack(ctx, -6, -66, 26, 1.1);
  weather(ctx, 224, 344, "rex:leg", 1.3);
  strap(ctx, -14, 32, 13, 42, rad(-36));
}

function drawArm(ctx: Ctx): void {
  bone(ctx, -26, -28, -9, 18, 14, 8.5, NEAR);
  bone(ctx, -9, 18, 28, 8, 11, 7, NEAR);
  claw(ctx, 32, 3, rad(-8), 22, 10);
  claw(ctx, 32, 13, rad(28), 22, 10);
  weather(ctx, 124, 124, "rex:arm", 1.4);
}

function tooth(ctx: Ctx, x: number, y: number, length: number, w: number, down: 1 | -1, gold = false): void {
  const p = path(`M${x - w / 2} ${y} Q${x - w * 0.42} ${y + down * length * 0.6} ${x - w * 0.45} ${y + down * length} Q${x + w * 0.4} ${y + down * length * 0.55} ${x + w / 2} ${y} Z`);
  solid(ctx, p, gold ? ramp(ctx, x - w, 0, x + w, 0, "#fff2a0", "#ffc52e", "#b87408") : ramp(ctx, x - w, 0, x + w, 0, "#f3e6c4", "#c2a472"), 3.4);
}

/** The jaw's hinge is at (-100, -36). */
function drawJaw(ctx: Ctx): void {
  ctx.save();
  ctx.translate(-100, -26);
  ctx.scale(1.12, 1.12);
  // Teeth 2 and 5 fell out
  for (const [x, length] of [[74, 17], [118, 19], [140, 23], [180, 20]] as const) tooth(ctx, x, x > 150 ? 11 : 14, length, 14, -1);
  solid(ctx, path("M-14 -6 Q-4 -22 14 -10 Q30 8 66 12 Q130 18 184 6 Q204 4 204 20 Q200 44 168 50 Q96 62 38 46 Q-4 34 -16 12 Z"), ramp(ctx, 0, -10, 0, 56, ...NEAR), 5);
  ctx.fillStyle = "#33200f";
  ctx.fill(oval(44, 28, 14, 6, 0.2));
  crack(ctx, 92, 36, 34);
  chip(ctx, 128, 55, 9, Math.PI);
  ctx.restore();
  weather(ctx, 276, 148, "rex:jaw", 1.4);
}

/** Around the middle of the skull; the neck joint is at (-106, 50), the eye at SKULL_EYE. */
export const SKULL_EYE = { x: -41, y: -1 };
function drawSkull(ctx: Ctx): void {
  ctx.save();
  ctx.translate(-106, 50);
  ctx.scale(1.12, 1.12);
  for (const [x, length, w, y, gold] of [[70, 20, 14, 14, 0], [92, 28, 16, 13, 0], [138, 26, 16, 12, 1], [160, 34, 17, 10, 0], [201, 20, 13, 3, 0]] as const) tooth(ctx, x, y, length, w, 1, gold === 1);
  const skull = path("M-34 -16 C-46 -58 -26 -96 12 -102 Q30 -122 62 -118 Q88 -114 98 -98 Q150 -98 192 -78 Q226 -62 226 -22 Q226 6 206 10 Q150 22 104 18 Q78 16 60 24 Q38 40 12 34 Q-8 30 -14 12 Q-28 4 -34 -16 Z");
  solid(ctx, skull, ramp(ctx, 0, -118, 0, 34, ...NEAR), 5.5);
  ctx.save();
  ctx.clip(skull);
  ctx.fillStyle = "rgba(255, 246, 220, 0.28)";
  ctx.fill(path("M-20 -70 Q0 -104 40 -106 Q80 -108 92 -88 Q150 -90 196 -64 Q150 -76 96 -74 Q40 -96 -20 -60 Z"));
  ctx.fillStyle = "rgba(70, 36, 12, 0.32)";
  ctx.fill(path("M-34 4 Q60 -6 110 4 Q170 6 230 -16 L230 40 L-34 40 Z"));
  ctx.restore();
  chip(ctx, 212, -62, 11, 0.75);
  crack(ctx, 152, -92, 44, 1.25);
  crack(ctx, 176, -4, 30, -0.4);
  crack(ctx, -20, -8, 26, 0.5);
  ctx.restore();
  weather(ctx, 380, 352, "rex:skull", 1.25);
  // Holes, brow, iron and crown stay clean of rust spots
  ctx.save();
  ctx.translate(-106, 50);
  ctx.scale(1.12, 1.12);
  solid(ctx, path("M-22 -34 Q-24 -66 -6 -74 Q6 -52 0 -22 Q-12 -12 -22 -34 Z"), SOCKET, 4);
  solid(ctx, path("M98 -26 Q104 -62 136 -58 Q152 -48 146 -22 Q124 -8 98 -26 Z"), SOCKET, 4);
  solid(ctx, oval(122, -3, 9, 5, 0.1), SOCKET, 3);
  solid(ctx, path("M186 -48 Q200 -60 210 -44 Q204 -32 190 -36 Z"), SOCKET, 3.6);
  solid(ctx, path("M26 -46 Q28 -76 58 -76 Q86 -70 84 -44 Q74 -16 52 -18 Q30 -22 26 -46 Z"), "#0c1a10", 4.4);
  solid(ctx, path("M16 -78 Q44 -98 72 -84 Q94 -72 98 -56 Q92 -52 84 -58 Q56 -76 24 -66 Q12 -68 16 -78 Z"), ramp(ctx, 0, -92, 0, -54, ...NEAR), 4.6);
  // An iron plate bolted over an old break
  solid(ctx, path("M150 -78 L186 -72 L182 -48 L152 -52 Z"), ramp(ctx, 0, -78, 0, -46, ...IRON), 4);
  for (const [x, y] of [[156, -73], [180, -68], [177, -53], [157, -57]] as const) solid(ctx, oval(x, y, 2.6, 2.6), "#c98d63", 1.8);
  drawCrown(ctx);
  ctx.restore();
  sparkle(ctx, 50, 77, 12); // his gold tooth
}

/** The king's crown: gold that has lost its shine, a bent prong, and one stone missing. */
function drawCrown(ctx: Ctx): void {
  ctx.save();
  ctx.translate(18, -100);
  ctx.rotate(-0.3);
  ctx.scale(1.12, 1.12);
  solid(ctx, path("M-40 -8 Q0 -22 40 -8 L42 -34 L20 -30 L0 -40 L-22 -30 L-42 -34 Z"), "#4a2e0c", 4.5); // the far side, seen from inside
  const crown = path("M-42 4 L-50 -52 L-27 -26 L-14 -66 L2 -28 L20 -64 L29 -24 L45 -30 L62 -26 L43 4 Q0 18 -42 4 Z");
  solid(ctx, crown, ramp(ctx, -46, -40, 46, 10, ...OLD_GOLD), 5);
  ctx.save();
  ctx.clip(crown);
  ctx.fillStyle = "rgba(255, 246, 200, 0.35)";
  ctx.fill(path("M-46 -40 L-34 -20 L-30 4 L-40 4 Z M-14 -62 L-10 -30 L-16 -24 L-20 -34 Z"));
  // Tarnish, a little green
  for (const [x, y, r, color] of [[-30, -8, 18, "rgba(70, 92, 52, 0.5)"], [16, -34, 16, "rgba(66, 40, 12, 0.5)"], [34, -8, 20, "rgba(70, 92, 52, 0.45)"], [-4, -16, 14, "rgba(66, 40, 12, 0.4)"]] as const) glow(ctx, x, y, r, color, 0.3);
  ctx.restore();
  solid(ctx, path("M-43 -8 Q0 6 44 -8 L44 8 Q0 23 -43 8 Z"), ramp(ctx, 0, -8, 0, 20, "#dcb553", "#a87222", "#5f3b10"), 4.4);
  for (const [x, y] of [[-50, -54], [-14, -68], [20, -66]] as const) solid(ctx, oval(x, y, 6.5, 6.5), ramp(ctx, 0, y - 7, 0, y + 7, ...OLD_GOLD), 3.6);
  const setting = (x: number, y: number, r: number) => path(`M${x} ${y - r} L${x + r} ${y} L${x} ${y + r} L${x - r} ${y} Z`);
  const gem = (x: number, y: number, r: number, colors: Shades) => {
    solid(ctx, setting(x, y, r), ramp(ctx, 0, y - r, 0, y + r, ...colors), 3.4);
    ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
    ctx.fill(path(`M${x} ${y - r * 0.8} L${x + r * 0.3} ${y - r * 0.2} L${x - r * 0.6} ${y} Z`));
  };
  gem(-23, 5, 7, ["#a8dfe4", "#459fb4", "#1f5c78"]);
  gem(2, 8, 9.5, ["#f07f9f", "#b81650", "#640a2c"]);
  solid(ctx, setting(27, 5, 7), "#2d1b08", 3.4); // this one fell out
  ctx.restore();
}

/** The amber in his ribs: old sap, still warm. */
function drawAmber(ctx: Ctx): void {
  glow(ctx, 0, 0, 98, "rgba(255, 165, 40, 0.5)");
  const g = ctx.createRadialGradient(-10, -12, 4, 0, 0, 54);
  g.addColorStop(0, "#fffbd0");
  g.addColorStop(0.35, "#ffd04a");
  g.addColorStop(0.75, "#f48a12");
  g.addColorStop(1, "#a84a06");
  solid(ctx, path("M-40 -6 Q-36 -42 0 -44 Q40 -40 42 2 Q36 44 -2 46 Q-40 40 -40 -6 Z"), g, 5);
  ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
  ctx.fill(oval(-16, -24, 12, 6, -0.6));
  ctx.fillStyle = "rgba(140, 60, 0, 0.35)";
  for (const [x, y, r] of [[12, 14, 5], [20, -6, 3.4], [-8, 24, 4]] as const) ctx.fill(oval(x, y, r, r));
}

const DRAW: Record<RexPart, (ctx: Ctx, variant: number) => void> = {
  back: drawBack,
  front: drawFront,
  tail: drawTail,
  tail_tip: drawTailTip,
  rib: drawRib,
  leg: drawLeg,
  arm: drawArm,
  jaw: drawJaw,
  skull: drawSkull,
  amber: drawAmber,
};

/** How many differently worn versions there are of the bones he has several of. */
const VARIANTS: Partial<Record<RexPart, number>> = { tail: 3, rib: 3 };

/** Everything of him, a picture at a time (see art/preload.ts). */
export function* paintRex(scene: Phaser.Scene): Generator<void> {
  for (const part of Object.keys(HALF) as RexPart[]) {
    for (let id = 0; id < (VARIANTS[part] ?? 1); id++) {
      rexTexture(scene, part, id);
      yield;
    }
  }
}

/** The texture of one part, its middle at (0, 0) of the skeleton's units (for `back` and `front`: the hip). */
export function rexTexture(scene: Phaser.Scene, part: RexPart, id = 0): string {
  const variant = id % (VARIANTS[part] ?? 1);
  const key = `rex:${part}:${variant}`;
  const [w, h] = HALF[part];
  const s = REX_SCALE * ART_SCALE;
  paint(scene, key, w * 2 * s, h * 2 * s, (ctx) => {
    ctx.scale(s, s);
    ctx.translate(w, h);
    ctx.lineCap = ctx.lineJoin = "round";
    DRAW[part](ctx, variant);
  });
  return key;
}
