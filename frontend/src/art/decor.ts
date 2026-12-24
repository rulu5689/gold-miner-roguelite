/**
 * What's different about each level's earth (looks only, nothing to grab): abandoned tunnels with
 * lanterns, crystal veins, glowing mushrooms and cave pockets. Seeded, so a level always looks the same.
 */
import type Phaser from "phaser";
import { GAME_HEIGHT, GAME_WIDTH } from "../config";
import { GROUND_Y } from "../game/layout";
import { fillPoly, glow, ramp, seeded, type Ctx } from "./canvas";
import { EARTH_TOP, paintScenery, plainEarth } from "./scenery";

/** Where something glows, so the scene can make it flicker. */
export interface Light {
  x: number;
  y: number;
  radius: number;
  color: number;
  /** A lantern's flame is restless; mushrooms breathe slowly. */
  kind: "lantern" | "mushroom";
}

interface Prop {
  kind: "cave" | "vein" | "tunnel" | "mushrooms";
  x: number;
  y: number;
  /** Everything else about it comes from this. */
  seed: number;
}

const TEAL = "120,220,255";
const GREEN = "150,255,170";
const mushroomHue = (seed: number) => (seed % 2 ? TEAL : GREEN);
const lanternOf = (p: Prop) => ({ x: p.x + tunnelSize(p).w / 2, y: p.y + 34 });
const tunnelSize = (p: Prop) => ({ w: 104 + (p.seed % 40), h: 74 + (p.seed % 23) });

/** What's where on this level. */
export function decorProps(seed: number, level: number): Prop[] {
  const rand = seeded(seed * 7919 + level * 104729);
  const top = GROUND_Y + 30;
  const some = (kind: Prop["kind"], count: number, place: () => [number, number]): Prop[] =>
    Array.from({ length: count }, () => {
      const [x, y] = place();
      return { kind, x, y, seed: Math.floor(rand() * 1e6) };
    });
  const side = rand() < 0.5 ? -1 : 1;
  let tunnels = 0;
  return [
    ...some("cave", 3 + Math.floor(rand() * 3), () => [90 + rand() * (GAME_WIDTH - 180), top + 100 + rand() * (GAME_HEIGHT - top - 150)]),
    ...some("vein", 3 + Math.floor(rand() * 3), () => [rand() * GAME_WIDTH, top + 40 + rand() * (GAME_HEIGHT - top - 80)]),
    // Tunnels start near the surface, away from the winch in the middle
    ...some("tunnel", 1 + Math.floor(rand() * 2), () => {
      const which = tunnels++ === 0 ? side : -side;
      return [GAME_WIDTH / 2 + which * (290 + rand() * 330) - 60, GROUND_Y + 13];
    }),
    ...some("mushrooms", 6 + Math.floor(rand() * 4), () => [40 + rand() * (GAME_WIDTH - 80), top + 70 + rand() * (GAME_HEIGHT - top - 90)]),
  ];
}

/** The lanterns and mushrooms among them. */
export function decorLights(seed: number, level: number): Light[] {
  return decorProps(seed, level).flatMap((p): Light[] => {
    if (p.kind === "tunnel") return [{ ...lanternOf(p), radius: 120, color: 0xffc35a, kind: "lantern" }];
    if (p.kind === "mushrooms") return [{ x: p.x, y: p.y - 8, radius: 44, color: mushroomHue(p.seed) === TEAL ? 0x78dcff : 0x96ffaa, kind: "mushroom" }];
    return [];
  });
}

function cave(ctx: Ctx, x: number, y: number, rand: () => number): void {
  const w = 46 + rand() * 50;
  const h = 24 + rand() * 18;
  // A ragged hole, darkest in the middle, its lower rim catching some light
  const pts = Array.from({ length: 16 }, (_, i): [number, number] => {
    const a = (i / 16) * Math.PI * 2;
    const d = 0.86 + rand() * 0.24;
    return [x + Math.cos(a) * w * d, y + Math.sin(a) * h * d];
  });
  ctx.save();
  ctx.translate(0, 2.5);
  fillPoly(ctx, pts, "rgba(226,178,120,0.11)");
  ctx.translate(0, -2.5);
  fillPoly(ctx, pts, ramp(ctx, 0, y - h, 0, y + h, "rgba(12,6,3,0.5)", "rgba(24,13,7,0.28)"));
  ctx.beginPath();
  pts.forEach(([px, py]) => ctx.lineTo(px, py));
  ctx.closePath();
  ctx.clip();
  for (let i = 0; i < 7; i++) {
    const sx = x - w * 0.8 + ((i + rand()) / 7) * w * 1.6;
    const long = 7 + rand() * 13;
    fillPoly(ctx, [[sx - 5, y - h * 1.1], [sx + 5, y - h * 1.1], [sx + 1, y - h * 0.75 + long], [sx - 1, y - h * 0.75 + long]], "rgba(88,58,34,0.55)");
    if (i % 2) fillPoly(ctx, [[sx - 7, y + h * 1.1], [sx + 5, y + h * 1.1], [sx - 1, y + h * 0.8 - long * 0.6]], "rgba(70,45,26,0.5)");
  }
  ctx.restore();
}

