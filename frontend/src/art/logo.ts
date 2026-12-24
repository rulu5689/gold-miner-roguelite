/** The title in big gold letters. The last word's first O is left out: that's the rock hanging from the winch. */
import type Phaser from "phaser";
import { GAME_TITLE } from "../config";
import { LINE, ramp, seeded, sparkle, type Ctx } from "./canvas";
import { claw, stroke } from "./iconParts";
import { drawRock } from "./textures";

const FONT = 'Georgia, "Times New Roman", serif';
/** Pixels per unit. */
const D = 2;
const W = 860;
const H = 270;
const SMALL = 74;
const BIG = 172;
const SMALL_Y = 44;
const BIG_Y = 168;
/** The rock that stands in for the O. */
const ROCK_R = 62;
const ROCK_BOX = { w: 190, h: 250, y: 150 }; // the rock's middle is at (w / 2, y)

export interface Logo {
  key: string;
  width: number;
  height: number;
  /** Where the rock goes, from the logo's middle; null if the last word has no O. */
  rock: { x: number; y: number } | null;
}

/** One golden letter, standing out from the wall, its middle at (0, 0). */
function letter(ctx: Ctx, ch: string, size: number): void {
  ctx.font = `bold ${size}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  const deep = Math.round(size * 0.06);
  ctx.strokeStyle = LINE;
  ctx.lineWidth = size * 0.13;
  for (const dy of [deep, deep / 2, 0]) ctx.strokeText(ch, 0, dy);
  for (let d = deep; d > 0; d--) {
    ctx.fillStyle = d > deep / 2 ? "#6b3805" : "#8f5208";
    ctx.fillText(ch, 0, d);
  }
  const gold = ctx.createLinearGradient(0, -size * 0.42, 0, size * 0.4);
  for (const [at, color] of [[0, "#fffbd6"], [0.28, "#ffe45c"], [0.5, "#ffc21e"], [0.52, "#f09a12"], [0.8, "#ffbf2a"], [1, "#fff0a0"]] as const) gold.addColorStop(at, color);
  ctx.fillStyle = gold;
  ctx.fillText(ch, 0, 0);
  ctx.strokeStyle = "rgba(255,255,255,0.5)";
  ctx.lineWidth = size * 0.012;
  ctx.strokeText(ch, 0, 0);
}

/** A row of letters around `cx`, each a little crooked. `skip`: leave this one out, with room for the rock. Returns its place. */
function row(ctx: Ctx, text: string, cx: number, y: number, size: number, skip = -1): number | null {
  ctx.font = `bold ${size}px ${FONT}`;
  const rand = seeded(text.length * 7 + 1);
  const widths = [...text].map((ch, i) => (i === skip ? ROCK_R * 2 + 10 : ctx.measureText(ch).width + size * 0.04));
  let x = cx - widths.reduce((sum, w) => sum + w, 0) / 2;
  let gap: number | null = null;
  [...text].forEach((ch, i) => {
    const middle = x + widths[i] / 2;
    x += widths[i];
    const [turn, lift] = [(rand() - 0.5) * 0.12, (rand() - 0.5) * size * 0.05];
    if (i === skip) {
      gap = middle;
      return;
    }
    ctx.save();
    ctx.translate(middle, y + lift);
    ctx.rotate(turn);
    letter(ctx, ch, size);
    ctx.restore();
  });
  return gap;
}

let place: Logo["rock"] = null;

export function logoTexture(scene: Phaser.Scene): Logo {
  const key = "logo";
  if (!scene.textures.exists(key)) {
    const texture = scene.textures.createCanvas(key, W * D, H * D);
    if (texture) {
      const ctx = texture.getContext();
      ctx.scale(D, D);
      const words = GAME_TITLE.toUpperCase().split(" ");
      const last = words.pop() ?? "";
      if (words.length > 0) row(ctx, words.join(" "), W / 2, SMALL_Y, SMALL);
      const x = row(ctx, last, W / 2, BIG_Y, BIG, last.indexOf("O"));
      place = x === null ? null : { x: x - W / 2, y: BIG_Y - H / 2 };
      sparkle(ctx, W / 2 + 214, BIG_Y - 58, 26);
      sparkle(ctx, W / 2 - 200, SMALL_Y - 20, 17);
      texture.refresh();
    }
  }
  return { key, width: W, height: H, rock: place };
}

/** The rock in the claw's grip. The image's origin is the rock's middle; the rope ties on `top` above it. */
export function rockImage(scene: Phaser.Scene): { image: Phaser.GameObjects.Image; top: number } {
  const key = "logo:rock";
  const { w, h, y } = ROCK_BOX;
  if (!scene.textures.exists(key)) {
    const texture = scene.textures.createCanvas(key, w * D, h * D);
    if (texture) {
      const ctx = texture.getContext();
      ctx.scale(D, D);
      ctx.translate(w / 2, y);
      drawRock(ctx, 0, 0, ROCK_R, "#8d8d8d", seeded(12));
      // A vein of gold: worth hauling up after all
      stroke(ctx, "M-30 22 L-14 12 L-6 24 L10 14 L20 27", ramp(ctx, -30, 0, 24, 0, "#fff3a8", "#ffc12f", "#d98a0c"), 5, 2);
      sparkle(ctx, -8, 20, 15);
      claw(ctx, 0, -ROCK_R - 11, 2.6, 0.9);
      texture.refresh();
    }
  }
  return { image: scene.add.image(0, 0, key).setOrigin(0.5, y / h).setScale(1 / D), top: ROCK_R + 11 + 24 };
}
