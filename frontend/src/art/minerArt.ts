/** The miner and the winch as textures, in parts so they can move: body, head, arms, drum, crank, frame. */
import type Phaser from "phaser";
import { ART_SCALE, fillPoly, glow, LINE, oval, paint, ramp, rounded, solid, sparkle, type Ctx } from "./canvas";

export type MinerPart = "frame" | "drum" | "crank" | "body" | "head" | "headBlink" | "upperArm" | "foreArm" | "beam" | Gear;

/** What the miner puts on for a transformation (on top of the hard hat, or instead of it). */
export type Gear = "tycoonGear" | "demolitionistGear" | "magnetronGear" | "chronomancerGear" | "wandererGear" | "beastmasterGear";

/** Size of each part and where its pivot sits in it (world units). */
export const MINER_PARTS: Record<MinerPart, { w: number; h: number; px: number; py: number }> = {
  frame: { w: 280, h: 70, px: 140, py: 56 }, // pivot: middle of the platform, at ground level
  drum: { w: 48, h: 48, px: 24, py: 24 },
  crank: { w: 34, h: 14, px: 7, py: 7 }, // pivot: the axle; the handle sits 18 further right
  body: { w: 56, h: 72, px: 28, py: 66 }, // pivot: between the feet
  head: { w: 56, h: 56, px: 26, py: 44 }, // pivot: the neck
  headBlink: { w: 56, h: 56, px: 26, py: 44 },
  upperArm: { w: 40, h: 18, px: 8, py: 9 }, // pivot: the shoulder, pointing right
  foreArm: { w: 42, h: 18, px: 7, py: 9 }, // pivot: the elbow, pointing right
  beam: { w: 90, h: 60, px: 2, py: 30 },
  tycoonGear: { w: 64, h: 90, px: 30, py: 78 }, // all of them: pivot at the neck, like the head
  demolitionistGear: { w: 64, h: 90, px: 30, py: 78 },
  magnetronGear: { w: 64, h: 90, px: 30, py: 78 },
  chronomancerGear: { w: 64, h: 90, px: 30, py: 78 },
  wandererGear: { w: 64, h: 90, px: 30, py: 78 },
  beastmasterGear: { w: 64, h: 90, px: 30, py: 78 },
};
export const CRANK_REACH = 18;
export const UPPER_ARM = 23;
export const FORE_ARM = 25;

const SKIN = ["#ffdcae", "#eeb880", "#c98a55"] as const;
const SHIRT = ["#f0564a", "#cf2f2a", "#8f1a1c"] as const;
const DENIM = ["#5b7fd6", "#3a57b0", "#22356f"] as const;

