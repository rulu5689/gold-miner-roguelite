/** The miner and the winch as textures, in parts so they can move: body, head (one per mood), hat, arms, drum, cog, crank, frame. */
import type Phaser from "phaser";
import { ART_SCALE, fillPoly, glow, LINE, oval, paint, ramp, rounded, solid, sparkle, type Ctx } from "./canvas";

/** What the miner's face can say. */
export const MOODS = ["calm", "blink", "strain", "joy", "shock"] as const;
export type Mood = (typeof MOODS)[number];

export type MinerPart = "frame" | "drum" | "cog" | "crank" | "body" | Mood | "hat" | "upperArm" | "foreArm" | "beam" | Gear;

/** What the miner puts on for a transformation (on top of the hard hat, or instead of it). */
export type Gear = "tycoonGear" | "demolitionistGear" | "magnetronGear" | "chronomancerGear" | "wandererGear" | "beastmasterGear" | "superconductorGear";

/** Heads and hats are drawn in units of their own: this many world units each. The neck is their pivot. */
export const HEAD_SCALE = 1.42;
const HEAD = { w: 60, h: 62, px: 28, py: 46 };
const HAT = { w: 64, h: 90, px: 30, py: 78 };
/** Hats sit this much higher than they're drawn, so the brows show under the brim (head units). */
export const HAT_LIFT = 3.8;

/** Size of each part and where its pivot sits in it (world units; heads and hats: head units). */
export const MINER_PARTS: Record<MinerPart, { w: number; h: number; px: number; py: number }> = {
  frame: { w: 280, h: 70, px: 140, py: 56 }, // pivot: middle of the platform, at ground level
  drum: { w: 54, h: 54, px: 27, py: 27 },
  cog: { w: 32, h: 32, px: 16, py: 16 },
  crank: { w: 26, h: 16, px: 7, py: 8 }, // pivot: the axle; the handle sits CRANK_REACH further right
  body: { w: 60, h: 62, px: 28, py: 55 }, // pivot: between the feet
  calm: HEAD,
  blink: HEAD,
  strain: HEAD,
  joy: HEAD,
  shock: HEAD,
  hat: HAT,
  upperArm: { w: 34, h: 20, px: 9, py: 10 }, // pivot: the shoulder, pointing right
  foreArm: { w: 38, h: 20, px: 8, py: 10 }, // pivot: the elbow, pointing right
  beam: { w: 90, h: 60, px: 2, py: 30 },
  tycoonGear: HAT,
  demolitionistGear: HAT,
  magnetronGear: HAT,
  chronomancerGear: HAT,
  wandererGear: HAT,
  beastmasterGear: HAT,
  superconductorGear: HAT,
};
/** Headgear that goes on top of the hard hat; the rest is worn instead of it. */
export const OVER_HAT: readonly Gear[] = ["demolitionistGear", "magnetronGear"];
const HEADWEAR = new Set<MinerPart>([...MOODS, "hat", "tycoonGear", "demolitionistGear", "magnetronGear", "chronomancerGear", "wandererGear", "beastmasterGear", "superconductorGear"]);

export const CRANK_REACH = 8;
export const UPPER_ARM = 15;
export const FORE_ARM = 17;
/** The cog the crank turns, seen from the drum's axle, and how much faster than the drum it goes. */
export const COG = { x: -34, y: -3, ratio: 1.75 };

const SKIN = ["#ffdcae", "#f2b983", "#cf8a58"] as const;
const SHIRT = ["#fff6de", "#ecd8ab", "#b39562"] as const;
const VEST = ["#a5663a", "#754223", "#472413"] as const;
const DENIM = ["#7496bd", "#48688f", "#2a4060"] as const;
const SCARF = ["#ff7a62", "#d8332c", "#8f1a1c"] as const;
const BEARD = ["#ffb660", "#e57d2e", "#a44a16"] as const;
const GOLD = ["#fff2b0", "#ffcb3a", "#c98208"] as const;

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
  // The post the cog and the crank turn on
  beam(ctx, COG.x, -8, COG.x, axle + COG.y, 6);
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