/** A streak of pale crystal running through the earth. */
function vein(ctx: Ctx, x: number, y: number, rand: () => number): void {
  const length = 100 + rand() * 170;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((rand() - 0.5) * 0.8);
  const line: [number, number][] = [[0, 0]];
  while (line[line.length - 1][0] < length) {
    const [px, py] = line[line.length - 1];
    line.push([px + 11 + rand() * 18, py + (rand() - 0.5) * 15]);
  }
  for (const [width, style] of [[7, "rgba(150,200,230,0.05)"], [2.2, "rgba(150,200,230,0.17)"], [0.8, "rgba(225,245,255,0.28)"]] as const) {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.lineJoin = "round";
    ctx.beginPath();
    line.forEach(([px, py]) => ctx.lineTo(px, py));
    ctx.stroke();
  }
  for (const [px, py] of line) {
    if (rand() < 0.45) continue;
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate((rand() - 0.5) * 1.8 + (rand() < 0.5 ? Math.PI : 0));
    const h = 5 + rand() * 6;
    fillPoly(ctx, [[-2.4, 0], [-1.6, -h * 0.7], [0, -h], [0, 0]], "rgba(190,226,246,0.4)");
    fillPoly(ctx, [[2.4, 0], [1.6, -h * 0.7], [0, -h], [0, 0]], "rgba(110,160,195,0.4)");
    ctx.restore();
  }
  ctx.restore();
}

function timber(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  const upright = h > w;
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(x + 2, y + 3, w, h);
  ctx.fillStyle = upright ? ramp(ctx, x, 0, x + w, 0, "#5a3a1c", "#9a6b3a", "#6a4522") : ramp(ctx, 0, y, 0, y + h, "#a87642", "#7d532a", "#54361a");
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = "rgba(48,28,12,0.55)";
  ctx.lineWidth = 0.8;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    if (upright) {
      ctx.moveTo(x + (w * i) / 4, y);
      ctx.lineTo(x + (w * i) / 4 + (i % 2 ? 1 : -1), y + h);
    } else {
      ctx.moveTo(x, y + (h * i) / 4);
      ctx.lineTo(x + w, y + (h * i) / 4 + (i % 2 ? 0.8 : -0.8));
    }
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(35,20,8,0.8)";
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
}

