/**
 * Big Gus: a fat furnace robot that has seen better days, and the conveyor belt that feeds him. As with the Rock
 * Golem: a few big plain shapes. The robot is drawn in his own units (world px), looking left, with (0, 0) on the
 * floor under his belly; everything that moves is a picture of its own.
 */
import type Phaser from "phaser";
import { ART_SCALE, fillPoly, glow, oval, paint, polygon, ramp, rounded, shade, solid, sparkle, withShadow, type Ctx } from "./canvas";

export const PAINT = "#4f8a80";
export const IRON = "#59636b";
const RUST = "#a4582a";
type Point = readonly [number, number];

/** Joints and spots on him, in his own units. The rest of the drawing uses the same numbers. */
export const GUS = {
  /** The middle of the furnace, and how big its hole is. */
  furnace: { x: -8, y: -178, r: 98 },
  /** The head nods here (its own (0, 0)). */
  head: { x: -34, y: -412 },
  /** The end of the stovepipe. */
  pipe: { x: 138, y: -430 },
  shoulder: { x: 206, y: -254 },
  /** From shoulder to elbow, and from there to the claw. */
  upperArm: 98,
  foreArm: 74,
  /** Where his claws hang when he's asleep. */
  claw: { x: 240, y: -88 },
} as const;

/** The belt's own numbers: from the middle of a piece down to the belt, and how thick the whole thing is. */
export const BELT_BELOW = 28;
const BELT_DEEP = 34;
/** Rollers and cleats are this far apart. */
export const ROLLER_GAP = 31;

// --- Building blocks ----------------------------------------------------------------------------

const edge = (color: string) => shade(color, -0.76);

function shape(...points: Point[]): Path2D {
  const p = new Path2D();
  points.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
  p.closePath();
  return p;
}

/** A shape with a thick dark edge and a shadow. */
function slab(ctx: Ctx, path: Path2D, fill: string | CanvasGradient, line: number, color: string): void {
  ctx.save();
  ctx.shadowColor = "rgba(0, 0, 0, 0.42)";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 9;
  ctx.lineJoin = "round";
  ctx.strokeStyle = ctx.fillStyle = edge(color);
  ctx.lineWidth = line * 2;
  ctx.stroke(path);
  ctx.fill(path);
  ctx.restore();
  ctx.fillStyle = fill;
  ctx.fill(path);
}

function bolt(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.fillStyle = edge(IRON);
  ctx.fill(oval(x, y, r + 2, r + 2));
  ctx.fillStyle = shade(IRON, 0.42);
  ctx.fill(oval(x - 0.5, y - 0.8, r, r));
}

/** A straight tube from one joint to the next. */
function tube(ctx: Ctx, [x0, y0]: Point, [x1, y1]: Point, w: number, color: string): void {
  const length = Math.hypot(x1 - x0, y1 - y0);
  ctx.save();
  ctx.translate(x0, y0);
  ctx.rotate(Math.atan2(y1 - y0, x1 - x0));
  const p = new Path2D();
  p.rect(0, -w / 2, length, w);
  slab(ctx, p, color, 5.5, color);
  ctx.fillStyle = shade(color, 0.28);
  ctx.fillRect(0, -w / 2, length, w / 3);
  ctx.fillStyle = shade(color, -0.36);
  ctx.fillRect(0, w / 5, length, w * 0.3);
  ctx.restore();
}

function joint(ctx: Ctx, x: number, y: number, r: number): void {
  slab(ctx, oval(x, y, r, r), shade(IRON, 0.05), 6, IRON);
  ctx.fillStyle = shade(IRON, 0.36);
  ctx.fill(oval(x - r * 0.12, y - r * 0.16, r * 0.56, r * 0.56));
  ctx.fillStyle = edge(IRON);
  ctx.fill(oval(x, y, r * 0.2, r * 0.2));
}

