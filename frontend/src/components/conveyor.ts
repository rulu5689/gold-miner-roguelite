import type Phaser from "phaser";
import { ART_SCALE } from "../art/canvas";
import { BELT_BELOW, beltImage, gusImage, ROLLER_GAP } from "../art/gusArt";
import type { BeltState } from "../game/types";

type Point = readonly [number, number];
/** How far the belt runs on past the last place a piece can be: into the tunnel and the pit, and on to the furnace (there his fire already draws the pieces in). */
const INTO_TUNNEL = 30;
const INTO_PIT = 24;
const OVER_THE_EDGE = 98;
const TRESTLES = { from: 95, every: 190, clear: 90, atFurnace: 260 };
const ARROWS = { from: 110, every: 372, clear: 60 };
/** A light around a piece comes on and goes out this fast, per second. */
const LIGHT_UP = 16;
const LIGHT_DOWN = 6;
const WARM = 0xffe27a;

/** What the belt is doing. */
export type BeltPace = "running" | "hurrying" | "stopped" | "jammed";

/** One straight stretch, drawn from left to right; `runs`: 1 if the pieces on it move to the right. */
interface Stretch {
  left: Point;
  length: number;
  angle: number;
  runs: 1 | -1;
}

/** A furnace boss's conveyor belt: its two stretches, the pit it comes from, the tunnel, and the light on pieces that would burst. */
export class Conveyor {
  private readonly stretches: Stretch[];
  private readonly arrows: Phaser.GameObjects.Image[] = [];
  private readonly cleats: Phaser.GameObjects.Graphics;
  private readonly glow: Phaser.GameObjects.Graphics;
  private readonly rings: Phaser.GameObjects.Graphics;
  /** How brightly each piece is lit (0 to 1), by id. */
  private readonly lights = new Map<number, number>();
  private clock = 0;

  /** `depth`: that of the pieces on it. */
  constructor(scene: Phaser.Scene, state: BeltState, depth: number) {
    const [pit, end, start, mouth] = state.path;
    const out = state.mirrored ? 1 : -1; // which way the tunnel is
    this.stretches = [stretch(pit, end, INTO_PIT, INTO_TUNNEL), stretch(start, mouth, INTO_TUNNEL, OVER_THE_EDGE)];
    this.stretches.forEach((belt, i) => {
      const [x, y] = belt.left;
      beltImage(scene, belt.length).setPosition(x, y).setRotation(belt.angle).setDepth(depth - 1);
      const spots = (from: number, every: number, clear: number) => Array.from({ length: Math.max(0, Math.ceil((belt.length - clear - from) / every)) }, (_, k) => from + k * every);
      const at = (d: number) => ({ x: x + Math.cos(belt.angle) * d, y: y + Math.sin(belt.angle) * d });
      // Measured from the tunnel, so both ways round it looks the same; the furnace end rests on the robot
      const fromTunnel = (d: number) => at(state.mirrored ? belt.length - d : d);
      for (const d of spots(TRESTLES.from, TRESTLES.every, i === 1 ? TRESTLES.atFurnace : TRESTLES.clear)) {
        const p = fromTunnel(d);
        gusImage(scene, "trestle", p.x, p.y).setDepth(depth - 1.05);
      }
      for (const d of spots(ARROWS.from, ARROWS.every, ARROWS.clear)) {
        const p = fromTunnel(d);
        const down = 14;
        const plate = gusImage(scene, "arrow", p.x - Math.sin(belt.angle) * down, p.y + Math.cos(belt.angle) * down).setRotation(belt.angle).setDepth(depth - 0.9);
        plate.scaleX = belt.runs / ART_SCALE;
        this.arrows.push(plate);
      }
    });
    this.cleats = scene.add.graphics().setDepth(depth - 0.95);
    this.glow = scene.add.graphics().setDepth(depth - 0.1);
    this.rings = scene.add.graphics().setDepth(depth + 0.3);
    for (const [x, y] of [end, start]) gusImage(scene, "tunnel", x + out * 10, y + BELT_BELOW).setScale(-out / ART_SCALE, 1 / ART_SCALE).setDepth(depth + 0.6);
    gusImage(scene, "pit", pit[0] - out * -6, pit[1] + BELT_BELOW).setScale(-out / ART_SCALE, 1 / ART_SCALE).setDepth(depth + 0.6);
  }

