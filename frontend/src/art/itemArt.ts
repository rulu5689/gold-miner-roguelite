/** Chest, TNT barrel, clay pot, mole, scarab, snake and crystals: things in the ground drawn with an outline, like the miner. All face right. */
import { fillPoly, glow, LINE, oval, ramp, rounded, shade, solid, sparkle, withShadow, type Ctx } from "./canvas";

/** Everything below is drawn 10 units in radius. */
const UNIT = 10;

/** Draw in units around (cx, cy), on top of a soft shadow of `outline`. */
function inUnits(ctx: Ctx, cx: number, cy: number, r: number, outline: Path2D, draw: () => void): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(r / UNIT, r / UNIT);
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.fillStyle = LINE;
  // (Shadows ignore the scale: `r` is in pixels)
  withShadow(ctx, r, () => ctx.fill(outline));
  draw();
  ctx.restore();
}

function clipped(ctx: Ctx, path: Path2D, draw: () => void): void {
  ctx.save();
  ctx.clip(path);
  draw();
  ctx.restore();
}

function line(ctx: Ctx, path: string, style: string, width: number): void {
  ctx.strokeStyle = style;
  ctx.lineWidth = width;
  ctx.stroke(new Path2D(path));
}

const BRASS = ["#fff4b0", "#ffcb3d", "#c98208"] as const;