/** A flat patch of rust, with what the rain has washed down from it: [from the left, length, width]. */
function rust(ctx: Ctx, x: number, y: number, w: number, h: number, runs: [number, number, number][]): void {
  ctx.fillStyle = shade(RUST, -0.16, 0.82);
  ctx.fill(shape([x, y], [x + w, y], [x + w * 0.92, y + h * 0.55], [x + w * 0.62, y + h * 0.5], [x + w * 0.44, y + h], [x + w * 0.2, y + h * 0.6]));
  ctx.fillStyle = shade(RUST, 0.16, 0.82);
  ctx.fill(oval(x + w * 0.42, y + h * 0.24, w * 0.2, h * 0.13, 0.1));
  ctx.fillStyle = shade(RUST, -0.1, 0.54);
  for (const [from, length, width] of runs) ctx.fill(rounded(x + from, y + h * 0.4, width, length, width / 2));
}

// --- The robot ------------------------------------------------------------------------------------

function drawBody(ctx: Ctx): void {
  ctx.fillStyle = "rgba(15, 6, 0, 0.5)";
  ctx.fill(oval(0, 0, 305, 24));
  // Neck
  tube(ctx, [-30, -318], [-30, -372], 46, IRON);
  ctx.strokeStyle = edge(IRON);
  ctx.lineWidth = 5;
  for (const y of [-356, -342]) ctx.stroke(new Path2D(`M-53 ${y} H-7`));
  // A fat boiler made of straight panels
  const body = shape([-118, -326], [118, -326], [190, -272], [222, -196], [222, -112], [190, -40], [130, -12], [-130, -12], [-190, -40], [-222, -112], [-222, -196], [-190, -272]);
  slab(ctx, body, PAINT, 8, PAINT);
  ctx.save();
  ctx.clip(body);
  for (const [from, to, light] of [[-222, -150, -0.12], [-150, -56, 0.24], [-56, 56, 0.1], [56, 146, -0.1], [146, 222, -0.4]]) {
    ctx.fillStyle = shade(PAINT, light);
    ctx.fillRect(from, -330, to - from + 1, 330);
  }
  ctx.fillStyle = "rgba(0, 0, 0, 0.26)";
  ctx.fillRect(-230, -64, 460, 64);
  ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
  ctx.fill(shape([-200, -330], [200, -330], [176, -292], [-176, -292]));
  ctx.strokeStyle = shade(PAINT, -0.62);
  for (const x of [-150, 146]) ctx.stroke(new Path2D(`M${x} -330 V0`));
  for (const y of [-292, -64]) ctx.stroke(new Path2D(`M-230 ${y} H230`));
  rust(ctx, 150, -290, 66, 54, [[14, 66, 9], [34, 40, 8]]);
  rust(ctx, -148, -62, 58, 42, [[12, 30, 8]]);
  rust(ctx, -208, -238, 40, 40, [[12, 46, 8]]);
  ctx.restore();
  drawFurnace(ctx);
  // A patch, screwed on crooked, with one screw missing
  ctx.save();
  ctx.translate(166, -118);
  ctx.rotate(0.12);
  slab(ctx, rounded(-32, -30, 64, 58, 4), shade(RUST, 0.02), 5, RUST);
  ctx.fillStyle = shade(RUST, 0.26);
  ctx.fillRect(-32, -30, 64, 13);
  for (const [x, y] of [[-22, -19], [22, -19], [22, 18]]) bolt(ctx, x, y, 3.8);
  ctx.fillStyle = edge(RUST);
  ctx.fill(oval(-22, 18, 4, 4));
  ctx.restore();
}

/** The hole of the furnace in its iron frame. (The fire in it is alive: components/bigGus.ts.) */
function drawFurnace(ctx: Ctx): void {
  const { x, y, r } = GUS.furnace;
  slab(ctx, oval(x, y, r + 19, r + 19), shade(IRON, 0.12), 6, IRON);
  ctx.strokeStyle = shade(IRON, 0.5);
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(x, y, r + 14, Math.PI * 1.02, Math.PI * 1.62);
  ctx.stroke();
  for (let i = 0; i < 8; i++) if (i !== 1) bolt(ctx, x + Math.cos(i * 0.785 + 0.39) * (r + 10), y + Math.sin(i * 0.785 + 0.39) * (r + 10), 4.2);
  const hole = oval(x, y, r, r);
  ctx.fillStyle = ramp(ctx, 0, y - r, 0, y + r, "#120705", "#25100a");
  ctx.fill(hole);
  ctx.strokeStyle = edge(IRON);
  ctx.lineWidth = 7;
  ctx.stroke(hole);
}

