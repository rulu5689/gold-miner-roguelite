/** The hook as textures: claws, the heads of the hook forms, and short pieces of rope, chain and tentacle. */
import type Phaser from "phaser";
import { ART_SCALE, fillPoly, glow, paint, ramp, seeded, shade, sparkle, type Ctx } from "./canvas";

const LINE = "#241610";

/** Pieces of rope: `w` across, `h` along (each a little longer than the step they're laid at, so they overlap). */
export const PIECES = {
  rope: { w: 9, h: 13, step: 12 },
  goldLink: { w: 13, h: 13, step: 9 },
  goldLinkSide: { w: 13, h: 13, step: 9 },
  ironLink: { w: 13, h: 13, step: 9 },
  ironLinkSide: { w: 13, h: 13, step: 9 },
  tether: { w: 22, h: 5, step: 5 },
  tentacle: { w: 24, h: 9, step: 5 },
  tentacleSucker: { w: 24, h: 9, step: 5 },
  worm: { w: 26, h: 14, step: 9 },
  lightning: { w: 20, h: 10, step: 10 },
  flame: { w: 22, h: 4, step: 4 },
} as const;
export type Piece = keyof typeof PIECES;

/** Heads and parts, `size` across, painted facing down with the pivot at (0.5, `py`). */
export const HEADS = {
  hub: { size: 24, py: 0.5 },
  prong: { size: 44, py: 0.2 },
  prongBack: { size: 44, py: 0.2 },
  goldHub: { size: 24, py: 0.5 },
  goldProng: { size: 44, py: 0.2 },
  goldProngBack: { size: 44, py: 0.2 },
  magnetHub: { size: 30, py: 0.5 },
  northProng: { size: 44, py: 0.2 },
  southProng: { size: 44, py: 0.2 },
  coreHub: { size: 44, py: 0.5 },
  harpoon: { size: 84, py: 0.58 },
  harpoonGun: { size: 72, py: 0.3 },
  drillBit0: { size: 48, py: 0.62 },
  drillBit1: { size: 48, py: 0.62 },
  drillBit2: { size: 48, py: 0.62 },
  drillBit3: { size: 48, py: 0.62 },
  drillMotor: { size: 48, py: 0.62 },
  krakenTip: { size: 44, py: 0.3 },
  wormHead: { size: 60, py: 0.5 },
  wormTeeth: { size: 60, py: 0.5 },
  discOuter: { size: 84, py: 0.5 },
  discInner: { size: 60, py: 0.5 },
  holeCore: { size: 40, py: 0.5 },
  swirl: { size: 200, py: 0.5 },
  phoenixBody: { size: 72, py: 0.6 },
  phoenixWing: { size: 80, py: 0.5 }, // the shoulder is in the middle; it reaches right
  phoenixTail: { size: 72, py: 0.9 },
  pebble0: { size: 20, py: 0.5 },
  pebble1: { size: 20, py: 0.5 },
  pebble2: { size: 20, py: 0.5 },
} as const;
export type Head = keyof typeof HEADS;

export const pieceKey = (p: Piece): string => `hook:piece:${p}`;
export const headKey = (h: Head): string => `hook:${h}`;

const STEEL = ["#f4f8fa", "#a9b6be", "#5a6871", "#343e45"] as const;
const GOLDEN = ["#fffbd2", "#ffd84f", "#d9940f", "#8a5204"] as const;
const NORTH = ["#ffb4a4", "#ee3b34", "#a8161c", "#640a10"] as const;
const SOUTH = ["#b5d6ff", "#3f7ff0", "#1c479f", "#0f2860"] as const;
type Metal = readonly [string, string, string, string];

function outlined(ctx: Ctx, path: Path2D, style: string | CanvasGradient, line = 2.2): void {
  ctx.lineJoin = "round";
  ctx.lineWidth = line;
  ctx.strokeStyle = LINE;
  ctx.stroke(path);
  ctx.fillStyle = style;
  ctx.fill(path);
}