function plank(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  solid(ctx, rounded(x, y, w, h, 2), ramp(ctx, 0, y, 0, y + h, "#c08a4e", "#94622f", "#664019"), 2);
  ctx.strokeStyle = "rgba(60,34,12,0.5)";
  ctx.lineWidth = 0.7;
  for (const k of [0.38, 0.7]) {
    ctx.beginPath();
    ctx.moveTo(x + 3, y + h * k);
    ctx.quadraticCurveTo(x + w / 2, y + h * k + (k > 0.5 ? 1 : -1), x + w - 3, y + h * k);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(255,230,180,0.5)";
  ctx.fillRect(x + 2, y + 0.6, w - 4, 1);
  for (const nx of [x + 5, x + w - 5]) {
    ctx.fillStyle = "#3b3f44";
    ctx.beginPath();
    ctx.arc(nx, y + h / 2, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** A beam from one point to another. */
function beam(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, width: number): void {
  ctx.lineCap = "round";
  for (const [w, style] of [[width + 2.4, LINE], [width, "#7a4e25"], [width * 0.45, "#b17d45"]] as const) {
    ctx.strokeStyle = style;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x0 - (w < width ? 1 : 0), y0);
    ctx.lineTo(x1 - (w < width ? 1 : 0), y1);
    ctx.stroke();
  }
}

function drawFrame(ctx: Ctx, ox: number, oy: number): void {
  ctx.translate(ox, oy);
  const axle = -26; // the drum's axle above the ground
  // The shaft: a dark opening in the platform the rope goes down through
  fillPoly(ctx, [[-30, -7], [30, -7], [36, 12], [-36, 12]], ramp(ctx, 0, -7, 0, 12, "#120804", "rgba(18,8,4,0.0)"));
  // Two stretches of planks on stout feet
  for (const side of [-1, 1]) {
    for (const x of [side * 118 - 5, side * 44 - 5]) solid(ctx, rounded(x, -1, 10, 10, 2), ramp(ctx, x, 0, x + 10, 0, "#8a5a2c", "#5a3816"), 1.8);
    const x0 = side < 0 ? -130 : 32;
    for (let i = 0; i < 3; i++) plank(ctx, x0 + i * 33, -8, 32, 8);
  }
  // The frame the drum hangs in
  for (const side of [-1, 1]) {
    beam(ctx, side * 38, -8, side * 9, axle - 2, 7);
    // An iron strap where it meets the platform
    solid(ctx, rounded(side * 38 - 6, -13, 12, 6, 2), ramp(ctx, 0, -13, 0, -7, "#9aa6ad", "#59646b"), 1.6);
  }
  // A crate with sticks of dynamite, and a sack
  solid(ctx, rounded(74, -26, 26, 18, 2), ramp(ctx, 0, -26, 0, -8, "#b98247", "#7c4f24"), 2);
  ctx.strokeStyle = "rgba(60,34,12,0.6)";
  ctx.lineWidth = 1;
  ctx.strokeRect(77, -23, 20, 12);
  ctx.beginPath();
  ctx.moveTo(77, -23);
  ctx.lineTo(97, -11);
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    solid(ctx, rounded(77 + i * 5.2, -34 + (i % 2) * 2, 4.4, 10, 1.5), ramp(ctx, 77 + i * 5.2, 0, 82 + i * 5.2, 0, "#ff7a6b", "#c62f28"), 1.2);
  }
  solid(ctx, oval(112, -14, 10, 8.5), ramp(ctx, 104, -22, 118, -6, "#d8b98a", "#9a7a4c"), 2);
  solid(ctx, rounded(108.5, -26, 7, 6, 2), "#c4a472", 1.6);
  ctx.strokeStyle = "#6b4a22";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(108, -20.5);
  ctx.lineTo(116, -20.5);
  ctx.stroke();
}

function drawDrum(ctx: Ctx, c: number): void {
  const r = 17;
  // Iron rim
  solid(ctx, oval(c, c, r + 3, r + 3), ramp(ctx, c - r, c - r, c + r, c + r, "#d9e0e4", "#7f8b93", "#475158"), 2.4);
  ctx.fillStyle = ramp(ctx, c - r, c - r, c + r, c + r, "#c48c4c", "#8c5a2a", "#5d3916");
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.fill();
  // Rope wound around it, seen end-on
  for (let k = 0; k < 4; k++) {
    ctx.strokeStyle = k % 2 ? "#e3c795" : "#b9935a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c, c, r - 1.5 - k * 1.9, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(74,44,16,0.55)";
  ctx.lineWidth = 0.9;
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * (r - 8.6), c + Math.sin(a) * (r - 8.6));
    ctx.lineTo(c + Math.cos(a + 0.12) * (r - 0.4), c + Math.sin(a + 0.12) * (r - 0.4));
    ctx.stroke();
  }
  // Spokes and hub, so the turning shows
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate((i * Math.PI) / 3);
    solid(ctx, rounded(-r, -2, r * 2, 4, 1.5), ramp(ctx, 0, -2, 0, 2, "#a26e36", "#6d4319"), 1.4);
    ctx.restore();
  }
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6) * Math.PI * 2;
    ctx.fillStyle = "#2f373d";
    ctx.beginPath();
    ctx.arc(c + Math.cos(a) * (r + 1.7), c + Math.sin(a) * (r + 1.7), 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
  solid(ctx, oval(c, c, 5, 5), ramp(ctx, c - 5, c - 5, c + 5, c + 5, "#e6ecef", "#5d6870"), 1.8);
}

function drawCrank(ctx: Ctx, x: number, y: number): void {
  solid(ctx, rounded(x - 3, y - 2.5, CRANK_REACH + 5, 5, 2.5), ramp(ctx, 0, y - 3, 0, y + 3, "#e4eaed", "#76828a"), 2);
  solid(ctx, oval(x, y, 3.6, 3.6), "#aab4ba", 1.6);
  solid(ctx, oval(x + CRANK_REACH, y, 4.2, 4.2), ramp(ctx, x + CRANK_REACH - 4, y - 4, x + CRANK_REACH + 4, y + 4, "#e08a4a", "#8e4a1c"), 2);
}

