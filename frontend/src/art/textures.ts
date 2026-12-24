/**
 * Procedural art: every texture is painted once with the Canvas 2D API (gradients, soft shadows,
 * facets) and then reused as an image. No image files are needed.
 *
 * Textures are painted at ART_SCALE x size and shown at 1 / ART_SCALE, so they stay sharp when the
 * canvas is scaled up to fit a large window.
 */
import type Phaser from "phaser";
import type { Mineral } from "../game/types";
import { ART_SCALE, fillPoly, glow, hashString, oval, paint, polygon, ramp, rounded, seeded, shade, solid, sparkle, withShadow, type Ctx } from "./canvas";
import { drawIdol } from "./companionArt";

export { ART_SCALE } from "./canvas";

// --- Items -----------------------------------------------------------------------------------

const GOLD = "#f5c022";

/** Light comes from the top left everywhere: how much a surface facing (nx, ny) catches, -1 to 1. */
const facing = (nx: number, ny: number): number => -(nx * 0.55 + ny * 0.84);

/** A closed outline through the points with rounded corners (`round`: 0 sharp to 0.5 no straight edges left). */
function roundedPath(pts: [number, number][], round: number): Path2D {
  const n = pts.length;
  const path = new Path2D();
  const along = (i: number, t: number): [number, number] => {
    const [x, y] = pts[i % n];
    const [nx, ny] = pts[(i + 1) % n];
    return [x + (nx - x) * t, y + (ny - y) * t];
  };
  path.moveTo(...along(0, round));
  for (let i = 0; i < n; i++) {
    path.lineTo(...along(i, 1 - round));
    path.quadraticCurveTo(...pts[(i + 1) % n], ...along(i + 1, round));
  }
  path.closePath();
  return path;
}