const circle = (x: number, y: number, r: number): Path2D => {
  const p = new Path2D();
  p.arc(x, y, r, 0, Math.PI * 2);
  return p;
};

// --- Rope pieces: x runs across (0 in the middle), y along -------------------------------------

function ropePiece(ctx: Ctx, h: number): void {
  const w = 5;
  ctx.fillStyle = "#3a2314";
  ctx.fillRect(-w / 2 - 1, -h / 2, w + 2, h);
  ctx.fillStyle = ramp(ctx, -w / 2, 0, w / 2, 0, "#8d6a42", "#e2c08c", "#a97f4e", "#6b4a2a");
  ctx.fillRect(-w / 2, -h / 2, w, h);
  // Twisted strands; the pattern repeats every 6 so pieces join up
  ctx.save();
  ctx.beginPath();
  ctx.rect(-w / 2, -h / 2, w, h);
  ctx.clip();
  ctx.strokeStyle = "rgba(74,44,20,0.75)";
  ctx.lineWidth = 1;
  for (let y = -12; y <= 12; y += 6) {
    ctx.beginPath();
    ctx.moveTo(-w / 2 - 1, y + 2.4);
    ctx.quadraticCurveTo(0, y + 1.5, w / 2 + 1, y - 2.4);
    ctx.stroke();
  }
  ctx.restore();
}

function linkPiece(ctx: Ctx, metal: Metal, side: boolean): void {
  const style = ramp(ctx, -4, -6, 4, 6, ...metal);
  ctx.lineCap = "round";
  for (const [w, s] of [[side ? 4.6 : 4.4, LINE], [side ? 2.8 : 2.3, style]] as const) {
    ctx.strokeStyle = s;
    ctx.lineWidth = w;
    ctx.beginPath();
    if (side) {
      ctx.moveTo(0, -4.4);
      ctx.lineTo(0, 4.4);
    } else {
      ctx.ellipse(0, 0, 3.6, 5.2, 0, 0, Math.PI * 2);
    }
    ctx.stroke();
  }
}

function glowPiece(ctx: Ctx, h: number, outer: string, core: string): void {
  const g = ctx.createLinearGradient(-10, 0, 10, 0);
  g.addColorStop(0, outer.replace("A", "0"));
  g.addColorStop(0.35, outer.replace("A", "0.35"));
  g.addColorStop(0.5, core);
  g.addColorStop(0.65, outer.replace("A", "0.35"));
  g.addColorStop(1, outer.replace("A", "0"));
  ctx.fillStyle = g;
  ctx.fillRect(-10, -h / 2, 20, h);
}

