import type Phaser from "phaser";
import type { EffectSettings } from "../art/effects";
import { headKey, PIECES, pieceKey } from "../art/hookArt";
import { ART_SCALE } from "../art/canvas";
import type { HookState } from "../entities/Hook";
import { samples, type Point } from "./rope";
import { SpritePool } from "./spritePool";

const K = 1 / ART_SCALE;
const BLUE = 0x2b9bff;
const VIOLET = 0x7a4dff;

export interface MagnetScene {
  /** 0 = none, 1 = some magnet, 2 = Magnetron. */
  level: 0 | 1 | 2;
  state: HookState;
  tip: Point;
  path: Point[];
  /** How far the magnet reaches, px. */
  radius: number;
  /** How far carried items pull (Lodestone Core), px. */
  lodestone: number;
  /** Gold lying about, for bolts to jump to. */
  metal: readonly (Point & { radius: number })[];
  carried: readonly (Point & { radius: number })[];
}

interface Bolt {
  from: () => Point;
  to: () => Point;
  life: number;
  full: number;
  width: number;
}

const spot = (p: Point) => () => p;
const between = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * What magnets look like. A magnetic hook has a swirling field as far as it pulls; Magnetron runs on
 * full power: a glowing core with orbiting sparks, current racing along the rope, bolts jumping to the
 * gold around it and through the haul, and a discharge at the winch.
 */
export class MagnetView {
  private readonly light: SpritePool;
  /** Halos behind the loot, and current on top of the rope. */
  private readonly under: SpritePool;
  private readonly over: SpritePool;
  private readonly g: Phaser.GameObjects.Graphics;
  private bolts: Bolt[] = [];
  private time = 0;
  /** Field strength on screen, eased 0 to 1. */
  private power = 0;
  private nextBolt = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly depth: number,
    under: number,
    private readonly settings: EffectSettings,
  ) {
    this.light = new SpritePool(scene, depth, "ADD");
    this.under = new SpritePool(scene, under, "ADD");
    this.over = new SpritePool(scene, depth + 0.55, "ADD");
    this.g = scene.add.graphics().setDepth(depth + 0.6).setBlendMode("ADD");
  }

  private get full(): boolean {
    return this.settings.effects === "full";
  }

  update(dt: number, m: MagnetScene): void {
    this.time += dt;
    const target = m.level === 0 ? 0 : m.state === "shooting" ? 1 : m.level === 2 ? (m.state === "reeling" ? 0.45 : 0.25) : 0;
    this.power += (target - this.power) * Math.min(1, dt * 12);
    const pools = [this.light, this.under, this.over];
    for (const pool of pools) pool.begin();
    if (m.level > 0) {
      if (m.radius > 0) this.field(m);
      if (m.lodestone > 0 && m.state === "reeling") for (const item of m.carried) this.swirl(item, item.radius + m.lodestone, 0.32, VIOLET, -1.8);
      if (m.level === 2) this.magnetron(dt, m);
    }
    for (const pool of pools) pool.end();
    this.drawBolts(dt);
  }

  /** Put out the halos behind the loot (they'd be in the way of a photo). */
  hush(): void {
    this.under.begin();
    this.under.end();
  }

  /** Something jumped onto the hook: a bolt snaps to where it was, and a ring closes around it. */
  caught(from: Point, tip: () => Point, level: 1 | 2): void {
    this.bolts.push({ from: tip, to: spot({ ...from }), life: 0.16, full: 0.16, width: level === 2 ? 1.5 : 0.9 });
    this.ring(from.x, from.y, level === 2 ? 40 : 30, 8, 200, BLUE);
  }

  /** Magnetron's haul reaches the winch: the charge jumps off. */
  discharge(at: Point, items: number): void {
    this.ring(at.x, at.y, 14, 70 + items * 26, 380, BLUE);
    if (items >= 3) this.ring(at.x, at.y, 10, 50 + items * 18, 520, 0xffffff);
    const n = this.full ? 3 + items * 2 : 3;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
      const r = 40 + Math.random() * (26 + items * 14);
      this.bolts.push({ from: spot(at), to: spot({ x: at.x + Math.cos(a) * r, y: at.y + Math.sin(a) * r * 0.8 }), life: 0.12 + Math.random() * 0.16, full: 0.25, width: 1.1 });
    }
  }

  private ring(x: number, y: number, from: number, to: number, ms: number, tint: number): void {
    const ring = this.scene.add.image(x, y, "fx:ring").setDepth(this.depth + 0.5).setBlendMode("ADD").setTint(tint).setScale(from / 60);
    this.scene.tweens.add({ targets: ring, scale: to / 60, alpha: { from: 1, to: 0 }, duration: ms, ease: "Quad.out", onComplete: () => ring.destroy() });
  }

  private swirl(at: Point, radius: number, alpha: number, tint: number, spin: number): void {
    this.light.put(headKey("swirl"), at.x, at.y, this.time * spin, (K * radius) / 96, undefined, alpha, tint);
  }

  /** As far as the magnet pulls: turning arms, and rings closing in. */
  private field(m: MagnetScene): void {
    const { tip, radius } = m;
    if (this.power < 0.02) return;
    const strong = m.level === 2;
    this.swirl(tip, radius, (strong ? 1 : 0.8) * this.power, BLUE, -2.4);
    if (strong) this.swirl(tip, radius * 0.66, 0.9 * this.power, VIOLET, 3.4);
    for (let i = 0; i < (strong ? 3 : 2); i++) {
      const phase = (this.time * 1.1 + i / (strong ? 3 : 2)) % 1;
      this.light.put("fx:ring", tip.x, tip.y, 0, (radius * (1 - 0.86 * phase)) / 60, undefined, 0.75 * this.power * Math.sin(phase * Math.PI), BLUE);
    }
  }

  private magnetron(dt: number, m: MagnetScene): void {
    const { tip } = m;
    const t = this.time;
    // The core: a halo that throbs
    this.light.put("fx:glow", tip.x, tip.y, 0, 0.62 + 0.5 * this.power + 0.07 * Math.sin(t * 13), undefined, 0.75, 0x4aa8ff);
    // Sparks on three tilted orbits, each with a tail
    const tail = this.full ? 6 : 3;
    for (let k = 0; k < 3; k++) {
      const tilt = (k * Math.PI) / 3 + t * 0.5;
      for (let i = 0; i < tail; i++) {
        const a = t * (6.5 + k) + k * 2.1 - i * 0.16;
        const x = Math.cos(a) * 25;
        const y = Math.sin(a) * 9;
        this.light.put("fx:glow", tip.x + x * Math.cos(tilt) - y * Math.sin(tilt), tip.y + x * Math.sin(tilt) + y * Math.cos(tilt), 0, 0.2 * (1 - i / tail), undefined, 0.9 * (1 - i / tail), i === 0 ? 0xffffff : BLUE);
      }
    }
    // Current racing along the rope: out while flying, home while reeling
    if (m.state !== "swinging") {
      const way = m.state === "shooting" ? -1 : 1;
      for (const s of samples(m.path, PIECES.lightning.step, 10)) {
        const pulse = Math.max(0, Math.sin(s.d * 0.032 + way * t * 24)) ** 3;
        if (pulse > 0.03) this.over.put(pieceKey("lightning"), s.x, s.y, s.heading - Math.PI / 2, K * (0.55 + 0.5 * pulse), K, 0.85 * pulse);
      }
    }
    for (const item of m.carried) this.under.put("fx:glow", item.x, item.y, 0, (item.radius + 20) / 26, undefined, 0.85 + 0.15 * Math.sin(t * 17 + item.x), 0x4aa8ff);

    this.nextBolt -= dt;
    if (this.nextBolt > 0) return;
    this.nextBolt = (this.full ? 0.05 : 0.16) * (m.state === "swinging" ? 5 : 1) * (0.6 + Math.random() * 0.8);
    this.crackle(m);
  }

  /** One more bolt: to gold nearby, through the haul, or out into the field. */
  private crackle(m: MagnetScene): void {
    const { tip, carried } = m;
    const life = 0.07 + Math.random() * 0.08;
    const near = m.state === "shooting" ? m.metal.filter((i) => between(i, tip) - i.radius < m.radius * 1.7) : [];
    const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
    if (near.length > 0 && Math.random() < 0.6) {
      const item = pick(near);
      this.bolts.push({ from: spot(tip), to: spot({ x: item.x, y: item.y }), life, full: life, width: 1 });
    } else if (carried.length > 0 && Math.random() < 0.75) {
      const item = pick(carried);
      const other = carried.length > 1 && Math.random() < 0.5 ? pick(carried) : null;
      this.bolts.push({ from: other && other !== item ? () => other : spot(tip), to: () => item, life, full: life, width: 0.9 });
    } else {
      const a = Math.random() * Math.PI * 2;
      const r = m.state === "swinging" ? 16 + Math.random() * 14 : m.radius * (0.4 + 0.5 * Math.random());
      this.bolts.push({ from: spot(tip), to: spot({ x: tip.x + Math.cos(a) * r, y: tip.y + Math.sin(a) * r }), life, full: life, width: 0.7 });
    }
  }

  private drawBolts(dt: number): void {
    const g = this.g.clear();
    for (const bolt of this.bolts) bolt.life -= dt;
    this.bolts = this.bolts.filter((b) => b.life > 0);
    for (const bolt of this.bolts) drawBolt(g, bolt.from(), bolt.to(), Math.min(1, bolt.life / bolt.full + 0.25), bolt.width);
  }
}