/** Legs, overalls and shirt; the head and arms are separate. */
function drawBody(ctx: Ctx, ox: number, oy: number): void {
  ctx.translate(ox, oy);
  // Legs, then boots
  for (const side of [-1, 1]) {
    const x = side < 0 ? -12.5 : 2.5;
    solid(ctx, rounded(x, -25, 10, 22, 3), ramp(ctx, x, 0, x + 10, 0, DENIM[0], DENIM[1], DENIM[2]));
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    ctx.beginPath();
    ctx.ellipse(x + 4.5, -14, 3, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = DENIM[2];
    ctx.fillRect(x, -7.5, 10, 2.2); // turned-up hem
    const boot = new Path2D(`M${x - 0.5} -6 h10.5 v2 q5 .5 5 4.5 v1.5 h-15.5 z`);
    solid(ctx, boot, ramp(ctx, 0, -6, 0, 2, "#8a5a33", "#4d2c14"));
    ctx.fillStyle = "#2b1a0e";
    ctx.fillRect(x - 0.5, 0.4, 15.5, 1.8);
  }
  // Shirt
  const shirt = new Path2D("M-14 -47 Q-15 -54 -7 -55.5 H7 Q15 -54 14.5 -47 L15 -28 H-14.5 Z");
  solid(ctx, shirt, ramp(ctx, -15, -55, 15, -28, SHIRT[0], SHIRT[1], SHIRT[2]));
  // Checks on the shirt
  ctx.save();
  ctx.clip(shirt);
  ctx.strokeStyle = "rgba(70,8,10,0.28)";
  ctx.lineWidth = 1.4;
  for (let x = -12; x <= 14; x += 6.4) {
    ctx.beginPath();
    ctx.moveTo(x, -56);
    ctx.lineTo(x, -26);
    ctx.stroke();
  }
  for (let y = -52; y <= -28; y += 6.4) {
    ctx.beginPath();
    ctx.moveTo(-16, y);
    ctx.lineTo(16, y);
    ctx.stroke();
  }
  ctx.restore();
  // Overalls: bib, straps, pocket, brass buttons
  for (const side of [-1, 1]) {
    ctx.lineCap = "round";
    for (const [w, style] of [[5.6, LINE], [3.6, DENIM[1]]] as const) {
      ctx.strokeStyle = style;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(side * 8.5, -42);
      ctx.lineTo(side * 7, -54.5);
      ctx.stroke();
    }
  }
  const bib = new Path2D("M-10.5 -43 H10.5 L14.5 -31 V-22 H-14 V-31 Z");
  solid(ctx, bib, ramp(ctx, -13, -43, 13, -22, DENIM[0], DENIM[1], DENIM[2]));
  ctx.strokeStyle = "rgba(255,226,160,0.55)";
  ctx.lineWidth = 0.8;
  ctx.setLineDash([1.8, 1.4]);
  ctx.strokeRect(-5.5, -38.5, 11, 8);
  ctx.setLineDash([]);
  for (const side of [-1, 1]) {
    solid(ctx, oval(side * 8.5, -41, 2, 2), ramp(ctx, 0, -43, 0, -39, "#fff2b0", "#d99a1c"), 1);
  }
  // Belt with a buckle
  ctx.fillStyle = "#4a2a12";
  ctx.fillRect(-14.4, -26.5, 29.2, 3.8);
  solid(ctx, rounded(-3.4, -27.4, 6.8, 5.4, 1), ramp(ctx, 0, -27, 0, -22, "#ffe680", "#c98a14"), 1);
}

function drawHead(ctx: Ctx, ox: number, oy: number, blink: boolean): void {
  ctx.translate(ox, oy);
  // Neck and ear
  solid(ctx, rounded(-5, -7, 10, 10, 3), SKIN[2], 2);
  solid(ctx, oval(-10.5, -14, 3.2, 4), ramp(ctx, -13, -18, -8, -10, SKIN[1], SKIN[2]), 2);
  // Face
  solid(ctx, oval(0, -15, 12.5, 12.5), ramp(ctx, -8, -26, 10, -4, SKIN[0], SKIN[1], SKIN[2]));
  ctx.fillStyle = "rgba(233,96,70,0.32)";
  ctx.beginPath();
  ctx.ellipse(8, -11, 3.4, 2.4, 0, 0, Math.PI * 2);
  ctx.fill();
  // A full beard with a moustache
  const beard = new Path2D("M-12.5 -14 Q-10 -11 -5 -10.5 Q2 -13.5 9 -9.5 Q13 -8.5 12.5 -11 Q15 -1 6 4.5 Q-1 8 -7 3.5 Q-14 -3 -12.5 -14 Z");
  solid(ctx, beard, ramp(ctx, -10, -12, 8, 5, "#a86a35", "#7b4520", "#532a10"));
  ctx.strokeStyle = "rgba(255,214,160,0.3)";
  ctx.lineWidth = 0.9;
  for (const [x, y, dx, dy] of [[-8, -7, 2, 7], [-3, -6, 1, 9], [2, -4, 0, 7], [6, -5, -1.5, 6]]) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + dx, y + dy / 2, x + dx * 0.6, y + dy);
    ctx.stroke();
  }
  const moustache = new Path2D("M1 -10 Q6 -13.5 10 -10.5 Q14 -10 15 -12 Q15 -6.5 9.5 -6.8 Q6.5 -7 5.5 -8 Q3 -5.8 -1.5 -7.2 Q-4 -8.5 -4 -10.5 Q-1.5 -9 1 -10 Z");
  solid(ctx, moustache, ramp(ctx, 0, -13, 0, -6, "#b97a42", "#7b4520"), 1.6);
  // Nose
  solid(ctx, oval(11.5, -13, 4, 3.4), ramp(ctx, 9, -17, 14, -9, "#ffcf9c", "#d98b58"), 1.8);
  // Eyes: one near, one just seen past the nose
  if (blink) {
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(1.4, -16.6);
    ctx.quadraticCurveTo(3.8, -15.2, 6.2, -16.6);
    ctx.moveTo(10, -17.6);
    ctx.lineTo(12, -17.4);
    ctx.stroke();
  } else {
    solid(ctx, oval(4, -17.3, 2.9, 3.3), "#ffffff", 1.2);
    solid(ctx, oval(10.8, -18, 1.7, 2.6), "#ffffff", 1);
    ctx.fillStyle = "#2b1508";
    for (const [x, y, r] of [[5, -17, 1.7], [11.3, -17.7, 1.2]]) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(4.5, -17.8, 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "#7b4520"; // brow
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0.8, -21.6);
  ctx.quadraticCurveTo(4, -23, 7, -21.4);
  ctx.stroke();
  // Hard hat with a ridge, a brim and a lamp
  const dome = new Path2D("M-13.5 -21 Q-13 -38 0.5 -38 Q13.5 -37.5 14.5 -21.5 Z");
  solid(ctx, dome, ramp(ctx, -12, -38, 12, -20, "#fff0a0", "#ffc627", "#d78a08"));
  ctx.strokeStyle = "rgba(160,92,0,0.6)";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-4, -37);
  ctx.quadraticCurveTo(-7, -30, -6.5, -22);
  ctx.moveTo(3, -37.6);
  ctx.quadraticCurveTo(2, -30, 2.5, -22);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.beginPath();
  ctx.ellipse(-8, -30.5, 1.7, 4.4, 0.35, 0, Math.PI * 2);
  ctx.fill();
  solid(ctx, new Path2D("M-16.5 -19.6 Q-16 -23 -12 -22.8 H15 Q21 -22 22 -18.6 Q10 -21 -16.5 -19.6 Z"), ramp(ctx, 0, -23, 0, -18, "#ffd44d", "#cf8406"), 1.8);
  solid(ctx, rounded(8.5, -33, 7, 8.5, 2.5), ramp(ctx, 8, 0, 16, 0, "#6d7880", "#3a4349"), 1.8);
  solid(ctx, oval(16, -28.8, 2.6, 4), ramp(ctx, 14, -33, 18, -25, "#ffffff", "#ffe98a"), 1.4);
}

