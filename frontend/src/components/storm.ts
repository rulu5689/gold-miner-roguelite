import type Phaser from "phaser";
import type { Effects, EffectSettings } from "../art/effects";
import type { HookState } from "../entities/Hook";
import type { Point } from "./rope";
import { SpritePool } from "./spritePool";

const BLUE = 0x2f8dff;
const PALE = 0x8fd0ff;
const VIOLET = 0x9a7bff;
/** How fast a bolt gets to where it's going, px per second. */
const LEADER_SPEED = 9000;
/** Once it's there it flashes over and over, each time along a new path: seconds per flash, and how bright each one is. */
const FLASH = 0.055;
const FLASHES = [1, 0.45, 0.95, 0.35, 0.75, 0.3];
/** What's left of it hangs in the air for this long. */
const FADE = 0.3;
const TWO_PI = Math.PI * 2;

export interface BoltLook {
  /** 1 = a spark that jumps from one thing to the next, 2 = one from the sky. */
  size?: number;
  /** Seconds before it starts. */
  delay?: number;
}

interface Bolt {
  from: () => Point;
  to: () => Point;
  size: number;
  t: number;
  flash: number;
  path: Point[];
  twigs: Point[][];
  landed: (() => void) | null;
}

interface Arc {
  points: Point[];
  life: number;
  full: number;
  width: number;
}

/** What lightning has caught (it crackles), what it's still pulling in, and the hook of a Superconductor (null: there's none). */
export interface StormScene {
  caught: readonly (Point & { id: number; radius: number })[];
  pulling: readonly { from: Point; to: Point }[];
  conductor: { tip: Point; state: HookState } | null;
}

/** Lightning: bolts that jump, the treasure they pull in, and the sparks off a Superconductor's hook. */
export class Storm {
  private readonly glow: SpritePool;
  private readonly g: Phaser.GameObjects.Graphics;
  private bolts: Bolt[] = [];
  private arcs: Arc[] = [];
  /** Seconds until each caught thing crackles again. */
  private readonly next = new Map<number, number>();
  private nextSpark = 0;
  /** The arcs to what's being pulled in: seconds until they change shape, and their shape now. */
  private wriggle = 0;
  private shapes: Point[][] = [];
  private time = 0;

  /** `under`: the depth just below the items, for the glow around caught ones. */
  constructor(
    scene: Phaser.Scene,
    depth: number,
    under: number,
    private readonly effects: Effects,
    private readonly settings: EffectSettings,
  ) {
    this.glow = new SpritePool(scene, under, "ADD");
    this.g = scene.add.graphics().setDepth(depth).setBlendMode("ADD");
  }

  /** A bolt from one place to another (they may move). Resolves when it hits. */
  bolt(from: () => Point, to: () => Point, { size = 1, delay = 0 }: BoltLook = {}): Promise<void> {
    return new Promise((landed) => this.bolts.push({ from, to, size, t: -delay, flash: -1, path: [], twigs: [], landed }));
  }

  update(dt: number, scene: StormScene): void {
    this.time += dt;
    this.g.clear();
    this.crackle(dt, scene.caught);
    this.pull(dt, scene.pulling);
    if (scene.conductor) this.sparks(dt, scene.conductor);
    for (const bolt of this.bolts) this.draw(bolt, dt);
    this.bolts = this.bolts.filter((bolt) => bolt.t < this.life(bolt));
    for (const arc of this.arcs) {
      arc.life -= dt;
      if (arc.life > 0) this.stroke(arc.points, arc.width, Math.min(1, (arc.life / arc.full) * 1.6));
    }
    this.arcs = this.arcs.filter((arc) => arc.life > 0);
  }

  private get full(): boolean {
    return this.settings.effects === "full";
  }

  private life(bolt: Bolt): number {
    return this.reach(bolt) + FLASHES.length * FLASH + FADE;
  }

  private reach(bolt: Bolt): number {
    const [a, b] = [bolt.from(), bolt.to()];
    return Math.hypot(a.x - b.x, a.y - b.y) / LEADER_SPEED;
  }

  private draw(bolt: Bolt, dt: number): void {
    bolt.t += dt;
    if (bolt.t < 0) return;
    const [from, to] = [bolt.from(), bolt.to()];
    const reach = this.reach(bolt);
    if (bolt.t < reach) {
      // Feeling its way down
      const k = bolt.t / reach;
      const tip = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
      return this.stroke(jagged(from, tip), 0.7 * bolt.size, 0.7);
    }
    if (bolt.landed) {
      this.effects.flare(to.x, to.y, 70 + 45 * bolt.size, PALE, 340);
      this.effects.flare(to.x, to.y, 40 * bolt.size, 0xffffff, 170);
      this.effects.ring(to.x, to.y, 8, 34 + 26 * bolt.size, PALE, 380, 0.9);
      this.effects.burst(to.x, to.y, 0xc9ecff, 5 + 5 * bolt.size);
      bolt.landed();
      bolt.landed = null;
    }
    const since = bolt.t - reach;
    const flash = Math.floor(since / FLASH);
    if (flash >= FLASHES.length) {
      const left = 1 - (since - FLASHES.length * FLASH) / FADE;
      // (in long pieces: where two pieces meet they'd show as a bead)
      const trail = bolt.path.filter((_, i) => i % 4 === 0 || i === bolt.path.length - 1);
      if (left > 0) this.g.lineStyle(5 * bolt.size, VIOLET, 0.3 * left * left).strokePoints(trail, false, false);
      return;
    }
    if (flash !== bolt.flash) {
      bolt.flash = flash;
      bolt.path = jagged(from, to);
      bolt.twigs = this.full ? twigs(bolt.path, Math.round(1 + 1.5 * bolt.size)) : [];
    }
    for (const twig of bolt.twigs) this.stroke(twig, 0.42 * bolt.size, 0.75 * FLASHES[flash]);
    this.stroke(bolt.path, bolt.size, FLASHES[flash]);
  }

