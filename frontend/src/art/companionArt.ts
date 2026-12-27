/** The companions as textures, in parts so they can walk: mole, mole with a shovel, little golem, goose, chest pup, mule and magpie. All face right. */
import type Phaser from "phaser";
import { ART_SCALE, fillPoly, LINE, oval, paint, ramp, rounded, seeded, shade, solid, sparkle, type Ctx } from "./canvas";

/** Size of each part and where its pivot sits (world units). Feet are at the pivot of the bodies. */
export const COMPANION_PARTS = {
  moleBody: { w: 52, h: 44, px: 24, py: 38 },
  moleDigging: { w: 60, h: 34, px: 30, py: 28 }, // the heap of earth moving along
  sapperBody: { w: 52, h: 44, px: 24, py: 38 },
  sapperDigging: { w: 60, h: 34, px: 30, py: 28 },
  sapperShovel: { w: 18, h: 52, px: 9, py: 38 }, // pivot: where he holds it; the blade is up
  golemBody: { w: 48, h: 48, px: 24, py: 34 }, // pivot: between the hips
  golemArm: { w: 18, h: 28, px: 9, py: 5 },
  golemLeg: { w: 18, h: 18, px: 9, py: 4 },
  gooseBody: { w: 60, h: 60, px: 28, py: 42 },
  gooseWing: { w: 34, h: 24, px: 28, py: 9 },
  gooseLeg: { w: 16, h: 16, px: 6, py: 3 },
  goldenEgg: { w: 24, h: 28, px: 12, py: 24 },
  pupShut: { w: 48, h: 44, px: 24, py: 38 },
  pupOpen: { w: 48, h: 44, px: 24, py: 38 },
  cloudCalm: { w: 108, h: 68, px: 54, py: 36 },
  cloudStormy: { w: 108, h: 68, px: 54, py: 36 },
  muleBody: { w: 78, h: 56, px: 38, py: 38 }, // pivot: the middle of its belly
  muleHead: { w: 56, h: 62, px: 14, py: 50 }, // pivot: where the neck starts
  muleEar: { w: 14, h: 26, px: 7, py: 22 },
  muleLeg: { w: 16, h: 32, px: 8, py: 4 },
  muleTail: { w: 18, h: 34, px: 12, py: 4 },
  magpieBody: { w: 66, h: 40, px: 34, py: 26 },
  magpieWing: { w: 42, h: 28, px: 32, py: 10 },
  magpieLegs: { w: 16, h: 14, px: 8, py: 3 },
} as const;
export type CompanionPart = keyof typeof COMPANION_PARTS;

const FUR = ["#a9805f", "#755340", "#43291f"] as const;
/** The sapper: slate fur and a red hat, so nobody mistakes him for the others. */
const SLATE = ["#a4aac2", "#666c86", "#363a50"] as const;
const HAT = ["#fff0a0", "#ffc928", "#d08a0a"] as const;
const RED_HAT = ["#ffb199", "#ee4a34", "#a11d13"] as const;
const FEATHER = ["#ffffff", "#f2ecdd", "#c9bfa8"] as const;
const BEAK = ["#ffc65a", "#f08a1c", "#b4570a"] as const;

/** A round, shiny eye. */
function eye(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.fillStyle = "#1b0f0a";
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(x + r * 0.3, y - r * 0.35, r * 0.4, 0, Math.PI * 2);
  ctx.fill();
}

export function hardHat(ctx: Ctx, x: number, y: number, s: number, colors: readonly string[] = HAT): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  solid(ctx, new Path2D("M-10 0 Q-10 -12 0 -12 Q10 -12 10 0 Z"), ramp(ctx, 0, -12, 0, 1, ...colors), 2);
  solid(ctx, rounded(-12.5, -2, 25, 3.6, 1.8), ramp(ctx, 0, -2, 0, 2, shade(colors[1], 0.25), colors[2]), 1.8);
  solid(ctx, oval(6, -6, 3, 3), "#fffbe0", 1.4);
  ctx.restore();
}

