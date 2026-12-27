/** The market after a boss: a striped stall and Squint, the short-sighted mole who runs it. */
import type Phaser from "phaser";
import { TITLE_FONT } from "../i18n/fonts";
import { isDense, t } from "../i18n";
import { fillPoly, glow, LINE, oval, paint, ramp, rounded, seeded, solid, type Ctx } from "./canvas";
import { coin, GOLD, WOOD } from "./iconParts";

/** Where the lanterns hang, as shares of the width (clear of the panel and the speech bubble). */
const LANTERNS = [0.355, 0.885];
/** Pixels per UI unit. */
const DENSITY = 3;

const PARTS = {
  body: { w: 250, h: 190, px: 125, py: 190 }, // pivot: middle of the counter's edge
  head: { w: 190, h: 170, px: 95, py: 140 }, // pivot: the chin
  headJoy: { w: 190, h: 170, px: 95, py: 140 },
  paw: { w: 70, h: 50, px: 35, py: 14 },
  tag: { w: 230, h: 66, px: 115, py: 0 },
  tagPicked: { w: 230, h: 66, px: 115, py: 0 },
  tagOff: { w: 230, h: 66, px: 115, py: 0 },
  sold: { w: 270, h: 120, px: 135, py: 60 },
  bubble: { w: 390, h: 124, px: 0, py: 62 }, // pivot: the tip of its tail
} as const;
export type MarketPart = keyof typeof PARTS;

const FUR = ["#a9805f", "#755340", "#43291f"] as const;
const PINK = ["#ffc9d2", "#ef93a6", "#b85468"] as const;
const CREAM = "#fbeccb";
const STRIPE = "#b23327";

function body(ctx: Ctx): void {
  // Round shoulders in a waistcoat, sleeves rolled up
  const back = new Path2D("M-104 6 Q-112 -70 -64 -108 Q0 -140 64 -108 Q112 -70 104 6 Z");
  solid(ctx, back, ramp(ctx, 0, -130, 0, 6, ...FUR), 4);
  ctx.save();
  ctx.clip(back);
  solid(ctx, new Path2D("M-80 10 Q-88 -66 -52 -112 L-16 -96 L0 -52 L16 -96 L52 -112 Q88 -66 80 10 Z"), ramp(ctx, 0, -110, 0, 10, "#7a9a4c", "#4d6b2a", "#2f4418"), 3.4);
  solid(ctx, new Path2D("M-16 -96 L0 -52 L16 -96 Q0 -88 -16 -96 Z"), ramp(ctx, 0, -96, 0, -52, "#fff8e6", "#e2cfa4"), 2.6);
  ctx.strokeStyle = "rgba(20,30,8,0.45)";
  ctx.lineWidth = 2.4;
  ctx.stroke(new Path2D("M0 -52 L0 10"));
  for (const y of [-36, -14]) solid(ctx, oval(8, y, 4, 4), ramp(ctx, 0, y - 4, 0, y + 4, ...GOLD), 1.8);
  // A watch chain, from a button to the pocket
  ctx.setLineDash([4.5, 3.5]);
  ctx.strokeStyle = "#ffd343";
  ctx.lineWidth = 3;
  ctx.stroke(new Path2D("M8 -14 Q30 10 52 -14"));
  ctx.setLineDash([]);
  ctx.restore();
  // Bow tie
  for (const s of [-1, 1]) solid(ctx, new Path2D(`M0 -92 L${s * 24} -104 Q${s * 29} -92 ${s * 24} -80 Z`), ramp(ctx, 0, -104, 0, -80, "#f0604f", "#a82218"), 2.8);
  solid(ctx, rounded(-6, -99, 12, 14, 4), "#c93a2c", 2.6);
}

