/**
 * The world behind everything: sky, hills and buildings above, layered earth below. The earth changes
 * with depth, so going down feels like going down. Painted in steps (see Slices), at the screen's own
 * sharpness, and kept for the whole visit.
 */
import type Phaser from "phaser";
import { GAME_HEIGHT, GAME_WIDTH } from "../config";
import { GROUND_Y } from "../game/layout";
import { sharpness } from "../ui/screen";
import { fillPoly, glow, grain, ramp, seeded, shade, type Ctx } from "./canvas";

const W = GAME_WIDTH;
const H = GAME_HEIGHT;
const G = GROUND_Y;
/** The grass hangs over the edge of the earth, so the earth's texture starts this far above the ground. */
const LIP = 14;
export const CLOUDS = 3;

/** What the earth is made of, from the grass down. */
interface Earth {
  soil: [string, string, string];
  /** Color of the stones and streaks in it. */
  stone: string;
  streak: string;
  /** Light glinting deep down: rgb of the glow, if there is any. */
  ember?: string;
}

const EARTHS: Earth[] = [
  { soil: ["#8a5c33", "#6a4226", "#321e0f"], stone: "#8d7355", streak: "#c79a63" }, // brown earth
  { soil: ["#8a5433", "#693824", "#2f170f"], stone: "#96705a", streak: "#d08a5c" }, // red clay
  { soil: ["#75543c", "#4f3b38", "#1f1820"], stone: "#7e7274", streak: "#a59aa8" }, // slate
  { soil: ["#6b4636", "#432a2c", "#170d12"], stone: "#735a5c", streak: "#a5685a", ember: "255,110,40" }, // near the fire
];
/** The first level of each kind of earth. */
const EARTH_FROM = [1, 6, 11, 16];

/** Which earth a level is dug in. */
export const earthOf = (level: number): number => EARTH_FROM.filter((from) => level >= from).length - 1;

const skyKey = "scenery:sky";
const hillsKey = "scenery:hills";
const cloudKey = (i: number) => `scenery:cloud:${i}`;
const earthKey = (earth: number) => `scenery:earth:${earth}`;

/** Where the earth's texture starts: its top is grass, hanging over the edge. */
export const EARTH_TOP = G - LIP;

/** Paints a texture `w` x `h` units large in steps; it appears once it's finished. */
function* paintLayer(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: Ctx) => Generator<void>): Generator<void> {
  if (scene.textures.exists(key)) return;
  const k = sharpness();
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * k);
  canvas.height = Math.ceil(h * k);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(canvas.width / w, canvas.height / h);
  yield* draw(ctx);
  if (!scene.textures.exists(key)) scene.textures.addCanvas(key, canvas);
}

/** The earth of this level as painted, to paint more onto. Call `paintScenery` first. */
export const plainEarth = (scene: Phaser.Scene, level: number): HTMLCanvasElement => scene.textures.get(earthKey(earthOf(level))).getSourceImage() as HTMLCanvasElement;

/** Everything `addScenery` needs for this level. */
export function* paintScenery(scene: Phaser.Scene, level: number): Generator<void> {
  yield* paintLayer(scene, skyKey, W, G + LIP, paintSky);
  for (let i = 0; i < CLOUDS; i++) yield* paintLayer(scene, cloudKey(i), 220, 70, (ctx) => paintCloud(ctx, i));
  yield* paintLayer(scene, hillsKey, W, G + LIP, paintHills);
  yield* paintLayer(scene, earthKey(earthOf(level)), W, H - G + LIP, (ctx) => paintEarth(ctx, EARTHS[earthOf(level)], earthOf(level)));
}

/**
 * Put the scenery into the scene, at depth 0 and in order: sky, drifting clouds, hills, earth.
 * `unit`: scene units per world unit (menus are laid out in larger ones). `ground`: a texture to use
 * for the earth, if this level has its own (see decor.ts).
 */