function limb(ctx: Ctx, x: number, y: number, length: number, from: number, to: number, colors: readonly [string, string, string]): void {
  const p = new Path2D();
  p.moveTo(x, y - from);
  p.lineTo(x + length, y - to);
  p.arc(x + length, y, to, -Math.PI / 2, Math.PI / 2);
  p.lineTo(x, y + from);
  p.arc(x, y, from, Math.PI / 2, -Math.PI / 2);
  solid(ctx, p, ramp(ctx, 0, y - from, 0, y + from, ...colors), 2.2);
}

function drawUpperArm(ctx: Ctx, x: number, y: number): void {
  limb(ctx, x, y, UPPER_ARM, 5.4, 4.6, SHIRT);
}

function drawForeArm(ctx: Ctx, x: number, y: number): void {
  limb(ctx, x, y, FORE_ARM - 4, 4, 3.3, SKIN);
  limb(ctx, x, y, 7, 4.9, 5.2, SHIRT); // rolled-up sleeve
  // Glove, closed around the handle
  solid(ctx, oval(x + FORE_ARM, y, 5.4, 5), ramp(ctx, 0, y - 5, 0, y + 5, "#f0cf9a", "#b98548"), 2);
  ctx.strokeStyle = "rgba(90,54,20,0.75)";
  ctx.lineWidth = 1;
  for (const dx of [-0.6, 2]) {
    ctx.beginPath();
    ctx.moveTo(x + FORE_ARM + dx, y - 4);
    ctx.lineTo(x + FORE_ARM + dx + 0.6, y + 0.6);
    ctx.stroke();
  }
}