/** A very thick lens, with a big eye swimming in it. */
function lens(ctx: Ctx, x: number, y: number, r: number, look: [number, number], shut: boolean): void {
  solid(ctx, oval(x, y, r + 5, r + 5), ramp(ctx, x, y - r, x, y + r, ...GOLD), 3.2);
  const glass = oval(x, y, r, r);
  ctx.fillStyle = ramp(ctx, x, y - r, x, y + r, "#f7ffff", "#cfe9ec", "#a9cfd6");
  ctx.fill(glass);
  ctx.save();
  ctx.clip(glass);
  for (const [k, alpha] of [[0.94, 0.5], [0.82, 0.34], [0.7, 0.2]]) {
    ctx.strokeStyle = `rgba(70,120,135,${alpha})`;
    ctx.lineWidth = 2;
    ctx.stroke(oval(x, y, r * k, r * k));
  }
  if (shut) {
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.stroke(new Path2D(`M${x - r * 0.52} ${y + 5} Q${x} ${y - r * 0.62} ${x + r * 0.52} ${y + 5}`));
  } else {
    const [dx, dy] = look;
    ctx.fillStyle = "#20120b";
    ctx.fill(oval(x + dx, y + dy, r * 0.4, r * 0.44));
    ctx.fillStyle = "#ffffff";
    ctx.fill(oval(x + dx + r * 0.13, y + dy - r * 0.16, r * 0.14, r * 0.14));
    ctx.fill(oval(x + dx - r * 0.12, y + dy + r * 0.18, r * 0.07, r * 0.07));
  }
  fillPoly(ctx, [[x - r, y - r * 0.1], [x - r * 0.1, y - r], [x + r * 0.2, y - r], [x - r, y + r * 0.25]], "rgba(255,255,255,0.4)");
  ctx.restore();
}

function head(ctx: Ctx, joy: boolean): void {
  for (const s of [-1, 1]) {
    solid(ctx, oval(s * 58, -72, 13, 15, s * 0.5), ramp(ctx, 0, -86, 0, -58, ...FUR), 3.4);
    ctx.fillStyle = "#d98a96";
    ctx.fill(oval(s * 59, -71, 6.5, 8, s * 0.5));
  }
  const skull = new Path2D("M-66 -36 Q-70 -108 0 -112 Q70 -108 66 -36 Q60 4 0 8 Q-60 4 -66 -36 Z");
  solid(ctx, skull, ramp(ctx, 0, -112, 0, 8, ...FUR), 4);
  ctx.save();
  ctx.clip(skull);
  ctx.fillStyle = "rgba(255,222,184,0.4)";
  ctx.fill(oval(0, 2, 44, 28));
  const rand = seeded(11);
  ctx.strokeStyle = "rgba(40,22,14,0.28)";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  for (let i = 0; i < 26; i++) {
    const x = -58 + rand() * 116;
    const y = -98 + rand() * 88;
    ctx.stroke(new Path2D(`M${x} ${y} l${x * 0.05} ${5 + rand() * 4}`));
  }
  ctx.restore();
  // Mouth: two big teeth
  if (joy) {
    const mouth = new Path2D("M-24 -14 Q0 -6 24 -14 Q20 10 0 11 Q-20 10 -24 -14 Z");
    solid(ctx, mouth, "#571a1c", 3);
    ctx.save();
    ctx.clip(mouth);
    ctx.fillStyle = "#e4727c";
    ctx.fill(oval(0, 10, 13, 7));
    ctx.restore();
  } else {
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 3.4;
    ctx.stroke(new Path2D("M-20 -10 Q0 0 20 -10"));
  }
  solid(ctx, rounded(-9, -8, 18, joy ? 12 : 11, [2, 2, 4, 4]), "#fffaf0", 2.4);
  ctx.lineWidth = 2;
  ctx.strokeStyle = LINE;
  ctx.stroke(new Path2D(`M0 -7 V${joy ? 3 : 2}`));
  // Glasses, one eye wandering off
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 8;
  ctx.stroke(new Path2D("M-10 -62 Q0 -70 10 -62"));
  ctx.strokeStyle = "#e39a12";
  ctx.lineWidth = 4;
  ctx.stroke(new Path2D("M-10 -62 Q0 -70 10 -62"));
  lens(ctx, -33, -56, 25, [5, 3], joy);
  lens(ctx, 33, -56, 25, [4, -6], joy);
  // Snout and whiskers
  ctx.strokeStyle = "rgba(42,20,8,0.75)";
  ctx.lineWidth = 2;
  for (const s of [-1, 1]) for (const [y, tip] of [[-30, -38], [-25, -24], [-20, -11]]) ctx.stroke(new Path2D(`M${s * 24} ${y} Q${s * 46} ${(y + tip) / 2 - 3} ${s * 68} ${tip}`));
  solid(ctx, oval(0, -30, 22, 16), ramp(ctx, 0, -46, 0, -14, ...PINK), 3.4);
  for (const s of [-1, 1]) {
    ctx.fillStyle = "#7c2c3d";
    ctx.fill(oval(s * 8, -26, 4, 4.6));
  }
  ctx.fillStyle = "rgba(255,255,255,0.75)";
  ctx.fill(oval(-7, -39, 7, 3.4, -0.3));
  // A dealer's green visor
  ctx.save();
  ctx.globalAlpha = 0.9;
  solid(ctx, new Path2D("M-62 -84 Q0 -112 62 -84 Q84 -76 86 -66 Q0 -96 -86 -66 Q-84 -76 -62 -84 Z"), ramp(ctx, 0, -104, 0, -66, "#9be37e", "#3f9a45", "#1f6430"), 3.4);
  ctx.restore();
  solid(ctx, new Path2D("M-64 -84 Q-60 -98 -48 -106 Q0 -122 48 -106 Q60 -98 64 -84 Q0 -112 -64 -84 Z"), ramp(ctx, 0, -118, 0, -84, "#4a3a2b", "#241810"), 3.2);
}