/** A nugget: a smooth, lumpy piece of metal with soft planes, dents and a bright glint. */
export function drawNugget(ctx: Ctx, cx: number, cy: number, r: number, base: string, rand: () => number): void {
  const sides = 9;
  const turn = rand() * 6;
  const at = (i: number, d: number, dx = 0, dy = 0): [number, number] => {
    const a = turn + ((i + 0.16 * Math.sin(i * 2.7 + turn)) / sides) * Math.PI * 2;
    return [cx + dx + Math.cos(a) * r * d, cy + dy + Math.sin(a) * r * d * 0.95];
  };
  const wobble = Array.from({ length: sides }, (_, i) => 0.99 + 0.07 * Math.sin(i * 2.1 + turn) + (rand() - 0.5) * 0.13);
  const outer = wobble.map((d, i) => at(i, d));
  const ridge = wobble.map((d, i) => at(i, d * (0.5 + rand() * 0.16), -r * 0.08, -r * 0.1));
  const outline = roundedPath(outer, 0.42);
  const rich = shade(base, -0.02);
  withShadow(ctx, r, () => {
    ctx.strokeStyle = "#6f4304";
    ctx.lineWidth = Math.max(2, r * 0.13);
    ctx.stroke(outline);
    ctx.fillStyle = rich;
    ctx.fill(outline);
  });
  ctx.save();
  ctx.clip(outline);
  const all = ctx.createRadialGradient(cx - r * 0.38, cy - r * 0.45, r * 0.05, cx - r * 0.1, cy - r * 0.1, r * 1.15);
  all.addColorStop(0, shade(base, 0.62));
  all.addColorStop(0.4, shade(base, 0.12));
  all.addColorStop(0.75, shade(base, -0.12));
  all.addColorStop(1, "#a85f06");
  ctx.fillStyle = all;
  ctx.fillRect(cx - r * 1.3, cy - r * 1.3, r * 2.6, r * 2.6);
  // Planes around a raised middle; metal is smooth, so they only tint the light
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    const lit = facing((outer[i][0] + outer[j][0]) / 2 / r - cx / r, (outer[i][1] + outer[j][1]) / 2 / r - cy / r) + (rand() - 0.5) * 0.5;
    const plane = roundedPath([outer[i], outer[j], ridge[j], ridge[i]], 0.12);
    ctx.fillStyle = lit > 0 ? `rgba(255,246,190,${Math.min(0.5, lit * 0.5)})` : `rgba(150,78,0,${Math.min(0.42, -lit * 0.42)})`;
    ctx.fill(plane);
  }
  const middle = roundedPath(ridge, 0.3);
  ctx.fillStyle = ramp(ctx, cx - r * 0.5, cy - r * 0.5, cx + r * 0.4, cy + r * 0.45, "rgba(255,250,205,0.85)", "rgba(255,222,90,0.55)", "rgba(240,165,20,0.25)");
  ctx.fill(middle);
  ctx.strokeStyle = "rgba(255,255,225,0.5)";
  ctx.lineWidth = Math.max(0.8, r * 0.03);
  ctx.stroke(middle);
  // Dents: dark above, a lit lip below
  const first = rand() * 6;
  for (let i = 0; i < 3; i++) {
    const a = first + i * 2.1 + rand() * 0.6;
    const d = (0.3 + rand() * 0.38) * r;
    const size = r * (0.05 + rand() * 0.05);
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d;
    for (const [dy, style] of [[size * 0.45, "rgba(255,250,200,0.6)"], [0, "rgba(176,104,8,0.5)"]] as const) {
      ctx.fillStyle = style;
      ctx.beginPath();
      ctx.ellipse(x, y + dy, size * 1.5, size * 0.7, a, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Warm light bouncing back up from below
  ctx.strokeStyle = "rgba(255,190,70,0.6)";
  ctx.lineWidth = r * 0.12;
  ctx.save();
  ctx.translate(-r * 0.07, -r * 0.08);
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.98, Math.PI * 0.1, Math.PI * 0.6);
  ctx.stroke();
  ctx.restore();
  for (const [gx, gy, size] of [[-0.44, -0.5, 0.19], [-0.66, -0.18, 0.08]]) {
    ctx.save();
    ctx.translate(cx + gx * r, cy + gy * r);
    ctx.rotate(-0.72);
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    ctx.beginPath();
    ctx.ellipse(0, 0, r * size, r * size * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/** A rock: flat broken faces, lit from the top left, with cracks, chips and a little moss. */
export function drawRock(ctx: Ctx, cx: number, cy: number, r: number, base: string, rand: () => number): void {
  const sides = 9;
  const turn = rand() * 6;
  const point = (i: number, d: number, dx = 0, dy = 0): [number, number] => {
    const a = turn + ((i + 0.12 * Math.sin(i * 3.1)) / sides) * Math.PI * 2;
    return [cx + dx + Math.cos(a) * r * d, cy + dy + Math.sin(a) * r * d * 0.94];
  };
  const wobble = Array.from({ length: sides }, () => 0.84 + rand() * 0.17);
  const outer = wobble.map((d, i) => point(i, d));
  const inner = wobble.map((d, i) => point(i, d * (0.5 + 0.1 * rand()), -r * 0.08, -r * 0.13));
  const outline = roundedPath(outer, 0.18);
  withShadow(ctx, r, () => {
    ctx.fillStyle = shade(base, -0.72);
    ctx.lineWidth = Math.max(2, r * 0.1);
    ctx.strokeStyle = shade(base, -0.72);
    ctx.lineJoin = "round";
    ctx.stroke(outline);
    ctx.fill(outline);
  });
  ctx.save();
  ctx.clip(outline);
  ctx.fillStyle = base;
  ctx.fillRect(cx - r * 1.2, cy - r * 1.2, r * 2.4, r * 2.4);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    const mx = (outer[i][0] + outer[j][0]) / 2 - cx;
    const my = (outer[i][1] + outer[j][1]) / 2 - cy;
    const lit = facing(mx / r, my / r) + (rand() - 0.5) * 0.22;
    fillPoly(ctx, [outer[i], outer[j], inner[j], inner[i]], lit > 0 ? shade(base, lit * 0.42) : shade(base, lit * 0.68));
  }
  const top = ctx.createLinearGradient(cx - r * 0.5, cy - r * 0.6, cx + r * 0.4, cy + r * 0.4);
  top.addColorStop(0, shade(base, 0.42));
  top.addColorStop(1, shade(base, 0.02));
  fillPoly(ctx, inner, top);
  // Pits and grains
  for (let i = 0; i < 16 + r * 0.9; i++) {
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand()) * r * 0.95;
    const size = Math.max(0.7, r * (0.018 + rand() * 0.035));
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d;
    ctx.fillStyle = shade(base, -0.55, 0.5);
    ctx.beginPath();
    ctx.arc(x, y, size, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = shade(base, 0.5, 0.45);
    ctx.beginPath();
    ctx.arc(x + size * 0.5, y + size * 0.7, size * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Lit edges where the faces meet
  ctx.lineWidth = Math.max(0.8, r * 0.03);
  ctx.lineCap = "round";
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    const lit = facing((inner[i][0] - cx) / r, (inner[i][1] - cy) / r);
    ctx.strokeStyle = lit > 0 ? "rgba(255,255,255,0.4)" : "rgba(0,0,0,0.28)";
    ctx.beginPath();
    ctx.moveTo(...inner[i]);
    ctx.lineTo(...inner[j]);
    ctx.stroke();
  }
  // A crack: dark, with one lit lip
  let x = cx + (rand() - 0.2) * r * 0.5;
  let y = cy - r * 0.35 + rand() * r * 0.3;
  const crack: [number, number][] = [[x, y]];
  for (let k = 0; k < 4; k++) {
    x += (rand() - 0.45) * r * 0.42;
    y += r * (0.1 + rand() * 0.18);
    crack.push([x, y]);
  }
  for (const [dx, style, width] of [[r * 0.035, "rgba(255,255,255,0.28)", 0.04], [0, shade(base, -0.75, 0.9), 0.055]] as const) {
    ctx.strokeStyle = style;
    ctx.lineWidth = Math.max(0.9, r * width);
    ctx.beginPath();
    crack.forEach(([px, py]) => ctx.lineTo(px + dx, py + dx * 0.5));
    ctx.stroke();
  }
  ctx.restore();
}

/** A cut stone seen from above: a bright table in the middle, facets around it that flash light and dark. */
export function drawGem(ctx: Ctx, cx: number, cy: number, r: number, base: string, sides: number): void {
  const start = -Math.PI / 2 + Math.PI / sides;
  const outer = polygon(cx, cy, r, sides, start);
  const inner = polygon(cx, cy - r * 0.04, r * 0.55, sides, start);
  const mid = polygon(cx, cy, r * 0.86, sides, start + Math.PI / sides);
  glow(ctx, cx, cy, r * 1.55, shade(base, 0.2, 0.42), 0.25);
  withShadow(ctx, r, () => {
    fillPoly(ctx, polygon(cx, cy, r + Math.max(1, r * 0.09), sides, start), shade(base, -0.72));
  });
  fillPoly(ctx, outer, ramp(ctx, cx - r, cy - r, cx + r, cy + r, shade(base, 0.35), base, shade(base, -0.4)));
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    const lit = facing((mid[i][0] - cx) / r, (mid[i][1] - cy) / r);
    const flash = (i % 2 ? 0.16 : -0.1) + lit;
    const face = (t: number) => (t > 0 ? shade(base, Math.min(0.85, t * 0.75)) : shade(base, Math.max(-0.7, t * 0.6)));
    fillPoly(ctx, [outer[i], outer[j], mid[i]], face(flash + 0.2));
    fillPoly(ctx, [outer[i], mid[i], inner[i]], face(flash - 0.12));
    fillPoly(ctx, [outer[j], mid[i], inner[j]], face(flash + 0.05));
    fillPoly(ctx, [mid[i], inner[i], inner[j]], face(flash + 0.32));
  }
  fillPoly(ctx, inner, ramp(ctx, cx - r * 0.4, cy - r * 0.5, cx + r * 0.4, cy + r * 0.5, "#ffffff", shade(base, 0.55), shade(base, 0.05), shade(base, 0.45)));
  // A band of light across the table
  ctx.save();
  ctx.beginPath();
  inner.forEach(([x, y]) => ctx.lineTo(x, y));
  ctx.closePath();
  ctx.clip();
  fillPoly(ctx, [[cx - r * 0.6, cy + r * 0.1], [cx + r * 0.05, cy - r * 0.7], [cx + r * 0.25, cy - r * 0.7], [cx - r * 0.45, cy + r * 0.25]], "rgba(255,255,255,0.6)");
  ctx.restore();
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.lineWidth = Math.max(0.8, r * 0.045);
  ctx.beginPath();
  inner.forEach(([x, y]) => ctx.lineTo(x, y));
  ctx.closePath();
  ctx.stroke();
  sparkle(ctx, cx - r * 0.52, cy - r * 0.55, r * 0.5);
}

/** The classic diamond, seen from the side: a flat crown over a deep point. */
export function drawDiamond(ctx: Ctx, cx: number, cy: number, r: number, base: string): void {
  const top = cy - r * 0.72;
  const belt = cy - r * 0.2;
  const tip: [number, number] = [cx, cy + r * 1.02];
  const table = [-0.58, -0.2, 0.2, 0.58].map((x): [number, number] => [cx + x * r, top]);
  const girdle = [-1.08, -0.5, 0, 0.5, 1.08].map((x): [number, number] => [cx + x * r, belt]);
  glow(ctx, cx, cy, r * 1.6, shade(base, 0.2, 0.5), 0.25);
  withShadow(ctx, r, () => {
    ctx.lineJoin = "round";
    ctx.strokeStyle = shade(base, -0.7);
    ctx.lineWidth = Math.max(2, r * 0.2);
    ctx.beginPath();
    [table[0], table[3], girdle[4], tip, girdle[0]].forEach(([x, y]) => ctx.lineTo(x, y));
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = base;
    ctx.fill();
  });
  // Crown: triangles pointing up and down between the table and the girdle
  fillPoly(ctx, [table[0], girdle[0], girdle[1]], shade(base, 0.3));
  fillPoly(ctx, [table[0], table[1], girdle[1]], "#ffffff");
  fillPoly(ctx, [table[1], girdle[1], girdle[2]], shade(base, 0.45));
  fillPoly(ctx, [table[1], table[2], girdle[2]], shade(base, 0.8));
  fillPoly(ctx, [table[2], girdle[2], girdle[3]], shade(base, 0.2));
  fillPoly(ctx, [table[2], table[3], girdle[3]], shade(base, 0.55));
  fillPoly(ctx, [table[3], girdle[3], girdle[4]], shade(base, -0.18));
  // Pavilion: down to the point
  fillPoly(ctx, [girdle[0], girdle[1], tip], shade(base, 0.12));
  fillPoly(ctx, [girdle[1], girdle[2], tip], shade(base, 0.62));
  fillPoly(ctx, [girdle[2], girdle[3], tip], shade(base, -0.05));
  fillPoly(ctx, [girdle[3], girdle[4], tip], shade(base, -0.38));
  ctx.strokeStyle = "rgba(255,255,255,0.8)";
  ctx.lineWidth = Math.max(0.7, r * 0.045);
  ctx.beginPath();
  girdle.forEach(([x, y]) => ctx.lineTo(x, y));
  ctx.stroke();
  sparkle(ctx, cx - r * 0.42, cy - r * 0.55, r * 0.55);
}

export function drawChest(ctx: Ctx, cx: number, cy: number, r: number): void {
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

export function drawBarrel(ctx: Ctx, cx: number, cy: number, r: number, base: string): void {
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
  if (withGem) drawDiamond(ctx, cx + bw * 0.35, cy - bh * 0.95, r * 0.5, "#9ff3ff");
}

export function drawSnake(ctx: Ctx, cx: number, cy: number, r: number, base: string): void {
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

export function drawCrystalCluster(ctx: Ctx, cx: number, cy: number, r: number, base: string): void {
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
        return drawDiamond(ctx, c, c, r * 1.2, mineral.color);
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
      case "idol":
        return drawIdol(ctx, c, c, r);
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

/** Bounty Board: a "wanted" poster on a nail. */
export function drawPoster(ctx: Ctx): void {
  solid(ctx, new Path2D("M5 7 L35 5 L36 27 L30 38 L26 31 L21 40 L16 32 L10 37 L5 28 Z"), ramp(ctx, 0, 4, 0, 38, "#fff4d2", "#ecd29a", "#c79a5a"), 2);
  ctx.fillStyle = "#8c1f1a";
  ctx.font = '900 7px Georgia, "Times New Roman", serif';
  ctx.textAlign = "center";
  ctx.fillText("WANTED", 20.5, 14, 27);
  ctx.fillStyle = "#3b2410";
  ctx.font = '900 15px Georgia, "Times New Roman", serif';
  ctx.fillText("$$$", 20.5, 28, 26);
  solid(ctx, oval(20.5, 6, 2.2, 2.2), "#b8c2c8", 1.2);
}

/** A pickaxe, its middle at (0, 0). */
export function drawPickaxe(ctx: Ctx): void {
  ctx.save();
  ctx.rotate(Math.PI / 4);
  solid(ctx, rounded(-2.6, -18, 5.2, 42, 2), ramp(ctx, -3, 0, 3, 0, "#c98f52", "#8a5a2c", "#5a3816"), 2);
  solid(ctx, new Path2D("M-24 -8 Q-14 -22 0 -22 Q14 -22 24 -8 Q12 -14 5 -13.5 L-5 -13.5 Q-12 -14 -24 -8 Z"), ramp(ctx, 0, -22, 0, -9, "#f4f8fa", "#a9b6be", "#4f5c64"), 2.2);
  ctx.restore();
}

// --- Effects and icons -----------------------------------------------------------------------

export function effectTextures(scene: Phaser.Scene): void {
  paint(scene, "fx:poster", 40 * ART_SCALE, 44 * ART_SCALE, (ctx) => {
    ctx.scale(ART_SCALE, ART_SCALE);
    drawPoster(ctx);
  });
  paint(scene, "fx:pickaxe", 60 * ART_SCALE, 60 * ART_SCALE, (ctx) => {
    ctx.scale(ART_SCALE, ART_SCALE);
    ctx.translate(30, 30);
    drawPickaxe(ctx);
  });
  // Light creeping in from the edges of the screen (stretched over all of it)
  paint(scene, "fx:edge", 208, 117, (ctx) => {
    ctx.scale(208 / 117, 1);
    const g = ctx.createRadialGradient(58.5, 58.5, 44, 58.5, 58.5, 84);
    for (const [at, alpha] of [[0, 0], [0.35, 0.12], [0.7, 0.5], [1, 0.9]]) g.addColorStop(at, `rgba(255,255,255,${alpha})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 117, 117);
  });
  paint(scene, "fx:spark", 48, 48, (ctx) => sparkle(ctx, 24, 24, 22));
  paint(scene, "fx:dust", 32, 32, (ctx) => glow(ctx, 16, 16, 16, "rgba(255,255,255,0.9)"));
  paint(scene, "fx:glow", 64, 64, (ctx) => {
    glow(ctx, 32, 32, 32, "rgba(255,255,255,0.55)");
    glow(ctx, 32, 32, 15, "rgba(255,255,255,0.9)", 0.2);
  });
  // 60 px in radius, with a soft inner edge
  paint(scene, "fx:ring", 128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 40, 64, 64, 62);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.72, "rgba(255,255,255,0.12)");
    g.addColorStop(0.92, "rgba(255,255,255,1)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
  paint(scene, "fx:rays", 256, 256, (ctx) => {
    ctx.translate(128, 128);
    for (let i = 0; i < 14; i++) {
      ctx.save();
      ctx.rotate((i / 14) * Math.PI * 2);
      const long = i % 2 ? 100 : 126;
      const g = ctx.createLinearGradient(0, 0, long, 0);
      g.addColorStop(0, "rgba(255,255,255,0.75)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      fillPoly(ctx, [[4, -1.5], [long, -14], [long, 14], [4, 1.5]], g);
      ctx.restore();
    }
    glow(ctx, 0, 0, 60, "rgba(255,255,255,0.6)");
  });
  // A lumpy puff, lit from above
  paint(scene, "fx:smoke", 72, 72, (ctx) => {
    const rand = seeded(8);
    for (let i = 0; i < 9; i++) {
      const a = rand() * Math.PI * 2;
      const d = rand() * 15;
      const x = 36 + Math.cos(a) * d;
      const y = 36 + Math.sin(a) * d;
      glow(ctx, x, y + 2, 17 + rand() * 4, "rgba(120,110,105,0.4)", 0.3);
      glow(ctx, x - 2, y - 4, 12 + rand() * 4, "rgba(255,255,255,0.4)");
    }
  });
  // A chip of rock (tinted by whoever throws it)
  paint(scene, "fx:chip", 24, 24, (ctx) => {
    fillPoly(ctx, [[3, 13], [8, 3], [18, 5], [21, 14], [12, 21]], "rgba(20,12,6,0.8)");
    fillPoly(ctx, [[5, 13], [9, 5], [17, 6], [19, 13], [12, 19]], "#d8d8d8");
    fillPoly(ctx, [[7, 12], [10, 6], [15, 7], [12, 12]], "#ffffff");
  });
  // A bear's paw print
  paint(scene, "fx:paw", 48, 48, (ctx) => {
    ctx.fillStyle = "#ffffff";
    for (const [x, y, rx, ry, turn] of [[24, 31, 11, 9, 0], [9.5, 22, 4, 5.6, -0.5], [18, 13, 4.2, 6.2, -0.15], [30, 13, 4.2, 6.2, 0.15], [38.5, 22, 4, 5.6, 0.5]]) {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  // A stylish clock face, and its hand (turns around the texture's middle)
  paint(scene, "fx:clock", 128, 128, (ctx) => {
    ctx.translate(64, 64);
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 58, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, 47, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 60; i++) {
      ctx.save();
      ctx.rotate((i / 60) * Math.PI * 2);
      ctx.fillStyle = i % 5 ? "rgba(255,255,255,0.5)" : "rgba(255,255,255,1)";
      ctx.fillRect(i % 5 ? -0.6 : -1.8, -56, i % 5 ? 1.2 : 3.6, i % 5 ? 5 : 9);
      ctx.restore();
    }
    glow(ctx, 0, 0, 58, "rgba(255,255,255,0.14)", 0.7);
  });
  paint(scene, "fx:hand", 128, 128, (ctx) => {
    fillPoly(ctx, [[61.5, 70], [62.5, 24], [64, 18], [65.5, 24], [66.5, 70]], "#ffffff");
    glow(ctx, 64, 64, 6, "rgba(255,255,255,1)", 0.5);
  });
  paint(scene, "fx:coin", 60, 60, (ctx) => {
    const disc = (r: number, style: string | CanvasGradient) => {
      ctx.fillStyle = style;
      ctx.beginPath();
      ctx.arc(30, 30, r, 0, Math.PI * 2);
      ctx.fill();
    };
    disc(29, "#6b4300");
    disc(27, ramp(ctx, 10, 6, 50, 54, "#fff3b0", "#ffd23e", "#c98a0c"));
    disc(21.5, "#a86c00");
    disc(20, ramp(ctx, 14, 12, 46, 50, "#ffe17a", GOLD, "#dd9c14"));
    ctx.font = 'bold 28px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(255,248,205,0.9)";
    ctx.fillText("$", 30, 32.5);
    ctx.fillStyle = "#8a5400";
    ctx.fillText("$", 30, 31);
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.beginPath();
    ctx.ellipse(18, 15, 8, 3.6, -0.75, 0, Math.PI * 2);
    ctx.fill();
  });
}