function drawBeam(ctx: Ctx, x: number, y: number, w: number): void {
  const light = ctx.createLinearGradient(x, 0, x + w, 0);
  light.addColorStop(0, "rgba(255,250,200,0.5)");
  light.addColorStop(1, "rgba(255,250,200,0)");
  fillPoly(ctx, [[x, y - 2.5], [x + w, y - 22], [x + w, y + 22], [x, y + 2.5]], light);
  glow(ctx, x + 2, y, 14, "rgba(255,250,200,0.5)");
}

/** Tycoon: a silk top hat with a gold band, and a monocle. */
function tycoonGear(ctx: Ctx, ox: number, oy: number): void {
  ctx.translate(ox, oy);
  solid(ctx, new Path2D("M-14 -21 L-15.5 -60 Q1 -66 17.5 -60 L15.5 -21 Q0 -26 -14 -21 Z"), ramp(ctx, -15, 0, 17, 0, "#4a4560", "#26222f", "#15121c"));
  solid(ctx, new Path2D("M-14.6 -31 Q0 -36 15.8 -31 L15.5 -23 Q0 -27.5 -14.2 -23 Z"), ramp(ctx, -14, 0, 16, 0, "#fff0a0", "#ffc53a", "#b97708"), 1.6);
  solid(ctx, new Path2D("M-21 -18.5 Q-20 -25 -12 -23.5 Q1 -28 15 -23.5 Q24 -25 25 -18.5 Q12 -24.5 1 -23.5 Q-10 -23.5 -21 -18.5 Z"), ramp(ctx, 0, -26, 0, -18, "#4a4560", "#15121c"), 2);
  ctx.fillStyle = "rgba(255,255,255,0.28)";
  ctx.beginPath();
  ctx.ellipse(-9.5, -47, 1.8, 10, 0.05, 0, Math.PI * 2);
  ctx.fill();
  // Monocle on a chain
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.arc(4.4, -17.2, 4.8, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "#ffcf4a";
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = "rgba(190,235,255,0.28)";
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0.2, -15);
  ctx.quadraticCurveTo(-6, -4, -9, -9);
  ctx.stroke();
}

/** Demolitionist: sticks of dynamite strapped to the hard hat (the scene lights the fuse). */
function demolitionistGear(ctx: Ctx, ox: number, oy: number): void {
  ctx.translate(ox, oy);
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.translate(-6 + i * 6.4, -39 - (i === 1 ? 2 : 0));
    ctx.rotate((i - 1) * 0.16);
    solid(ctx, rounded(-2.9, -13, 5.8, 15, 1.6), ramp(ctx, -3, 0, 3, 0, "#ff8a78", "#dc362c", "#96161a"), 1.8);
    ctx.fillStyle = "#f3dcae";
    ctx.fillRect(-2.9, -8, 5.8, 2.4);
    ctx.restore();
  }
  solid(ctx, new Path2D("M-13 -34 Q0 -43 14 -34 L13.5 -31 Q0 -39.5 -12.8 -31 Z"), "#3a2716", 1.4);
  ctx.strokeStyle = "#e8d3a4";
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0.4, -54);
  ctx.quadraticCurveTo(3, -62, 10, -61);
  ctx.stroke();
}