/** A broad digging paw, resting on the edge of the counter. */
function paw(ctx: Ctx): void {
  solid(ctx, new Path2D("M-26 6 Q-30 -12 -8 -12 L10 -12 Q30 -12 26 6 Q24 16 0 16 Q-24 16 -26 6 Z"), ramp(ctx, 0, -12, 0, 16, ...PINK), 3.2);
  for (const x of [-18, -6, 6, 18]) solid(ctx, new Path2D(`M${x - 5} 10 Q${x} 6 ${x + 5} 10 L${x + 1.5} 30 Q${x} 32 ${x - 1.5} 30 Z`), ramp(ctx, 0, 8, 0, 32, "#fffdf2", "#dcc9a0"), 2.4);
}

function tag(ctx: Ctx, fill: readonly [string, string]): void {
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 4.4;
  const string = new Path2D("M-92 25 Q-104 8 -92 0");
  ctx.stroke(string);
  ctx.strokeStyle = "#e6cf9c";
  ctx.lineWidth = 2;
  ctx.stroke(string);
  solid(ctx, new Path2D("M-108 32 L-90 8 H104 Q109 8 109 13 V51 Q109 56 104 56 H-90 Z"), ramp(ctx, 0, 8, 0, 56, ...fill), 3.4);
  ctx.strokeStyle = "rgba(90,50,16,0.35)";
  ctx.lineWidth = 1.6;
  ctx.setLineDash([5, 4]);
  ctx.stroke(rounded(-80, 13, 183, 38, 4));
  ctx.setLineDash([]);
  solid(ctx, oval(-92, 32, 6, 6), "#3a2415", 2.6);
}

