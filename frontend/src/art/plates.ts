/** Wooden boards with metal rims, as textures: panels, buttons, cards, tiles and the round frames icons sit in. */
import type Phaser from "phaser";
import { ramp, seeded, shade, type Ctx } from "./canvas";

/** Room around a board for its shadow, UI units. */
const MARGIN = 12;

type Shades = readonly [light: string, middle: string, dark: string];

export const BRASS: Shades = ["#fff1b0", "#e0a526", "#7d4f0a"];
const BRIGHT: Shades = ["#fffbe0", "#ffd54f", "#b9790c"];
const IRON: Shades = ["#c9b39c", "#7d6552", "#3d2e24"];

/** What boards look like. `wood`: colors of the planks; `corners`: brass corner pieces; `sunk`: carved in instead of raised. */
const BOARDS = {
  panel: { wood: ["#4a2e18", "#38210f", "#24140a"], rim: BRASS, rimWidth: 3, radius: 14, plank: 46, corners: true, sunk: false },
  button: { wood: ["#6b4424", "#4d2e16", "#331d0d"], rim: IRON, rimWidth: 2.4, radius: 12, plank: 40, corners: false, sunk: false },
  buttonLit: { wood: ["#a06a35", "#7a4c22", "#523013"], rim: BRIGHT, rimWidth: 3.2, radius: 12, plank: 40, corners: false, sunk: false },
  buttonOff: { wood: ["#43372e", "#322822", "#231c17"], rim: ["#8d8076", "#5d5148", "#352d27"], rimWidth: 2, radius: 12, plank: 40, corners: false, sunk: false },
  card: { wood: ["#5e3b1f", "#432812", "#2b190b"], rim: BRASS, rimWidth: 4, radius: 18, plank: 58, corners: true, sunk: false },
  cardLit: { wood: ["#7d5029", "#5b3819", "#3b2310"], rim: BRIGHT, rimWidth: 5, radius: 18, plank: 58, corners: true, sunk: false },
  tile: { wood: ["#573720", "#3f2614", "#2a180c"], rim: IRON, rimWidth: 2.4, radius: 11, plank: 60, corners: false, sunk: true },
  slot: { wood: ["#2a190d", "#1f1209", "#170d06"], rim: ["#8d6e63", "#5d4436", "#2e1f16"], rimWidth: 1.8, radius: 11, plank: 60, corners: false, sunk: true },
} as const satisfies Record<string, { wood: Shades; rim: Shades; rimWidth: number; radius: number; plank: number; corners: boolean; sunk: boolean }>;
export type Board = keyof typeof BOARDS;

const hex = (color: number): string => `#${color.toString(16).padStart(6, "0")}`;
const shadesOf = (color: number): Shades => [shade(hex(color), 0.55), hex(color), shade(hex(color), -0.55)];

/** Pixels per UI unit: sharp for small things; a full-screen panel doesn't need as many. */
const density = (w: number, h: number): number => (w * h > 260_000 ? 1.5 : 2);

const boardPath = (x: number, y: number, w: number, h: number, r: number): Path2D => {
  const p = new Path2D();
  p.roundRect(x, y, w, h, Math.max(0, r));
  return p;
};