/** Magnetron: a coil with a glowing ball on top of the hard hat, and goggles. */
function magnetronGear(ctx: Ctx, ox: number, oy: number): void {
  ctx.translate(ox, oy);
  solid(ctx, rounded(-6, -42, 13, 5, 1.6), ramp(ctx, -6, 0, 7, 0, "#d9e0e4", "#59646b"), 1.8);
  solid(ctx, rounded(-1.6, -58, 4, 17, 1), ramp(ctx, -2, 0, 3, 0, "#aeb9bf", "#4b555c"), 1.6);
  for (let i = 0; i < 4; i++) {
    for (const [w, style] of [[4.6, LINE], [2.8, ramp(ctx, -6, 0, 7, 0, "#ffc58a", "#d9742c", "#7a3510")]] as const) {
      ctx.strokeStyle = style;
      ctx.lineWidth = w;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-5 + i * 0.6, -44 - i * 3.6);
      ctx.lineTo(6 - i * 0.6, -45.4 - i * 3.6);
      ctx.stroke();
    }
  }
  glow(ctx, 0.4, -61.5, 13, "rgba(90,190,255,0.7)", 0.25);
  solid(ctx, oval(0.4, -61.5, 5, 5), ramp(ctx, -4, -66, 5, -57, "#ffffff", "#8fdcff", "#2e8dff"), 1.8);
  // Goggles
  solid(ctx, new Path2D("M-12 -20.5 L-1 -21 V-16 L-12 -15.5 Z"), "#4a2f1b", 1.4);
  solid(ctx, oval(4.2, -17.4, 5.4, 5), ramp(ctx, 0, -22, 8, -13, "#c9f3ff", "#4db8f0", "#1c62b8"), 2.6);
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.beginPath();
  ctx.ellipse(2.4, -19.3, 1.7, 1.1, -0.6, 0, Math.PI * 2);
  ctx.fill();
}