/** A jagged bolt with a glow, different every time it's drawn. */
export function drawBolt(g: Phaser.GameObjects.Graphics, from: Point, to: Point, alpha: number, width = 1): void {
  const length = Math.max(1, between(from, to));
  const nx = -(to.y - from.y) / length;
  const ny = (to.x - from.x) / length;
  const steps = Math.max(3, Math.round(length / 14));
  const points: Point[] = [from];
  for (let i = 1; i < steps; i++) {
    const f = i / steps;
    const off = (Math.random() - 0.5) * Math.min(26, 8 + length * 0.12) * Math.sin(Math.PI * f) ** 0.5;
    points.push({ x: from.x + (to.x - from.x) * f + nx * off, y: from.y + (to.y - from.y) * f + ny * off });
  }
  points.push(to);
  for (const [w, color, a] of [[9, 0x2f8dff, 0.16], [4, 0x7cc8ff, 0.5], [1.6, 0xffffff, 1]]) g.lineStyle(w * width, color, a * alpha).strokePoints(points, false, false);
  // A side branch now and then
  if (points.length > 4 && Math.random() < 0.5) {
    const p = points[1 + Math.floor(Math.random() * (points.length - 2))];
    const side = Math.random() < 0.5 ? -1 : 1;
    const end = { x: p.x + nx * side * 16 + (to.x - from.x) * 0.08, y: p.y + ny * side * 16 + (to.y - from.y) * 0.08 };
    g.lineStyle(3 * width, 0x7cc8ff, 0.35 * alpha).lineBetween(p.x, p.y, end.x, end.y);
    g.lineStyle(1.1 * width, 0xffffff, 0.8 * alpha).lineBetween(p.x, p.y, end.x, end.y);
  }
}