function tentaclePiece(ctx: Ctx, h: number, sucker: boolean): void {
  const r = 9;
  ctx.fillStyle = "#3b0f2c";
  ctx.fillRect(-r - 1.3, -h / 2, r * 2 + 2.6, h);
  ctx.fillStyle = ramp(ctx, -r, 0, r, 0, "#7c2457", "#c64a86", "#a5316c", "#5a1741");
  ctx.fillRect(-r, -h / 2, r * 2, h);
  ctx.fillStyle = "rgba(255,200,225,0.35)";
  ctx.fillRect(-r * 0.5, -h / 2, 2.2, h);
  if (!sucker) return;
  ctx.fillStyle = "#6d1c4b";
  ctx.beginPath();
  ctx.ellipse(r - 3.4, 0, 3.8, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffd0e2";
  ctx.beginPath();
  ctx.ellipse(r - 3.2, 0, 3, 2.7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#c7628f";
  ctx.beginPath();
  ctx.ellipse(r - 3, 0, 1.3, 1.2, 0, 0, Math.PI * 2);
  ctx.fill();
}

function wormPiece(ctx: Ctx): void {
  const seg = new Path2D();
  seg.roundRect(-10, -5.6, 20, 11.2, 5);
  outlined(ctx, seg, ramp(ctx, -10, 0, 10, 0, "#9c7440", "#ebcb92", "#c99f61", "#7d5a2e"), 2);
  ctx.fillStyle = ramp(ctx, 0, -6, 0, 6, "rgba(255,240,205,0.5)", "rgba(255,240,205,0)", "rgba(80,48,16,0.55)");
  ctx.fill(seg);
}

// --- Claws -----------------------------------------------------------------------------------

/** One prong, curving out to the right and back in to a point. `poles`: colored metal with a steel tip. */
function prong(ctx: Ctx, metal: Metal, tip: Metal = metal): void {
  const shape = new Path2D("M-3 -1 Q8 -3 12.6 6 Q16 14 8.5 23.5 Q6 27 1.8 27.8 Q5.8 22 6.4 17 Q7 10.5 3 7 Q0 4.6 -3 4 Z");
  outlined(ctx, shape, ramp(ctx, 2, 0, 14, 16, metal[0], metal[1], metal[2], metal[3]), 2.6);
  if (tip !== metal) {
    ctx.save();
    ctx.clip(shape);
    ctx.fillStyle = ramp(ctx, 2, 16, 12, 24, tip[0], tip[1], tip[2]);
    ctx.fillRect(-4, 16.5, 24, 14);
    ctx.fillStyle = LINE;
    ctx.fillRect(-4, 15.7, 24, 1.1);
    ctx.restore();
  }
  // Light along the outer edge
  ctx.strokeStyle = shade("#ffffff", 0, 0.75);
  ctx.lineWidth = 1.3;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(3, 0.6);
  ctx.quadraticCurveTo(9.8, 1, 11.8, 8);
  ctx.stroke();
}

/** The third prong, pointing away from the viewer. */
function prongBack(ctx: Ctx, metal: Metal): void {
  outlined(ctx, new Path2D("M-3.4 0 H3.4 L2.8 13 Q2 19 0 22 Q-2 19 -2.8 13 Z"), ramp(ctx, -3, 0, 3, 0, metal[2], metal[1], metal[3]), 2.2);
}

function hub(ctx: Ctx, metal: Metal, r = 7.2): void {
  // Eye the rope is tied to
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, -r - 0.5, 2.6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = metal[1];
  ctx.lineWidth = 2;
  ctx.stroke();
  const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, 0.5, 0, 0, r * 1.05);
  metal.forEach((c, i) => g.addColorStop([0, 0.4, 0.85, 1][i], c));
  outlined(ctx, circle(0, 0, r), g, 2.6);
  ctx.fillStyle = "rgba(20,14,10,0.7)";
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.beginPath();
  ctx.ellipse(-r * 0.4, -r * 0.45, r * 0.26, r * 0.16, -0.7, 0, Math.PI * 2);
  ctx.fill();
}

/** Copper windings around the hub: the magnet's coil. */
function coil(ctx: Ctx, r: number, w: number): void {
  for (let i = 0; i < 4; i++) {
    const y = -r + 2.2 + i * ((r * 2 - 4.4) / 3);
    const half = Math.sqrt(Math.max(0, r * r - y * y)) + w;
    ctx.lineCap = "round";
    for (const [width, style] of [[4.4, LINE], [2.9, ramp(ctx, -half, 0, half, 0, "#8a3f14", "#ffb46a", "#d9742c", "#7a3510")]] as const) {
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(-half, y);
      ctx.quadraticCurveTo(0, y + 2.2, half, y);
      ctx.stroke();
    }
  }
}

function magnetHub(ctx: Ctx): void {
  hub(ctx, STEEL, 8.6);
  coil(ctx, 8, 0.6);
}

/** Magnetron: a caged, glowing core. */
function coreHub(ctx: Ctx): void {
  glow(ctx, 0, 0, 21, "rgba(90,190,255,0.75)", 0.2);
  hub(ctx, STEEL, 11);
  coil(ctx, 10.5, 1);
  const g = ctx.createRadialGradient(-1.5, -1.5, 0, 0, 0, 6.6);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.45, "#a8ecff");
  g.addColorStop(1, "#2e8dff");
  outlined(ctx, circle(0, 0, 6.2), g, 2);
}