/** Chronomancer: a wizard's hat with a clock on it. */
function chronomancerGear(ctx: Ctx, ox: number, oy: number): void {
  ctx.translate(ox, oy);
  const blue = ramp(ctx, -14, -60, 14, -20, "#7fa6ff", "#4257c9", "#251f6e");
  solid(ctx, new Path2D("M-14.5 -21 Q-10 -44 -4 -58 Q-1 -68 -13 -72 Q8 -76 10 -58 Q12 -40 16 -21 Q0 -27 -14.5 -21 Z"), blue);
  solid(ctx, new Path2D("M-23 -17.5 Q-20 -25.5 -12 -23.5 Q1 -28.5 15 -23.5 Q25 -25 27 -17.5 Q13 -24.5 1 -23 Q-10 -23.5 -23 -17.5 Z"), blue, 2);
  for (const [x, y, r] of [[-7, -36, 2.2], [9.5, -30, 1.7], [5, -60, 1.8]]) sparkle(ctx, x, y, r * 2);
  solid(ctx, oval(2.4, -40, 6.6, 6.6), "#ffcf4a", 1.8);
  ctx.fillStyle = "#fffbea";
  ctx.beginPath();
  ctx.arc(2.4, -40, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(2.4, -43.6);
  ctx.lineTo(2.4, -40);
  ctx.lineTo(5, -38.6);
  ctx.stroke();
}

/** Wanderer: a wide-brimmed hat with a feather. */
function wandererGear(ctx: Ctx, ox: number, oy: number): void {
  ctx.translate(ox, oy);
  const leather = ramp(ctx, -14, -44, 14, -20, "#c98f56", "#95602f", "#5b3516");
  // The feather, behind the crown
  solid(ctx, new Path2D("M-8 -28 Q-26 -40 -22 -62 Q-8 -54 -5 -30 Z"), ramp(ctx, -22, -60, -6, -30, "#c9fff0", "#3fc7b4", "#17766f"), 1.8);
  ctx.strokeStyle = "rgba(255,255,255,0.8)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-7, -30);
  ctx.quadraticCurveTo(-18, -44, -21, -59);
  ctx.stroke();
  solid(ctx, new Path2D("M-14 -21 Q-15 -43 -5 -43.5 Q1 -39.5 7 -43.5 Q16 -42 15.5 -21 Q0 -26 -14 -21 Z"), leather);
  solid(ctx, new Path2D("M-14.4 -28 Q0 -32.5 15.6 -28 L15.5 -23 Q0 -27.5 -14.2 -23 Z"), "#a8323c", 1.4);
  solid(ctx, new Path2D("M-26 -20 Q-20 -26 -12 -23.5 Q1 -28.5 15 -23.5 Q26 -25 30 -17 Q14 -23.5 1 -22.5 Q-12 -22 -26 -20 Z"), leather, 2);
}

/** Beastmaster: a bear's head for a hood, ears and all. */
function beastmasterGear(ctx: Ctx, ox: number, oy: number): void {
  ctx.translate(ox, oy);
  const fur = ramp(ctx, -14, -50, 12, -16, "#c08a5a", "#875530", "#4b2a14");
  for (const x of [-11, 9]) {
    solid(ctx, oval(x, -46, 6, 6), fur, 2);
    ctx.fillStyle = "#e8b592";
    ctx.beginPath();
    ctx.arc(x, -45.4, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Hood down the neck, then the bear's face over the brow
  solid(ctx, new Path2D("M-18 -2 Q-24 -30 -13 -42 Q0 -51 13 -41 Q19 -34 18 -24 L8 -21.5 Q-4 -24 -10 -19 Q-10 -10 -12 0 Z"), fur, 2.2);
  solid(ctx, new Path2D("M4 -36 Q14 -40 21 -33 Q26 -30 25 -25.5 Q20 -22 9 -23 Q3 -28 4 -36 Z"), ramp(ctx, 0, -38, 0, -22, "#e3b48a", "#a8713f"), 1.8);
  solid(ctx, oval(24, -30.4, 2.8, 2.3), "#2a1408", 1);
  ctx.fillStyle = "#1b0f0a";
  ctx.beginPath();
  ctx.arc(9, -36.5, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(9.7, -37.2, 0.8, 0, Math.PI * 2);
  ctx.fill();
  for (const x of [11, 15.4, 19.8]) solid(ctx, new Path2D(`M${x} -23 L${x + 1.6} -18.6 L${x + 3.2} -23 Z`), "#fffdf2", 1);
  // Tufts of fur, and a string of claws around the neck
  ctx.strokeStyle = "rgba(42,20,8,0.45)";
  ctx.lineWidth = 1.2;
  ctx.stroke(new Path2D("M-14 -34 l3 4 M-17 -24 l4 3 M-8 -41 l2 4 M-16 -13 l4 2"));
}

/** How each hat is drawn, the neck at (ox, oy); the icons use these too. */
export const GEAR_ART: Record<Gear, (ctx: Ctx, ox: number, oy: number) => void> = { tycoonGear, demolitionistGear, magnetronGear, chronomancerGear, wandererGear, beastmasterGear };

export function minerTexture(part: MinerPart): string {
  return `miner:${part}`;
}

/** Paint all parts (a few milliseconds; does nothing the second time). */
export function* paintMiner(scene: Phaser.Scene): Generator<void> {
  const draw: Record<MinerPart, (ctx: Ctx, px: number, py: number) => void> = {
    frame: drawFrame,
    drum: (ctx, px) => drawDrum(ctx, px),
    crank: drawCrank,
    body: drawBody,
    head: (ctx, px, py) => drawHead(ctx, px, py, false),
    headBlink: (ctx, px, py) => drawHead(ctx, px, py, true),
    upperArm: drawUpperArm,
    foreArm: drawForeArm,
    beam: (ctx, px, py) => drawBeam(ctx, px, py, 84),
    ...GEAR_ART,
  };
  for (const part of Object.keys(MINER_PARTS) as MinerPart[]) {
    const { w, h, px, py } = MINER_PARTS[part];
    paint(scene, minerTexture(part), w * ART_SCALE, h * ART_SCALE, (ctx) => {
      ctx.scale(ART_SCALE, ART_SCALE);
      draw[part](ctx, px, py);
    });
    yield;
  }
}

/** A part as an image that turns around its pivot. */
export function minerPart(scene: Phaser.Scene, part: MinerPart, x = 0, y = 0): Phaser.GameObjects.Image {
  const { w, h, px, py } = MINER_PARTS[part];
  return scene.add
    .image(x, y, minerTexture(part))
    .setOrigin(px / w, py / h)
    .setScale(1 / ART_SCALE);
}