export function addScenery(scene: Phaser.Scene, level: number, unit = 1, ground = earthKey(earthOf(level))): void {
  for (const step of paintScenery(scene, level)) void step;
  const add = (key: string, x: number, y: number, w: number) => {
    const image = scene.add.image(x * unit, y * unit, key).setOrigin(0);
    return image.setScale((w * unit) / image.width);
  };
  add(skyKey, 0, 0, W);
  const rand = seeded(level * 31 + 7);
  for (let i = 0; i < 6; i++) {
    const size = 120 + rand() * 130;
    const far = 1 - (size - 120) / 130;
    const y = 4 + rand() * 78;
    const cloud = add(cloudKey(i % CLOUDS), 0, y, size).setAlpha(0.95 - 0.35 * far);
    // Drifting from one side to the other; the far ones slower
    const path = { at: rand() };
    scene.tweens.add({
      targets: path,
      at: path.at + 1,
      duration: (150 + 130 * far) * 1000,
      repeat: -1,
      onUpdate: () => cloud.setX(((path.at % 1) * (W + 260) - 260) * unit),
    });
    cloud.setX((path.at * (W + 260) - 260) * unit);
  }
  add(hillsKey, 0, 0, W);
  add(ground, 0, EARTH_TOP, W);
}

// --- Above ground ----------------------------------------------------------------------------

function* paintSky(ctx: Ctx): Generator<void> {
  const sky = ctx.createLinearGradient(0, 0, 0, G);
  sky.addColorStop(0, "#3d8ad0");
  sky.addColorStop(0.45, "#7dbdea");
  sky.addColorStop(0.8, "#c9e3ea");
  sky.addColorStop(1, "#fbe3b6");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, G + LIP);
  // The sun, low enough to light the hills, with faint rays
  const sx = W * 0.735;
  const sy = 62;
  glow(ctx, sx, sy, 330, "rgba(255,238,185,0.55)");
  ctx.save();
  ctx.translate(sx, sy);
  for (let i = 0; i < 14; i++) {
    ctx.rotate((Math.PI * 2) / 14);
    const ray = ctx.createLinearGradient(0, 0, 260, 0);
    ray.addColorStop(0, "rgba(255,248,215,0.2)");
    ray.addColorStop(1, "rgba(255,248,215,0)");
    fillPoly(ctx, [[22, -3], [260, i % 2 ? -22 : -13], [260, i % 2 ? 22 : 13], [22, 3]], ray);
  }
  ctx.restore();
  const disc = ctx.createRadialGradient(sx - 6, sy - 6, 2, sx, sy, 27);
  disc.addColorStop(0, "#fffef2");
  disc.addColorStop(0.7, "#fff0b8");
  disc.addColorStop(1, "#ffdf86");
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(sx, sy, 26, 0, Math.PI * 2);
  ctx.fill();
  yield;
}

function* paintCloud(ctx: Ctx, kind: number): Generator<void> {
  const rand = seeded(400 + kind);
  const puffs = Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    const r = 12 + 17 * Math.sin(t * Math.PI) * (0.7 + 0.5 * rand());
    return { x: 30 + t * 160, y: 46 - r * 0.45 - rand() * 4, r };
  });
  const puff = (dx: number, dy: number, grow: number, style: string | CanvasGradient) => {
    ctx.fillStyle = style;
    ctx.beginPath();
    for (const p of puffs) {
      ctx.moveTo(p.x + dx + p.r + grow, p.y + dy);
      ctx.arc(p.x + dx, p.y + dy, p.r + grow, 0, Math.PI * 2);
    }
    ctx.fill();
  };
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 220, 46);
  ctx.roundRect(14, 30, 192, 27, 13); // a flat, soft-cornered underside
  ctx.clip();
  puff(0, 0, 0, ramp(ctx, 0, 14, 0, 58, "#ffffff", "#f2f7fb", "#b9d0e2"));
  ctx.globalCompositeOperation = "source-atop";
  for (const p of puffs) glow(ctx, p.x - p.r * 0.2, p.y - p.r * 0.35, p.r * 0.9, "rgba(255,255,255,0.75)");
  ctx.restore();
  yield;
}