/** His legs stick straight out in front: a short tube and a flat foot. */
function drawFeet(ctx: Ctx): void {
  for (const x of [-116, 112]) {
    slab(ctx, rounded(x - 54, -86, 108, 84, 12), shade(IRON, -0.06), 6.5, IRON);
    ctx.fillStyle = shade(IRON, 0.3);
    ctx.fill(rounded(x - 54, -86, 108, 20, [12, 12, 0, 0]));
    ctx.strokeStyle = edge(IRON);
    ctx.lineWidth = 5;
    for (const y of [-46, -26]) ctx.stroke(new Path2D(`M${x - 36} ${y} H${x + 36}`));
  }
}

/** The stovepipe, with a kink in it. */
function drawPipe(ctx: Ctx): void {
  tube(ctx, [112, -290], [112, -362], 44, IRON);
  tube(ctx, [113, -356], [136, -424], 42, IRON);
  slab(ctx, shape([88, -368], [138, -350], [136, -336], [88, -354]), shade(IRON, 0.3), 4.5, IRON);
}

/** His head, without what's alive in it (the light behind his lenses and the shutters in front of them). */
function drawHead(ctx: Ctx): void {
  // A bent antenna
  ctx.lineCap = ctx.lineJoin = "round";
  const antenna = new Path2D("M30 -56 L34 -84 L62 -98");
  ctx.strokeStyle = edge(IRON);
  ctx.lineWidth = 11;
  ctx.stroke(antenna);
  ctx.strokeStyle = shade(IRON, 0.4);
  ctx.lineWidth = 5;
  ctx.stroke(antenna);
  slab(ctx, oval(68, -100, 9, 9), "#d9573c", 4.5, "#8c3322");
  for (const side of [-1, 1]) slab(ctx, rounded(side * 88 - 11, -20, 22, 40, 5), shade(IRON, 0.14), 5.5, IRON);
  // The box: flat front, the top lit, one corner knocked in
  const box = shape([-80, -46], [-70, -58], [46, -58], [58, -44], [80, -36], [80, 42], [70, 54], [-70, 54], [-80, 42]);
  slab(ctx, box, PAINT, 7, PAINT);
  ctx.save();
  ctx.clip(box);
  ctx.fillStyle = shade(PAINT, 0.32);
  ctx.fillRect(-90, -60, 180, 17);
  ctx.fillStyle = shade(PAINT, -0.3);
  ctx.fillRect(-90, 41, 180, 20);
  ctx.fillStyle = shade(PAINT, -0.42);
  ctx.fill(shape([46, -60], [84, -60], [84, -30], [60, -28]));
  rust(ctx, -82, 12, 34, 34, [[6, 30, 7]]);
  ctx.restore();
  for (const { x, y, r } of LENSES) slab(ctx, oval(x, y, r + 3, r + 3), "#1d2327", 4.5, IRON);
  // His mouth is a loudspeaker
  ctx.fillStyle = edge(PAINT);
  ctx.fill(rounded(-34, 24, 66, 19, 4));
  ctx.fillStyle = shade(IRON, 0.3);
  for (let i = 0; i < 4; i++) ctx.fillRect(-28 + i * 15.5, 27, 7, 13);
}

/** His lenses, in the head's own units. The second one is on its way out. */
export const LENSES = [
  { x: -34, y: -8, r: 22 },
  { x: 32, y: -8, r: 22 },
] as const;

/** An arm down to the elbow, hanging straight down from the shoulder at (0, 0). */
function drawUpperArm(ctx: Ctx): void {
  tube(ctx, [0, GUS.upperArm], [0, 0], 38, PAINT);
  joint(ctx, 0, 0, 38);
}