// --- Forms -----------------------------------------------------------------------------------

function drillBit(ctx: Ctx, phase: number): void {
  const cone = new Path2D("M-12 -14 H12 Q8 4 0 15 Q-8 4 -12 -14 Z");
  outlined(ctx, cone, ramp(ctx, -12, 0, 12, 0, "#6e7b83", "#f2f6f8", "#a5b2ba", "#4b575f"), 2.6);
  ctx.save();
  ctx.clip(cone);
  // Flutes winding down to the point; a full turn takes 4 frames
  for (let k = -1; k < 5; k++) {
    const y = -14 + (k + phase) * 8;
    ctx.fillStyle = "rgba(38,48,56,0.85)";
    ctx.beginPath();
    ctx.moveTo(-14, y);
    ctx.quadraticCurveTo(0, y + 8, 14, y + 3);
    ctx.lineTo(14, y + 6);
    ctx.quadraticCurveTo(0, y + 11, -14, y + 2.4);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-14, y + 3.2);
    ctx.quadraticCurveTo(0, y + 11.8, 14, y + 6.8);
    ctx.stroke();
  }
  ctx.fillStyle = ramp(ctx, -12, 0, 12, 0, "rgba(0,0,0,0.3)", "rgba(255,255,255,0.12)", "rgba(0,0,0,0.38)");
  ctx.fillRect(-14, -16, 28, 34);
  ctx.restore();
}

/** A whaler's harpoon: a wooden shaft bound with cord, and a barbed steel head. */
function harpoon(ctx: Ctx): void {
  const shaft = new Path2D("M-2.8 -40 H2.8 V6 H-2.8 Z");
  outlined(ctx, shaft, ramp(ctx, -3, 0, 3, 0, "#e0b070", "#b87a3c", "#8a5526", "#5f3716"), 2.4);
  ctx.strokeStyle = "#f3e2bd";
  ctx.lineWidth = 1.5;
  for (const y of [-34, -31, -28, -6, -3, 0]) {
    ctx.beginPath();
    ctx.moveTo(-2.8, y + 1);
    ctx.lineTo(2.8, y - 1);
    ctx.stroke();
  }
  const socket = new Path2D("M-4.4 2 H4.4 L3.2 13 H-3.2 Z");
  outlined(ctx, socket, ramp(ctx, -4, 0, 4, 0, GOLDEN[0], GOLDEN[1], GOLDEN[2], GOLDEN[3]), 2.2);
  const head = new Path2D("M0 33 L10.5 13.5 L14.5 5 L4 11 H-4 L-14.5 5 L-10.5 13.5 Z");
  outlined(ctx, head, ramp(ctx, -12, 6, 12, 24, STEEL[0], STEEL[1], STEEL[2], STEEL[3]), 2.6);
  ctx.save();
  ctx.clip(head);
  ctx.fillStyle = "rgba(20,28,34,0.35)"; // the far side of the ridge
  ctx.fillRect(0, 0, 20, 36);
  ctx.restore();
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.lineWidth = 1.3;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-1.8, 27);
  ctx.lineTo(-9.4, 13);
  ctx.stroke();
}

/** The gun it's shot from, mounted on the winch: a stubby brass barrel, muzzle down. */
function harpoonGun(ctx: Ctx): void {
  const barrel = new Path2D("M-9 -14 Q-9 -19 0 -19 Q9 -19 9 -14 L7.4 26 H-7.4 Z");
  outlined(ctx, barrel, ramp(ctx, -9, 0, 9, 0, "#8a5204", "#ffe48a", "#d9940f", "#7a4703"), 2.8);
  for (const [y, w] of [[-8, 9.6], [8, 9]] as const) {
    const band = new Path2D();
    band.roundRect(-w, y, w * 2, 5, 1.6);
    outlined(ctx, band, ramp(ctx, -w, 0, w, 0, STEEL[3], STEEL[0], STEEL[1], STEEL[3]), 2);
  }
  const muzzle = new Path2D();
  muzzle.roundRect(-10.5, 24, 21, 7, 2.4);
  outlined(ctx, muzzle, ramp(ctx, -10, 0, 10, 0, "#8a5204", "#ffe48a", "#d9940f", "#7a4703"), 2.6);
}

