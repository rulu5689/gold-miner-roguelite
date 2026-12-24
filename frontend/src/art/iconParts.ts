/** Things the icons are put together from: coins, clocks, claws, sticks of dynamite... Drawn around (0, 0) in a 64 x 64 box. */
import { glow, LINE, oval, polygon, ramp, rounded, seeded, solid, sparkle, type Ctx } from "./canvas";
import { HEAD_ART, type Head } from "./hookArt";
import { drawNugget, drawRock } from "./textures";

export const GOLD = ["#fff6bd", "#ffd343", "#e39a12", "#9a5c04"] as const;
export const STEEL = ["#f4f8fa", "#b4c0c7", "#66747d", "#39444b"] as const;
export const COPPER = ["#ffd9b0", "#e8894a", "#b0541f", "#6e2f0c"] as const;
export const WOOD = ["#d6a063", "#a56f38", "#6d431c"] as const;
export const RED = ["#ff9a86", "#e23b30", "#97161b"] as const;
export const BLUE = ["#bfe9ff", "#4aa8ee", "#1b4f9e"] as const;
export const GREEN = ["#d5f58a", "#7cc142", "#3b7a1c"] as const;
export const VIOLET = ["#e9c8ff", "#a65fe0", "#58258f"] as const;

type Shades = readonly string[];

/** From the top left to the bottom right of a circle. */
export const slant = (ctx: Ctx, x: number, y: number, r: number, colors: Shades): CanvasGradient => ramp(ctx, x - r * 0.7, y - r, x + r * 0.7, y + r, ...colors);

/** Draw something moved, turned and scaled. */
export function at(ctx: Ctx, x: number, y: number, scale: number, turn: number, draw: () => void): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.scale(scale, scale);
  draw();
  ctx.restore();
}

/** A line with a dark outline. */
export function stroke(ctx: Ctx, path: Path2D | string, style: string | CanvasGradient, width: number, line = 2.2): void {
  const p = typeof path === "string" ? new Path2D(path) : path;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (line > 0) {
    ctx.strokeStyle = LINE;
    ctx.lineWidth = width + line * 2;
    ctx.stroke(p);
  }
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.stroke(p);
}

export function shape(ctx: Ctx, path: string, style: string | CanvasGradient, line = 2.4): void {
  solid(ctx, new Path2D(path), style, line);
}

/** A glint: a small bright ellipse. */
export function glint(ctx: Ctx, x: number, y: number, rx: number, ry: number, turn = 0, alpha = 0.7): void {
  ctx.fillStyle = `rgba(255,255,255,${alpha})`;
  ctx.fill(oval(x, y, rx, ry, turn));
}

export const nugget = (ctx: Ctx, x: number, y: number, r: number, seed = 3): void => drawNugget(ctx, x, y, r, "#ffc933", seeded(seed));
export const rock = (ctx: Ctx, x: number, y: number, r: number, seed = 5): void => drawRock(ctx, x, y, r, "#8d8d8d", seeded(seed));

export function coin(ctx: Ctx, x: number, y: number, r: number, metal: Shades = GOLD, sign = "$"): void {
  solid(ctx, oval(x, y, r, r), slant(ctx, x, y, r, metal), 2.4);
  ctx.strokeStyle = metal[3];
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = r * 0.1;
  ctx.stroke(oval(x, y, r * 0.74, r * 0.74));
  ctx.globalAlpha = 1;
  letters(ctx, sign, x, y + r * 0.05, r * 1.15, metal[3], metal[0], r * 0.12);
  glint(ctx, x - r * 0.45, y - r * 0.6, r * 0.24, r * 0.11, -0.7);
}

/** A coin lying flat, seen from the side. */
export function flatCoin(ctx: Ctx, x: number, y: number, w: number, metal: Shades = GOLD): void {
  solid(ctx, rounded(x - w / 2, y - 3, w, 6, 2.6), ramp(ctx, x - w / 2, 0, x + w / 2, 0, metal[1], metal[0], metal[1], metal[2]), 1.8);
}