/** From the elbow at (0, 0) to the claw. One of its fingers may be broken off. */
function drawForeArm(ctx: Ctx, broken: boolean): void {
  tube(ctx, [0, GUS.foreArm], [0, 0], 34, PAINT);
  joint(ctx, 0, 0, 25);
  ctx.save();
  ctx.translate(0, GUS.foreArm + 4);
  for (const side of [-1, 1]) {
    const finger =
      broken && side > 0
        ? shape([8, 10], [36, 12], [44, 26], [30, 40], [12, 34])
        : shape([side * 8, 8], [side * 38, 10], [side * 48, 44], [side * 30, 74], [side * 16, 68], [side * 26, 44], [side * 14, 32]);
    slab(ctx, finger, shade(IRON, side < 0 ? 0.24 : -0.05), 5.5, IRON);
  }
  ctx.restore();
  joint(ctx, 0, GUS.foreArm + 4, 25);
}

/** The lever on the side of the belt: a stick with a red knob, turning at (0, 0). */
function drawLever(ctx: Ctx): void {
  ctx.lineCap = "round";
  for (const [width, color] of [[14, edge(IRON)], [7, shade(IRON, 0.4)]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke(new Path2D("M0 0 V-52"));
  }
  slab(ctx, oval(0, -58, 13, 13), "#d9573c", 4.5, "#8c3322");
  ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
  ctx.fill(oval(-4, -62, 4.5, 3.5));
}

function drawLeverBox(ctx: Ctx): void {
  slab(ctx, rounded(-24, -16, 48, 34, 6), shade(IRON, 0.1), 5, IRON);
  ctx.fillStyle = shade(IRON, 0.36);
  ctx.fillRect(-20, -15, 40, 8);
  ctx.fillStyle = edge(IRON);
  ctx.fill(rounded(-15, -3, 30, 9, 4));
}

// --- The belt ---------------------------------------------------------------------------------------

/** A stretch of belt this long, lying flat: the top is at y = 0. */
function drawStretch(ctx: Ctx, length: number): void {
  const line = (y: number, width: number, style: string) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.stroke(new Path2D(`M0 ${y} H${length}`));
  };
  ctx.lineCap = "round";
  line(14, 34, "#1a0f07");
  line(14, 28, "#454d55");
  line(14, 18, "#23282d");
  for (let x = 14; x < length - 6; x += ROLLER_GAP) {
    solid(ctx, oval(x, 14, 8.5, 8.5), ramp(ctx, x, 6, x, 22, "#b7c1ca", "#6b757f", "#3c444c"), 1.6);
    ctx.fillStyle = "#23282d";
    ctx.fill(oval(x, 14, 2.6, 2.6));
  }
  line(2, 9, "#0f0c0a");
  line(1, 5.5, "#3a3330");
  line(-1, 1.4, "rgba(255, 240, 215, 0.35)");
  line(26, 6, "#0f0c0a");
  line(26, 3, "#3a3330");
}

/** A yellow plate on the belt's side: which way it runs. */
function drawArrow(ctx: Ctx): void {
  solid(ctx, rounded(-24, -10, 48, 20, 4), "#e9b52c", 2);
  ctx.fillStyle = "#23180a";
  for (const x of [-10, 4]) ctx.fill(shape([x - 5, -6], [x + 5, 0], [x - 5, 6], [x - 1, 0]));
}

/** Two wooden legs under the belt; (0, 0) is the top of the belt. */
function drawTrestle(ctx: Ctx): void {
  const beam = (path: string, width: number, color: string) => {
    ctx.strokeStyle = "#1c120a";
    ctx.lineWidth = width + 4;
    ctx.stroke(new Path2D(path));
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke(new Path2D(path));
  };
  for (const side of [-1, 1]) beam(`M${side * 8} 22 L${side * 22} 64`, 7, "#7a5230");
  beam("M-20 47 H20", 5, "#8f643c");
}

function rivets(ctx: Ctx, ...spots: Point[]): void {
  for (const [x, y] of spots) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
    ctx.fill(oval(x, y + 0.7, 2.6, 2.6));
    ctx.fillStyle = "#cfd6dc";
    ctx.fill(oval(x - 0.3, y - 0.3, 1.8, 1.8));
  }
}

const POST: [string, string, string] = ["#5a391d", "#96683c", "#64411f"];