function drillMotor(ctx: Ctx): void {
  const body = new Path2D();
  body.roundRect(-9, -28, 18, 13, 3);
  outlined(ctx, body, ramp(ctx, -9, 0, 9, 0, "#c26a14", "#ffc14d", "#f0951f", "#8a4708"), 2.4);
  const collar = new Path2D();
  collar.roundRect(-13, -18, 26, 6, 2);
  outlined(ctx, collar, ramp(ctx, -13, 0, 13, 0, "#59656d", "#dbe3e7", "#6d7a82"), 2.2);
  ctx.fillStyle = LINE;
  for (const x of [-5, 0, 5]) ctx.fillRect(x - 0.8, -26, 1.6, 6);
}

function krakenTip(ctx: Ctx): void {
  // The end of the tentacle, curling back on itself
  const curl: [number, number, number][] = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const a = -Math.PI / 2 + t * Math.PI * 1.75;
    const r = 9.5 * (1 - t * 0.55);
    curl.push([2.2 + Math.cos(a) * r - 3.4, 7.5 + Math.sin(a) * r + 2, 5.6 * (1 - t) + 1.6]);
  }
  curl.unshift([-1, -6, 6.4], [-1.2, -3, 6.2]);
  for (const [grow, style] of [[1.3, "#3b0f2c"], [0, "#b03a74"]] as const) {
    ctx.fillStyle = style;
    for (const [x, y, r] of curl) {
      ctx.beginPath();
      ctx.arc(x, y, r + grow, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = "rgba(255,190,220,0.4)";
  for (const [x, y, r] of curl) {
    ctx.beginPath();
    ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 5; i < curl.length - 6; i += 7) {
    const [x, y, r] = curl[i];
    const inward = Math.atan2(9.5 - y, -1.2 - x);
    ctx.fillStyle = "#ffd0e2";
    ctx.beginPath();
    ctx.arc(x + Math.cos(inward) * r * 0.55, y + Math.sin(inward) * r * 0.55, Math.max(1, r * 0.36), 0, Math.PI * 2);
    ctx.fill();
  }
}

function wormHead(ctx: Ctx): void {
  const g = ctx.createRadialGradient(-5, -6, 2, 0, 0, 20);
  g.addColorStop(0, "#ffe9bd");
  g.addColorStop(0.55, "#d3a864");
  g.addColorStop(1, "#84602f");
  // Three thick jaws around the mouth
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI * 2) / 3 + Math.PI / 6);
    outlined(ctx, new Path2D("M-11 -6 Q-10 -21 0 -21.5 Q10 -21 11 -6 Z"), g, 2.4);
    ctx.restore();
  }
  outlined(ctx, circle(0, 0, 14.5), g, 2.2);
  const throat = ctx.createRadialGradient(0, 0, 1, 0, 0, 12);
  throat.addColorStop(0, "#120403");
  throat.addColorStop(0.55, "#4a1310");
  throat.addColorStop(1, "#a8443a");
  outlined(ctx, circle(0, 0, 11.6), throat, 1.6);
}

function wormTeeth(ctx: Ctx): void {
  for (const [n, r, size] of [[12, 11.4, 5.6], [8, 7.2, 3.8]]) {
    for (let i = 0; i < n; i++) {
      ctx.save();
      ctx.rotate((i / n) * Math.PI * 2 + (n === 8 ? 0.2 : 0));
      fillPoly(ctx, [[-1.9, -r], [1.9, -r], [0, -r + size]], ramp(ctx, 0, -r, 0, -r + size, "#d9c49a", "#fffdf2"));
      ctx.restore();
    }
  }
}