  /** `travelled`: how far the belt has run. `lit`: pieces that would burst if the hook flew now. */
  update(dt: number, travelled: number, pace: BeltPace, lit: readonly { id: number; x: number; y: number; radius: number }[], onBelt: readonly { id: number; x: number; y: number; radius: number }[]): void {
    this.clock += dt;
    const blink = pace === "hurrying" && Math.sin(this.clock * 22) > 0;
    for (const plate of this.arrows) {
      if (pace === "jammed") plate.setTint(0xff8a70);
      else if (pace === "stopped") plate.setTint(0x9a9a9a);
      else if (blink) plate.setTintFill(0xfff6d0);
      else plate.clearTint();
    }
    this.drawCleats(travelled);
    this.drawLights(dt, new Set(lit.map((piece) => piece.id)), onBelt);
  }

  /** Little ribs across the belt: they run along with it, so you can see it move. */
  private drawCleats(travelled: number): void {
    const g = this.cleats.clear();
    for (const { left, length, angle, runs } of this.stretches) {
      const [ux, uy] = [Math.cos(angle), Math.sin(angle)];
      const line = (d: number, from: number, to: number) => g.lineBetween(left[0] + ux * d - uy * from, left[1] + uy * d + ux * from, left[0] + ux * d - uy * to, left[1] + uy * d + ux * to);
      const shift = (((runs * travelled) % ROLLER_GAP) + ROLLER_GAP) % ROLLER_GAP;
      for (let d = shift; d < length; d += ROLLER_GAP) {
        g.lineStyle(4, 0x7b6c62, 1);
        line(d, -3, 4);
        g.lineStyle(3, 0x5b4f47, 1);
        line((((length - d) % length) + length) % length, 24, 29); // and back underneath
      }
    }
  }

  private drawLights(dt: number, lit: ReadonlySet<number>, pieces: readonly { id: number; x: number; y: number; radius: number }[]): void {
    const [glow, rings] = [this.glow.clear(), this.rings.clear()];
    const pulse = 0.85 + 0.15 * Math.sin(this.clock * 9);
    for (const { id, x, y, radius } of pieces) {
      const before = this.lights.get(id) ?? 0;
      const light = lit.has(id) ? Math.min(1, before + dt * LIGHT_UP) : Math.max(0, before - dt * LIGHT_DOWN);
      if (light > 0) this.lights.set(id, light);
      else this.lights.delete(id);
      if (light <= 0) continue;
      for (const [more, alpha] of [[24, 0.1], [15, 0.16], [8, 0.24]]) glow.fillStyle(WARM, alpha * light * pulse).fillCircle(x, y, radius + more);
      rings.lineStyle(3.5, 0xfff3b0, 0.95 * light * pulse).strokeCircle(x, y, radius + 4);
    }
    if (this.lights.size > pieces.length) for (const id of this.lights.keys()) if (!pieces.some((piece) => piece.id === id)) this.lights.delete(id);
  }

  /** Where the belt ends, above the furnace. */
  get edge(): { x: number; y: number } {
    const { left, length, angle, runs } = this.stretches[1];
    const d = runs > 0 ? length - 14 : 14;
    return { x: left[0] + Math.cos(angle) * d, y: left[1] + Math.sin(angle) * d };
  }
}

/** The belt under the pieces that go from `from` to `to`, a bit longer at both ends. */
function stretch(from: Point, to: Point, before: number, after: number): Stretch {
  const runs = to[0] > from[0] ? 1 : -1;
  const [a, b] = runs > 0 ? [from, to] : [to, from];
  const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const [left, right] = runs > 0 ? [before, after] : [after, before];
  return { left: [a[0] - Math.cos(angle) * left, a[1] - Math.sin(angle) * left + BELT_BELOW], length: Math.hypot(b[0] - a[0], b[1] - a[1]) + left + right, angle, runs };
}