/** Big, bold letters with an outline. */
export function letters(ctx: Ctx, text: string, x: number, y: number, size: number, fill: string | CanvasGradient, line = LINE, width = size * 0.22): void {
  ctx.font = `900 ${size}px Georgia, "Times New Roman", serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.strokeStyle = line;
  ctx.lineWidth = width;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

/** A small tag in the bottom right corner: "x2", "+5s". */
export function tag(ctx: Ctx, text: string, fill = "#ffe27a", x = 15, y = 20): void {
  letters(ctx, text, x, y, 19, fill, LINE, 5);
}

/** A clock face. `hour`, `minute`: radians from 12. */
export function clock(ctx: Ctx, x: number, y: number, r: number, rim: Shades = GOLD, face = "#fff8e2", hour = 1.1, minute = 0): void {
  solid(ctx, oval(x, y, r, r), slant(ctx, x, y, r, rim), 2.4);
  solid(ctx, oval(x, y, r * 0.77, r * 0.77), face, 1.2);
  ctx.strokeStyle = LINE;
  ctx.lineCap = "round";
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.lineWidth = i % 3 ? r * 0.05 : r * 0.1;
    ctx.beginPath();
    ctx.moveTo(x + Math.sin(a) * r * 0.6, y - Math.cos(a) * r * 0.6);
    ctx.lineTo(x + Math.sin(a) * r * 0.68, y - Math.cos(a) * r * 0.68);
    ctx.stroke();
  }
  for (const [a, length, width] of [[hour, 0.36, 0.14], [minute, 0.54, 0.1]]) {
    ctx.lineWidth = r * width;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.sin(a) * r * length, y - Math.cos(a) * r * length);
    ctx.stroke();
  }
  ctx.fillStyle = "#c9332b";
  ctx.fill(oval(x, y, r * 0.1, r * 0.1));
}

/** A claw hanging from its hub at (x, y): right prong, left prong, hub and the prong behind. */
export function claw(ctx: Ctx, x: number, y: number, scale: number, open = 0.3, turn = 0, parts: readonly [Head, Head, Head, Head] = ["hub", "prong", "prong", "prongBack"]): void {
  at(ctx, x, y, scale, turn, () => {
    const [hub, right, left, back] = parts;
    HEAD_ART[back](ctx);
    at(ctx, 0, 0, 1, -open, () => HEAD_ART[right](ctx));
    ctx.save();
    ctx.scale(-1, 1);
    ctx.rotate(-open);
    HEAD_ART[left](ctx);
    ctx.restore();
    HEAD_ART[hub](ctx);
  });
}
export const GOLD_CLAW = ["goldHub", "goldProng", "goldProng", "goldProngBack"] as const;
export const MAGNET_CLAW = ["magnetHub", "southProng", "northProng", "prongBack"] as const;

export const rope = (ctx: Ctx, path: string): void => {
  stroke(ctx, path, "#d9b37c", 3, 1.8);
  ctx.setLineDash([1.6, 3.2]);
  stroke(ctx, path, "rgba(110,70,34,0.75)", 2.4, 0);
  ctx.setLineDash([]);
};

export function dynamite(ctx: Ctx, x: number, y: number, scale: number, turn: number): void {
  at(ctx, x, y, scale, turn, () => {
    solid(ctx, rounded(-5, -15, 10, 30, 2.4), ramp(ctx, -5, 0, 5, 0, "#ff8a78", "#dc362c", "#8f1418"), 2.4);
    ctx.fillStyle = "#f3dcae";
    ctx.fillRect(-5, -5, 10, 9);
    ctx.fillStyle = "rgba(60,20,10,0.55)";
    for (const dy of [-2.6, 0.2]) ctx.fillRect(-3, dy, 6, 1.4);
  });
}

/** A burning fuse from (x0, y0), its spark at (x1, y1). */
export function fuse(ctx: Ctx, x0: number, y0: number, x1: number, y1: number): void {
  stroke(ctx, `M${x0} ${y0} Q${x0} ${(y0 + y1) / 2 - 4} ${x1} ${y1}`, "#e8d3a4", 1.8, 1.4);
  glow(ctx, x1, y1, 10, "rgba(255,170,50,0.9)", 0.1);
  sparkle(ctx, x1, y1, 7.5);
}

/** A jagged, two-colored bang. */
export function bang(ctx: Ctx, x: number, y: number, r: number, spikes = 10, seed = 2): void {
  const rand = seeded(seed);
  const star = (outer: number, inner: number): Path2D => {
    const p = new Path2D();
    polygon(x, y, 1, spikes * 2, -Math.PI / 2).forEach(([px, py], i) => {
      const d = i % 2 ? inner : outer * (0.82 + rand() * 0.24);
      p.lineTo(x + (px - x) * d, y + (py - y) * d);
    });
    p.closePath();
    return p;
  };
  solid(ctx, star(r, r * 0.6), ramp(ctx, 0, y - r, 0, y + r, "#ffd54a", "#ff8a26", "#dd3c18"), 2.4);
  ctx.fillStyle = ramp(ctx, 0, y - r * 0.6, 0, y + r * 0.6, "#fffce0", "#ffe066");
  ctx.fill(star(r * 0.62, r * 0.36));
}

export function flame(ctx: Ctx, x: number, y: number, scale: number, turn = 0): void {
  at(ctx, x, y, scale, turn, () => {
    shape(ctx, "M0 16 C-13 16 -14 4 -9 -3 C-8 1 -5 2 -4 0 C-7 -10 0 -14 1 -21 C6 -16 7 -11 6 -7 C9 -8 9 -11 9 -12 C15 -3 14 16 0 16 Z", ramp(ctx, 0, -20, 0, 16, "#ffb12c", "#f5601a", "#c42a10"), 2.4);
    ctx.fillStyle = ramp(ctx, 0, -8, 0, 14, "#fffbd8", "#ffd23e");
    ctx.fill(new Path2D("M0 14 C-7 14 -8 7 -4 2 C-3 5 -1 4 0 -5 C5 0 8 14 0 14 Z"));
  });
}

/** A fat arrow pointing up, its middle at (x, y). */
export function arrow(ctx: Ctx, x: number, y: number, scale: number, turn = 0, colors: Shades = GREEN): void {
  at(ctx, x, y, scale, turn, () => shape(ctx, "M0 -10 L9 0 L4 0 L4 9 L-4 9 L-4 0 L-9 0 Z", ramp(ctx, 0, -10, 0, 9, ...colors), 2.6));
}

/** Two arrows chasing each other around (x, y). */
export function cycle(ctx: Ctx, x: number, y: number, r: number, colors: Shades = GREEN): void {
  for (const turn of [0, Math.PI]) {
    at(ctx, x, y, 1, turn, () => {
      const p = new Path2D();
      p.arc(0, 0, r, -2.75, -0.45);
      stroke(ctx, p, colors[1], 4.4, 2);
      at(ctx, Math.cos(-0.35) * r, Math.sin(-0.35) * r, 0.62, 2.75, () => shape(ctx, "M0 -10 L10 4 L-10 4 Z", colors[1], 3));
    });
  }
}

/** Curved lines behind something that moves away from (x, y) at `turn`. */
export function speedLines(ctx: Ctx, x: number, y: number, turn: number, length = 16): void {
  at(ctx, x, y, 1, turn, () => {
    for (const [dy, l] of [[-9, 0.7], [0, 1], [9, 0.7]]) stroke(ctx, `M0 ${dy} H${-length * l}`, "#ffffff", 2.4, 1.5);
  });
}

/** The winch: a drum full of rope, with a crank. */
export function winch(ctx: Ctx, x: number, y: number, r: number, metal: Shades = WOOD, rim: Shades = STEEL): void {
  solid(ctx, oval(x, y, r, r), slant(ctx, x, y, r, rim), 2.4);
  solid(ctx, oval(x, y, r * 0.8, r * 0.8), "#6b4a2a", 1.2);
  ctx.strokeStyle = "#d9b37c";
  ctx.lineWidth = r * 0.12;
  for (const k of [0.7, 0.54]) ctx.stroke(oval(x, y, r * k, r * k));
  solid(ctx, oval(x, y, r * 0.4, r * 0.4), slant(ctx, x, y, r * 0.4, metal), 1.6);
  stroke(ctx, `M${x} ${y} L${x + r * 0.85} ${y - r * 0.85}`, metal[1], r * 0.2, 1.8);
  solid(ctx, oval(x + r * 0.9, y - r * 0.9, r * 0.24, r * 0.24), slant(ctx, x + r * 0.9, y - r * 0.9, r * 0.24, RED), 2);
  solid(ctx, oval(x, y, r * 0.14, r * 0.14), rim[0], 1.2);
}

/** A work glove, palm down, fingers up. */
export function glove(ctx: Ctx, x: number, y: number, scale: number, turn: number, colors: Shades, cuff: Shades): void {
  at(ctx, x, y, scale, turn, () => {
    const skin = ramp(ctx, -12, -18, 12, 14, ...colors);
    shape(ctx, "M-10 -1 Q-18 -6 -19 -1 Q-19 4 -10 10 Z", skin, 2.4);
    for (const [fx, top] of [[-9, -17], [-3, -20], [3, -19], [9, -15]]) solid(ctx, rounded(fx - 3.1, top, 6.2, 20, 3.1), skin, 2.2);
    shape(ctx, "M-12 -4 H12 L11 12 H-10 Z", skin, 2.2);
    ctx.fillStyle = skin;
    ctx.fillRect(-11, -6, 22, 8);
    ctx.strokeStyle = "rgba(42,20,8,0.4)";
    ctx.lineWidth = 1.2;
    for (const fx of [-6, 0, 6]) ctx.stroke(new Path2D(`M${fx} -3 V3`));
    solid(ctx, rounded(-13, 11, 26, 9, 3), ramp(ctx, 0, 11, 0, 20, ...cuff), 2.2);
    glint(ctx, -8, 5, 1.6, 4, 0.2, 0.45);
  });
}

export function hourglass(ctx: Ctx, x: number, y: number, scale: number, frame: Shades, sand = "#f2c65a"): void {
  at(ctx, x, y, scale, 0, () => {
    const glass = "M-12 -19 H12 Q12 -7 3 0 Q12 7 12 19 H-12 Q-12 7 -3 0 Q-12 -7 -12 -19 Z";
    shape(ctx, glass, "rgba(214,240,252,0.92)", 2.4);
    ctx.fillStyle = sand;
    ctx.fill(new Path2D("M-9.4 -10 H9.4 Q7 -4 0 0.8 Q-7 -4 -9.4 -10 Z"));
    ctx.fill(new Path2D("M-11 19 Q-10 11 0 8.6 Q10 11 11 19 Z"));
    ctx.fillRect(-0.8, 0, 1.6, 12);
    glint(ctx, -7, -13, 1.6, 4, 0.2, 0.8);
    for (const top of [-25, 19]) solid(ctx, rounded(-16, top, 32, 6, 2.4), ramp(ctx, -16, 0, 16, 0, frame[1], frame[0], frame[2]), 2.2);
  });
}

export function lightning(ctx: Ctx, x: number, y: number, scale: number, turn = 0, colors: Shades = ["#fffbd0", "#ffd83a", "#f09a10"]): void {
  at(ctx, x, y, scale, turn, () => shape(ctx, "M4 -24 L-13 4 H-2 L-6 24 L13 -6 H2 L8 -24 Z", ramp(ctx, 0, -24, 0, 24, ...colors), 2.6));
}

export function star(ctx: Ctx, x: number, y: number, r: number, colors: Shades = GOLD): void {
  const p = new Path2D();
  polygon(0, 0, 1, 10, -Math.PI / 2).forEach(([px, py], i) => p.lineTo(x + px * r * (i % 2 ? 0.48 : 1), y + py * r * (i % 2 ? 0.48 : 1)));
  p.closePath();
  solid(ctx, p, slant(ctx, x, y, r, colors), 2.4);
}

/** A gear wheel with a hole. */
export function gear(ctx: Ctx, x: number, y: number, r: number, metal: Shades = STEEL, teeth = 8): void {
  const p = new Path2D();
  for (let i = 0; i < teeth; i++) {
    for (const [k, d] of [[-0.3, 0.76], [-0.18, 1], [0.18, 1], [0.3, 0.76]]) {
      const a = ((i + k) / teeth) * Math.PI * 2;
      p.lineTo(x + Math.cos(a) * r * d, y + Math.sin(a) * r * d);
    }
  }
  p.closePath();
  solid(ctx, p, slant(ctx, x, y, r, metal), 2.4);
  solid(ctx, oval(x, y, r * 0.32, r * 0.32), "#3a2a20", 1.6);
}