/** A disc of light streaks around a hole; spun by the scene. */
function disc(ctx: Ctx, seed: number, r0: number, r1: number, colors: string[]): void {
  const rand = seeded(seed);
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";
  for (let i = 0; i < 90; i++) {
    const t = rand();
    const r = r0 + (r1 - r0) * t * t;
    const a = rand() * Math.PI * 2;
    ctx.strokeStyle = colors[Math.floor(rand() * colors.length)].replace("A", (0.55 * (1 - t) + 0.08).toFixed(2));
    ctx.lineWidth = 0.7 + rand() * 1.8;
    ctx.beginPath();
    for (let k = 0; k <= 12; k++) {
      const b = a + (k / 12) * (0.5 + rand() * 0.02 + t);
      const d = r * (1 + (k / 12) * 0.12);
      ctx.lineTo(Math.cos(b) * d, Math.sin(b) * d);
    }
    ctx.stroke();
  }
}

function holeCore(ctx: Ctx): void {
  glow(ctx, 0, 0, 19, "rgba(255,170,90,0.7)", 0.45);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 10.5);
  g.addColorStop(0, "#000000");
  g.addColorStop(0.78, "#05000c");
  g.addColorStop(1, "#1b0633");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#ffe6bd";
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

/** Spiral arms drifting into the middle: shows how far a pull reaches (edge at 0.96 of the texture). */
function swirl(ctx: Ctx): void {
  const R = 96;
  const ARMS = 6;
  for (let arm = 0; arm < ARMS; arm++) {
    // Each arm a tapering blade, faint at both ends
    const edge = (t: number, side: number): [number, number] => {
      const a = (arm / ARMS) * Math.PI * 2 + t * 2.6 + side * 0.16 * Math.sin(Math.PI * t);
      const r = R * (0.1 + 0.86 * t);
      return [Math.cos(a) * r, Math.sin(a) * r];
    };
    const outline: [number, number][] = [];
    for (let k = 0; k <= 30; k++) outline.push(edge(k / 30, 1));
    for (let k = 30; k >= 0; k--) outline.push(edge(k / 30, -1));
    const light = ctx.createRadialGradient(0, 0, R * 0.1, 0, 0, R * 0.96);
    light.addColorStop(0, "rgba(255,255,255,0)");
    light.addColorStop(0.45, "rgba(255,255,255,0.34)");
    light.addColorStop(1, "rgba(255,255,255,0.04)");
    fillPoly(ctx, outline, light);
  }
  const edge = ctx.createRadialGradient(0, 0, R * 0.84, 0, 0, R);
  edge.addColorStop(0, "rgba(255,255,255,0)");
  edge.addColorStop(0.85, "rgba(255,255,255,0.28)");
  edge.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = edge;
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, Math.PI * 2);
  ctx.fill();
}

const FLAME = ["#fff6bd", "#ffc93a", "#ff7a1c", "#c92f12"] as const;