/** The mouth of an old tunnel: darkness between timber props, a lantern still burning. */
function tunnel(ctx: Ctx, p: Prop): void {
  const { x, y } = p;
  const { w, h } = tunnelSize(p);
  ctx.fillStyle = ramp(ctx, 0, y, 0, y + h, "rgba(14,8,4,0.85)", "rgba(20,11,6,0.62)");
  ctx.beginPath();
  ctx.moveTo(x + 6, y);
  ctx.lineTo(x + w - 6, y);
  ctx.quadraticCurveTo(x + w + 5, y + h * 0.6, x + w - 3, y + h);
  ctx.quadraticCurveTo(x + w / 2, y + h + 7, x + 3, y + h);
  ctx.quadraticCurveTo(x - 5, y + h * 0.6, x + 6, y);
  ctx.fill();
  // The props of the next frame, further in
  ctx.fillStyle = "rgba(92,60,30,0.55)";
  ctx.fillRect(x + w * 0.27, y + 14, 5, h - 24);
  ctx.fillRect(x + w * 0.7, y + 14, 5, h - 24);
  ctx.fillRect(x + w * 0.24, y + 11, w * 0.53, 5);
  // Rubble on the floor
  const rand = seeded(p.seed);
  for (let i = 0; i < 9; i++) {
    const rx = x + 14 + rand() * (w - 28);
    const r = 2 + rand() * 4;
    ctx.fillStyle = `rgba(${rand() < 0.5 ? "112,84,58" : "86,62,42"},0.8)`;
    ctx.beginPath();
    ctx.ellipse(rx, y + h - 1, r * 1.3, r * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  timber(ctx, x - 3, y, 13, h + 4);
  timber(ctx, x + w - 10, y, 13, h + 4);
  timber(ctx, x - 13, y - 5, w + 26, 13);
  for (const [bx, dir] of [[x + 10, 1], [x + w - 10, -1]] as const) {
    fillPoly(ctx, [[bx, y + 24], [bx, y + 17], [bx + dir * 15, y + 8], [bx + dir * 21, y + 8]], "#7d532a");
  }
  // Lantern on a hook
  const lamp = lanternOf(p);
  glow(ctx, lamp.x, lamp.y, 74, "rgba(255,190,85,0.34)");
  ctx.strokeStyle = "#2c1d10";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(lamp.x, y + 8);
  ctx.lineTo(lamp.x, lamp.y - 11);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(lamp.x, lamp.y - 9, 4.5, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = "#3a2716";
  ctx.fillRect(lamp.x - 6, lamp.y - 9, 12, 3);
  ctx.fillRect(lamp.x - 6, lamp.y + 7, 12, 3);
  ctx.fillStyle = ramp(ctx, 0, lamp.y - 6, 0, lamp.y + 7, "#fff6d0", "#ffd36b", "#ff9d3c");
  ctx.fillRect(lamp.x - 4.5, lamp.y - 6, 9, 13);
  ctx.strokeStyle = "rgba(58,39,22,0.9)";
  ctx.lineWidth = 1;
  ctx.strokeRect(lamp.x - 4.5, lamp.y - 6, 9, 13);
}

function mushrooms(ctx: Ctx, p: Prop): void {
  const rand = seeded(p.seed);
  const hue = mushroomHue(p.seed);
  const { x, y } = p;
  glow(ctx, x, y - 8, 40, `rgba(${hue},0.2)`);
  // A ledge for them to stand on
  ctx.fillStyle = "rgba(15,8,4,0.35)";
  ctx.beginPath();
  ctx.ellipse(x, y + 1.5, 22, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
  const count = 3 + Math.floor(rand() * 3);
  for (let i = 0; i < count; i++) {
    const mx = x + (i - (count - 1) / 2) * 9 + (rand() - 0.5) * 4;
    const tall = 7 + rand() * 11;
    const cap = 4 + rand() * 4.5;
    const lean = (rand() - 0.5) * 3;
    ctx.strokeStyle = ramp(ctx, 0, y - tall, 0, y, "rgba(240,234,216,0.95)", "rgba(160,146,122,0.9)");
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(mx, y + 1);
    ctx.quadraticCurveTo(mx, y - tall * 0.5, mx + lean, y - tall);
    ctx.stroke();
    ctx.fillStyle = ramp(ctx, 0, y - tall - cap, 0, y - tall + 1, "rgba(255,255,255,0.95)", `rgba(${hue},0.95)`, `rgba(${hue},0.6)`);
    ctx.beginPath();
    ctx.ellipse(mx + lean, y - tall, cap, cap * 0.8, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = "rgba(20,40,50,0.35)";
    ctx.beginPath();
    ctx.ellipse(mx + lean, y - tall, cap, cap * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    for (const [dx, dy] of [[-0.4, -0.35], [0.15, -0.55], [0.5, -0.25]]) {
      ctx.beginPath();
      ctx.arc(mx + lean + cap * dx, y - tall + cap * dy, 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

const groundKey = (seed: number, level: number) => `ground:${seed}:${level}`;

/**
 * Paints a level's own ground one bit at a time (see Slices): the earth with this level's decor on it, in
 * one texture, so the screen's largest picture is only drawn once per frame. It appears once it's finished.
 */
export function* paintGround(scene: Phaser.Scene, seed: number, level: number): Generator<void> {
  const key = groundKey(seed, level);
  if (scene.textures.exists(key)) return;
  yield* paintScenery(scene, level);
  const earth = plainEarth(scene, level);
  const canvas = document.createElement("canvas");
  canvas.width = earth.width;
  canvas.height = earth.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.drawImage(earth, 0, 0);
  yield;
  const k = earth.width / GAME_WIDTH;
  ctx.scale(k, k);
  ctx.translate(0, -EARTH_TOP);
  for (const prop of decorProps(seed, level)) {
    if (prop.kind === "cave") cave(ctx, prop.x, prop.y, seeded(prop.seed));
    else if (prop.kind === "vein") vein(ctx, prop.x, prop.y, seeded(prop.seed));
    else if (prop.kind === "tunnel") tunnel(ctx, prop);
    else mushrooms(ctx, prop);
    yield;
  }
  if (scene.textures.exists(key)) return; // painted in one go meanwhile
  // Only one level's ground is kept in memory.
  for (const old of scene.textures.getTextureKeys()) if (old.startsWith("ground:")) scene.textures.remove(old);
  scene.textures.addCanvas(key, canvas);
}

/** The texture of a level's own ground, for `addScenery` (painted now if it wasn't yet). */
export function groundTexture(scene: Phaser.Scene, seed: number, level: number): string {
  for (const step of paintGround(scene, seed, level)) void step;
  return groundKey(seed, level);
}