function mole(ctx: Ctx, fur: readonly string[], hat: readonly string[]): void {
  ctx.strokeStyle = LINE;
  ctx.lineCap = "round";
  ctx.lineWidth = 3.6;
  const tail = new Path2D("M-15 -8 Q-22 -8 -21 -14");
  ctx.stroke(tail);
  ctx.strokeStyle = "#f3a8b8";
  ctx.lineWidth = 1.8;
  ctx.stroke(tail);
  for (const x of [-8, 6]) solid(ctx, oval(x, -1.6, 4.4, 2.4), "#f3a8b8", 1.6);
  const body = new Path2D("M-16 -8 Q-17 -24 -1 -25 Q10 -25 14 -17 Q24 -13 24 -8.5 Q23 -4 14 -4 Q2 -1 -10 -3 Q-16 -4 -16 -8 Z");
  solid(ctx, body, ramp(ctx, 0, -26, 0, 0, ...fur), 2);
  ctx.save();
  ctx.clip(body);
  ctx.fillStyle = "rgba(255,226,190,0.45)";
  ctx.beginPath();
  ctx.ellipse(-1, -3, 12, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  solid(ctx, oval(24, -9, 3.4, 3), ramp(ctx, 0, -12, 0, -6, "#ffc2cf", "#e0708c"), 1.6);
  eye(ctx, 13.5, -14.5, 2);
  // Big digging claws
  for (const dx of [0, 3.4, 6.8]) solid(ctx, new Path2D(`M${5 + dx} -8 Q${9 + dx} -5 ${8 + dx} -0.5 Q${5 + dx} -3 ${3.5 + dx} -6 Z`), "#ffe6d2", 1.2);
  hardHat(ctx, 5, -22, 0.82, hat);
}

const moleBody = (ctx: Ctx) => mole(ctx, FUR, HAT);

function sapperBody(ctx: Ctx): void {
  mole(ctx, SLATE, RED_HAT);
  // A kerchief, knotted at the back
  solid(ctx, new Path2D("M-5 -22 Q3 -15 10 -9 Q5 -6 1 -9 Q-5 -14 -9 -19 Z"), ramp(ctx, 0, -22, 0, -6, "#ffd86a", "#e0921c"), 1.4);
  solid(ctx, new Path2D("M-7 -20 L-15 -23 L-12 -17 Z"), "#f0ab2e", 1.2);
}

function sapperShovel(ctx: Ctx): void {
  solid(ctx, rounded(-1.6, -20, 3.2, 28, 1.4), ramp(ctx, -2, 0, 2, 0, "#e2ab6a", "#8a5526"), 1.5);
  solid(ctx, rounded(-4.6, 6.4, 9.2, 3.4, 1.6), ramp(ctx, 0, 6, 0, 10, "#d6d9e0", "#7b8290"), 1.4);
  solid(ctx, new Path2D("M-6 -19 L6 -19 L6.4 -28 Q4 -34 0 -36.5 Q-4 -34 -6.4 -28 Z"), ramp(ctx, -6, 0, 6, 0, "#f4f7fb", "#b3bcc9", "#6f7988"), 1.7);
  ctx.strokeStyle = "rgba(60,70,84,0.7)";
  ctx.lineWidth = 1;
  ctx.stroke(new Path2D("M0 -20 V-29"));
}

const moleDigging = (ctx: Ctx) => diggingHeap(ctx, HAT);
const sapperDigging = (ctx: Ctx) => diggingHeap(ctx, RED_HAT);

function diggingHeap(ctx: Ctx, hat: readonly string[]): void {
  const rand = seeded(7);
  solid(ctx, new Path2D("M-26 2 Q-20 -10 -9 -13 Q0 -20 10 -13 Q20 -9 26 2 Z"), ramp(ctx, 0, -18, 0, 2, "#a9744a", "#774a2b", "#4a2a16"), 2);
  for (let i = 0; i < 16; i++) {
    const x = -20 + rand() * 40;
    const y = -1 - rand() * 12 * (1 - Math.abs(x) / 26);
    solid(ctx, oval(x, y, 1.4 + rand() * 2, 1.2 + rand() * 1.4), rand() < 0.5 ? "#8b5a35" : "#c0895a", 0.8);
  }
  hardHat(ctx, 1, -14, 0.7, hat);
}

const STONE = ["#c7c2b8", "#8f897f", "#565049"] as const;

function golemBody(ctx: Ctx): void {
  const chest = new Path2D("M-15 -2 L-18 -14 L-12 -25 L4 -28 L16 -22 L18 -10 L13 0 L-4 3 Z");
  solid(ctx, chest, ramp(ctx, -14, -28, 14, 2, ...STONE), 2.2);
  ctx.save();
  ctx.clip(chest);
  fillPoly(ctx, [[-18, -14], [-12, -25], [4, -28], [-2, -18]], "rgba(255,255,255,0.25)");
  fillPoly(ctx, [[18, -10], [13, 0], [-4, 3], [4, -7]], "rgba(20,12,6,0.25)");
  // Moss on its shoulders
  ctx.fillStyle = "#7fae3e";
  for (const [x, y, r] of [[-12, -25, 5], [-6, -28, 5], [1, -29, 4], [12, -25, 4]]) {
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.7, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // One glowing crack for a heart, two eyes
  ctx.strokeStyle = "#ffb43a";
  ctx.lineWidth = 1.8;
  ctx.lineCap = "round";
  ctx.stroke(new Path2D("M-3 -7 L0 -4 L-2 -1"));
  for (const x of [2, 11]) {
    ctx.fillStyle = "#2a1c10";
    ctx.beginPath();
    ctx.ellipse(x, -15.5, 3.4, 3.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffd76a";
    ctx.beginPath();
    ctx.arc(x + 0.5, -15.5, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1.6;
  ctx.stroke(new Path2D("M4 -8.5 Q7.5 -6 11 -8.8"));
  // A sprout on its head
  ctx.strokeStyle = "#4f7f22";
  ctx.lineWidth = 1.8;
  ctx.stroke(new Path2D("M3 -28 Q3 -33 6 -35"));
  solid(ctx, new Path2D("M6 -35 Q12 -40 15 -35 Q11 -31 6 -35 Z"), "#9bd14e", 1.4);
}

function golemArm(ctx: Ctx): void {
  solid(ctx, new Path2D("M-4 -3 L4 -3 L5 8 L-4.5 8 Z"), ramp(ctx, -5, 0, 5, 0, ...STONE), 1.8);
  solid(ctx, new Path2D("M-6 8 L5 7 L7 15 L2 20 L-6 18 L-7.5 12 Z"), ramp(ctx, -7, 6, 6, 20, ...STONE), 1.8);
}

function golemLeg(ctx: Ctx): void {
  solid(ctx, new Path2D("M-5 -3 L5 -3 L6 8 L7 11 L-6 11 L-6 6 Z"), ramp(ctx, -6, 0, 6, 0, ...STONE), 1.8);
}

function gooseBody(ctx: Ctx): void {
  // Tail, body and neck in one, then the head
  const body = new Path2D("M-24 -18 Q-20 -14 -17 -14 Q-12 -24 2 -22 Q8 -22 9 -28 Q8 -36 10 -38 L18 -36 Q17 -28 19 -18 Q20 -4 6 -2 Q-12 0 -18 -8 Q-23 -10 -24 -18 Z");
  solid(ctx, body, ramp(ctx, 0, -36, 0, 0, ...FEATHER), 2.2);
  solid(ctx, new Path2D("M22 -37.5 L31 -34.5 Q29 -31.5 21.5 -32.5 Z"), ramp(ctx, 0, -38, 0, -31, ...BEAK), 1.6);
  solid(ctx, oval(15.5, -36, 7.2, 6.2), ramp(ctx, 0, -42, 0, -30, ...FEATHER), 2);
  ctx.fillStyle = "#f2ecdd";
  ctx.fillRect(11.5, -34, 5.6, 6);
  eye(ctx, 17.5, -37, 1.6);
  // A gold ribbon with a bell
  solid(ctx, new Path2D("M8.7 -27 Q13.5 -24 18.2 -26.5 L18 -23 Q13.5 -20.6 8.8 -23.6 Z"), "#d8323c", 1.4);
  solid(ctx, oval(14.6, -20.6, 2.6, 2.8), ramp(ctx, 0, -23, 0, -18, "#fff3a8", "#ffc12f", "#b97708"), 1.3);
}

function gooseWing(ctx: Ctx): void {
  solid(ctx, new Path2D("M2 -6 Q-10 -9 -24 -3 Q-20 -1 -21 1 Q-16 2 -16 5 Q-10 5 -9 8 Q2 9 4 0 Z"), ramp(ctx, 0, -8, 0, 9, "#ffffff", "#e3dac6", "#b9ae95"), 1.8);
  ctx.strokeStyle = "rgba(120,104,78,0.6)";
  ctx.lineWidth = 1;
  ctx.stroke(new Path2D("M-18 0 Q-8 -2 -1 0 M-12 4 Q-6 2 0 3"));
}

function gooseLeg(ctx: Ctx): void {
  ctx.strokeStyle = LINE;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const leg = new Path2D("M0 -1 L0 7 M-2 9 L7 9 L0 6.4");
  ctx.lineWidth = 4;
  ctx.stroke(leg);
  ctx.strokeStyle = "#f08a1c";
  ctx.lineWidth = 2;
  ctx.stroke(leg);
}

function goldenEgg(ctx: Ctx): void {
  solid(ctx, new Path2D("M0 0 C-9 0 -10 -9 -7.5 -14 C-5.5 -19 -2.5 -21 0 -21 C2.5 -21 5.5 -19 7.5 -14 C10 -9 9 0 0 0 Z"), ramp(ctx, -6, -20, 7, 0, "#fffbd0", "#ffd23e", "#c47d08"), 2);
  sparkle(ctx, -3, -14, 4.5);
}

/** A golden chest with stubby legs, a tail and (when it opens up) teeth and a tongue. */
function pup(ctx: Ctx, open: boolean): void {
  const wood = ramp(ctx, 0, -28, 0, -4, "#c98b4c", "#8a5627", "#5b3515");
  const gold = ramp(ctx, 0, -30, 0, -3, "#fff1a8", "#ffc42c", "#a87400");
  ctx.strokeStyle = LINE;
  ctx.lineCap = "round";
  ctx.lineWidth = 5;
  const tail = new Path2D("M-16 -12 Q-23 -14 -21 -21");
  ctx.stroke(tail);
  ctx.strokeStyle = "#a96c35";
  ctx.lineWidth = 2.6;
  ctx.stroke(tail);
  for (const x of [-12, 7]) solid(ctx, rounded(x, -6, 7, 6, 2.4), "#7a4a1e", 1.8);
  if (open) {
    solid(ctx, new Path2D("M-15 -17 L18 -17 L17 -12 L-15 -12 Z"), "#5a1220", 1.6);
    solid(ctx, new Path2D("M4 -15 Q14 -18 22 -11 Q22 -5 17 -6 Q13 -12 4 -11 Z"), ramp(ctx, 0, -16, 0, -5, "#ff9db0", "#e0506c"), 1.5);
  }
  solid(ctx, rounded(-16, -15, 33, 12, 2.4), wood, 2);
  for (const x of [-13, 9]) solid(ctx, rounded(x, -15, 4.4, 12, 1), gold, 1.1);
  ctx.save();
  ctx.translate(-16, -15);
  ctx.rotate(open ? -0.42 : 0);
  solid(ctx, new Path2D("M0 0 L0 -6 Q2 -13 16 -13 Q31 -13 33 -6 L33 0 Z"), wood, 2);
  for (const x of [3, 25]) solid(ctx, rounded(x, -11.4, 4.4, 11.4, 1), gold, 1.1);
  if (open) for (let i = 0; i < 6; i++) solid(ctx, new Path2D(`M${3 + i * 4.8} 0 L${5.4 + i * 4.8} 4.6 L${7.8 + i * 4.8} 0 Z`), "#fffdf2", 1);
  eye(ctx, 12.5, -6, 2.3);
  eye(ctx, 20.5, -6, 2.3);
  ctx.restore();
  if (!open) solid(ctx, rounded(-3, -17, 7, 7, 1.6), gold, 1.4);
}

/** The storm cloud: half asleep, or about to let go. */
function cloud(ctx: Ctx, stormy: boolean): void {
  const puffs = [[-32, 4, 13], [-19, -8, 16], [3, -13, 19], [23, -5, 15], [35, 6, 11]] as const;
  const outline = new Path2D();
  for (const [x, y, r] of puffs) outline.addPath(oval(x, y, r, r));
  outline.addPath(rounded(-44, 1, 89, 16, 8));
  const colors = stormy ? ["#8b97b8", "#56617f", "#2f3650"] : ["#ffffff", "#dfe8f2", "#a9b9cd"];
  ctx.lineJoin = "round";
  ctx.lineWidth = 4.4;
  ctx.strokeStyle = LINE;
  ctx.stroke(outline);
  ctx.fillStyle = ramp(ctx, 0, -32, 0, 17, ...colors);
  ctx.fill(outline, "nonzero");
  // Light on top of every puff, and a heavy belly
  ctx.save();
  ctx.clip(outline, "nonzero");
  ctx.fillStyle = stormy ? "rgba(190,214,255,0.3)" : "rgba(255,255,255,0.85)";
  for (const [x, y, r] of puffs) ctx.fill(oval(x - r * 0.18, y - r * 0.42, r * 0.62, r * 0.4, -0.25));
  ctx.fillStyle = stormy ? "rgba(16,18,40,0.4)" : "rgba(92,116,150,0.3)";
  ctx.fill(new Path2D("M-46 11 Q-30 6 -16 11 T14 10 T46 9 V20 H-46 Z"));
  ctx.restore();
  ctx.lineCap = "round";
  ctx.strokeStyle = LINE;
  if (stormy) {
    // Cheeks full, brows down
    for (const s of [-1, 1]) {
      solid(ctx, oval(1 + s * 10, -4, 4.6, 5), "#fff7c8", 1.6);
      ctx.fillStyle = "#1b0f0a";
      ctx.fill(oval(1 + s * 9, -3, 2, 2.6));
      ctx.fillStyle = "rgba(255,120,120,0.5)";
      ctx.fill(oval(1 + s * 18, 4, 4.4, 3));
    }
    ctx.lineWidth = 2.8;
    ctx.stroke(new Path2D("M-16 -12.5 L-4 -8 M18 -12.5 L6 -8"));
    ctx.lineWidth = 2;
    ctx.stroke(new Path2D("M-5 7 Q-2 3.6 1 6 Q4 3.6 7 7"));
  } else {
    // Lids half down, and a small smile
    for (const s of [-1, 1]) {
      const x = 1 + s * 10;
      ctx.save();
      ctx.clip(new Path2D(`M${x - 6} -4 h12 v10 h-12 Z`));
      eye(ctx, x, -3.4, 3.2);
      ctx.restore();
      ctx.lineWidth = 1.7;
      ctx.stroke(new Path2D(`M${x - 4} -3.8 H${x + 4}`));
      ctx.fillStyle = "rgba(255,140,150,0.45)";
      ctx.fill(oval(1 + s * 17.5, 2.4, 3.8, 2.4));
    }
    ctx.lineWidth = 1.8;
    ctx.stroke(new Path2D("M-2.6 3 Q1 6.4 4.6 3"));
  }
}

const HIDE = ["#c2a68c", "#927560", "#5c4536"] as const;

/** The mule's barrel of a body, with a blanket and a miner's bedroll on its back. */
function muleBody(ctx: Ctx): void {
  const body = new Path2D("M-27 -6 Q-28 -17 -15 -18 Q-2 -14 12 -18 Q25 -20 27 -8 Q28 5 17 9 Q2 14 -14 10 Q-26 7 -27 -6 Z");
  solid(ctx, body, ramp(ctx, 0, -20, 0, 14, ...HIDE), 2.2);
  ctx.save();
  ctx.clip(body);
  ctx.fillStyle = "rgba(255,238,214,0.42)"; // pale belly
  ctx.fill(oval(0, 13, 21, 7));
  ctx.fillStyle = "rgba(255,255,255,0.16)";
  ctx.fill(oval(-17, -13, 9, 4, -0.2));
  ctx.restore();
  // Blanket with a gold edge
  solid(ctx, new Path2D("M-13 -17.5 Q-1 -13.5 11 -17.5 L13 2 Q0 6 -14 2 Z"), ramp(ctx, 0, -18, 0, 5, "#e8564a", "#b92f2c", "#7d1a1d"), 1.8);
  ctx.strokeStyle = "#ffd257";
  ctx.lineWidth = 2;
  ctx.stroke(new Path2D("M-13.4 -1.4 Q0 2.6 12.6 -1.4"));
  // Bedroll, strapped down, and a lantern dangling
  solid(ctx, rounded(-13, -27, 25, 11, 5), ramp(ctx, 0, -27, 0, -16, "#b9d08c", "#7f9c4f", "#4d6628"), 1.9);
  solid(ctx, oval(12, -21.5, 3.8, 5.4), "#d9e6b4", 1.5);
  ctx.strokeStyle = "#4d6628";
  ctx.lineWidth = 1.1;
  ctx.stroke(oval(12, -21.5, 1.8, 2.8));
  for (const x of [-8, 3]) solid(ctx, rounded(x, -28, 3.6, 13, 1), "#7a4a1e", 1.2);
  // Harness: what the rope pulls on
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 5;
  ctx.lineCap = "round";
  const strap = new Path2D("M20 -17 Q28 -4 19 8 M-24 -4 Q-2 6 23 -3");
  ctx.stroke(strap);
  ctx.strokeStyle = "#9a5f2a";
  ctx.lineWidth = 2.6;
  ctx.stroke(strap);
  solid(ctx, oval(-24.5, -4, 3, 3), "#ffd257", 1.5);
}

/** Its neck and long face, a straw hat on top (the ears are separate, they twitch). */
function muleHead(ctx: Ctx): void {
  solid(ctx, new Path2D("M-8 7 Q-9 -12 2 -27 L16 -25 Q8 -8 11 9 Q1 14 -8 7 Z"), ramp(ctx, -8, 0, 12, 0, "#a98c74", "#927560", "#745a48"), 2.2);
  // A bristly mane down the back of the neck
  solid(ctx, new Path2D("M-8.5 4 L-12.5 0 L-9.6 -3 L-13 -8 L-8.6 -10.5 L-10.5 -16 L-5.4 -17.5 L-6 -23 L0 -23.5 L3 -27 L4 -23 Q-4 -12 -5 5 Z"), "#4a3428", 1.6);
  const face = new Path2D("M1 -29 Q6 -37 15 -34 Q24 -30 34 -21 Q39 -15 34 -11 Q27 -7 20 -12 Q15 -15 9 -16 Q-1 -19 1 -29 Z");
  solid(ctx, face, ramp(ctx, 6, -36, 22, -8, "#d3b89d", "#a08069", "#765a47"), 2.1);
  ctx.save();
  ctx.clip(face);
  ctx.fillStyle = "#efdcc2"; // pale muzzle
  ctx.fill(oval(33, -13, 11, 9, 0.6));
  ctx.restore();
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1.5;
  ctx.lineCap = "round";
  ctx.stroke(new Path2D("M35 -11.6 Q30 -11 26.5 -13.4")); // half a smile
  ctx.fillStyle = "#3a2419";
  ctx.fill(oval(34, -17.6, 1.5, 1.9, 0.6));
  // Bridle
  ctx.strokeStyle = "#b92f2c";
  ctx.lineWidth = 2.3;
  ctx.stroke(new Path2D("M22.5 -29.6 Q22 -20 17 -14 M20 -21 L7 -18"));
  solid(ctx, oval(20.4, -21, 2, 2), "#ffd257", 1.1);
  // An eye that has seen it all: the lid is half down
  eye(ctx, 14.6, -27, 2.9);
  solid(ctx, new Path2D("M11 -27.6 Q14.4 -32 18.4 -27.6 Z"), "#8a6c57", 1.2);
}

function muleEar(ctx: Ctx): void {
  solid(ctx, new Path2D("M-3.4 1 Q-6 -10 -0.6 -19 Q5.6 -11 3.4 1 Z"), ramp(ctx, -4, 0, 4, 0, "#b3967e", "#80634f"), 1.8);
  ctx.fillStyle = "#f0b9a8";
  ctx.fill(new Path2D("M-1.2 -1 Q-2.6 -9 -0.2 -14.6 Q3 -9 1.6 -1 Z"));
}

function muleLeg(ctx: Ctx): void {
  solid(ctx, new Path2D("M-5.4 -1 Q0 -4 5.4 -1 L3.4 9 L3.8 18 L-3.2 18 L-3 9 Z"), ramp(ctx, -5, 0, 5, 0, "#a68970", "#6f5443"), 1.8);
  solid(ctx, new Path2D("M-3.8 17 H4 L5.6 24 H-4.8 Z"), "#3a2a22", 1.6);
}

function muleTail(ctx: Ctx): void {
  ctx.strokeStyle = LINE;
  ctx.lineCap = "round";
  ctx.lineWidth = 5;
  const tail = new Path2D("M0 0 Q-6 4 -5 13");
  ctx.stroke(tail);
  ctx.strokeStyle = "#927560";
  ctx.lineWidth = 2.6;
  ctx.stroke(tail);
  solid(ctx, new Path2D("M-7.6 12 Q-3 9.6 -1.6 13 Q1 20 -4 27 Q-5 23 -7 26 Q-10.5 19 -7.6 12 Z"), "#4a3428", 1.6);
}

const INK = ["#5c6a94", "#27304f", "#0f1326"] as const;

/** The magpie: long tail, white belly, and a pair of flying goggles pushed up on its brow. */
function magpieBody(ctx: Ctx): void {
  // The tail shines green and blue
  solid(ctx, new Path2D("M-7 -5 L-31 0 L-29 3 L-32 5.4 L-28 7.4 L-6 4 Z"), ramp(ctx, -32, 0, -6, 0, "#1c6b62", "#2b5fae", "#1a2140"), 1.7);
  ctx.strokeStyle = "rgba(150,230,255,0.5)";
  ctx.lineWidth = 1;
  ctx.stroke(new Path2D("M-26 2.4 L-9 -0.6"));
  const body = new Path2D("M-10 -3 Q-6 -12 5 -13 Q8 -20 15 -19 Q23 -17 22 -10 Q20 1 10 7 Q-2 11 -9 5 Q-13 1 -10 -3 Z");
  solid(ctx, body, ramp(ctx, 0, -20, 0, 10, ...INK), 2);
  ctx.save();
  ctx.clip(body);
  ctx.fillStyle = "#fffaf0";
  ctx.fill(new Path2D("M-9 3 Q0 -2 8 -5 Q17 -5 16 2 Q8 12 -4 11 Z"));
  ctx.fillStyle = "rgba(140,160,215,0.45)";
  ctx.fill(oval(12, -16.6, 6, 2.6, -0.1));
  ctx.restore();
  solid(ctx, new Path2D("M21 -14.6 L32 -10.4 Q26 -8 20.6 -9 Z"), ramp(ctx, 0, -15, 0, -8, "#69718c", "#232838"), 1.5);
  eye(ctx, 17.4, -12.4, 2.1);
  // Goggles
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  const band = new Path2D("M5.6 -14 Q8 -17 12.4 -17.6");
  ctx.stroke(band);
  ctx.strokeStyle = "#a5642c";
  ctx.lineWidth = 2.2;
  ctx.stroke(band);
  solid(ctx, oval(15.4, -18, 4, 3.2, 0.2), "#d99a4e", 1.5);
  solid(ctx, oval(15.6, -18, 2.4, 1.9, 0.2), "#a5e8ff", 0.9);
}

function magpieWing(ctx: Ctx): void {
  solid(ctx, new Path2D("M5 -3 Q-6 -10 -28 -6 L-24 -2 L-29 1 L-22 3.4 L-24 8 L-13 8 Q2 10 6 3 Z"), ramp(ctx, -28, 0, 6, 0, "#1c6b62", "#2b5fae", "#1a2140"), 1.8);
  solid(ctx, new Path2D("M4 -2 Q-4 -6 -13 -3.6 Q-6 2 3 3 Z"), "#fffaf0", 1.2);
}

function magpieLegs(ctx: Ctx): void {
  ctx.strokeStyle = LINE;
  ctx.lineCap = "round";
  ctx.lineWidth = 2.4;
  ctx.stroke(new Path2D("M-3 -1 L-2 7 M3 -1 L3.6 7 M-4.6 8 H1 M1.4 8 H7"));
}

export const companionTexture = (part: CompanionPart): string => `companion:${part}`;

/** How each part is drawn, pivot at 0, 0; the icons use these too. */
export const COMPANION_ART: Record<CompanionPart, (ctx: Ctx) => void> = {
  moleBody,
  moleDigging,
  sapperBody,
  sapperDigging,
  sapperShovel,
  golemBody,
  golemArm,
  golemLeg,
  gooseBody,
  gooseWing,
  gooseLeg,
  goldenEgg,
  pupShut: (ctx) => pup(ctx, false),
  pupOpen: (ctx) => pup(ctx, true),
  cloudCalm: (ctx) => cloud(ctx, false),
  cloudStormy: (ctx) => cloud(ctx, true),
  muleBody,
  muleHead,
  muleEar,
  muleLeg,
  muleTail,
  magpieBody,
  magpieWing,
  magpieLegs,
};

/** Paint all parts (does nothing the second time). */
export function* paintCompanions(scene: Phaser.Scene): Generator<void> {
  for (const part of Object.keys(COMPANION_PARTS) as CompanionPart[]) {
    const { w, h, px, py } = COMPANION_PARTS[part];
    paint(scene, companionTexture(part), w * ART_SCALE, h * ART_SCALE, (ctx) => {
      ctx.scale(ART_SCALE, ART_SCALE);
      ctx.translate(px, py);
      COMPANION_ART[part](ctx);
    });
  }
  yield;
}

/** A part as an image that turns around its pivot. */
export function companionPart(scene: Phaser.Scene, part: CompanionPart): Phaser.GameObjects.Image {
  const { w, h, px, py } = COMPANION_PARTS[part];
  return scene.add
    .image(0, 0, companionTexture(part))
    .setOrigin(px / w, py / h)
    .setScale(1 / ART_SCALE);
}

/** Loose Change: a few coins lying in the dirt. */
export function drawCoins(ctx: Ctx, cx: number, cy: number, r: number): void {
  const coin = (dx: number, dy: number, size: number, colors: readonly string[], flat = 0.62) => {
    const [x, y, w] = [cx + dx * r, cy + dy * r, size * r];
    solid(ctx, oval(x, y + w * 0.2, w, w * flat), colors[2], r * 0.1);
    solid(ctx, oval(x, y, w, w * flat), ramp(ctx, x - w, y - w, x + w, y + w, ...colors), r * 0.1);
    ctx.strokeStyle = colors[2];
    ctx.lineWidth = r * 0.06;
    ctx.stroke(oval(x, y, w * 0.68, w * flat * 0.68));
  };
  const gold = ["#fff3b0", "#ffd23e", "#a86c00"];
  const copper = ["#ffd9b0", "#e8894a", "#8a4418"];
  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.fill(oval(cx, cy + r * 0.62, r * 1.15, r * 0.42));
  coin(-0.5, 0.3, 0.5, copper);
  coin(0.5, 0.38, 0.52, gold);
  coin(0.02, 0.05, 0.55, gold);
  coin(-0.42, -0.32, 0.46, gold, 0.8);
  coin(0.48, -0.28, 0.42, ["#f4f8fa", "#b4c0c7", "#57646c"], 0.72);
}

/** The Golden Idol of the Treasure Map: a grinning gold statue with ruby eyes, `r` in radius. */
export function drawIdol(ctx: Ctx, cx: number, cy: number, r: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(r / 26, r / 26);
  const gold = ramp(ctx, -18, -28, 18, 28, "#fff6bd", "#ffd343", "#e39a12", "#9a5c04");
  const deep = ramp(ctx, 0, -20, 0, 26, "#ffcf45", "#b87209");
  ctx.shadowColor = "rgba(20,10,0,0.55)";
  ctx.shadowBlur = 9;
  ctx.shadowOffsetY = 4;
  solid(ctx, rounded(-17, 19, 34, 8, 2), deep, 2.4);
  ctx.shadowColor = "transparent";
  // A crown of rays behind the head
  for (let i = -2; i <= 2; i++) {
    ctx.save();
    ctx.translate(0, -8);
    ctx.rotate(i * 0.42);
    solid(ctx, new Path2D("M-4 -14 L0 -25 L4 -14 Z"), gold, 1.8);
    ctx.restore();
  }
  for (const s of [-1, 1]) solid(ctx, oval(s * 17, -6, 5, 6.5), deep, 2); // ears
  solid(ctx, rounded(-15, -21, 30, 28, 9), gold, 2.4);
  solid(ctx, new Path2D("M-13 6 L13 6 L17 20 L-17 20 Z"), gold, 2.2);
  // Brow, ruby eyes, nose and a wide grin
  solid(ctx, new Path2D("M-12 -12 Q0 -17 12 -12 L12 -9 Q0 -13 -12 -9 Z"), deep, 1.4);
  for (const s of [-1, 1]) {
    solid(ctx, oval(s * 6.2, -6, 4, 3.4), "#5b0a16", 1.4);
    ctx.fillStyle = "#ff3b5f";
    ctx.beginPath();
    ctx.ellipse(s * 6.2, -6, 2.7, 2.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffd3dc";
    ctx.beginPath();
    ctx.arc(s * 6.2 - 0.8, -6.9, 0.9, 0, Math.PI * 2);
    ctx.fill();
  }
  solid(ctx, new Path2D("M0 -6 L3 0 L-3 0 Z"), deep, 1.2);
  solid(ctx, rounded(-9, 1.6, 18, 4.6, 2), "#fffbe8", 1.4);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 0.9;
  for (const x of [-4.5, 0, 4.5]) ctx.stroke(new Path2D(`M${x} 1.6 V6.2`));
  // Hands folded over a carved belly
  solid(ctx, oval(0, 14, 5, 4.4), "#23b8a6", 1.6);
  for (const s of [-1, 1]) solid(ctx, oval(s * 9, 13.5, 4.2, 3), gold, 1.6);
  ctx.strokeStyle = shade("#9a5c04", 0, 0.8);
  ctx.lineWidth = 1.1;
  for (let x = -12; x <= 12; x += 6) ctx.stroke(new Path2D(`M${x - 2} 24.5 L${x} 21.5 L${x + 2} 24.5`));
  sparkle(ctx, -9, -16, 6);
  ctx.restore();
}