/** A tunnel at the left edge of the ground; (0, 0) is where the belt comes out of it. */
function drawTunnel(ctx: Ctx): void {
  const hole = new Path2D("M-90 34 V-128 H18 Q44 -124 44 -96 V34 Z");
  ctx.fillStyle = ramp(ctx, -60, 0, 46, 0, "#080402", "#120904", "rgba(24, 12, 5, 0.94)");
  ctx.fill(hole);
  solid(ctx, rounded(34, -106, 17, 146, 3), ramp(ctx, 34, 0, 51, 0, ...POST), 2.8);
  solid(ctx, rounded(-90, -124, 150, 20, 4), ramp(ctx, 0, -124, 0, -104, "#a5764a", "#64411f"), 2.8);
  rivets(ctx, [42, -114], [-20, -114]);
}

/** The pit the belt comes up from, on the right; (0, 0) is where the belt comes out of it. */
function drawPit(ctx: Ctx): void {
  const g = ctx.createRadialGradient(40, -20, 20, 40, -20, 112);
  g.addColorStop(0, "#070302");
  g.addColorStop(0.72, "rgba(10, 5, 2, 0.97)");
  g.addColorStop(1, "rgba(20, 10, 5, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(-20, -140, 180, 240);
  solid(ctx, rounded(-22, -88, 17, 142, 3), ramp(ctx, -22, 0, -5, 0, "#64411f", "#96683c", "#5a391d"), 2.8);
  solid(ctx, rounded(-34, -104, 150, 20, 4), ramp(ctx, 0, -104, 0, -84, "#a5764a", "#64411f"), 2.8);
  rivets(ctx, [-14, -94], [90, -94]);
}

// --- What's on the belt, and what's in the furnace ------------------------------------------------

/** Coal: black glass, cut in big shiny planes. */
export function drawCoal(ctx: Ctx, x: number, y: number, r: number, rand: () => number): void {
  const sides = 7;
  const turn = rand() * 6;
  const corner = (i: number, far: number, dx = 0, dy = 0): [number, number] => {
    const a = turn + (i / sides) * Math.PI * 2;
    return [x + dx + Math.cos(a) * far, y + dy + Math.sin(a) * far];
  };
  const outer = Array.from({ length: sides }, (_, i) => corner(i, r * (0.88 + rand() * 0.2)));
  const inner = Array.from({ length: sides }, (_, i) => corner(i, r * (0.38 + rand() * 0.2), -r * 0.08, -r * 0.12));
  const path = shape(...outer);
  withShadow(ctx, r, () => {
    ctx.lineJoin = "round";
    ctx.lineWidth = r * 0.16;
    ctx.strokeStyle = "#050507";
    ctx.stroke(path);
    ctx.fillStyle = "#17171d";
    ctx.fill(path);
  });
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    const mx = (outer[i][0] + outer[j][0]) / 2 - x;
    const my = (outer[i][1] + outer[j][1]) / 2 - y;
    const lit = (-mx - my * 1.3) / r / 1.6 + (rand() - 0.5) * 0.35;
    const [base, more] = lit > 0 ? [[70, 74, 100], [80, 88, 110]] : [[26, 26, 34], [10, 10, 10]];
    fillPoly(ctx, [outer[i], outer[j], inner[j], inner[i]], `rgb(${base.map((c, k) => Math.round(c + lit * more[k])).join(", ")})`);
  }
  fillPoly(ctx, inner, ramp(ctx, x - r * 0.4, y - r * 0.5, x + r * 0.3, y + r * 0.3, "#8a93b5", "#2c2d3a"));
  ctx.strokeStyle = "rgba(190, 205, 255, 0.35)";
  ctx.lineWidth = r * 0.04;
  for (let i = 0; i < sides; i++) ctx.stroke(new Path2D(`M${inner[i].join(" ")} L${outer[i].join(" ")}`));
  sparkle(ctx, x - r * 0.34, y - r * 0.42, r * 0.3, 0.75);
}

