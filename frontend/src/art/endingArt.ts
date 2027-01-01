/** The evening after the last boss: the hills at sunset, the miner's cabin, the mouth of the mine and the cart they come home in. In menu units. */
import type Phaser from "phaser";
import { UI_HEIGHT, UI_SCALE, UI_WIDTH } from "../config";
import { sharpness } from "../ui/screen";
import { fillPoly, glow, LINE, oval, ramp, rounded, seeded, shade, solid, type Ctx } from "./canvas";

const W = UI_WIDTH;
const H = UI_HEIGHT;
/** Where the meadow starts, and the rails on it. */
export const MEADOW = 556;
export const RAILS = 652;
/** The cart comes out from behind this (x). */
export const MINE_MOUTH = 196;
/** The cabin stands here: its left wall and its floor; the door and the window in it. */
export const CABIN = { x: 1096, y: 604, w: 272, wall: 158 };
export const DOOR = { x: CABIN.x + 30, y: CABIN.y - 110, w: 62, h: 110 };
export const WINDOW = { x: CABIN.x + 138, y: CABIN.y - 118, w: 96, h: 64 };
export const CHIMNEY = { x: CABIN.x + 214, y: 322 };
/** The cart's wheels. */
export const WHEEL = { r: 21, apart: 56 };
export const CART = { w: 210, h: 104 };
export const CRATE = { w: 88, h: 58 };

type Part = "sky" | "sun" | "land" | "mouth" | "door" | "lit" | "night" | "cart" | "wheel" | "crate";
export const endingTexture = (part: Part): string => `ending:${part}`;

/** Paint a part `w` x `h` menu units large at the screen's own sharpness. */
function paintPart(scene: Phaser.Scene, part: Part, w: number, h: number, draw: (ctx: Ctx) => void): void {
  const key = endingTexture(part);
  if (scene.textures.exists(key)) return;
  const k = UI_SCALE * sharpness();
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(w * k);
  canvas.height = Math.ceil(h * k);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(canvas.width / w, canvas.height / h);
  draw(ctx);
  scene.textures.addCanvas(key, canvas);
}

export function paintEnding(scene: Phaser.Scene): void {
  paintPart(scene, "sky", W, MEADOW, sky);
  paintPart(scene, "sun", SUN.r * 2 + 4, SUN.r * 2 + 4, sun);
  paintPart(scene, "land", W, H, land);
  paintPart(scene, "mouth", MINE_MOUTH + 50, H, mouth);
  paintPart(scene, "door", DOOR.w, DOOR.h, door);
  paintPart(scene, "lit", WINDOW.w, WINDOW.h, litWindow);
  paintPart(scene, "night", W, MEADOW, night);
  paintPart(scene, "cart", CART.w, CART.h, cart);
  paintPart(scene, "wheel", WHEEL.r * 2 + 4, WHEEL.r * 2 + 4, wheel);
  paintPart(scene, "crate", CRATE.w + 8, CRATE.h + 8, crate);
}

/** A part as an image, `width` menu units wide. */
export function endingPart(scene: Phaser.Scene, part: Part, x: number, y: number, width: number): Phaser.GameObjects.Image {
  const image = scene.add.image(x, y, endingTexture(part)).setOrigin(0);
  return image.setScale(width / image.width);
}

// --- Landscape -------------------------------------------------------------------------------

export const SUN = { x: 520, y: 462, r: 60 };
/** The lantern by the mine. */
export const LANTERN = { x: MINE_MOUTH + 12, y: 522 };
/** The sign over the cabin's door (its middle). */
export const SIGN = { x: DOOR.x + DOOR.w / 2, y: DOOR.y - 20, w: 136, h: 23, tilt: -0.025 };

function ridge(ctx: Ctx, rand: () => number, base: number, low: number, high: number, step: number, lit: string, dark: string): void {
  const tops: [number, number][] = [];
  for (let x = -60; x <= W + 100; x += step * (0.6 + rand() * 0.8)) tops.push([x, base - low - rand() * (high - low)]);
  for (let i = 1; i < tops.length - 1; i++) {
    const [x, y] = tops[i];
    const [left, right] = [(tops[i - 1][0] + x) / 2 - step * 0.4, (tops[i + 1][0] + x) / 2 + step * 0.4];
    const foot = x + (rand() - 0.5) * step * 0.3;
    // The side that looks at the sun glows
    const sunLeft = x > SUN.x;
    fillPoly(ctx, [[left, base], [x, y], [foot, base]], sunLeft ? lit : dark);
    fillPoly(ctx, [[foot, base], [x, y], [right, base]], sunLeft ? dark : lit);
  }
}