/** The firebird diving: head and beak down, chest behind. */
function phoenixBody(ctx: Ctx): void {
  // Talons tucked against the belly
  for (const s of [-1, 1]) outlined(ctx, new Path2D(`M${s * 5} -4 Q${s * 13} 2 ${s * 9} 11 Q${s * 7} 5 ${s * 2} 3 Z`), ramp(ctx, 0, -4, 0, 11, "#ffd76a", "#b86a0c"), 1.6);
  const chest = new Path2D("M0 -26 Q13 -20 12 -6 Q11 6 0 9 Q-11 6 -12 -6 Q-13 -20 0 -26 Z");
  outlined(ctx, chest, ramp(ctx, 0, -26, 0, 9, "#c92f12", "#ff7a1c", "#ffc93a"), 2.2);
  ctx.save();
  ctx.clip(chest);
  ctx.strokeStyle = "rgba(255,246,190,0.75)";
  ctx.lineWidth = 1.4;
  for (let row = 0; row < 4; row++) for (let i = -2; i <= 2; i++) ctx.stroke(new Path2D(`M${i * 6 + (row % 2) * 3 - 3} ${-18 + row * 6} q3 4 6 0`));
  ctx.restore();
  // Crest feathers streaming back from the head
  for (const [x, turn] of [[-4, 0.5], [4, -0.5], [0, 0]]) {
    ctx.save();
    ctx.translate(x, 6);
    ctx.rotate(turn);
    outlined(ctx, new Path2D("M-2.6 0 Q-4.6 -10 0 -17 Q4.6 -10 2.6 0 Z"), ramp(ctx, 0, -17, 0, 0, ...FLAME), 1.5);
    ctx.restore();
  }
  outlined(ctx, circle(0, 11, 8.4), ramp(ctx, 0, 2, 0, 20, "#ff8a26", "#ffd24a", "#fff3b0"), 2);
  outlined(ctx, new Path2D("M-4.6 15.5 Q0 13 4.6 15.5 Q3 22 0 26.5 Q-3 22 -4.6 15.5 Z"), ramp(ctx, -4, 0, 4, 0, "#8c4a08", "#f2a21c", "#8c4a08"), 1.6);
  for (const s of [-1, 1]) {
    ctx.fillStyle = LINE;
    ctx.beginPath();
    ctx.ellipse(s * 4.4, 11.5, 1.9, 2.5, s * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(s * 4.1, 10.7, 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The right wing, spread: long feathers from red at the shoulder to white-hot tips. */
function phoenixWing(ctx: Ctx): void {
  const feather = (angle: number, length: number, width: number): void => {
    ctx.save();
    ctx.rotate(angle);
    outlined(ctx, new Path2D(`M0 ${-width} Q${length * 0.6} ${-width * 1.5} ${length} 0 Q${length * 0.6} ${width * 1.1} 0 ${width} Z`), ramp(ctx, 0, 0, length, 0, "#c92f12", "#ff7a1c", "#ffc93a", "#fff6bd"), 1.7);
    ctx.restore();
  };
  for (let i = 0; i < 6; i++) feather(-1.05 + i * 0.24, 37 - Math.abs(i - 1.5) * 2.4, 3.6);
  for (let i = 0; i < 4; i++) feather(-0.85 + i * 0.26, 21, 3.4);
  outlined(ctx, new Path2D("M-4 5 Q-3 -9 14 -16 Q12 -6 6 4 Q0 9 -4 5 Z"), ramp(ctx, 0, -14, 6, 6, "#ff8a26", "#c92f12"), 1.8);
}

function phoenixTail(ctx: Ctx): void {
  for (const [turn, length] of [[-0.42, 44], [0.42, 44], [-0.2, 54], [0.2, 54], [0, 60]]) {
    ctx.save();
    ctx.rotate(turn);
    outlined(ctx, new Path2D(`M-3 0 Q-7 ${-length * 0.7} 0 ${-length} Q7 ${-length * 0.7} 3 0 Z`), ramp(ctx, 0, -length, 0, 0, "#fff6bd", "#ffb12c", "#ef5a16", "#c92f12"), 1.6);
    outlined(ctx, new Path2D(`M0 ${-length + 3} q-3.4 6 0 11 q3.4 -5 0 -11 Z`), "#fff9d8", 0.9);
    ctx.restore();
  }
}

function pebble(ctx: Ctx, seed: number): void {
  const rand = seeded(seed);
  const pts = Array.from({ length: 7 }, (_, i): [number, number] => {
    const a = (i / 7) * Math.PI * 2;
    const r = 5.4 + rand() * 1.6;
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
  const path = new Path2D();
  pts.forEach(([x, y]) => path.lineTo(x, y));
  path.closePath();
  outlined(ctx, path, ramp(ctx, -5, -5, 5, 6, "#eef0ef", "#a5a09a", "#5f5852"), 2);
  fillPoly(ctx, pts.map(([x, y]): [number, number] => [x * 0.5 - 1.2, y * 0.5 - 1.4]), "rgba(255,255,255,0.4)");
}

/** Paint every piece and head in steps (does nothing the second time). */
const FIRE = ["rgba(255,190,90,A)", "rgba(255,120,60,A)", "rgba(255,235,190,A)"];
const VIOLET = ["rgba(190,90,255,A)", "rgba(110,80,255,A)", "rgba(240,170,255,A)", "rgba(255,150,120,A)"];

/** How each head is drawn (facing down, pivot at 0, 0); the icons use these too. */
export const HEAD_ART: Record<Head, (ctx: Ctx) => void> = {
  hub: (ctx) => hub(ctx, STEEL),
  prong: (ctx) => prong(ctx, STEEL),
  prongBack: (ctx) => prongBack(ctx, STEEL),
  goldHub: (ctx) => {
    hub(ctx, GOLDEN, 7.8);
    sparkle(ctx, -3, -3, 3.6);
  },
  goldProng: (ctx) => prong(ctx, GOLDEN),
  goldProngBack: (ctx) => prongBack(ctx, GOLDEN),
  magnetHub,
  northProng: (ctx) => prong(ctx, NORTH, STEEL),
  southProng: (ctx) => prong(ctx, SOUTH, STEEL),
  coreHub,
  drillBit0: (ctx) => drillBit(ctx, 0),
  drillBit1: (ctx) => drillBit(ctx, 0.25),
  drillBit2: (ctx) => drillBit(ctx, 0.5),
  drillBit3: (ctx) => drillBit(ctx, 0.75),
  harpoon,
  harpoonGun,
  drillMotor,
  krakenTip,
  wormHead,
  wormTeeth,
  discOuter: (ctx) => disc(ctx, 5, 13, 38, VIOLET),
  discInner: (ctx) => disc(ctx, 9, 11, 25, FIRE),
  holeCore,
  swirl,
  phoenixBody,
  phoenixWing,
  phoenixTail,
  pebble0: (ctx) => pebble(ctx, 3),
  pebble1: (ctx) => pebble(ctx, 14),
  pebble2: (ctx) => pebble(ctx, 27),
};

export function* paintHooks(scene: Phaser.Scene): Generator<void> {
  const pieces: Record<Piece, (ctx: Ctx, h: number) => void> = {
    rope: ropePiece,
    goldLink: (ctx) => linkPiece(ctx, GOLDEN, false),
    goldLinkSide: (ctx) => linkPiece(ctx, GOLDEN, true),
    ironLink: (ctx) => linkPiece(ctx, STEEL, false),
    ironLinkSide: (ctx) => linkPiece(ctx, STEEL, true),
    tether: (ctx, h) => glowPiece(ctx, h, "rgba(170,80,255,A)", "#f3dcff"),
    tentacle: (ctx, h) => tentaclePiece(ctx, h, false),
    tentacleSucker: (ctx, h) => tentaclePiece(ctx, h, true),
    worm: wormPiece,
    flame: (ctx, h) => glowPiece(ctx, h, "rgba(255,120,30,A)", "#fff3c0"),
    lightning: (ctx, h) => glowPiece(ctx, h, "rgba(80,170,255,A)", "#f2fbff"),
  };
  for (const piece of Object.keys(pieces) as Piece[]) {
    const { w, h } = PIECES[piece];
    paint(scene, pieceKey(piece), w * ART_SCALE, h * ART_SCALE, (ctx) => {
      ctx.scale(ART_SCALE, ART_SCALE);
      ctx.translate(w / 2, h / 2);
      pieces[piece](ctx, h);
    });
  }
  yield;
  for (const head of Object.keys(HEAD_ART) as Head[]) {
    const { size, py } = HEADS[head];
    paint(scene, headKey(head), size * ART_SCALE, size * ART_SCALE, (ctx) => {
      ctx.scale(ART_SCALE, ART_SCALE);
      ctx.translate(size / 2, size * py);
      HEAD_ART[head](ctx);
    });
    if (size > 50) yield;
  }
  yield;
}