/** Cog teeth around (c, c). */
function teeth(ctx: Ctx, c: number, inner: number, outer: number, count: number): void {
  const p = new Path2D();
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const w = (Math.PI / count) * 0.62;
    for (const [r, da] of [[inner, -w * 1.35], [outer, -w * 0.8], [outer, w * 0.8], [inner, w * 1.35]] as const) p.lineTo(c + Math.cos(a + da) * r, c + Math.sin(a + da) * r);
  }
  p.closePath();
  solid(ctx, p, ramp(ctx, c - outer, c - outer, c + outer, c + outer, "#d9e0e4", "#7f8b93", "#475158"), 2);
}

function drawDrum(ctx: Ctx, c: number): void {
  const r = 17;
  // Iron rim with teeth for the cog
  teeth(ctx, c, r + 2.6, r + 6, 21);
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

function drawCog(ctx: Ctx, c: number): void {
  teeth(ctx, c, 9.4, 12.6, 12);
  solid(ctx, oval(c, c, 9.6, 9.6), ramp(ctx, c - 8, c - 8, c + 8, c + 8, "#e8c98a", "#b57f35", "#6d4513"), 1.6);
  ctx.fillStyle = "rgba(42,20,8,0.75)";
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    ctx.beginPath();
    ctx.arc(c + Math.cos(a) * 5.6, c + Math.sin(a) * 5.6, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCrank(ctx: Ctx, x: number, y: number): void {
  solid(ctx, rounded(x - 3, y - 2.4, CRANK_REACH + 5, 4.8, 2.4), ramp(ctx, 0, y - 3, 0, y + 3, "#e4eaed", "#76828a"), 1.8);
  solid(ctx, oval(x, y, 3.2, 3.2), "#aab4ba", 1.4);
  solid(ctx, oval(x + CRANK_REACH, y, 4, 4), ramp(ctx, x + CRANK_REACH - 4, y - 4, x + CRANK_REACH + 4, y + 4, "#ff9d5c", "#b04a1c"), 1.8);
}

/** A dashed seam. */
function stitches(ctx: Ctx, path: Path2D, color = "rgba(255,222,160,0.75)"): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.8;
  ctx.setLineDash([1.8, 1.5]);
  ctx.stroke(path);
  ctx.restore();
}

/** Boots, jeans, a round belly in a linen shirt, a leather vest and a neckerchief; the head and arms are separate. */
function drawBody(ctx: Ctx, ox: number, oy: number): void {
  ctx.translate(ox, oy);
  // Legs, then big boots
  for (const x of [-13, 2.5]) {
    solid(ctx, rounded(x, -20, 11.5, 16, 3), ramp(ctx, x, 0, x + 11.5, 0, ...DENIM));
    solid(ctx, rounded(x - 0.8, -7.6, 13, 3.4, 1.4), ramp(ctx, 0, -8, 0, -4, "#a9c3de", "#6d8cb0"), 1.4); // turned-up hem
    const boot = new Path2D(`M${x - 0.5} -4.4 h11.6 q0 1.4 2.6 1.6 q4.4 .5 4.2 4 v1 h-18.4 z`);
    solid(ctx, boot, ramp(ctx, 0, -5, 0, 2, "#a8683a", "#5f3416"));
    solid(ctx, rounded(x - 1.2, 0.8, 20, 2.4, 1), "#2f1b0d", 1);
    ctx.strokeStyle = "#ffdf9a";
    ctx.lineWidth = 0.9;
    ctx.stroke(new Path2D(`M${x + 9} -3 l2.6 -.9 M${x + 10.6} -1.6 l2.6 -.9`));
  }
  // A patch on the knee
  solid(ctx, rounded(4.8, -15.4, 6.6, 5.8, 1), ramp(ctx, 0, -16, 0, -9, "#e7a94a", "#b9742a"), 1);
  stitches(ctx, rounded(5.7, -14.5, 4.8, 4, 0.6), "rgba(90,48,14,0.8)");
  // The shirt over a good belly
  const belly = new Path2D("M-11 -41.5 Q-18.5 -34 -17.6 -23 Q-17 -17.5 -13 -16.6 H13.6 Q18.2 -17.6 18.8 -23 Q19.6 -34 11.5 -41.5 Q0 -46 -11 -41.5 Z");
  solid(ctx, belly, ramp(ctx, -16, -44, 17, -17, ...SHIRT));
  ctx.save();
  ctx.clip(belly);
  ctx.fillStyle = "#9c7b48";
  for (const y of [-33, -28.4, -23.8]) {
    ctx.beginPath();
    ctx.arc(6.4 + (y + 28) * -0.05, y, 0.95, 0, Math.PI * 2);
    ctx.fill();
  }
  // The vest, open in front
  const back = new Path2D("M-20 -46 H1 Q-3.4 -30 0.4 -16 H-20 Z");
  const front = new Path2D("M22 -46 H11 Q14.4 -30 12.4 -16 H22 Z");
  for (const side of [back, front]) solid(ctx, side, ramp(ctx, -17, -40, 14, -18, ...VEST), 2);
  stitches(ctx, new Path2D("M-1.2 -44 Q-5.4 -30 -1.6 -18"));
  solid(ctx, rounded(-12.4, -29, 8, 7, 1.4), ramp(ctx, 0, -29, 0, -22, "#8a5230", "#5b3018"), 1.2);
  stitches(ctx, new Path2D("M-11.6 -26.8 h6.4"));
  solid(ctx, new Path2D("M-11 -29 l1.6 -2.8 l2.6 -.4 l1.6 3.2 z"), ramp(ctx, 0, -33, 0, -28, ...GOLD), 1); // a nugget in the pocket
  ctx.restore();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = LINE;
  ctx.stroke(new Path2D("M-17.6 -23 Q-18.5 -34 -11 -41.5 M11.5 -41.5 Q19.6 -34 18.8 -23"));
  // The belt, with a buckle to be proud of
  solid(ctx, rounded(-16.6, -20.4, 34.6, 4.6, 1.6), ramp(ctx, 0, -21, 0, -16, "#5b3418", "#331a0a"), 1.6);
  solid(ctx, rounded(2, -22, 9, 7.6, 1.8), ramp(ctx, 2, -22, 11, -14, ...GOLD), 1.6);
  solid(ctx, rounded(4.4, -20, 4.2, 3.6, 0.8), "#7a4a10", 0.8);
  // The neckerchief, its ends blowing back
  solid(ctx, new Path2D("M-9 -39 Q-17 -40 -21 -35 Q-17 -35.4 -15.6 -33.6 Q-18 -32 -18.4 -29 Q-12 -30.6 -7 -36.6 Z"), ramp(ctx, -20, -40, -8, -30, ...SCARF), 1.8);
  const scarf = new Path2D("M-12.6 -43.6 Q0 -36 13.4 -43.6 Q13.6 -39 9 -36.4 Q2 -31 -6 -35.4 Q-12 -38 -12.6 -43.6 Z");
  solid(ctx, scarf, ramp(ctx, 0, -44, 0, -32, ...SCARF), 2);
  ctx.fillStyle = "rgba(255,246,222,0.9)";
  for (const [x, y] of [[-7.6, -38.4], [-2.4, -36], [3.4, -35.6], [8.6, -38.2], [-14.6, -36.8]]) {
    ctx.beginPath();
    ctx.arc(x, y, 0.95, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The face looks to the right, toward the winch: big eyes, a big nose and a big ginger beard. */
function drawHead(ctx: Ctx, ox: number, oy: number, mood: Mood): void {
  ctx.translate(ox, oy);
  // Hair at the back, and an ear
  solid(ctx, new Path2D("M-9 -24 Q-17 -22 -15.4 -16 Q-18 -12 -13.6 -8 Q-9 -6 -7 -10 Z"), ramp(ctx, -16, -24, -8, -6, ...BEARD), 2);
  // The head, bald on top but for one curl (the hat comes off when there's something to cheer about)
  solid(ctx, oval(0, -17, 13.4, 14), ramp(ctx, -9, -30, 11, -5, ...SKIN));
  ctx.fillStyle = "rgba(255,255,255,0.45)";
  ctx.beginPath();
  ctx.ellipse(-4, -27.4, 4, 1.8, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = BEARD[1];
  ctx.lineWidth = 1.6;
  ctx.lineCap = "round";
  ctx.stroke(new Path2D("M0 -31 Q-1 -36.4 3.4 -35.6 Q5.8 -34.4 3.6 -33.2"));
  solid(ctx, oval(-11.4, -14.6, 3.6, 4.4), ramp(ctx, -14, -19, -8, -10, SKIN[0], SKIN[2]), 2);
  ctx.strokeStyle = "rgba(140,70,34,0.8)";
  ctx.lineWidth = 1.1;
  ctx.stroke(new Path2D("M-12.6 -16.4 Q-9.8 -16.6 -11 -13"));

  eyes(ctx, mood);

  // Red cheeks
  ctx.fillStyle = mood === "strain" ? "rgba(236,70,48,0.5)" : "rgba(240,96,70,0.38)";
  for (const [x, y, r] of [[-3.6, -10.6, 3.1], [13, -11.4, 1.6]]) {
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // The beard, in fluffy locks
  const beard = new Path2D(
    "M-11.6 -13 Q-7 -8 -1 -8.4 H10 Q13.4 -8.6 13.8 -13.6 Q18 -6 14.6 -1 Q14.6 4.4 9.6 4.6 Q6.6 8.6 2.4 6 Q-2.6 8.2 -5 4 Q-10.8 4.4 -10.8 -1 Q-15.4 -5.4 -11.6 -13 Z",
  );
  solid(ctx, beard, ramp(ctx, -8, -12, 9, 7, ...BEARD));
  ctx.strokeStyle = "rgba(122,48,10,0.55)";
  ctx.lineWidth = 1;
  ctx.stroke(new Path2D("M-8 -6 Q-8.4 -1.4 -5.6 2 M-3.6 0 Q-3 3 -1 4.6 M12.4 -5 Q13 -1 10.4 2.4 M9 1 Q8.6 3.4 6.6 5"));
  mouth(ctx, mood);

  // The moustache curls up at both ends
  const lift = mood === "joy" ? 1.2 : 0;
  ctx.save();
  ctx.translate(0, -lift);
  solid(
    ctx,
    new Path2D("M6.8 -9.4 Q2 -11.6 -1.6 -7.8 Q-4.4 -5.2 -8.4 -9.6 Q-9 -3.4 -3.4 -2.6 Q3.4 -2 6.8 -5.4 Q9.6 -2.4 13.6 -3.2 Q18.6 -4.4 18 -10 Q15.4 -6.6 12.6 -8.4 Q9.8 -11 6.8 -9.4 Z"),
    ramp(ctx, 0, -11, 0, -2, "#ffc77c", BEARD[1], "#b65a1e"),
    1.8,
  );
  // The nose, a proper potato
  solid(ctx, oval(7.2, -11.2, 4.9, 4.2), ramp(ctx, 4, -15, 10, -7, "#ffcfa0", "#f0946a", "#cf6844"), 1.9);
  ctx.fillStyle = "rgba(255,255,255,0.65)";
  ctx.beginPath();
  ctx.ellipse(5.8, -12.8, 1.5, 1, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  brows(ctx, mood);
  if (mood === "strain") {
    // It's hard work
    solid(ctx, new Path2D("M-7.6 -21 Q-10.4 -16.6 -7.6 -15.6 Q-4.8 -16.6 -7.6 -21 Z"), ramp(ctx, 0, -21, 0, -15, "#e8fbff", "#6cc4f2"), 1);
  }
}

/** Near eye and far eye. */
const EYES = [
  { x: 1.4, y: -16.4, rx: 3.9, ry: 4.5 },
  { x: 10.4, y: -16.6, rx: 3, ry: 4.1 },
] as const;

function eyes(ctx: Ctx, mood: Mood): void {
  ctx.lineCap = "round";
  for (const [i, e] of EYES.entries()) {
    if (mood === "blink" || mood === "joy" || mood === "strain") {
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 1.8;
      const w = e.rx * 0.95;
      const p = new Path2D();
      if (mood === "joy") {
        p.moveTo(e.x - w, e.y + 1.4);
        p.quadraticCurveTo(e.x, e.y - 5.4, e.x + w, e.y + 1.4);
      } else if (mood === "blink") {
        p.moveTo(e.x - w, e.y + 0.4);
        p.quadraticCurveTo(e.x, e.y + 3.2, e.x + w, e.y + 0.4);
      } else {
        // Squeezed shut: > <
        const s = i === 0 ? 1 : -1;
        p.moveTo(e.x - s * w * 0.8, e.y - 2);
        p.lineTo(e.x + s * w * 0.8, e.y + 0.3);
        p.lineTo(e.x - s * w * 0.8, e.y + 2.4);
      }
      ctx.stroke(p);
      continue;
    }
    const wide = mood === "shock" ? 1.14 : 1;
    solid(ctx, oval(e.x, e.y, e.rx * wide, e.ry * wide), "#fffdf6", 1.5);
    const r = mood === "shock" ? 1.2 : e.rx * 0.6;
    const px = e.x + (mood === "shock" ? 0.4 : 0.9);
    const py = e.y + (mood === "shock" ? 0 : 0.7);
    ctx.fillStyle = "#4a2408";
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1a0c04";
    ctx.beginPath();
    ctx.arc(px, py, r * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(px - r * 0.35, py - r * 0.3, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
    if (mood !== "calm") continue;
    // Good-natured: the lids arch a little way down, and laughter lines push up from below
    ctx.save();
    ctx.clip(oval(e.x, e.y, e.rx, e.ry));
    const [left, right, top, bottom] = [e.x - e.rx - 1, e.x + e.rx + 1, e.y - e.ry, e.y + e.ry];
    ctx.fillStyle = SKIN[1];
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1.2;
    const upper = `M${left} ${top + 4} Q${e.x} ${top - 0.6} ${right} ${top + 4} V${top - 2} H${left} Z`;
    const lower = `M${left} ${bottom - 0.4} Q${e.x} ${bottom - 2.6} ${right} ${bottom - 0.4} V${bottom + 2} H${left} Z`;
    for (const lid of [upper, lower]) {
      ctx.fill(new Path2D(lid));
      ctx.stroke(new Path2D(lid));
    }
    ctx.restore();
  }
}

function brows(ctx: Ctx, mood: Mood): void {
  const up = { calm: 0, blink: 0.3, strain: -1.6, joy: 1.2, shock: 1.6 }[mood];
  const tilt = { calm: 0.1, blink: 0.1, strain: -0.36, joy: 0.2, shock: 0.24 }[mood];
  for (const [i, e] of EYES.entries()) {
    ctx.save();
    ctx.translate(e.x + (i ? 0.4 : -0.4), e.y - 5.6 - up);
    ctx.rotate(i ? tilt : -tilt);
    const w = e.rx + 1.2;
    solid(ctx, new Path2D(`M${-w} 1 Q${-w * 0.6} -2.6 0 -2.2 Q${w * 0.7} -2.4 ${w} 0.8 Q0 -0.2 ${-w} 1 Z`), BEARD[1], 1.3);
    ctx.restore();
  }
}

function mouth(ctx: Ctx, mood: Mood): void {
  if (mood === "joy") {
    const open = new Path2D("M-1 -4.4 Q6.4 -2.4 13.6 -4.8 Q13.4 3 6.6 3.4 Q-0.4 3.2 -1 -4.4 Z");
    solid(ctx, open, "#7c1d1a", 1.6);
    ctx.save();
    ctx.clip(open);
    ctx.fillStyle = "#ff8a80";
    ctx.beginPath();
    ctx.ellipse(6.4, 3.4, 4, 2.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fffdf4";
    ctx.fillRect(-1, -5, 15, 3.6);
    ctx.fillStyle = "#ffc62e"; // the gold tooth
    ctx.fillRect(8.2, -5, 3, 4);
    ctx.restore();
  } else if (mood === "strain") {
    const teeth = rounded(1, -3.2, 10.6, 4, 1.4);
    solid(ctx, teeth, "#fffdf4", 1.5);
    ctx.strokeStyle = "rgba(42,20,8,0.7)";
    ctx.lineWidth = 0.7;
    ctx.stroke(new Path2D("M1 -1.2 h10.6 M3.8 -3 v3.6 M6.4 -3 v3.6 M9 -3 v3.6"));
  } else if (mood === "shock") solid(ctx, oval(6.6, -0.4, 2.6, 3), "#7c1d1a", 1.5);
  else {
    // A contented smile, the gold tooth just showing
    const smile = new Path2D("M0.6 -3 Q6.6 3.2 12.4 -3.2 Q6.6 -1 0.6 -3 Z");
    solid(ctx, smile, "#fffdf4", 1.4);
    ctx.save();
    ctx.clip(smile);
    ctx.fillStyle = "#ffc62e";
    ctx.fillRect(7.6, -4, 2.4, 6);
    ctx.restore();
  }
}

/** A dented hard hat with a brass lamp. */
export function drawHat(ctx: Ctx, ox: number, oy: number): void {
  ctx.translate(ox, oy);
  const dome = new Path2D("M-14.6 -20.6 Q-15 -39 0.5 -39.6 Q14.6 -39 15.4 -21 Z");
  solid(ctx, dome, ramp(ctx, -12, -39, 12, -20, "#fff0a0", "#ffc627", "#d78a08"));
  ctx.strokeStyle = "rgba(160,92,0,0.6)";
  ctx.lineWidth = 1.2;
  ctx.stroke(new Path2D("M-4 -38.6 Q-7.4 -31 -7 -22 M4 -39 Q2.6 -31 3 -22"));
  // It has been through a few cave-ins
  ctx.fillStyle = "rgba(150,84,0,0.4)";
  ctx.fill(new Path2D("M-12.4 -31 q2.6 -1.6 3.6 1 q-1.6 2.4 -4.2 1.2 z"));
  ctx.strokeStyle = "rgba(140,80,0,0.65)";
  ctx.lineWidth = 0.9;
  ctx.stroke(new Path2D("M-3 -29 l3 -2 M-2 -27 l2.4 -1.6"));
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.beginPath();
  ctx.ellipse(-6, -35, 3.6, 1.6, -0.6, 0, Math.PI * 2);
  ctx.fill();
  solid(ctx, new Path2D("M-18 -18.8 Q-17.4 -23.2 -13 -23 H15.6 Q22.6 -22.4 24 -18 Q10 -21 -18 -18.8 Z"), ramp(ctx, 0, -23, 0, -18, "#ffdf62", "#cf8406"), 1.9);
  solid(ctx, rounded(8.6, -34.6, 7.4, 10, 2.6), ramp(ctx, 8, 0, 16, 0, "#ffdf8c", "#c4872c", "#7a4c10"), 1.8);
  solid(ctx, oval(16.6, -29.6, 3, 4.8), ramp(ctx, 14, -34, 19, -25, "#ffffff", "#ffe98a"), 1.6);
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
  limb(ctx, x, y, UPPER_ARM, 6.4, 5.6, SHIRT);
}

function drawForeArm(ctx: Ctx, x: number, y: number): void {
  limb(ctx, x, y, FORE_ARM - 4, 4.6, 4.2, SKIN);
  solid(ctx, rounded(x - 5.6, y - 6, 10, 12, 4.4), ramp(ctx, 0, y - 6, 0, y + 6, ...SHIRT), 2); // rolled-up sleeve
  ctx.strokeStyle = "rgba(140,110,60,0.7)";
  ctx.lineWidth = 0.9;
  ctx.stroke(new Path2D(`M${x + 1.6} ${y - 5} q1.4 5 0 10`));
  // A leather glove with a cuff, closed to a fist
  solid(ctx, rounded(x + FORE_ARM - 8.4, y - 5, 4.6, 10, 1.6), ramp(ctx, 0, y - 5, 0, y + 5, "#c5823f", "#7d4a1d"), 1.8);
  solid(ctx, rounded(x + FORE_ARM - 5, y - 5.8, 11.4, 11.6, 4.6), ramp(ctx, 0, y - 6, 0, y + 6, "#f0b765", "#c07f35", "#8a5420"), 2);
  ctx.strokeStyle = "rgba(80,42,12,0.8)";
  ctx.lineWidth = 1.1;
  ctx.stroke(new Path2D(`M${x + FORE_ARM + 2.6} ${y - 2.6} h3.4 M${x + FORE_ARM + 2.8} ${y + 0.4} h3.4 M${x + FORE_ARM + 2.4} ${y + 3.2} h3 M${x + FORE_ARM - 2.4} ${y - 5} q3.4 2.6 3.2 5.4`));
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
  ctx.arc(1.4, -13.8, 5.4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "#ffcf4a";
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = "rgba(190,235,255,0.28)";
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-3.6, -12);
  ctx.quadraticCurveTo(-8, -2, -12, -8);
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
  solid(ctx, new Path2D("M-13.6 -17 L-3 -17 V-11.6 L-13.6 -12 Z"), "#4a2f1b", 1.4);
  solid(ctx, oval(10.4, -14, 4, 4.9), ramp(ctx, 7, -19, 14, -9, "#c9f3ff", "#4db8f0", "#1c62b8"), 2.6);
  solid(ctx, oval(1.4, -13.8, 5.6, 5.6), ramp(ctx, -3, -19, 6, -9, "#c9f3ff", "#4db8f0", "#1c62b8"), 2.6);
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.beginPath();
  ctx.ellipse(-0.6, -16, 1.9, 1.2, -0.6, 0, Math.PI * 2);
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

/** Superconductor: every hair stands on end, and there are goggles to go with it. */
function superconductorGear(ctx: Ctx, ox: number, oy: number): void {
  ctx.translate(ox, oy);
  // Spikes all around, from the nape over the top to the brow
  const spikes = [[-22, -20], [-27, -32], [-22, -43], [-17, -55], [-6, -57], [3, -67], [10, -56], [20, -54], [22, -42], [28, -33]];
  const hair = new Path2D();
  hair.moveTo(-13, -13);
  spikes.forEach(([x, y], i) => {
    const a = Math.PI * (1.02 + (0.93 * (i + 0.5)) / spikes.length);
    const root = Math.PI * (1.02 + (0.93 * (i + 1)) / spikes.length);
    hair.quadraticCurveTo(1 + Math.cos(a - 0.14) * 21, -19 + Math.sin(a - 0.14) * 21, x, y);
    hair.quadraticCurveTo(1 + Math.cos(a + 0.12) * 20, -19 + Math.sin(a + 0.12) * 20, 1 + Math.cos(root) * 15.4, -19 + Math.sin(root) * 15.4);
  });
  hair.quadraticCurveTo(12, -25, 3, -25.5);
  hair.quadraticCurveTo(-9, -25.5, -13, -13);
  hair.closePath();
  solid(ctx, hair, ramp(ctx, 0, -66, 0, -16, "#ffe0a0", ...BEARD), 2.2);
  ctx.strokeStyle = "rgba(122,48,10,0.5)";
  ctx.lineWidth = 1.1;
  ctx.lineCap = "round";
  ctx.stroke(new Path2D("M-11 -30 L-17 -36 M-7 -34 L-12 -46 M2 -35 L3 -54 M8 -34 L13 -46 M13 -30 L19 -38"));
  // Goggles pushed up on the brow
  solid(ctx, new Path2D("M-13.8 -22.5 Q0 -30.5 14.6 -24 L14.6 -20 Q0 -26.5 -13.8 -18.5 Z"), "#4a2f1b", 1.4);
  for (const [x, r] of [[1.6, 5.4], [10.6, 4.3]]) {
    solid(ctx, oval(x, -25, r, r), ramp(ctx, x - r, -30, x + r, -20, ...GOLD), 1.8);
    ctx.fillStyle = ramp(ctx, x - r, -30, x + r, -20, "#f4ffff", "#8fdcff", "#2e8dff");
    ctx.fill(oval(x, -25, r * 0.64, r * 0.64));
  }
}

/** How each hat is drawn, the neck at (ox, oy); the icons use these too. */
export const GEAR_ART: Record<Gear, (ctx: Ctx, ox: number, oy: number) => void> = { tycoonGear, demolitionistGear, magnetronGear, chronomancerGear, wandererGear, beastmasterGear, superconductorGear };

/** `detail`: painted this many times as finely, for close-ups. */
export function minerTexture(part: MinerPart, detail = 1): string {
  return detail === 1 ? `miner:${part}` : `miner:${part}@${detail}`;
}

/** Paint all parts (a few milliseconds; does nothing the second time). */
export function* paintMiner(scene: Phaser.Scene, detail = 1): Generator<void> {
  const draw: Record<MinerPart, (ctx: Ctx, px: number, py: number) => void> = {
    frame: drawFrame,
    drum: (ctx, px) => drawDrum(ctx, px),
    cog: (ctx, px) => drawCog(ctx, px),
    crank: drawCrank,
    body: drawBody,
    calm: (ctx, px, py) => drawHead(ctx, px, py, "calm"),
    blink: (ctx, px, py) => drawHead(ctx, px, py, "blink"),
    strain: (ctx, px, py) => drawHead(ctx, px, py, "strain"),
    joy: (ctx, px, py) => drawHead(ctx, px, py, "joy"),
    shock: (ctx, px, py) => drawHead(ctx, px, py, "shock"),
    hat: drawHat,
    upperArm: drawUpperArm,
    foreArm: drawForeArm,
    beam: (ctx, px, py) => drawBeam(ctx, px, py, 84),
    ...GEAR_ART,
  };
  for (const part of Object.keys(MINER_PARTS) as MinerPart[]) {
    const { w, h, px, py } = MINER_PARTS[part];
    const scale = ART_SCALE * detail * (HEADWEAR.has(part) ? HEAD_SCALE : 1);
    paint(scene, minerTexture(part, detail), w * scale, h * scale, (ctx) => {
      ctx.scale(scale, scale);
      draw[part](ctx, px, py);
    });
    yield;
  }
}

/** A part as an image that turns around its pivot. */
export function minerPart(scene: Phaser.Scene, part: MinerPart, x = 0, y = 0, detail = 1): Phaser.GameObjects.Image {
  const { w, h, px, py } = MINER_PARTS[part];
  return scene.add
    .image(x, y, minerTexture(part, detail))
    .setOrigin(px / w, py / h)
    .setScale(1 / ART_SCALE / detail);
}