/** A golden chest: domed lid, brass corners, and light leaking out from under the lid. */
export function drawChest(ctx: Ctx, cx: number, cy: number, r: number): void {
  const box = rounded(-11, -1.5, 22, 10.5, [0.6, 0.6, 1.8, 1.8]);
  const lid = new Path2D("M-12 -1.5 V-4 Q-12 -9.6 -6.5 -9.6 H6.5 Q12 -9.6 12 -4 V-1.5 Z");
  inUnits(ctx, cx, cy, r, rounded(-11.8, -9.4, 23.6, 18.8, 3), () => {
    solid(ctx, box, ramp(ctx, 0, -2, 0, 9, "#a9692f", "#8a4f20", "#5c3112"), 1.7);
    clipped(ctx, box, () => {
      for (const y of [2.2, 5.8]) {
        line(ctx, `M-11 ${y} H11`, "rgba(50,24,6,0.7)", 0.6);
        line(ctx, `M-11 ${y + 0.6} H11`, "rgba(255,214,150,0.25)", 0.4);
      }
      ctx.fillStyle = ramp(ctx, 0, -1.5, 0, 1.6, "rgba(30,12,2,0.65)", "rgba(30,12,2,0)");
      ctx.fillRect(-11, -1.5, 22, 3.2);
    });
    solid(ctx, lid, ramp(ctx, 0, -10, 0, -1, "#d9954f", "#b26f31", "#7e4519"), 1.7);
    clipped(ctx, lid, () => {
      line(ctx, "M-12 -5.6 H12", "rgba(60,28,8,0.55)", 0.6);
      ctx.fillStyle = "rgba(255,236,200,0.35)";
      ctx.beginPath();
      ctx.ellipse(-2, -8.6, 8, 1.3, 0, 0, Math.PI * 2);
      ctx.fill();
    });
    // Brass: bands over lid and box, the rim, corners
    const brass = ramp(ctx, 0, -10, 0, 9, ...BRASS);
    for (const x of [-9.4, 6.4]) solid(ctx, rounded(x, -9, 3, 18, 0.8), brass, 1);
    solid(ctx, rounded(-12.4, -3, 24.8, 2.8, 1), ramp(ctx, 0, -3, 0, 0, ...BRASS), 1.1);
    ctx.fillStyle = "#fff7c8";
    for (const [x, y] of [[-7.9, -6.6], [7.9, -6.6], [-7.9, 2.6], [7.9, 2.6], [-7.9, 7], [7.9, 7]]) {
      ctx.beginPath();
      ctx.arc(x, y, 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
    // Gold shining through the gap
    ctx.fillStyle = "#fff9c4";
    ctx.fillRect(-5.8, -0.4, 11.6, 0.8);
    glow(ctx, 0, 0, 7, "rgba(255,236,130,0.45)");
    // The lock
    solid(ctx, rounded(-2.9, -3.8, 5.8, 7, 1.5), ramp(ctx, -3, -4, 3, 3, ...BRASS), 1.2);
    ctx.fillStyle = "#3a1c08";
    ctx.beginPath();
    ctx.arc(0, -1.1, 1.05, 0, Math.PI * 2);
    ctx.fill();
    fillPoly(ctx, [[-0.5, -0.9], [0.5, -0.9], [0.95, 1.7], [-0.95, 1.7]], "#3a1c08");
    sparkle(ctx, 9.6, -8.2, 3.8, 0.9);
  });
}

/** A barrel of TNT: bulging red staves, steel hoops, a label nobody can miss and a burning fuse. */
export function drawBarrel(ctx: Ctx, cx: number, cy: number, r: number): void {
  const body = new Path2D("M-7 -9.2 Q0 -10.6 7 -9.2 Q10.4 0.6 7 10.4 Q0 11.8 -7 10.4 Q-10.4 0.6 -7 -9.2 Z");
  inUnits(ctx, cx, cy, r, body, () => {
    // The fuse first: it comes out of the top
    line(ctx, "M2 -9 Q2 -13.5 6 -13.4", LINE, 2.6);
    line(ctx, "M2 -9 Q2 -13.5 6 -13.4", "#d8c29a", 1.3);
    solid(ctx, body, ramp(ctx, -9, 0, 9, 0, "#7d140c", "#d9382a", "#ff7a5c", "#c62a1d", "#6a0f09"), 1.8);
    clipped(ctx, body, () => {
      for (const [x, bow] of [[-5, -7.2], [-1.8, -2.6], [1.8, 2.6], [5, 7.2]]) line(ctx, `M${x} -11 Q${bow} 0.6 ${x} 12`, "rgba(70,8,4,0.6)", 0.6);
    });
    solid(ctx, oval(0, -9.3, 6.6, 1.5), ramp(ctx, 0, -11, 0, -8, "#a32a1e", "#6e130c"), 1.1);
    // Hoops follow the bulge
    const steel = ramp(ctx, -9, 0, 9, 0, "#5b6870", "#dfe8ec", "#8d9aa2", "#46525a");
    for (const [y, half] of [[-6.6, 8], [7.2, 8]]) {
      const hoop = new Path2D(`M${-half} ${y - 1.1} Q0 ${y + 0.6} ${half} ${y - 1.1} L${half + 0.1} ${y + 1.1} Q0 ${y + 2.9} ${-half - 0.1} ${y + 1.1} Z`);
      solid(ctx, hoop, steel, 0.9);
    }
    // The label
    solid(ctx, rounded(-6.9, -3.5, 13.8, 7.8, 1.2), ramp(ctx, 0, -4, 0, 4, "#fffbe8", "#ecd9ab"), 1.1);
    ctx.fillStyle = "#b3180c";
    ctx.font = '900 6px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("TNT", 0, 0.7);
    // The spark
    glow(ctx, 6.4, -13.4, 4.6, "rgba(255,170,60,0.85)");
    sparkle(ctx, 6.4, -13.4, 3.4);
  });
}

/** A powder keg: black where a TNT barrel is red, with red hoops and hazard stripes, and its fuse is lit. */
export function drawKeg(ctx: Ctx, cx: number, cy: number, r: number): void {
  const body = new Path2D("M-6.8 -8.8 Q0 -10.2 6.8 -8.8 Q11 0.6 6.8 10.2 Q0 11.6 -6.8 10.2 Q-11 0.6 -6.8 -8.8 Z");
  inUnits(ctx, cx, cy, r, body, () => {
    line(ctx, "M1.5 -9 Q0.5 -13.8 5.6 -14", LINE, 2.8);
    line(ctx, "M1.5 -9 Q0.5 -13.8 5.6 -14", "#f0e2bd", 1.4);
    solid(ctx, body, ramp(ctx, -9, 0, 9, 0, "#17191f", "#565c6b", "#8a92a3", "#444957", "#121419"), 1.8);
    clipped(ctx, body, () => {
      for (const [x, bow] of [[-5, -7.4], [-1.8, -2.7], [1.8, 2.7], [5, 7.4]]) line(ctx, `M${x} -11 Q${bow} 0.6 ${x} 12`, "rgba(6,8,12,0.6)", 0.6);
      // Hazard stripes around the belly
      ctx.fillStyle = "#ffc928";
      ctx.fillRect(-12, -3.3, 24, 8);
      ctx.fillStyle = "#17130e";
      for (let x = -14; x < 14; x += 5.6) fillPoly(ctx, [[x, 4.7], [x + 2.8, 4.7], [x + 6.4, -3.3], [x + 3.6, -3.3]], "#17130e");
      line(ctx, "M-12 -3.3 H12 M-12 4.7 H12", LINE, 0.9);
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.fillRect(5.6, -11, 6, 24);
    });
    solid(ctx, oval(0, -9, 6.4, 1.5), ramp(ctx, 0, -10.6, 0, -7.6, "#5b6170", "#2b2f39"), 1.1);
    for (const y of [-6.2, 7.4]) {
      const hoop = new Path2D(`M-8 ${y - 1.1} Q0 ${y + 0.7} 8 ${y - 1.1} L8.1 ${y + 1.1} Q0 ${y + 2.9} -8.1 ${y + 1.1} Z`);
      solid(ctx, hoop, ramp(ctx, -9, 0, 9, 0, "#7d140c", "#ff6a4d", "#c62a1d", "#6a0f09"), 0.9);
    }
    glow(ctx, 6, -14, 4.2, "rgba(255,150,50,0.9)");
    sparkle(ctx, 6, -14, 3.2);
  });
}

/** A clay pot, so full of coins that they stick out of the top. */
export function drawPot(ctx: Ctx, cx: number, cy: number, r: number): void {
  const body = new Path2D("M-4.6 -5.6 Q-11.6 -1.6 -9.4 5 Q-8 9.6 -4.6 10 H4.6 Q8 9.6 9.4 5 Q11.6 -1.6 4.6 -5.6 Z");
  inUnits(ctx, cx, cy, r, body, () => {
    for (const [x, y, turn] of [[-2.8, -9, -0.35], [3, -9.2, 0.3], [0, -10.4, 0]]) solid(ctx, oval(x, y, 2.9, 2.5, turn), ramp(ctx, 0, y - 3, 0, y + 3, ...BRASS), 1.1);
    solid(ctx, body, ramp(ctx, -10, 0, 10, 0, "#8d3f1c", "#e08a52", "#c4683a", "#7a3315"), 1.8);
    clipped(ctx, body, () => {
      // A painted band with a zigzag
      ctx.fillStyle = "#5a2410";
      ctx.fillRect(-12, -0.4, 24, 5.4);
      line(ctx, "M-11 3.8 L-8.2 0.9 L-5.4 3.8 L-2.7 0.9 L0 3.8 L2.7 0.9 L5.4 3.8 L8.2 0.9 L11 3.8", "#ffd9a0", 1);
      ctx.fillStyle = "rgba(255,240,215,0.45)";
      ctx.beginPath();
      ctx.ellipse(-5.6, -1.6, 1.3, 3, 0.35, 0, Math.PI * 2);
      ctx.fill();
    });
    solid(ctx, rounded(-6.4, -7.6, 12.8, 3, 1.4), ramp(ctx, -6, 0, 6, 0, "#a04a22", "#eda06a", "#8a3b18"), 1.3);
    sparkle(ctx, 3.8, -10.6, 3.2, 0.9);
  });
}

const FUR = ["#b48a68", "#7d5a45", "#452b20"] as const;

/** A mole: pink nose, big digging hands, hardly any eyes. */
export function drawMole(ctx: Ctx, cx: number, cy: number, r: number): void {
  const body = new Path2D("M-11 5 Q-13 -7.6 -2.4 -8.4 Q5 -8.8 7.8 -3.6 Q13.6 -1.4 13.4 1.6 Q12.8 4.4 7.4 4.6 Q0 7.6 -7 7 Q-10.8 6.8 -11 5 Z");
  inUnits(ctx, cx, cy, r, body, () => {
    line(ctx, "M-10.4 3.6 Q-15 3.4 -14.8 -0.6", LINE, 2.4);
    line(ctx, "M-10.4 3.6 Q-15 3.4 -14.8 -0.6", "#f3a8b8", 1.2);
    for (const x of [-6, 1]) solid(ctx, oval(x, 7.2, 2.7, 1.4), "#f3a8b8", 1);
    solid(ctx, body, ramp(ctx, 0, -9, 0, 7, ...FUR), 1.7);
    clipped(ctx, body, () => {
      ctx.fillStyle = "rgba(255,226,190,0.4)";
      ctx.beginPath();
      ctx.ellipse(-1, 6.6, 8, 3.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,240,220,0.28)";
      ctx.beginPath();
      ctx.ellipse(-3.4, -6, 5, 1.7, -0.12, 0, Math.PI * 2);
      ctx.fill();
    });
    // Tufts of fur along the back
    for (const [x, y] of [[-7, -5.4], [-3.6, -6.8], [0.4, -7]]) line(ctx, `M${x} ${y} l1.5 1.7 l1 -1.6`, "rgba(60,34,22,0.55)", 0.6);
    // The nose, whiskers and a sleepy eye
    line(ctx, "M10 2.6 L13.6 4.4 M9.6 3.2 L12.4 5.8", "rgba(60,34,22,0.7)", 0.5);
    solid(ctx, oval(13.5, 0.8, 2.2, 1.9), ramp(ctx, 0, -1, 0, 3, "#ffc2cf", "#e0708c"), 1);
    ctx.fillStyle = "#1b0f0a";
    ctx.beginPath();
    ctx.arc(7.4, -1.4, 1.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(7.8, -1.8, 0.45, 0, Math.PI * 2);
    ctx.fill();
    // Digging hands
    for (const dx of [0, 2, 4]) solid(ctx, new Path2D(`M${2.6 + dx} 3.6 Q${5 + dx} 5 ${4.6 + dx} 7.8 Q${2.6 + dx} 6.4 ${1.8 + dx} 4.6 Z`), "#ffe6d2", 0.8);
  });
}

/** A golden scarab: gold wing cases with a turquoise head, so it isn't taken for a nugget. */
export function drawScarab(ctx: Ctx, cx: number, cy: number, r: number): void {
  const shell = oval(-1.8, 0, 9, 7.6);
  inUnits(ctx, cx, cy, r, shell, () => {
    for (const side of [-1, 1]) {
      for (const [x, tip] of [[-6.5, -9.5], [-1, -2], [4, 6.6]]) {
        const leg = `M${x} ${side * 5.4} L${(x + tip) / 2 + 0.6} ${side * 9.4} L${tip} ${side * 11.6}`;
        line(ctx, leg, LINE, 2.3);
        line(ctx, leg, "#c98a1c", 0.9);
      }
      line(ctx, `M10 ${side * 2} Q13.4 ${side * 2.6} 13.8 ${side * 5}`, LINE, 1.5);
    }
    solid(ctx, oval(9.2, 0, 3.7, 4.4), ramp(ctx, 6, -4, 12, 4, "#8ff0de", "#1fa893", "#0c5c55"), 1.7);
    solid(ctx, oval(5.6, 0, 3.6, 6), ramp(ctx, 3, -6, 8, 6, "#7de8d4", "#1b9a88", "#0a4d47"), 1.5);
    const gold = ctx.createRadialGradient(-5, -3.4, 0.5, -1.8, 0, 9.4);
    for (const [at, color] of [[0, "#fffde0"], [0.3, "#ffe25e"], [0.7, "#f3ab1a"], [1, "#a8620a"]] as const) gold.addColorStop(at, color);
    solid(ctx, shell, gold, 1.8);
    line(ctx, "M-10.6 0 H7", LINE, 1);
    for (const side of [-1, 1]) for (const bow of [2.4, 4.6]) line(ctx, `M-9.4 ${side * bow * 0.6} Q-2 ${side * bow * 1.25} 5.2 ${side * bow * 0.7}`, "rgba(130,70,6,0.5)", 0.55);
    sparkle(ctx, -4.6, -3.4, 5);
  });
}

/** The snake's spine: a wave that gets wider toward the head. */
const SNAKE_SPINE: readonly [number, number][] = Array.from({ length: 33 }, (_, i) => {
  const t = i / 32;
  return [-13.5 + t * 25, Math.sin(t * Math.PI * 2.2) * 4.6 * (0.4 + t * 0.6)];
});

/** A green snake with a pale belly, a diamond pattern and an unfriendly face. */
export function drawSnake(ctx: Ctx, cx: number, cy: number, r: number): void {
  const spine = new Path2D();
  SNAKE_SPINE.forEach(([x, y], i) => (i ? spine.lineTo(x, y) : spine.moveTo(x, y)));
  const [hx, hy] = SNAKE_SPINE[SNAKE_SPINE.length - 1];
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(r / UNIT, r / UNIT);
  ctx.lineCap = ctx.lineJoin = "round";
  const stroke = (style: string | CanvasGradient, width: number, dy = 0): void => {
    ctx.save();
    ctx.translate(0, dy);
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.stroke(spine);
    ctx.restore();
  };
  line(ctx, `M${hx + 5} ${hy + 0.8} h3.6 l1.8 -1.5 m-1.8 1.5 l1.8 1.4`, LINE, 1.7);
  line(ctx, `M${hx + 5} ${hy + 0.8} h3.6 l1.8 -1.5 m-1.8 1.5 l1.8 1.4`, "#ff5a4a", 0.8);
  withShadow(ctx, r, () => stroke(LINE, 7.4));
  stroke("#d8dc86", 5.6);
  stroke(ramp(ctx, 0, -6, 0, 6, "#a8d24f", "#5f9a2b", "#386418"), 4.4, -0.6);
  // Diamonds along the back, smaller toward the tail
  for (let i = 3; i < SNAKE_SPINE.length - 3; i += 4) {
    const [x, y] = SNAKE_SPINE[i];
    const s = 0.75 + (i / 32) * 0.55;
    fillPoly(ctx, [[x - 1.7 * s, y - 0.7], [x, y - 0.7 - 1.3 * s], [x + 1.7 * s, y - 0.7], [x, y - 0.7 + 1.3 * s]], "#2c5212");
    fillPoly(ctx, [[x - 0.7 * s, y - 0.7], [x, y - 0.7 - 0.5 * s], [x + 0.7 * s, y - 0.7], [x, y - 0.7 + 0.5 * s]], "#e4d23c");
  }
  // The head: wide at the jaws
  const head = new Path2D(`M${hx - 3.6} ${hy - 2.8} Q${hx} ${hy - 5} ${hx + 3.4} ${hy - 2.8} Q${hx + 6.4} ${hy - 1} ${hx + 6} ${hy + 0.8} Q${hx + 5} ${hy + 3.6} ${hx} ${hy + 3.9} Q${hx - 4.4} ${hy + 3.4} ${hx - 3.6} ${hy - 2.8} Z`);
  solid(ctx, head, ramp(ctx, 0, hy - 5, 0, hy + 4, "#b4dc5a", "#669f2e", "#3c6a1a"), 1.7);
  line(ctx, `M${hx + 5.4} ${hy + 1.6} Q${hx + 2} ${hy + 2.6} ${hx - 1} ${hy + 1.6}`, "#24430e", 0.7);
  solid(ctx, oval(hx + 1.6, hy - 1.6, 1.7, 1.6), "#ffe94d", 0.8);
  fillPoly(ctx, [[hx + 1.7, hy - 3], [hx + 2.2, hy - 1.6], [hx + 1.7, hy - 0.2], [hx + 1.2, hy - 1.6]], "#140c02");
  line(ctx, `M${hx - 0.6} ${hy - 3.9} L${hx + 3.4} ${hy - 2.5}`, LINE, 1.1); // brow
  ctx.restore();
}

/** One crystal standing on (x, y), leaning by `angle`: a lit side, a dark side and a cut tip. */
export function drawCrystal(ctx: Ctx, x: number, y: number, w: number, h: number, angle: number, base: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.lineCap = ctx.lineJoin = "round";
  const half = w / 2;
  const edge = -w * 0.08; // where the front edge runs
  const outline = new Path2D(`M${-half} 0 V${-h * 0.72} L${edge} ${-h} L${half} ${-h * 0.78} V0 Z`);
  solid(ctx, outline, ramp(ctx, 0, -h, 0, 0, shade(base, 0.55), base, shade(base, -0.35)), Math.max(1.6, w * 0.16));
  fillPoly(ctx, [[edge, -h], [half, -h * 0.78], [half, 0], [edge + w * 0.12, 0], [edge + w * 0.12, -h * 0.66]], shade(base, -0.45, 0.5));
  fillPoly(ctx, [[-half, -h * 0.72], [edge, -h], [edge + w * 0.12, -h * 0.66]], shade(base, 0.8, 0.75));
  fillPoly(ctx, [[-half * 0.72, -h * 0.6], [-half * 0.42, -h * 0.63], [-half * 0.42, -h * 0.16], [-half * 0.72, -h * 0.2]], "rgba(255,255,255,0.55)");
  ctx.restore();
}

/** A cluster of crystals growing out of a lump of stone. */
export function drawCrystalCluster(ctx: Ctx, cx: number, cy: number, r: number, base: string): void {
  const by = cy + r * 0.55;
  glow(ctx, cx, cy, r * 1.4, shade(base, 0.3, 0.3));
  withShadow(ctx, r, () => {
    ctx.fillStyle = LINE;
    ctx.fill(oval(cx, by, r * 0.95, r * 0.34));
  });
  solid(ctx, oval(cx, by, r * 0.95, r * 0.34), ramp(ctx, 0, by - r * 0.3, 0, by + r * 0.3, "#9a7a66", "#5b4234", "#35231a"), r * 0.13);
  drawCrystal(ctx, cx - r * 0.55, by, r * 0.42, r * 1.0, -0.55, base);
  drawCrystal(ctx, cx + r * 0.55, by, r * 0.42, r * 1.05, 0.5, base);
  drawCrystal(ctx, cx - r * 0.2, by, r * 0.5, r * 1.5, -0.15, base);
  drawCrystal(ctx, cx + r * 0.22, by + r * 0.06, r * 0.46, r * 1.2, 0.2, base);
  // Pebbles hide where they meet the stone
  for (const [dx, dy, s] of [[-0.62, 0.1, 0.17], [-0.28, 0.17, 0.2], [0.12, 0.2, 0.18], [0.5, 0.13, 0.19], [0.78, 0.02, 0.13]]) {
    solid(ctx, oval(cx + dx * r, by + dy * r, s * r, s * r * 0.75), ramp(ctx, 0, by + (dy - s) * r, 0, by + (dy + s) * r, "#b39480", "#6a4d3c"), r * 0.07);
  }
  sparkle(ctx, cx - r * 0.42, cy - r * 0.75, r * 0.42);
}