function pine(ctx: Ctx, x: number, y: number, h: number, lit: string, dark: string): void {
  const [left, right] = x > SUN.x ? [lit, dark] : [dark, lit];
  ctx.fillStyle = dark;
  ctx.fillRect(x - h * 0.035, y - h * 0.16, h * 0.07, h * 0.18);
  for (let k = 0; k < 4; k++) {
    const top = y - h + k * h * 0.19;
    const w = h * (0.13 + k * 0.058);
    const foot = top + h * 0.33;
    fillPoly(ctx, [[x, top], [x - w, foot], [x - w * 0.45, foot - h * 0.025], [x, foot]], left);
    fillPoly(ctx, [[x, top], [x + w, foot], [x + w * 0.45, foot - h * 0.025], [x, foot]], right);
  }
}

function sky(ctx: Ctx): void {
  const rand = seeded(77);
  const air = ctx.createLinearGradient(0, 0, 0, MEADOW);
  for (const [at, color] of [[0, "#2a2456"], [0.26, "#5b3a78"], [0.5, "#b4527a"], [0.7, "#ef7f5c"], [0.87, "#ffb65e"], [1, "#ffdd94"]] as const) air.addColorStop(at, color);
  ctx.fillStyle = air;
  ctx.fillRect(0, 0, W, MEADOW + 10);
  for (let i = 0; i < 46; i++) { // the first stars
    ctx.fillStyle = `rgba(255,240,215,${0.15 + rand() * 0.5})`;
    ctx.beginPath();
    ctx.arc(rand() * W, rand() * rand() * 220, 0.7 + rand() * 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
  glow(ctx, SUN.x, SUN.y, 460, "rgba(255,214,130,0.6)");
  glow(ctx, SUN.x, SUN.y, 190, "rgba(255,244,200,0.75)");
  // Long flat clouds, lit from below
  for (let i = 0; i < 9; i++) {
    const [x, y, w] = [rand() * W, 210 + rand() * 210, 130 + rand() * 230];
    for (let k = 0; k < 5; k++) {
      const [dx, r] = [(k - 2) * w * 0.2 + rand() * 20, w * (0.16 + rand() * 0.14)];
      ctx.fillStyle = k % 2 ? "rgba(255,190,130,0.3)" : "rgba(214,104,118,0.34)";
      ctx.fill(oval(x + dx, y + (k % 2) * 4, r, 5 + rand() * 5));
    }
  }
}

function sun(ctx: Ctx): void {
  const c = SUN.r + 2;
  ctx.fillStyle = ramp(ctx, c, 0, c, 2 * c, "#fffbe0", "#ffe79a", "#ffc25a");
  ctx.beginPath();
  ctx.arc(c, c, SUN.r, 0, Math.PI * 2);
  ctx.fill();
}

/** Everything in front of the sky. */
function land(ctx: Ctx): void {
  const rand = seeded(78);
  ridge(ctx, rand, MEADOW + 4, 70, 168, 190, "#b8657a", "#7d4672");
  ctx.save();
  ctx.globalCompositeOperation = "source-atop"; // evening mist, on the hills only
  ctx.fillStyle = ramp(ctx, 0, MEADOW - 130, 0, MEADOW, "rgba(255,190,120,0)", "rgba(255,196,124,0.55)");
  ctx.fillRect(0, MEADOW - 130, W, 130);
  ctx.restore();
  const far = (x: number) => MEADOW - 26 - 20 * Math.sin(x * 0.0052 + 1.1) - 8 * Math.sin(x * 0.017);
  const line = (top: (x: number) => number, style: string | CanvasGradient, down: number) => {
    ctx.fillStyle = style;
    ctx.beginPath();
    ctx.moveTo(0, down);
    for (let x = 0; x <= W; x += 8) ctx.lineTo(x, top(x));
    ctx.lineTo(W, down);
    ctx.closePath();
    ctx.fill();
  };
  line(far, ramp(ctx, 0, MEADOW - 60, 0, MEADOW, "#6d4160", "#7c4d57"), MEADOW + 8);
  for (let x = 8; x < W; x += 15 + rand() * 30) pine(ctx, x, far(x) + 4, 30 + rand() * 24, "#7d4a5e", "#4e3152");
  for (let x = 20; x < W; x += 46 + rand() * 92) if (Math.abs(x - SUN.x) > 110) pine(ctx, x, MEADOW + 8, 66 + rand() * 62, "#6b4148", "#332540");

  // The meadow, with the last light on it
  const near = (x: number) => MEADOW + 3 * Math.sin(x * 0.01) + 2 * Math.sin(x * 0.031);
  line(near, ramp(ctx, 0, MEADOW, 0, H, "#8d7c3c", "#5d5a30", "#2c2f20", "#17170f"), H);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, MEADOW + 4, W, H);
  ctx.clip();
  ctx.globalCompositeOperation = "lighter";
  glow(ctx, SUN.x, MEADOW - 10, 420, "rgba(255,160,60,0.28)");
  ctx.restore();
  // A trodden path to the cabin's door
  const door = DOOR.x + DOOR.w / 2;
  fillPoly(ctx, [[door - 30, CABIN.y - 2], [door + 30, CABIN.y - 2], [door + 24, CABIN.y + 20], [door - 30, RAILS - 8], [door - 190, RAILS - 4], [door - 70, CABIN.y + 20]], "rgba(190,142,84,0.5)");
  tufts(ctx, rand);
  rails(ctx, RAILS);
  cabin(ctx);
  fence(ctx, 1394, 606, 4);
}

function tufts(ctx: Ctx, rand: () => number): void {
  for (let i = 0; i < 420; i++) {
    const y = MEADOW + 8 + rand() ** 1.3 * (H - MEADOW - 20);
    if (Math.abs(y - RAILS) < 14) continue;
    const size = 5 + ((y - MEADOW) / (H - MEADOW)) * 13;
    const x = rand() * W;
    ctx.strokeStyle = rand() < 0.45 ? "rgba(206,178,84,0.5)" : "rgba(28,34,16,0.5)";
    ctx.lineWidth = 1 + size * 0.07;
    ctx.beginPath();
    for (const lean of [-0.4, 0, 0.45]) {
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + lean * size * 0.3, y - size * 0.6, x + lean * size, y - size);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 46; i++) { // flowers
    const [x, y] = [rand() * W, MEADOW + 22 + rand() * 220];
    if (Math.abs(y - RAILS) < 18) continue;
    ctx.fillStyle = ["#ffd9a0", "#ff9d86", "#f6eab8"][Math.floor(rand() * 3)];
    ctx.beginPath();
    ctx.arc(x, y, 1.6 + rand() * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function rails(ctx: Ctx, y: number): void {
  ctx.fillStyle = "rgba(20,14,8,0.35)";
  ctx.fillRect(0, y - 3, W, 15);
  for (let x = -6; x < 1120; x += 34) {
    solid(ctx, rounded(x, y - 1, 21, 9, 2), ramp(ctx, 0, y, 0, y + 9, "#8a5d36", "#54351c"), 1.6);
  }
  ctx.fillStyle = "#2a1c18";
  ctx.fillRect(0, y - 6, 1124, 7);
  ctx.fillStyle = "#c9a58a";
  ctx.fillRect(0, y - 5, 1124, 2);
  ctx.fillStyle = "#7d6a66";
  ctx.fillRect(0, y - 3, 1124, 3);
  // The buffer at the end of the line
  solid(ctx, rounded(1112, y - 40, 15, 46, 3), ramp(ctx, 1112, 0, 1127, 0, "#a9703f", "#6a4223"), 2);
  solid(ctx, rounded(1100, y - 36, 16, 16, 4), ramp(ctx, 0, y - 36, 0, y - 20, "#d85a45", "#8b2c24"), 2);
}

function fence(ctx: Ctx, x: number, y: number, posts: number): void {
  for (const dy of [30, 15]) solid(ctx, rounded(x - 6, y - dy, posts * 30, 6, 2), "#7a4f31", 1.4);
  for (let i = 0; i < posts; i++) solid(ctx, rounded(x + i * 30, y - 40, 9, 42, 2), ramp(ctx, x + i * 30, 0, x + i * 30 + 9, 0, "#b07a4a", "#6a4128"), 1.6);
}

// --- The cabin -------------------------------------------------------------------------------

function logs(ctx: Ctx, x: number, y: number, w: number, h: number, rows: number): void {
  const each = h / rows;
  for (let i = 0; i < rows; i++) {
    const top = y + i * each;
    solid(ctx, rounded(x - (i % 2 ? 9 : 3), top, w + (i % 2 ? 18 : 6), each, each * 0.42), ramp(ctx, 0, top, 0, top + each, "#d59659", "#a2683a", "#643c20"), 1.8);
    ctx.strokeStyle = "rgba(60,30,12,0.35)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let k = 0; k < 4; k++) {
      const gx = x + ((k * 71 + i * 43) % (w - 40));
      ctx.moveTo(gx, top + each * 0.55);
      ctx.lineTo(gx + 30, top + each * 0.5);
    }
    ctx.stroke();
    if (i % 2 === 0) continue;
    for (const cx of [x - 4, x + w + 4]) { // cut ends
      solid(ctx, oval(cx, top + each / 2, each * 0.42, each * 0.42), "#e0b07a", 1.4);
      ctx.strokeStyle = "rgba(110,62,28,0.7)";
      ctx.beginPath();
      ctx.arc(cx, top + each / 2, each * 0.2, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function cabin(ctx: Ctx): void {
  const { x, y, w, wall } = CABIN;
  ctx.fillStyle = "rgba(12,10,6,0.4)";
  ctx.fill(oval(x + w / 2 + 30, y + 4, w * 0.66, 12));
  // Chimney of field stones
  const stones = seeded(9);
  solid(ctx, rounded(CHIMNEY.x - 19, CHIMNEY.y + 6, 38, 110, 4), "#6c6066", 2);
  for (let row = 0; row < 6; row++) {
    for (let k = 0; k < 3; k++) solid(ctx, rounded(CHIMNEY.x - 17 + k * 12 - (row % 2) * 4, CHIMNEY.y + 11 + row * 13, 11 + stones() * 3, 11, 4), shade("#8d7f82", (stones() - 0.5) * 0.35), 1);
  }
  solid(ctx, rounded(CHIMNEY.x - 24, CHIMNEY.y, 48, 10, 3), "#8d7f82", 2);

  logs(ctx, x, y - wall, w, wall, 9);
  ctx.fillStyle = ramp(ctx, x, 0, x + w, 0, "rgba(255,190,110,0.2)", "rgba(40,16,40,0)", "rgba(30,14,44,0.42)");
  ctx.fillRect(x - 9, y - wall, w + 18, wall);
  // Roof: shingles, with the sunset on their edges
  const eaves = y - wall + 12;
  const top = eaves - 92;
  const roof = new Path2D();
  roof.moveTo(x - 32, eaves);
  roof.lineTo(x + 26, top);
  roof.lineTo(x + w - 20, top);
  roof.lineTo(x + w + 34, eaves);
  roof.closePath();
  solid(ctx, roof, ramp(ctx, x, 0, x + w, 0, "#a84c3a", "#7d3434", "#532536"), 3);
  ctx.save();
  ctx.clip(roof);
  const rand = seeded(31);
  for (let row = 0; row < 6; row++) {
    const ry = top + row * 16;
    for (let sx = x - 50 - (row % 2) * 12; sx < x + w + 50; sx += 24) {
      ctx.fillStyle = `rgba(${rand() < 0.5 ? "255,170,110" : "40,10,30"},${0.06 + rand() * 0.13})`;
      ctx.fillRect(sx, ry, 23, 15);
    }
    ctx.fillStyle = "rgba(30,8,20,0.5)";
    ctx.fillRect(x - 50, ry + 15, w + 100, 1.6);
  }
  ctx.restore();
  ctx.fillStyle = "rgba(255,214,150,0.75)";
  ctx.fillRect(x + 27, top - 1, w - 48, 2.4);
  solid(ctx, rounded(x - 36, eaves - 4, w + 74, 10, 4), ramp(ctx, 0, eaves - 4, 0, eaves + 6, "#b9754a", "#6c3f26"), 2);

  // Doorway (the door itself is a part of its own) and window
  solid(ctx, rounded(DOOR.x - 8, DOOR.y - 8, DOOR.w + 16, DOOR.h + 8, 4), "#5b351c", 2);
  ctx.fillStyle = ramp(ctx, 0, DOOR.y, 0, DOOR.y + DOOR.h, "#ffe2a0", "#ffb95a", "#d87d35");
  ctx.fillRect(DOOR.x, DOOR.y, DOOR.w, DOOR.h);
  solid(ctx, rounded(DOOR.x - 16, CABIN.y - 3, DOOR.w + 32, 9, 3), "#9a6a3e", 2);
  ctx.save();
  ctx.translate(SIGN.x, SIGN.y);
  ctx.rotate(SIGN.tilt);
  solid(ctx, rounded(-SIGN.w / 2, -SIGN.h / 2, SIGN.w, SIGN.h, 4), ramp(ctx, 0, -SIGN.h / 2, 0, SIGN.h / 2, "#7d4a29", "#54301a"), 2);
  for (const nail of [-1, 1]) solid(ctx, oval(nail * (SIGN.w / 2 - 6), 0, 1.8, 1.8), "#d9c4a8", 0.6);
  ctx.restore();
  solid(ctx, rounded(WINDOW.x - 8, WINDOW.y - 8, WINDOW.w + 16, WINDOW.h + 18, 4), "#6c3f22", 2);
  ctx.fillStyle = ramp(ctx, WINDOW.x, WINDOW.y, WINDOW.x + WINDOW.w, WINDOW.y + WINDOW.h, "#8c5470", "#463355", "#2b2440");
  ctx.fillRect(WINDOW.x, WINDOW.y, WINDOW.w, WINDOW.h);
  fillPoly(ctx, [[WINDOW.x + 10, WINDOW.y], [WINDOW.x + 34, WINDOW.y], [WINDOW.x + 8, WINDOW.y + WINDOW.h], [WINDOW.x, WINDOW.y + WINDOW.h], [WINDOW.x, WINDOW.y + 26]], "rgba(255,190,140,0.3)");
  bars(ctx, WINDOW.x, WINDOW.y);
  for (let i = 0; i < 6; i++) { // the window box
    ctx.fillStyle = i % 2 ? "#ff8a73" : "#ffd27a";
    ctx.fill(oval(WINDOW.x + 8 + i * 16, WINDOW.y + WINDOW.h + 4 - (i % 3), 6, 5));
  }
  solid(ctx, rounded(WINDOW.x - 10, WINDOW.y + WINDOW.h + 7, WINDOW.w + 20, 13, 3), ramp(ctx, 0, WINDOW.y + WINDOW.h + 7, 0, WINDOW.y + WINDOW.h + 20, "#a9703f", "#68401f"), 2);
  // Firewood, and a pickaxe that won't be needed tomorrow
  for (const [dx, dy] of [[0, 0], [17, 0], [34, 0], [8, -14], [25, -14], [17, -28]]) solid(ctx, oval(x + w - 44 + dx, y - 8 + dy, 8.5, 8.5), "#d9a56c", 1.8);
  ctx.save();
  ctx.translate(x + 12, y - 4);
  ctx.rotate(0.16);
  solid(ctx, rounded(-3, -76, 6, 76, 2), "#b07a48", 1.8);
  const pick = new Path2D("M -26 -66 Q 0 -90 26 -66 Q 0 -78 -26 -66 Z");
  solid(ctx, pick, ramp(ctx, -26, 0, 26, 0, "#e6dfe0", "#8b8792"), 1.8);
  ctx.restore();
}

function bars(ctx: Ctx, x: number, y: number): void {
  ctx.fillStyle = "#6c3f22";
  ctx.fillRect(x + WINDOW.w / 2 - 2.5, y, 5, WINDOW.h);
  ctx.fillRect(x, y + WINDOW.h / 2 - 2.5, WINDOW.w, 5);
}

/** The window with the lamp on inside, and curtains. */
function litWindow(ctx: Ctx): void {
  const { w, h } = WINDOW;
  ctx.fillStyle = ramp(ctx, 0, 0, 0, h, "#fff3bd", "#ffd273", "#ffad4a");
  ctx.fillRect(0, 0, w, h);
  for (const side of [0, 1]) {
    ctx.save();
    if (side) ctx.transform(-1, 0, 0, 1, w, 0);
    fillPoly(ctx, [[0, 0], [30, 0], [16, 26], [4, h], [0, h]], "rgba(214,84,62,0.85)");
    fillPoly(ctx, [[8, 0], [14, 0], [6, 30], [2, h], [1, h]], "rgba(255,220,170,0.3)");
    ctx.restore();
  }
}

function door(ctx: Ctx): void {
  const { w, h } = DOOR;
  ctx.fillStyle = "#4a2a14";
  ctx.fillRect(0, 0, w, h);
  for (let k = 0; k < 4; k++) {
    ctx.fillStyle = ramp(ctx, (k * w) / 4, 0, ((k + 1) * w) / 4, 0, "#a66a3a", "#7c4a26");
    ctx.fillRect((k * w) / 4 + 1, 1, w / 4 - 2, h - 2);
  }
  for (const y of [16, h - 28]) {
    ctx.fillStyle = "#3b3134";
    ctx.fillRect(0, y, w * 0.72, 7);
    ctx.fillStyle = "rgba(255,255,255,0.25)";
    ctx.fillRect(0, y, w * 0.72, 1.5);
  }
  solid(ctx, oval(w - 10, h * 0.54, 4, 4), "#ffcf5a", 1.4);
}

// --- The mine --------------------------------------------------------------------------------

/** A heap of rock with a way in on its right side: the cart comes out from behind it. */
function mouth(ctx: Ctx): void {
  const rand = seeded(5);
  const right = MINE_MOUTH;
  const mound = new Path2D();
  mound.moveTo(-10, H);
  mound.lineTo(-10, 430);
  mound.bezierCurveTo(50, 398, 120, 430, right - 26, 498);
  mound.lineTo(right - 8, RAILS + 16);
  mound.bezierCurveTo(right - 30, RAILS + 70, 120, RAILS + 100, 60, H);
  mound.closePath();
  solid(ctx, mound, ramp(ctx, 0, 420, right, 700, "#8a6049", "#5b3b3b", "#2d2029"), 3);
  ctx.save();
  ctx.clip(mound);
  for (let i = 0; i < 34; i++) {
    const [x, y, r] = [rand() * right, 440 + rand() * 340, 12 + rand() * 24];
    const turn = rand() * 6;
    const at = (k: number, d: number): [number, number] => [x + Math.cos(turn + k * 1.05) * r * d, y + Math.sin(turn + k * 1.05) * r * d * 0.8];
    fillPoly(ctx, [0, 1, 2, 3, 4, 5].map((k) => at(k, 1)), rand() < 0.5 ? "rgba(255,178,120,0.1)" : "rgba(24,12,24,0.2)");
  }
  ctx.restore();
  ctx.strokeStyle = "rgba(255,190,120,0.55)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-10, 433);
  ctx.bezierCurveTo(50, 401, 120, 433, right - 28, 501);
  ctx.stroke();
  for (let i = 0; i < 16; i++) { // grass on top
    const k = rand();
    const [x, y] = [k * (right - 40), 424 + 62 * k ** 2.6 - 8 * Math.sin(k * 3)];
    ctx.strokeStyle = "rgba(196,164,84,0.8)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (const lean of [-4, 1, 6]) {
      ctx.moveTo(x, y + 4);
      ctx.lineTo(x + lean, y - 8 - rand() * 6);
    }
    ctx.stroke();
  }
  // Timber: the post on this side, and the beam
  solid(ctx, rounded(right - 30, 492, 24, RAILS - 484, 4), ramp(ctx, right - 30, 0, right - 6, 0, "#c48a53", "#7d4f2b"), 2.4);
  solid(ctx, rounded(right - 50, 474, 74, 24, 5), ramp(ctx, 0, 474, 0, 498, "#d39b60", "#82522c"), 2.4);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(right + 12, 498);
  ctx.lineTo(right + 12, 510);
  ctx.stroke();
  glow(ctx, LANTERN.x, LANTERN.y, 34, "rgba(255,214,120,0.75)");
  solid(ctx, rounded(right + 5, 510, 14, 22, 4), "#ffe9a0", 2);
}

// --- Loose parts -----------------------------------------------------------------------------

/** The cart from the side; its load stands out above it (drawn from the items themselves). */
function cart(ctx: Ctx): void {
  const { w, h } = CART;
  const body = new Path2D();
  body.moveTo(8, 20);
  body.lineTo(w - 8, 20);
  body.lineTo(w - 30, h - 14);
  body.lineTo(30, h - 14);
  body.closePath();
  solid(ctx, body, ramp(ctx, 0, 0, w, 0, "#9d8b94", "#6f6672", "#453d4e"), 3);
  ctx.save();
  ctx.clip(body);
  ctx.fillStyle = ramp(ctx, 0, 20, 0, h - 14, "rgba(255,200,140,0.32)", "rgba(20,10,30,0)", "rgba(20,10,30,0.5)");
  ctx.fillRect(0, 0, w, h);
  for (const x of [w * 0.33, w * 0.67]) {
    ctx.fillStyle = "rgba(25,16,32,0.5)";
    ctx.fillRect(x - 5, 0, 10, h);
    ctx.fillStyle = "rgba(255,220,180,0.25)";
    ctx.fillRect(x - 5, 0, 2, h);
  }
  ctx.fillStyle = "rgba(170,84,40,0.35)"; // rust
  for (const [x, y, r] of [[40, 80, 16], [150, 86, 20], [110, 34, 8], [176, 40, 10]]) ctx.fill(oval(x, y, r, r * 0.5));
  ctx.restore();
  solid(ctx, rounded(1, 10, w - 2, 15, 5), ramp(ctx, 0, 10, 0, 25, "#cbbcc0", "#786d78"), 2.6);
  for (let x = 16; x < w - 8; x += 29) solid(ctx, oval(x, 17.5, 2.8, 2.8), "#4b4352", 0.8);
  solid(ctx, rounded(26, h - 20, w - 52, 13, 4), "#3b3340", 2);
}

function wheel(ctx: Ctx): void {
  const c = WHEEL.r + 2;
  solid(ctx, oval(c, c, WHEEL.r, WHEEL.r), ramp(ctx, 0, 0, 2 * c, 2 * c, "#a5969c", "#4d4450"), 2.6);
  solid(ctx, oval(c, c, WHEEL.r * 0.66, WHEEL.r * 0.66), "#37303d", 1.6);
  ctx.strokeStyle = "#9b8d94";
  ctx.lineWidth = 4;
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.lineTo(c + Math.cos(a) * WHEEL.r * 0.64, c + Math.sin(a) * WHEEL.r * 0.64);
    ctx.stroke();
  }
  solid(ctx, oval(c, c, 5, 5), "#d8c9c6", 1.6);
}

function crate(ctx: Ctx): void {
  const { w, h } = CRATE;
  ctx.translate(4, 4);
  solid(ctx, rounded(0, 0, w, h, 4), "#8a5a33", 2.6);
  for (let k = 0; k < 4; k++) {
    ctx.fillStyle = ramp(ctx, 0, (k * h) / 4, 0, ((k + 1) * h) / 4, "#c98f57", "#99653a");
    ctx.fillRect(3, (k * h) / 4 + 2, w - 6, h / 4 - 2.5);
  }
  for (const x of [0, w - 13]) solid(ctx, rounded(x, 0, 13, h, 3), ramp(ctx, x, 0, x + 13, 0, "#d9a066", "#8d5c33"), 2);
  for (const [x, y] of [[6.5, 8], [6.5, h - 8], [w - 6.5, 8], [w - 6.5, h - 8]]) solid(ctx, oval(x, y, 1.8, 1.8), "#4a3020", 0.5);
}

/** The sky after dark: stars, and a moon. */
function night(ctx: Ctx): void {
  const rand = seeded(404);
  ctx.fillStyle = ramp(ctx, 0, 0, 0, MEADOW, "#0a0d2e", "#161a4a", "#2c2c66");
  ctx.fillRect(0, 0, W, MEADOW);
  for (let i = 0; i < 230; i++) {
    const [x, y] = [rand() * W, rand() ** 1.2 * (MEADOW - 40)];
    const r = 0.6 + rand() * 1.5;
    if (r > 1.8) glow(ctx, x, y, r * 6, "rgba(200,220,255,0.35)");
    ctx.fillStyle = `rgba(${rand() < 0.3 ? "255,232,200" : "225,235,255"},${0.35 + rand() * 0.6})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  glow(ctx, 250, 250, 170, "rgba(190,210,255,0.35)");
  // A crescent: a disc without what another disc, up and to the right, covers
  const [R, r, away, toward] = [38, 34, 20, -0.75];
  const open = Math.acos((R * R + away * away - r * r) / (2 * R * away));
  const from = (a: number) => Math.atan2(R * Math.sin(a) - away * Math.sin(toward), R * Math.cos(a) - away * Math.cos(toward));
  const moon = new Path2D();
  moon.arc(250, 250, R, toward + open, toward - open + Math.PI * 2);
  moon.arc(250 + away * Math.cos(toward), 250 + away * Math.sin(toward), r, from(toward - open), from(toward + open), true);
  moon.closePath();
  ctx.fillStyle = "#f6f2dc";
  ctx.fill(moon);
}