  /** A live arc between the hook and whatever is on its way to it. */
  private pull(dt: number, lines: StormScene["pulling"]): void {
    this.wriggle -= dt;
    if (this.wriggle <= 0 || this.shapes.length !== lines.length) {
      this.wriggle = 0.045;
      this.shapes = lines.map(({ from, to }) => jagged({ x: 0, y: 0 }, { x: Math.hypot(to.x - from.x, to.y - from.y), y: 0 }));
    }
    lines.forEach(({ from, to }, i) => {
      // The shape of the last wriggle, turned and stretched to where both ends are now
      const long = this.shapes[i][this.shapes[i].length - 1].x || 1;
      const [ux, uy] = [(to.x - from.x) / long, (to.y - from.y) / long];
      this.stroke(this.shapes[i].map(({ x, y }) => ({ x: from.x + ux * x - uy * y, y: from.y + uy * x + ux * y })), 0.75, 0.85);
    });
  }

  /** What lightning has caught glows, and small arcs run around it. */
  private crackle(dt: number, items: StormScene["caught"]): void {
    this.glow.begin();
    for (const item of items) {
      const beat = 0.5 + 0.5 * Math.sin(this.time * 5 + item.id * 1.7);
      this.glow.put("fx:glow", item.x, item.y, 0, ((item.radius * 1.45 + 34) / 32) * (1 + 0.05 * beat), undefined, 0.8 + 0.2 * beat, BLUE);
      this.glow.put("fx:glow", item.x, item.y, 0, (item.radius * 1.5 + 12) / 32, undefined, 0.55 + 0.25 * beat, PALE);
      const wait = (this.next.get(item.id) ?? 0) - dt;
      if (wait > 0) this.next.set(item.id, wait);
      else {
        this.next.set(item.id, (0.09 + Math.random() * 0.24) * (this.full ? 1 : 3));
        this.arcs.push(around(item, item.radius + 3));
      }
    }
    this.glow.end();
  }

  /** The hook of a Superconductor can't hold its charge. */
  private sparks(dt: number, { tip, state }: NonNullable<StormScene["conductor"]>): void {
    this.nextSpark -= dt;
    if (this.nextSpark > 0) return;
    this.nextSpark = (state === "swinging" ? 0.45 : 0.07) * (0.6 + Math.random() * 0.8) * (this.full ? 1 : 3);
    const a = Math.random() * TWO_PI;
    const far = 20 + Math.random() * (state === "swinging" ? 12 : 30);
    const full = 0.07 + Math.random() * 0.07;
    this.arcs.push({ points: jagged(tip, { x: tip.x + Math.cos(a) * far, y: tip.y + Math.sin(a) * far }), life: full, full, width: 0.55 });
  }

  /** A wide blue haze, a pale core, and white heat in the middle. */
  private stroke(points: Point[], width: number, alpha: number): void {
    for (const [w, color, a] of [[17, BLUE, 0.1], [8, BLUE, 0.24], [3.6, PALE, 0.62], [1.5, 0xffffff, 1]]) this.g.lineStyle(w * width, color, a * alpha).strokePoints(points, false, false);
  }
}

/** A ragged line: halve it, push the middle aside, and again for each half. */
function jagged(from: Point, to: Point): Point[] {
  let points: Point[] = [from, to];
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  let push = Math.min(75, length * 0.17);
  for (let piece = length; piece > 13 && points.length < 200; piece /= 2) {
    const finer: Point[] = [points[0]];
    for (let i = 1; i < points.length; i++) {
      const [a, b] = [points[i - 1], points[i]];
      const long = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const off = (Math.random() - 0.5) * push;
      finer.push({ x: (a.x + b.x) / 2 - ((b.y - a.y) / long) * off, y: (a.y + b.y) / 2 + ((b.x - a.x) / long) * off }, b);
    }
    points = finer;
    push *= 0.56;
  }
  return points;
}

/** Side branches, forking off the way the bolt is going. */
function twigs(path: Point[], count: number): Point[][] {
  const [from, to] = [path[0], path[path.length - 1]];
  const length = Math.hypot(to.x - from.x, to.y - from.y);
  if (path.length < 6) return [];
  const heading = Math.atan2(to.y - from.y, to.x - from.x);
  return Array.from({ length: count }, () => {
    const root = path[1 + Math.floor(Math.random() * (path.length - 3))];
    const turn = heading + (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.6);
    const far = Math.min(170, length * (0.12 + Math.random() * 0.2));
    return jagged(root, { x: root.x + Math.cos(turn) * far, y: root.y + Math.sin(turn) * far });
  });
}

/** A small arc running around something. */
function around(at: Point, r: number): Arc {
  const start = Math.random() * TWO_PI;
  const sweep = (0.7 + Math.random() * 0.9) * (Math.random() < 0.5 ? -1 : 1);
  const steps = Math.max(4, Math.round((Math.abs(sweep) * r) / 7));
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const a = start + (sweep * i) / steps;
    const out = r + (i === 0 || i === steps ? -4 : Math.random() * 9 - 2);
    return { x: at.x + Math.cos(a) * out, y: at.y + Math.sin(a) * out };
  });
  const full = 0.1 + Math.random() * 0.12;
  return { points, life: full, full, width: 0.75 };
}