/** Planks lying on top of each other, with grain and knots. */
function planks(ctx: Ctx, w: number, h: number, wood: Shades, plank: number, seed: number): void {
  const rand = seeded(seed);
  const rows = Math.max(1, Math.round(h / plank));
  const ph = h / rows;
  for (let row = 0; row < rows; row++) {
    const y = row * ph;
    ctx.fillStyle = ramp(ctx, 0, y, 0, y + ph, ...wood);
    ctx.fillRect(0, y, w, ph + 0.5);
    ctx.fillStyle = rand() < 0.5 ? "rgba(255,220,170,0.035)" : "rgba(0,0,0,0.09)";
    ctx.fillRect(0, y, w, ph);
    // Grain
    for (let i = 0; i < Math.ceil(ph / 5); i++) {
      const gy = y + 3 + rand() * (ph - 6);
      ctx.strokeStyle = rand() < 0.35 ? "rgba(255,214,150,0.09)" : `rgba(16,6,0,${(0.12 + rand() * 0.16).toFixed(2)})`;
      ctx.lineWidth = 0.6 + rand() * 0.9;
      ctx.beginPath();
      const from = rand() * w * 0.4 - 10;
      const to = w * (0.55 + rand() * 0.5);
      const bend = (rand() - 0.5) * 5;
      ctx.moveTo(from, gy);
      ctx.bezierCurveTo(from + (to - from) * 0.33, gy + bend, from + (to - from) * 0.66, gy - bend, to, gy + (rand() - 0.5) * 2);
      ctx.stroke();
    }
    if (w > 200 && rand() < 0.6) {
      const kx = 40 + rand() * (w - 80);
      const ky = y + ph * (0.35 + rand() * 0.3);
      for (const [r, alpha] of [[5.4, 0.16], [3.4, 0.24], [1.5, 0.4]]) {
        ctx.fillStyle = `rgba(16,6,0,${alpha})`;
        ctx.beginPath();
        ctx.ellipse(kx, ky, r * 1.9, r, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (row > 0) {
      ctx.fillStyle = "rgba(8,3,0,0.6)";
      ctx.fillRect(0, y - 0.8, w, 1.8);
      ctx.fillStyle = "rgba(255,226,170,0.13)";
      ctx.fillRect(0, y + 1, w, 1);
    }
  }
}

function rivet(ctx: Ctx, x: number, y: number, r: number, metal: Shades): void {
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.beginPath();
  ctx.arc(x + 0.4, y + 0.8, r + 0.8, 0, Math.PI * 2);
  ctx.fill();
  const g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.5, 0, x, y, r);
  metal.forEach((c, i) => g.addColorStop(i / 2, c));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function rimmed(ctx: Ctx, w: number, h: number, radius: number, width: number, metal: Shades): void {
  const inset = width / 2;
  const path = boardPath(inset, inset, w - width, h - width, radius - inset);
  for (const [grow, style] of [[2.4, "rgba(18,8,2,0.9)"], [0, ramp(ctx, 0, 0, w * 0.25, h, metal[0], metal[1], metal[2], metal[1])]] as const) {
    ctx.strokeStyle = style;
    ctx.lineWidth = width + grow;
    ctx.stroke(path);
  }
  ctx.strokeStyle = "rgba(255,255,255,0.4)";
  ctx.lineWidth = 0.7;
  ctx.stroke(boardPath(0.9, 0.9, w - 1.8, h - 1.8, radius - 0.9));
}

/** Brass plates over the corners, each with a rivet. */
function cornerPieces(ctx: Ctx, w: number, h: number, radius: number, metal: Shades): void {
  const size = Math.min(30, h * 0.24);
  for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    ctx.save();
    ctx.translate(sx > 0 ? 0 : w, sy > 0 ? 0 : h);
    ctx.scale(sx, sy);
    const p = new Path2D(`M0 ${radius} Q0 0 ${radius} 0 H${size} Q${size - 1} ${size * 0.36} ${size * 0.5} ${size * 0.5} Q${size * 0.36} ${size - 1} 0 ${size} Z`);
    ctx.strokeStyle = "rgba(18,8,2,0.85)";
    ctx.lineWidth = 2;
    ctx.stroke(p);
    ctx.fillStyle = ramp(ctx, 0, 0, size * 0.8, size * 0.8, ...(sy > 0 ? metal : ([metal[1], metal[1], metal[2]] as const)));
    ctx.fill(p);
    ctx.restore();
    rivet(ctx, (sx > 0 ? 0 : w) + sx * size * 0.31, (sy > 0 ? 0 : h) + sy * size * 0.31, Math.min(2.8, size * 0.11), metal);
  }
}

function drawBoard(ctx: Ctx, w: number, h: number, look: Board, rim: Shades, alpha: number): void {
  const b = BOARDS[look];
  const outline = boardPath(0, 0, w, h, b.radius);
  // Shadow around the board only, so it doesn't show through a see-through one
  ctx.save();
  const outside = new Path2D();
  outside.rect(-MARGIN, -MARGIN, w + 2 * MARGIN, h + 2 * MARGIN);
  outside.addPath(outline);
  ctx.clip(outside, "evenodd");
  ctx.shadowColor = "rgba(0,0,0,0.6)";
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 7;
  ctx.fillStyle = "#000000";
  ctx.fill(outline);
  ctx.restore();

  ctx.save();
  ctx.clip(outline);
  ctx.globalAlpha = alpha;
  planks(ctx, w, h, b.wood, b.plank, w * 31 + h);
  ctx.globalAlpha = 1;
  // Darker towards the edges: carved in, or lit from above
  const edge = Math.min(26, h * 0.3);
  for (const [x0, y0, x1, y1, a] of [[0, 0, 0, edge, b.sunk ? 0.5 : 0], [0, h, 0, h - edge, b.sunk ? 0.12 : 0.32], [0, 0, edge, 0, 0.24], [w, 0, w - edge, 0, 0.24]]) {
    ctx.fillStyle = ramp(ctx, x0, y0, x1, y1, `rgba(8,3,0,${a})`, "rgba(8,3,0,0)");
    ctx.fillRect(0, 0, w, h);
  }
  if (!b.sunk) {
    ctx.fillStyle = ramp(ctx, 0, 0, 0, Math.min(16, h * 0.3), "rgba(255,224,160,0.2)", "rgba(255,224,160,0)");
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
  rimmed(ctx, w, h, b.radius, b.rimWidth, rim);
  if (b.corners && h > 60) cornerPieces(ctx, w, h, b.radius, rim);
}

function boardTexture(scene: Phaser.Scene, w: number, h: number, look: Board, color?: number, alpha = 1): string {
  const [cw, ch] = [Math.round(w), Math.round(h)];
  const key = `plate:${look}:${cw}x${ch}:${color?.toString(16) ?? ""}:${alpha}`;
  if (scene.textures.exists(key)) return key;
  const d = density(cw, ch);
  const texture = scene.textures.createCanvas(key, Math.ceil((cw + 2 * MARGIN) * d), Math.ceil((ch + 2 * MARGIN) * d));
  if (!texture) return key;
  const ctx = texture.getContext();
  ctx.scale(d, d);
  ctx.translate(MARGIN, MARGIN);
  drawBoard(ctx, cw, ch, look, color === undefined ? BOARDS[look].rim : shadesOf(color), alpha);
  texture.refresh();
  return key;
}

/** A board with its top left corner at (x, y), in UI units. `color`: of the rim. */
export class BoardImage {
  readonly image: Phaser.GameObjects.Image;

  constructor(
    private readonly scene: Phaser.Scene,
    x: number,
    y: number,
    private readonly w: number,
    private readonly h: number,
    look: Board,
    color?: number,
    private readonly alpha = 1,
  ) {
    this.image = scene.add
      .image(x - MARGIN, y - MARGIN, boardTexture(scene, w, h, look, color, alpha))
      .setOrigin(0)
      .setScale(1 / density(Math.round(w), Math.round(h)));
  }

  /** Change what it looks like (a button lighting up). */
  look(look: Board, color?: number): void {
    this.image.setTexture(boardTexture(this.scene, this.w, this.h, look, color, this.alpha));
  }
}

const MEDAL_PX = 4; // pixels per unit at radius 32

/** A round frame for an icon: a dark, sunken disc in a metal ring. Drawn for a radius of 32; scale it. */
export function medalTexture(scene: Phaser.Scene, color: number): string {
  const key = `medal:${color.toString(16)}`;
  if (scene.textures.exists(key)) return key;
  const size = 80 * MEDAL_PX;
  const texture = scene.textures.createCanvas(key, size, size);
  if (!texture) return key;
  const ctx = texture.getContext();
  ctx.scale(MEDAL_PX, MEDAL_PX);
  ctx.translate(40, 40);
  const metal = shadesOf(color);
  const disc = (r: number): Path2D => {
    const p = new Path2D();
    p.arc(0, 0, r, 0, Math.PI * 2);
    return p;
  };
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.6)";
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 8;
  ctx.fillStyle = "#140a04";
  ctx.fill(disc(33.4));
  ctx.restore();
  ctx.fillStyle = ramp(ctx, -20, -32, 20, 32, metal[0], metal[1], metal[2], metal[1]);
  ctx.fill(disc(32));
  ctx.fillStyle = "#140a04";
  ctx.fill(disc(28));
  const inside = ctx.createRadialGradient(0, 8, 2, 0, 0, 27);
  inside.addColorStop(0, shade(hex(color), -0.35));
  inside.addColorStop(0.55, shade(hex(color), -0.68));
  inside.addColorStop(1, shade(hex(color), -0.86));
  ctx.fillStyle = inside;
  ctx.fill(disc(27));
  ctx.strokeStyle = "rgba(255,255,255,0.55)";
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(0, 0, 31.2, Math.PI * 1.05, Math.PI * 1.7);
  ctx.stroke();
  for (let i = 0; i < 8; i++) rivet(ctx, Math.cos((i / 8) * Math.PI * 2) * 30, Math.sin((i / 8) * Math.PI * 2) * 30, 1.1, metal);
  texture.refresh();
  return key;
}
/** Scale that makes a medal `r` in radius. */
export const medalScale = (r: number): number => r / 32 / MEDAL_PX;