/** A mountain range: each peak has a sunny side (right, where the sun is) and a shaded one. */
function peaks(ctx: Ctx, rand: () => number, base: number, from: number, to: number, step: number, light: string, dark: string, snow: number): void {
  const ridge: [number, number][] = [];
  for (let x = -40; x <= W + 80; x += step * (0.6 + rand() * 0.8)) ridge.push([x, base - (from + rand() * (to - from))]);
  for (let i = 1; i < ridge.length - 1; i++) {
    const [x, y] = ridge[i];
    const left = (ridge[i - 1][0] + x) / 2 - step * 0.35;
    const right = (ridge[i + 1][0] + x) / 2 + step * 0.35;
    const foot = x + (rand() - 0.5) * step * 0.3;
    fillPoly(ctx, [[left, base], [x, y], [foot, base]], dark);
    fillPoly(ctx, [[foot, base], [x, y], [right, base]], light);
    if (snow > 0 && base - y > from + (to - from) * 0.35) {
      const cap = (base - y) * snow;
      const at = (side: number, t: number): [number, number] => [x + (side - x) * t * (cap / (base - y)), y + cap * t];
      fillPoly(ctx, [[x, y], at(left, 1), at(left, 0.72), at(foot, 1.05), at(right, 0.7), at(right, 1)], "rgba(255,255,255,0.82)");
      fillPoly(ctx, [[x, y], at(left, 1), at(left, 0.72), at(foot, 1.05)], "rgba(140,170,205,0.45)");
    }
  }
}

function hill(ctx: Ctx, base: number, amp: number, freq: number, phase: number, style: string | CanvasGradient): (x: number) => number {
  const top = (x: number) => base - amp * (0.5 + 0.5 * Math.sin(x * freq + phase)) - amp * 0.3 * Math.sin(x * freq * 2.7 + phase);
  ctx.fillStyle = style;
  ctx.beginPath();
  ctx.moveTo(0, G + 4);
  for (let x = 0; x <= W; x += 8) ctx.lineTo(x, top(x));
  ctx.lineTo(W, G + 4);
  ctx.closePath();
  ctx.fill();
  return top;
}

function pine(ctx: Ctx, x: number, y: number, h: number, dark: string, light: string): void {
  ctx.fillStyle = "#4a3320";
  ctx.fillRect(x - h * 0.04, y - h * 0.16, h * 0.08, h * 0.18);
  for (let k = 0; k < 3; k++) {
    const top = y - h + k * h * 0.24;
    const w = h * (0.17 + k * 0.075);
    const low = top + h * 0.4;
    fillPoly(ctx, [[x, top], [x - w, low], [x, low - h * 0.03]], dark);
    fillPoly(ctx, [[x, top], [x + w, low], [x, low - h * 0.03]], light);
  }
}

function planks(ctx: Ctx, x: number, y: number, w: number, h: number, base: string, rows: number): void {
  ctx.fillStyle = base;
  ctx.fillRect(x, y, w, h);
  for (let i = 0; i < rows; i++) {
    const py = y + (h * i) / rows;
    ctx.fillStyle = shade(base, i % 2 ? 0.08 : -0.08);
    ctx.fillRect(x, py, w, h / rows);
    ctx.fillStyle = shade(base, -0.5, 0.6);
    ctx.fillRect(x, py, w, 1);
  }
  ctx.fillStyle = "rgba(255,226,160,0.22)"; // the sunny side
  ctx.fillRect(x + w * 0.62, y, w * 0.38, h);
}

