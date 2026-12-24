import type Phaser from "phaser";
import type { EffectSettings } from "../art/effects";
import type { HookState } from "../entities/Hook";
import type { Point } from "./rope";
import { SpritePool } from "./spritePool";

export interface AuraScene {
  transformations: readonly string[];
  state: HookState;
  tip: Point;
  carried: readonly Point[];
  /** Creatures in the ground (Beastmaster). */
  creatures: readonly Point[];
  /** Chronomancer: the clock is standing still right now. */
  timeStopped: boolean;
}

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  full: number;
  size: number;
  tint: number;
  key: string;
}

/** Wanderer: the colors of the comet's tail, from the hook back. */
const COMET = [0xffffff, 0x9be7ff, 0x7fb4ff, 0xa98bff, 0xe48bff, 0xff9bd0];
const EMBERS = [0xfff0a0, 0xffb347, 0xff6a2e];
const MOTES_MAX = 90;
/** Beastmaster: px between paw prints, and how long they stay. */
const PAW_STEP = 34;
const PAW_SECONDS = 1.3;

/**
 * What the other transformations look like on the hook: Demolitionist burns, Tycoon sheds gold,
 * Wanderer drags a comet's tail, Beastmaster's hook runs on paws and every creature glows, and
 * Chronomancer's clock runs backwards while time stands still.
 * (Magnetron has its own view.)
 */
export class Auras {
  private readonly light: SpritePool;
  /** Glow behind the creatures. */
  private readonly under: SpritePool;
  private motes: Mote[] = [];
  private tail: Point[] = [];
  /** Beastmaster: paw prints where the hook ran, and which foot is next. */
  private paws: (Point & { turn: number; life: number })[] = [];
  private lastPaw: Point | null = null;
  private left = false;
  private time = 0;
  private owed = 0;
  private stopped = 0;

  constructor(
    scene: Phaser.Scene,
    depth: number,
    under: number,
    private readonly settings: EffectSettings,
  ) {
    this.light = new SpritePool(scene, depth, "ADD");
    this.under = new SpritePool(scene, under, "ADD");
  }

  update(dt: number, a: AuraScene): void {
    this.time += dt;
    const has = (id: string) => a.transformations.includes(id);
    const out = a.state !== "swinging";
    const rate = this.settings.effects === "full" ? 1 : 0.35;
    this.light.begin();
    this.under.begin();

    if (has("wanderer")) this.comet(a.state === "shooting" ? a.tip : null);
    if (has("demolitionist")) {
      this.spawn(dt * (out ? 46 : 12) * rate, () => this.ember(a.tip));
      this.light.put("fx:spark", a.tip.x, a.tip.y, this.time * 9, 0.5 + 0.25 * Math.sin(this.time * 31), undefined, 0.95, 0xffd27a);
      this.light.put("fx:glow", a.tip.x, a.tip.y, 0, 0.7 + 0.08 * Math.sin(this.time * 19), undefined, 0.4, 0xff7a2e);
    }
    if (has("beastmaster")) this.beasts(dt, a);
    if (has("tycoon") && a.state === "reeling" && a.carried.length > 0) this.spawn(dt * 34 * rate, () => this.glint(a.carried[Math.floor(Math.random() * a.carried.length)]));

    this.stopped += ((has("chronomancer") && a.timeStopped ? 1 : 0) - this.stopped) * Math.min(1, dt * 9);
    if (this.stopped > 0.02) this.clock(a.tip);

    for (const m of this.motes) {
      m.life -= dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.vy += 130 * dt * (m.key === "fx:spark" ? 1 : -0.4); // gold falls, embers rise
      if (m.life > 0) this.light.put(m.key, m.x, m.y, m.life * 6, m.size * (m.life / m.full), undefined, Math.min(1, (m.life / m.full) * 1.6), m.tint);
    }
    this.motes = this.motes.filter((m) => m.life > 0);
    this.light.end();
    this.under.end();
  }

  /** `count` may be a fraction: what's left over is owed to the next frame. */
  private spawn(count: number, make: () => Mote): void {
    this.owed += count;
    for (; this.owed >= 1; this.owed--) if (this.motes.length < MOTES_MAX) this.motes.push(make());
  }

  private ember(at: Point): Mote {
    const full = 0.3 + Math.random() * 0.4;
    return { x: at.x + (Math.random() - 0.5) * 12, y: at.y + (Math.random() - 0.5) * 12, vx: (Math.random() - 0.5) * 70, vy: -20 - Math.random() * 50, life: full, full, size: 0.16 + Math.random() * 0.2, tint: EMBERS[Math.floor(Math.random() * 3)], key: "fx:glow" };
  }

  private glint(at: Point): Mote {
    const full = 0.4 + Math.random() * 0.4;
    return { x: at.x + (Math.random() - 0.5) * 30, y: at.y + (Math.random() - 0.5) * 24, vx: (Math.random() - 0.5) * 40, vy: 10 + Math.random() * 30, life: full, full, size: 0.3 + Math.random() * 0.3, tint: 0xffdf70, key: "fx:spark" };
  }

  private beasts(dt: number, a: AuraScene): void {
    a.creatures.forEach((c, i) => this.under.put("fx:glow", c.x, c.y, 0, 1.4 + 0.15 * Math.sin(this.time * 4 + i), undefined, 0.6 + 0.15 * Math.sin(this.time * 4 + i), 0x9be07a));
    if (a.state !== "shooting") this.lastPaw = null;
    else if (!this.lastPaw) this.lastPaw = { ...a.tip };
    else if (Math.hypot(a.tip.x - this.lastPaw.x, a.tip.y - this.lastPaw.y) > PAW_STEP) {
      const turn = Math.atan2(a.tip.y - this.lastPaw.y, a.tip.x - this.lastPaw.x) + Math.PI / 2;
      const side = (this.left = !this.left) ? -11 : 11;
      this.paws.push({ x: a.tip.x + Math.cos(turn) * side, y: a.tip.y + Math.sin(turn) * side, turn, life: 1 });
      this.lastPaw = { ...a.tip };
    }
    for (const p of this.paws) {
      p.life -= dt / PAW_SECONDS;
      if (p.life > 0) this.light.put("fx:paw", p.x, p.y, p.turn, 0.42 + 0.2 * Math.max(0, p.life - 0.85) * 6, undefined, 0.75 * Math.min(1, p.life * 1.5), 0xc8f59a);
    }
    this.paws = this.paws.filter((p) => p.life > 0);
  }

  private comet(tip: Point | null): void {
    if (tip) this.tail.unshift({ ...tip });
    else this.tail.splice(-2, 2); // burns out from the far end
    this.tail.length = Math.min(this.tail.length, 16);
    this.tail.forEach((p, i) => {
      const t = i / 16;
      this.light.put("fx:glow", p.x, p.y, 0, 0.75 * (1 - t) + 0.1, undefined, 0.6 * (1 - t), COMET[Math.min(COMET.length - 1, Math.floor(t * COMET.length))]);
    });
  }

  private clock(tip: Point): void {
    const s = this.stopped;
    this.light.put("fx:clock", tip.x, tip.y, -this.time * 0.5, 0.9 + 0.25 * (1 - s), undefined, 0.85 * s, 0x9be4ff);
    this.light.put("fx:hand", tip.x, tip.y, -this.time * 5, 0.9, undefined, 0.9 * s, 0xd8f6ff);
    this.light.put("fx:hand", tip.x, tip.y, -this.time * 0.8, 0.62, undefined, 0.9 * s, 0xd8f6ff);
  }
}