function sold(ctx: Ctx): void {
  ctx.rotate(-0.16);
  ctx.strokeStyle = "#e2382b";
  ctx.lineWidth = 7;
  ctx.stroke(rounded(-112, -36, 224, 72, 12));
  ctx.lineWidth = 2.4;
  ctx.stroke(rounded(-103, -27, 206, 54, 7));
  ctx.fillStyle = "#e2382b";
  ctx.font = `900 ${isDense ? 44 : 54}px ${TITLE_FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(t("SOLD"), 0, 3, 190);
}

function bubble(ctx: Ctx): void {
  const shape = new Path2D("M0 0 L30 -14 V-44 Q30 -58 44 -58 H372 Q386 -58 386 -44 V44 Q386 58 372 58 H44 Q30 58 30 44 V12 Z");
  solid(ctx, shape, ramp(ctx, 0, -58, 0, 58, "#fffdf3", "#f6e6c0"), 3.6);
}

const ART: Record<MarketPart, (ctx: Ctx) => void> = {
  body,
  head: (ctx) => head(ctx, false),
  headJoy: (ctx) => head(ctx, true),
  paw,
  tag: (ctx) => tag(ctx, ["#ffeec0", "#e2b974"]),
  tagPicked: (ctx) => tag(ctx, ["#e3f7a8", "#8fc552"]),
  tagOff: (ctx) => tag(ctx, ["#bdb2a2", "#85796a"]),
  sold,
  bubble,
};

/** Room for outlines around a part. */
const PAD = 5;

export function marketTexture(scene: Phaser.Scene, part: MarketPart): string {
  const { w, h, px, py } = PARTS[part];
  const key = `market:${part}`;
  paint(scene, key, (w + 2 * PAD) * DENSITY, (h + 2 * PAD) * DENSITY, (ctx) => {
    ctx.scale(DENSITY, DENSITY);
    ctx.translate(px + PAD, py + PAD);
    ART[part](ctx);
  });
  return key;
}

export function marketPart(scene: Phaser.Scene, part: MarketPart, x = 0, y = 0): Phaser.GameObjects.Image {
  const { w, h, px, py } = PARTS[part];
  return scene.add
    .image(x, y, marketTexture(scene, part))
    .setOrigin((px + PAD) / (w + 2 * PAD), (py + PAD) / (h + 2 * PAD))
    .setScale(1 / DENSITY);
}

/** Below the counter: weathered boards and a short striped cloth. Darker than the cards in front of it. */
function shopFront(ctx: Ctx, width: number, counter: number, bottom: number): void {
  const [x0, x1] = [62, width - 62];
  const top = counter + 20;
  const n = 14;
  const w = (x1 - x0) / n;
  const rand = seeded(9);
  for (let i = 0; i < n; i++) {
    const x = x0 + i * w;
    const board = rounded(x, top, w, bottom - top - rand() * 7, [0, 0, 4, 4]);
    solid(ctx, board, ramp(ctx, 0, top, 0, bottom, ...(i % 2 ? ["#4a2d17", "#3d2412", "#2a170b"] : ["#553519", "#452914", "#301b0d"])), 3);
    ctx.save();
    ctx.clip(board);
    ctx.strokeStyle = "rgba(15,7,2,0.35)";
    ctx.lineWidth = 1.6;
    for (let k = 0; k < 7; k++) {
      const gx = x + 8 + rand() * (w - 16);
      const gy = top + rand() * (bottom - top - 90);
      ctx.stroke(new Path2D(`M${gx} ${gy} q${rand() * 6 - 3} ${40 + rand() * 30} 0 ${90 + rand() * 90}`));
    }
    ctx.restore();
    for (const y of [bottom - 26, top + 62]) {
      ctx.fillStyle = "rgba(10,5,2,0.6)";
      ctx.fill(oval(x + w / 2, y, 3.4, 3.4));
    }
  }
  const flap = w / 2;
  for (let i = 0; i < n * 2; i++) {
    const x = x0 + i * flap;
    const cloth = new Path2D(`M${x} ${top} H${x + flap} V${top + 22} A${flap / 2} 13 0 0 1 ${x} ${top + 22} Z`);
    solid(ctx, cloth, ramp(ctx, 0, top, 0, top + 36, ...(i % 2 ? ["#b9a67e", "#94805a"] : ["#8a251b", "#611510"])), 2.4);
  }
  ctx.fillStyle = ramp(ctx, 0, top, 0, top + 26, "rgba(12,5,1,0.6)", "rgba(12,5,1,0)"); // the counter's shadow
  ctx.fillRect(x0, top, x1 - x0, 26);
}

/** The stall across the screen: `awning` hangs from the top, the counter's top edge is at `counter`, its front ends at `bottom`. */
export function stall(scene: Phaser.Scene, width: number, awning: number, counter: number, bottom: number): { back: Phaser.GameObjects.Image; front: Phaser.GameObjects.Image } {
  const image = (key: string, h: number, draw: (ctx: Ctx) => void) => {
    paint(scene, key, width * 2, h * 2, (ctx) => {
      ctx.scale(2, 2);
      draw(ctx);
    });
    return scene.add.image(0, 0, key).setOrigin(0).setScale(0.5);
  };
  const back = image("market:back", counter + 10, (ctx) => {
    ctx.fillStyle = ramp(ctx, 0, 0, 0, counter, "rgba(20,10,4,0.82)", "rgba(52,28,12,0.7)");
    ctx.fillRect(70, 0, width - 140, counter);
    for (const x of LANTERNS.map((share) => share * width)) glow(ctx, x, awning + 46, 130, "rgba(255,196,92,0.5)");
    for (const x of [84, width - 84]) solid(ctx, rounded(x - 13, 0, 26, counter + 6, 4), ramp(ctx, x - 13, 0, x + 13, 0, ...WOOD), 3.6);
  });
  const front = image("market:front", bottom + 6, (ctx) => {
    shopFront(ctx, width, counter, bottom);
    // Counter
    const board = rounded(28, counter, width - 56, 26, 6);
    solid(ctx, board, ramp(ctx, 0, counter, 0, counter + 26, ...WOOD), 3.6);
    const rand = seeded(5);
    ctx.save();
    ctx.clip(board);
    ctx.strokeStyle = "rgba(60,32,12,0.4)";
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 34; i++) {
      const x = 30 + rand() * (width - 60);
      const y = counter + 5 + rand() * 18;
      ctx.stroke(new Path2D(`M${x} ${y} q${30 + rand() * 40} ${rand() * 4 - 2} ${70 + rand() * 80} 0`));
    }
    ctx.restore();
    // Lanterns under the awning
    for (const x of LANTERNS.map((share) => share * width)) {
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 3;
      ctx.stroke(new Path2D(`M${x} ${awning - 8} V${awning + 22}`));
      solid(ctx, rounded(x - 12, awning + 28, 24, 32, 6), ramp(ctx, 0, awning + 28, 0, awning + 60, "#fff6c4", "#ffc94a", "#f08a1c"), 3);
      solid(ctx, new Path2D(`M${x - 16} ${awning + 30} L${x - 7} ${awning + 18} H${x + 7} L${x + 16} ${awning + 30} Z`), ramp(ctx, 0, awning + 18, 0, awning + 30, "#8b98a0", "#4a555c"), 2.8);
      solid(ctx, rounded(x - 15, awning + 57, 30, 7, 3), "#59656d", 2.8);
    }
    // Awning: stripes ending in scallops
    const n = 18;
    const w = (width - 40) / n;
    for (let i = 0; i < n; i++) {
      const x = 20 + i * w;
      const red = i % 2 === 0;
      solid(ctx, new Path2D(`M${x} -6 H${x + w} V${awning - 18} A${w / 2} 20 0 0 1 ${x} ${awning - 18} Z`), ramp(ctx, 0, 0, 0, awning, ...(red ? ["#d95444", STRIPE, "#7d1c16"] : ["#fffaf0", CREAM, "#d3b67e"])), 3);
    }
    ctx.fillStyle = ramp(ctx, 0, 0, 0, 26, "rgba(20,8,2,0.5)", "rgba(20,8,2,0)");
    ctx.fillRect(18, 0, width - 36, 26);
    // The takings
    for (const [x, y] of [[-26, 0], [2, 0], [-12, -7], [22, -6]]) coin(ctx, width / 2 + 190 + x, counter - 9 + y, 13);
  });
  return { back, front };
}