/** The miner's cabin, with a warm window and a stovepipe. */
function cabin(ctx: Ctx, x: number, y: number): void {
  ctx.fillStyle = "rgba(20,30,10,0.3)";
  ctx.beginPath();
  ctx.ellipse(x + 34, y + 1, 58, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#4b4f55";
  ctx.fillRect(x + 52, y - 74, 8, 26);
  ctx.fillStyle = "#33373c";
  ctx.fillRect(x + 49, y - 77, 14, 5);
  planks(ctx, x, y - 40, 72, 40, "#8a5a30", 6);
  // Door and window
  planks(ctx, x + 10, y - 27, 16, 27, "#5a3517", 3);
  ctx.fillStyle = "#ffd54f";
  ctx.fillRect(x + 23, y - 14, 2, 2);
  ctx.fillStyle = "#3f2612";
  ctx.fillRect(x + 38, y - 30, 22, 17);
  ctx.fillStyle = ramp(ctx, 0, y - 29, 0, y - 14, "#ffe9a3", "#ffbf55");
  ctx.fillRect(x + 40, y - 28, 18, 13);
  ctx.fillStyle = "#3f2612";
  ctx.fillRect(x + 48, y - 28, 2, 13);
  ctx.fillRect(x + 40, y - 22.5, 18, 2);
  // Roof
  fillPoly(ctx, [[x - 9, y - 38], [x + 16, y - 66], [x + 58, y - 66], [x + 81, y - 38]], "#6b3222");
  fillPoly(ctx, [[x + 40, y - 38], [x + 36, y - 66], [x + 58, y - 66], [x + 81, y - 38]], "#8c4630");
  ctx.strokeStyle = "rgba(40,14,8,0.5)";
  ctx.lineWidth = 1;
  for (let k = 1; k < 4; k++) {
    ctx.beginPath();
    ctx.moveTo(x - 9 + k * 6.3, y - 38 - k * 7);
    ctx.lineTo(x + 81 - k * 5.8, y - 38 - k * 7);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(255,240,200,0.55)";
  ctx.fillRect(x + 16, y - 67, 42, 1.5);
}

/** Two rails and a cart heaped with ore. */
function mineCart(ctx: Ctx, x: number, y: number): void {
  ctx.fillStyle = "#5d3f22";
  for (let i = 0; i < 9; i++) ctx.fillRect(x - 40 + i * 18, y - 3, 9, 4);
  ctx.fillStyle = "#8f979d";
  ctx.fillRect(x - 46, y - 5, 164, 2.5);
  const heap = seeded(77);
  for (let i = 0; i < 9; i++) {
    const px = x + 8 + i * 6.6;
    const r = 5 + heap() * 4;
    ctx.fillStyle = i % 3 === 1 ? "#f2bd2c" : i % 3 ? "#8b857f" : "#6d6761";
    ctx.beginPath();
    ctx.arc(px, y - 34 - Math.sin((i / 8) * Math.PI) * 7, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.35)";
    ctx.beginPath();
    ctx.arc(px + r * 0.25, y - 36 - Math.sin((i / 8) * Math.PI) * 7, r * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }
  fillPoly(ctx, [[x, y - 34], [x + 70, y - 34], [x + 61, y - 12], [x + 9, y - 12]], ramp(ctx, x, 0, x + 70, 0, "#4c5258", "#747d84", "#9aa4ab"));
  ctx.fillStyle = "#3a3f44";
  ctx.fillRect(x - 2, y - 36, 74, 4);
  ctx.fillStyle = "rgba(255,255,255,0.3)";
  ctx.fillRect(x - 2, y - 36, 74, 1);
  for (const wx of [x + 18, x + 52]) {
    ctx.fillStyle = "#2b2f33";
    ctx.beginPath();
    ctx.arc(wx, y - 10, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#8f979d";
    ctx.beginPath();
    ctx.arc(wx, y - 10, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function fence(ctx: Ctx, x: number, y: number, posts: number): void {
  ctx.fillStyle = "#6f4a28";
  ctx.fillRect(x, y - 17, (posts - 1) * 21 + 4, 3);
  ctx.fillRect(x, y - 9, (posts - 1) * 21 + 4, 3);
  for (let i = 0; i < posts; i++) {
    ctx.fillStyle = "#7d5530";
    ctx.fillRect(x + i * 21, y - 22, 5, 23);
    ctx.fillStyle = "rgba(255,235,190,0.35)";
    ctx.fillRect(x + i * 21 + 3.5, y - 22, 1.5, 23);
  }
}

function* paintHills(ctx: Ctx): Generator<void> {
  const rand = seeded(2024);
  peaks(ctx, rand, G + 2, 46, 104, 120, "#a9c1d4", "#86a4be", 0.3);
  ctx.fillStyle = ramp(ctx, 0, G - 90, 0, G, "rgba(251,227,182,0)", "rgba(251,227,182,0.75)"); // haze at their feet
  ctx.fillRect(0, G - 90, W, 90);
  yield;
  const far = hill(ctx, G - 10, 34, 0.0062, 1.3, ramp(ctx, 0, G - 60, 0, G, "#7fa98a", "#9dbb8c"));
  for (let x = 6; x < W; x += 13 + rand() * 24) pine(ctx, x, far(x) + 3, 13 + rand() * 9, "#5c8a6e", "#6f9c7a");
  yield;
  const mid = hill(ctx, G - 4, 24, 0.0105, 4.1, ramp(ctx, 0, G - 34, 0, G, "#74b054", "#558f3d"));
  for (let x = 14; x < W; x += 34 + rand() * 66) {
    if (Math.abs(x - W / 2) < 170 || (x > 560 && x < 700) || (x > 1130 && x < 1330)) continue; // room for the winch and the buildings
    pine(ctx, x, mid(x) + 5, 30 + rand() * 24, "#2f6a3c", "#4a8a46");
  }
  yield;
  cabin(ctx, 596, G - 1);
  fence(ctx, 690, G, 4);
  mineCart(ctx, 1180, G);
  pine(ctx, 575, G + 1, 58, "#2b6338", "#458440");
  pine(ctx, 1322, G + 1, 64, "#2b6338", "#458440");
  yield;
}

// --- Below ground ----------------------------------------------------------------------------

/** A stone stuck in the earth: background only, so it stays close to the earth's own color. */
function bedStone(ctx: Ctx, x: number, y: number, r: number, color: string, rand: () => number, alpha: number): void {
  const sides = 6 + Math.floor(rand() * 3);
  const turn = rand() * 6;
  const pts = Array.from({ length: sides }, (_, i): [number, number] => {
    const a = turn + (i / sides) * Math.PI * 2;
    const d = r * (0.75 + rand() * 0.35);
    return [x + Math.cos(a) * d * 1.25, y + Math.sin(a) * d * 0.85];
  });
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(0, 1.5);
  fillPoly(ctx, pts, "rgba(0,0,0,0.55)");
  ctx.translate(0, -1.5);
  fillPoly(ctx, pts, ramp(ctx, x, y - r, x, y + r, shade(color, 0.12), shade(color, -0.45)));
  const lit = pts.map(([px, py]): [number, number] => [x + (px - x) * 0.6 - r * 0.08, y + (py - y) * 0.5 - r * 0.22]);
  fillPoly(ctx, lit, shade(color, 0.28, 0.45));
  ctx.restore();
}

/** Shells, bones and leaves from long ago. */
function fossil(ctx: Ctx, x: number, y: number, size: number, rand: () => number, color: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rand() * 6);
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  const kind = Math.floor(rand() * 3);
  if (kind === 0) {
    // An ammonite: a ribbed spiral
    ctx.lineWidth = size * 0.1;
    ctx.beginPath();
    for (let a = 0; a < Math.PI * 5; a += 0.2) ctx.lineTo(Math.cos(a) * size * (a / 16), Math.sin(a) * size * (a / 16));
    ctx.stroke();
    ctx.lineWidth = size * 0.05;
    for (let a = Math.PI * 2.4; a < Math.PI * 5; a += 0.42) {
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * size * ((a - Math.PI * 1.7) / 16), Math.sin(a) * size * ((a - Math.PI * 1.7) / 16));
      ctx.lineTo(Math.cos(a) * size * (a / 16), Math.sin(a) * size * (a / 16));
      ctx.stroke();
    }
  } else if (kind === 1) {
    // A fish: spine and ribs
    ctx.lineWidth = size * 0.09;
    ctx.beginPath();
    ctx.moveTo(-size, 0);
    ctx.lineTo(size * 0.75, 0);
    ctx.moveTo(-size * 1.25, -size * 0.32);
    ctx.lineTo(-size, 0);
    ctx.lineTo(-size * 1.25, size * 0.32);
    ctx.stroke();
    ctx.lineWidth = size * 0.06;
    for (let i = 0; i < 7; i++) {
      const bx = -size * 0.75 + i * size * 0.2;
      const len = size * 0.42 * Math.sin(((i + 1.5) / 8.5) * Math.PI);
      ctx.beginPath();
      ctx.moveTo(bx - size * 0.1, -len);
      ctx.lineTo(bx, 0);
      ctx.lineTo(bx - size * 0.1, len);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.ellipse(size * 0.82, 0, size * 0.3, size * 0.24, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // A bone
    ctx.lineWidth = size * 0.22;
    ctx.beginPath();
    ctx.moveTo(-size * 0.7, 0);
    ctx.lineTo(size * 0.7, 0);
    ctx.stroke();
    ctx.fillStyle = color;
    for (const s of [-1, 1]) {
      for (const t of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(s * size * 0.78, t * size * 0.15, size * 0.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

function* paintEarth(ctx: Ctx, earth: Earth, index: number): Generator<void> {
  const rand = seeded(9000 + index * 77);
  const [top, middle, bottom] = earth.soil;
  ctx.save();
  ctx.translate(0, LIP - G); // paint in world coordinates
  const soil = ctx.createLinearGradient(0, G, 0, H);
  soil.addColorStop(0, top);
  soil.addColorStop(0.34, middle);
  soil.addColorStop(1, bottom);
  ctx.fillStyle = soil;
  ctx.fillRect(0, G - 2, W, H - G + 2);
  yield;

  // Layers of earth: each one a little lighter or darker, with a lit upper edge
  let y0 = G + 44;
  for (let band = 0; y0 < H; band++) {
    const thick = 38 + rand() * 74;
    const a = rand() * 6;
    const b = rand() * 6;
    const slope = (rand() - 0.5) * 34;
    const edge = (x: number, wave: number) => y0 + wave * thick + slope * (x / W - 0.5) + Math.sin(x * 0.0052 + a) * 11 + Math.sin(x * 0.021 + b) * 3.5;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 10) ctx.lineTo(x, edge(x, 0));
    for (let x = W; x >= 0; x -= 10) ctx.lineTo(x, edge(x, 1) + Math.sin(x * 0.009 + b) * 9);
    ctx.closePath();
    ctx.fillStyle = band % 2 ? "rgba(0,0,0,0.12)" : shade(earth.streak, 0, 0.075);
    ctx.fill();
    ctx.beginPath();
    for (let x = 0; x <= W; x += 10) ctx.lineTo(x, edge(x, 0));
    ctx.strokeStyle = shade(earth.streak, 0.1, 0.17);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // A line of grit along the edge
    for (let x = rand() * 30; x < W; x += 16 + rand() * 60) {
      ctx.fillStyle = rand() < 0.5 ? shade(earth.streak, 0.1, 0.28) : "rgba(0,0,0,0.26)";
      ctx.beginPath();
      ctx.ellipse(x, edge(x, 0) + 5 + rand() * 7, 2 + rand() * 4, 1.4 + rand() * 1.8, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    y0 += thick;
    if (band % 2) yield;
  }

  // Stones, large ones few and faint
  for (let i = 0; i < 26; i++) {
    bedStone(ctx, rand() * W, G + 70 + rand() * (H - G - 90), 12 + rand() * 15, shadeOfDepth(earth, 0.35), rand, 0.2 + rand() * 0.12);
  }
  yield;
  for (let i = 0; i < 360; i++) {
    bedStone(ctx, rand() * W, G + 18 + rand() * (H - G - 18), 1.6 + rand() * rand() * 7, earth.stone, rand, 0.25 + rand() * 0.3);
    if (i % 120 === 119) yield;
  }
  for (let i = 0; i < 9; i++) fossil(ctx, 60 + rand() * (W - 120), G + 150 + rand() * (H - G - 200), 13 + rand() * 12, rand, shade(earth.streak, 0.25, 0.17));
  // Flecks of gold dust, too small to want
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = `rgba(255,214,96,${0.18 + rand() * 0.3})`;
    ctx.beginPath();
    ctx.arc(rand() * W, G + 120 + rand() * (H - G - 130), 0.7 + rand() * 0.9, 0, Math.PI * 2);
    ctx.fill();
  }
  yield;

  if (earth.ember) {
    // Fire under everything: glowing cracks along the bottom
    for (let x = 0; x < W; x += 260) glow(ctx, x + rand() * 200, H + 20, 250, `rgba(${earth.ember},0.2)`);
    for (let i = 0; i < 9; i++) {
      let x = rand() * W;
      let y = H + 4;
      const crack: [number, number][] = [[x, y]];
      while (y > H - 50 - rand() * 120) {
        x += (rand() - 0.5) * 46;
        y -= 8 + rand() * 18;
        crack.push([x, y]);
      }
      for (const [width, alpha] of [[9, 0.1], [4, 0.22], [1.4, 0.75]] as const) {
        ctx.strokeStyle = `rgba(${earth.ember},${alpha})`;
        ctx.lineWidth = width;
        ctx.lineJoin = "round";
        ctx.beginPath();
        crack.forEach(([cx, cy]) => ctx.lineTo(cx, cy));
        ctx.stroke();
      }
    }
    yield;
  }

  // Daylight falls in around the shaft; the corners stay dark
  ctx.save();
  ctx.scale(1, 0.62);
  glow(ctx, W / 2, G / 0.62, 760, "rgba(255,214,150,0.2)");
  ctx.restore();
  const vignette = ctx.createRadialGradient(W / 2, G + 60, H * 0.42, W / 2, G + 60, H * 1.12);
  vignette.addColorStop(0, "rgba(0,0,0,0)");
  vignette.addColorStop(1, "rgba(0,0,0,0.5)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, G, W, H - G);
  grain(ctx, 0, G, W, H - G, 0.085, rand);
  yield;

  yield* paintTurf(ctx, rand);
  ctx.restore();
}

const shadeOfDepth = (earth: Earth, amount: number) => {
  const n = parseInt(earth.stone.slice(1), 16);
  const mix = (c: number) => Math.round(c * (1 - amount)).toString(16).padStart(2, "0");
  return `#${mix((n >> 16) & 255)}${mix((n >> 8) & 255)}${mix(n & 255)}`;
};

/** Dark topsoil with roots, and thick grass hanging over the edge. */
function* paintTurf(ctx: Ctx, rand: () => number): Generator<void> {
  const crumbs = (x: number) => G + 20 + Math.sin(x * 0.021) * 4 + Math.sin(x * 0.083 + 2) * 2.5 + Math.sin(x * 0.31) * 1.5;
  ctx.fillStyle = ramp(ctx, 0, G, 0, G + 28, "#4a2d17", "rgba(66,40,20,0.75)");
  ctx.beginPath();
  ctx.moveTo(0, G - 2);
  for (let x = 0; x <= W; x += 6) ctx.lineTo(x, crumbs(x));
  ctx.lineTo(W, G - 2);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 260; i++) {
    const x = rand() * W;
    ctx.fillStyle = rand() < 0.6 ? "rgba(74,45,23,0.75)" : "rgba(150,108,66,0.4)";
    ctx.beginPath();
    ctx.arc(x, crumbs(x) + rand() * 8 - 3, 0.8 + rand() * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  // Roots, thinner toward their ends
  for (let i = 0; i < 26; i++) {
    let x = rand() * W;
    let y = G + 8;
    let width = 1.5 + rand() * 2.6;
    const drift = (rand() - 0.5) * 9;
    ctx.lineCap = "round";
    for (let k = 0; k < 7 && width > 0.4; k++) {
      const nx = x + drift + (rand() - 0.5) * 20;
      const ny = y + 6 + rand() * 13;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + (rand() - 0.5) * 14, (y + ny) / 2, nx, ny);
      ctx.strokeStyle = "rgba(48,28,13,0.6)";
      ctx.lineWidth = width + 0.8;
      ctx.stroke();
      ctx.strokeStyle = "rgba(156,112,70,0.55)";
      ctx.lineWidth = width * 0.5;
      ctx.stroke();
      if (rand() < 0.4) {
        ctx.beginPath();
        ctx.moveTo(nx, ny);
        ctx.quadraticCurveTo(nx + (rand() - 0.5) * 18, ny + 3, nx + (rand() - 0.5) * 30, ny + 7 + rand() * 6);
        ctx.strokeStyle = "rgba(100,66,36,0.5)";
        ctx.lineWidth = width * 0.4;
        ctx.stroke();
      }
      x = nx;
      y = ny;
      width *= 0.78;
    }
  }
  yield;

  // Turf: a lit cushion of grass with blades over the edge, above and below
  ctx.fillStyle = "rgba(20,12,4,0.35)";
  ctx.fillRect(0, G + 6, W, 7);
  ctx.fillStyle = ramp(ctx, 0, G - 7, 0, G + 10, "#8fd05c", "#56983a", "#35682a");
  ctx.beginPath();
  ctx.moveTo(0, G + 7);
  for (let x = 0; x <= W; x += 6) ctx.lineTo(x, G - 5 + Math.sin(x * 0.05) * 1.2);
  ctx.lineTo(W, G + 7);
  ctx.closePath();
  ctx.fill();
  const blade = (x: number, y: number, h: number, lean: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - 1.7, y);
    ctx.quadraticCurveTo(x + lean * 0.3 - 0.6, y - h * 0.6, x + lean, y - h);
    ctx.quadraticCurveTo(x + lean * 0.3 + 1.2, y - h * 0.5, x + 1.7, y);
    ctx.fill();
  };
  const GREENS = ["#4c8a34", "#66a944", "#86c957", "#a5dd6f"];
  for (let x = 0; x < W; x += 3.1) blade(x, G + 5, -(4 + rand() * 9), (rand() - 0.5) * 5, GREENS[Math.floor(rand() * 2)]);
  yield;
  for (let x = 0; x < W; x += 2.6) {
    const tuft = 0.6 + 0.5 * Math.sin(x * 0.035) * Math.sin(x * 0.011 + 1);
    blade(x, G - 2, (4 + rand() * 7) * (0.7 + tuft), (rand() - 0.5) * 7, GREENS[Math.min(3, Math.floor(rand() * 4))]);
  }
  // Flowers here and there (not under the winch)
  for (let i = 0; i < 34; i++) {
    const x = rand() * W;
    const size = 1.5 + rand() * 0.8;
    const color = ["#ffffff", "#ffe066", "#f48fb1", "#b39ddb"][Math.floor(rand() * 4)];
    if (Math.abs(x - W / 2) < 150) continue;
    const y = G - 8 - rand() * 4;
    ctx.fillStyle = color;
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * size, y + Math.sin(a) * size, size * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = color === "#ffe066" ? "#e08e00" : "#ffd54f";
    ctx.beginPath();
    ctx.arc(x, y, size * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  yield;
}