/** The furnace's core: a ball of embers in an iron cage. */
export function drawCore(ctx: Ctx, x: number, y: number, r: number): void {
  glow(ctx, x, y, r * 1.5, "rgba(255, 150, 40, 0.55)", 0.3);
  const ball = ctx.createRadialGradient(x - r * 0.2, y - r * 0.25, r * 0.08, x, y, r * 0.86);
  ball.addColorStop(0, "#fffbd8");
  ball.addColorStop(0.4, "#ffcb3d");
  ball.addColorStop(0.8, "#f2701c");
  ball.addColorStop(1, "#a8320c");
  ctx.fillStyle = ball;
  ctx.fill(oval(x, y, r * 0.84, r * 0.84));
  const bars = [oval(x, y, r * 0.86, r * 0.86), oval(x, y, r * 0.36, r * 0.86), new Path2D(`M${x - r * 0.86} ${y} H${x + r * 0.86}`)];
  for (const [width, color] of [[r * 0.24, edge(IRON)], [r * 0.12, shade(IRON, 0.34)]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    for (const bar of bars) ctx.stroke(bar);
  }
  for (const [px, py] of polygon(x, y, r * 0.86, 4, 0)) {
    ctx.fillStyle = edge(IRON);
    ctx.fill(oval(px, py, r * 0.17, r * 0.17));
    ctx.fillStyle = shade(IRON, 0.5);
    ctx.fill(oval(px - r * 0.02, py - r * 0.03, r * 0.1, r * 0.1));
  }
}

// --- Pictures ---------------------------------------------------------------------------------------

/** Each part: [left, top, width, height] around its own (0, 0), and what to draw there. */
const PARTS = {
  body: [[-320, -390, 640, 430], drawBody],
  feet: [[-190, -108, 380, 130], drawFeet],
  pipe: [[66, -450, 112, 190], drawPipe],
  head: [[-120, -130, 240, 214], drawHead],
  upper: [[-62, -62, 124, 200], drawUpperArm],
  fore: [[-72, -46, 144, 226], (ctx: Ctx) => drawForeArm(ctx, false)],
  fore_broken: [[-72, -46, 144, 226], (ctx: Ctx) => drawForeArm(ctx, true)],
  lever: [[-28, -88, 56, 104], drawLever],
  lever_box: [[-42, -34, 84, 74], drawLeverBox],
  arrow: [[-28, -14, 56, 28], drawArrow],
  trestle: [[-32, 14, 64, 58], drawTrestle],
  tunnel: [[-96, -134, 160, 180], drawTunnel],
  pit: [[-40, -140, 200, 240], drawPit],
} as const satisfies Record<string, readonly [readonly [number, number, number, number], (ctx: Ctx) => void]>;

export type GusPart = keyof typeof PARTS;

/** Paint a part (once). */
function gusTexture(scene: Phaser.Scene, part: GusPart): string {
  const [[left, top, width, height], draw] = PARTS[part];
  const key = `gus:${part}`;
  paint(scene, key, width * ART_SCALE, height * ART_SCALE, (ctx) => {
    ctx.scale(ART_SCALE, ART_SCALE);
    ctx.translate(-left, -top);
    draw(ctx);
  });
  return key;
}

/** A part as an image whose own (0, 0) is at (x, y), and which turns around it. */
export function gusImage(scene: Phaser.Scene, part: GusPart, x = 0, y = 0): Phaser.GameObjects.Image {
  const [[left, top, width, height]] = PARTS[part];
  return scene.add.image(x, y, gusTexture(scene, part)).setOrigin(-left / width, -top / height).setScale(1 / ART_SCALE);
}

/** A stretch of belt of this length, from (0, 0) to the right. */
export function beltImage(scene: Phaser.Scene, length: number): Phaser.GameObjects.Image {
  const [pad, whole] = [20, Math.ceil(length)];
  const [width, height] = [whole + 2 * pad, BELT_DEEP + 2 * pad];
  const key = `gus:belt:${whole}`;
  paint(scene, key, width * ART_SCALE, height * ART_SCALE, (ctx) => {
    ctx.scale(ART_SCALE, ART_SCALE);
    ctx.translate(pad, pad);
    drawStretch(ctx, whole);
  });
  return scene.add.image(0, 0, key).setOrigin(pad / width, pad / height).setScale(1 / ART_SCALE);
}

/** Paint him ahead of time, a picture per step. */
export function* paintGus(scene: Phaser.Scene): Generator<void> {
  for (const part of Object.keys(PARTS) as GusPart[]) {
    gusTexture(scene, part);
    yield;
  }
}
