import type Phaser from "phaser";
import { ART_SCALE } from "../art/canvas";
import { HEADS, headKey, PIECES, pieceKey, type Head, type Piece } from "../art/hookArt";
import { ropeLength, samples, type HookPose, type Point, type Sample } from "./rope";
import { SpritePool } from "./spritePool";

const K = 1 / ART_SCALE;
/** Claw prongs: how far they swing open, radians, from shut to wide open. */
const PRONG_SHUT = -0.04;
const PRONG_OPEN = 0.62;

/** Orbiting Pebbles: how many dots of light trail behind each. */
const STREAK = 6;
/** How long the Sandworm takes to get a whole haul down. */
const GULP_SECONDS = 0.9;

export interface HookLook {
  /** Hook form, or null for the plain claw. */
  form: string | null;
  /** Harpoon Gun: loaded and being aimed, or on its way. */
  harpoon: "ready" | "out" | null;
  /** 0 = no magnet, 1 = magnetic hook, 2 = Magnetron. */
  magnet: 0 | 1 | 2;
  /** Black Hole: how far it pulls, while it's pulling. */
  pull: number;
  /** Orbiting Pebbles, and how fast they go round (rad/s). */
  pebbles: readonly (Point & { k: number })[];
  spin: number;
}

/** A Kraken lash reaching for loot. `wiggle` fades the wave out as it pulls taut. */
export interface Lash {
  to: Point;
  wiggle: number;
}

/** Draws the rope and whatever is at the end of it. Call `draw` every frame. */
export class HookView {
  private readonly rope: SpritePool;
  private readonly light: SpritePool;
  private readonly head: SpritePool;
  /** The rope twangs after a grab: how hard, fading out. */
  private twang = 0;
  /** The claw's recoil when it snaps shut. */
  private snap = 0;
  /** The Sandworm is swallowing a whole haul: 1 = just got it, down to 0 = all gone. */
  private gulp = 0;
  /** How freely a living hook wriggles: 1 while you aim, 0 once it's out. */
  private loose = 0;
  private time = 0;
  /** Orbiting Pebbles: how big each one is; one that broke grows back. */
  private readonly grown: number[] = [];
  /** Phoenix: where the tip was in the last frames. */
  private readonly wake: Point[] = [];

  constructor(scene: Phaser.Scene, depth: number) {
    this.rope = new SpritePool(scene, depth);
    this.light = new SpritePool(scene, depth + 0.1, "ADD");
    this.head = new SpritePool(scene, depth + 0.2);
  }

  /** It just caught something. */
  caught(weight: number): void {
    this.twang = Math.min(9, 4 + weight * 0.6);
    this.snap = 1;
  }

  /** The Sandworm keeps this haul for itself. */
  swallow(): void {
    this.gulp = 1;
  }

  draw(dt: number, pose: HookPose, look: HookLook, lashes: readonly Lash[] = []): void {
    this.time += dt;
    this.twang *= Math.exp(-dt * 7);
    this.snap *= Math.exp(-dt * 11);
    this.gulp = Math.max(0, this.gulp - dt / GULP_SECONDS);
    this.loose += ((pose.aiming ? 1 : 0) - this.loose) * Math.min(1, dt * 12);
    for (const pool of [this.rope, this.light, this.head]) pool.begin();
    const form = look.form;
    if (look.harpoon && (!form || form === "midas_claw")) this.lay(["ironLink", "ironLinkSide"], pose.path, 34, undefined, this.pluck);
    else if (form === "sandworm") this.sandworm(pose);
    else if (form === "kraken") this.kraken(pose, lashes);
    else if (form === "bore_drill") this.drill(pose);
    else if (form === "black_hole") this.blackHole(pose, look.pull);
    else if (form === "phoenix") this.phoenix(pose, dt);
    else if (form === "midas_claw") this.claw(pose, ["goldLink", "goldLinkSide"], "goldHub", "goldProng", "goldProng", "goldProngBack");
    else if (look.magnet > 0) this.claw(pose, ["rope"], look.magnet === 2 ? "coreHub" : "magnetHub", "southProng", "northProng", "prongBack", look.magnet === 2 ? 1.12 : 1);
    else this.claw(pose, ["rope"], "hub", "prong", "prong", "prongBack");
    if (look.harpoon) this.harpoon(pose);
    if (form === "midas_claw") this.glitter(pose);
    this.pebbles(dt, pose, look);
    for (const pool of [this.rope, this.light, this.head]) pool.end();
  }

  /** Lay pieces along the rope. `across` scales their width, `sway` moves them sideways. */
  private lay(pieces: readonly Piece[], points: readonly Point[], short = 0, across: (s: Sample) => number = () => 1, sway: (s: Sample) => number = () => 0, pool = this.rope, alpha: (s: Sample) => number = () => 1): void {
    samples(points, PIECES[pieces[0]].step, short).forEach((s, i, all) => {
      // Count from the tip, so links don't swap as the rope runs out
      const piece = pieces[(all.length - 1 - i) % pieces.length];
      const aside = sway(s);
      pool.put(pieceKey(piece), s.x + s.nx * aside, s.y + s.ny * aside, s.heading - Math.PI / 2, K * across(s), K, alpha(s));
    });
  }

  private part(head: Head, x: number, y: number, rotation: number, scale = 1, flip = false, pool = this.head, alpha = 1): Phaser.GameObjects.Image {
    return pool.put(headKey(head), x, y, rotation, K * scale, K * scale, alpha).setOrigin(0.5, HEADS[head].py).setFlipX(flip);
  }

  /** A rope plucked by a catch swings in two loops and settles. */
  private readonly pluck = (s: Sample): number => this.twang * Math.sin(Math.PI * s.t) * Math.sin(this.time * 55 + s.t * 5);

  private claw(h: HookPose, rope: readonly Piece[], hub: Head, right: Head, left: Head, back: Head, size = 1): void {
    this.lay(rope, h.path, 9, undefined, this.pluck);
    const facing = -h.angle;
    const open = PRONG_SHUT + (PRONG_OPEN - PRONG_SHUT) * (1 - h.grip) + this.snap * 0.12;
    const scale = size * (1 + 0.16 * this.snap);
    this.part(back, h.tipX, h.tipY, facing, scale);
    this.part(right, h.tipX, h.tipY, facing - open, scale);
    this.part(left, h.tipX, h.tipY, facing + open, scale, true);
    this.part(hub, h.tipX, h.tipY, facing, scale);
  }

  /** The harpoon on its chain (a hook form carries it in front), and the gun that shoots it, still smoking when it's off. */
  private harpoon(h: HookPose): void {
    const [from] = h.path;
    const aim = h.aiming ? h.angle : Math.atan2((h.path[1] ?? from).x - from.x, (h.path[1] ?? from).y - from.y);
    this.part("harpoon", h.tipX, h.tipY, -h.angle, 1 + 0.12 * this.snap);
    this.part("harpoonGun", from.x, from.y, -aim);
  }

  /** Pebbles race round the hook, each with a streak behind it. */
  private pebbles(dt: number, h: HookPose, look: HookLook): void {
    const round = Math.max(3, ...look.pebbles.map((p) => p.k + 1));
    for (let k = 0; k < round; k++) if (!look.pebbles.some((p) => p.k === k)) this.grown[k] = 0;
    for (const p of look.pebbles) {
      const size = (this.grown[p.k] = Math.min(1, (this.grown[p.k] ?? 1) + dt * 5));
      const far = Math.hypot(p.x - h.tipX, p.y - h.tipY);
      const at = Math.atan2(p.y - h.tipY, p.x - h.tipX);
      for (let i = 1; i <= STREAK; i++) {
        const a = at - i * 0.022 * look.spin;
        const fade = 1 - i / (STREAK + 1);
        this.light.put("fx:glow", h.tipX + Math.cos(a) * far, h.tipY + Math.sin(a) * far, 0, (0.1 + 0.16 * fade) * size, undefined, 0.5 * fade * size, 0xffe2b0);
      }
      this.head.put(headKey(`pebble${p.k % 3}` as Head), p.x, p.y, this.time * (4 + p.k), K * 1.15 * size);
    }
  }

  private glitter(h: HookPose): void {
    for (let i = 0; i < 3; i++) {
      const phase = (this.time * 1.3 + i / 3) % 1;
      const a = i * 2.1 + Math.floor(this.time * 1.3 + i / 3) * 2.4;
      const size = 0.42 * Math.sin(phase * Math.PI);
      this.light.put("fx:spark", h.tipX + Math.cos(a) * 17, h.tipY + 8 + Math.sin(a) * 15, 0, size);
    }
  }

  private drill(h: HookPose): void {
    this.lay(["ironLink", "ironLinkSide"], h.path, 26, undefined, this.pluck);
    const jitter = Math.sin(this.time * 90) * 0.7;
    const frame = Math.floor(this.time * 26) % 4;
    const x = h.tipX + Math.cos(h.angle) * jitter;
    const y = h.tipY - Math.sin(h.angle) * jitter;
    this.part("drillMotor", h.tipX, h.tipY, -h.angle);
    this.part(`drillBit${frame}` as Head, x, y, -h.angle);
  }

  private blackHole(h: HookPose, pull: number): void {
    const t = this.time;
    this.lay(["tether"], h.path, 12, (s) => 0.75 + 0.25 * Math.sin(s.d * 0.05 - t * 14), (s) => Math.sin(s.d * 0.045 + t * 9) * 3 * Math.sin(Math.PI * s.t), this.light);
    if (pull > 0) this.part("swirl", h.tipX, h.tipY, -t * 2.6, pull / 96, false, this.light, 0.5).setTint(0xc58bff);
    this.part("discOuter", h.tipX, h.tipY, -t * 3.1, 1 + 0.05 * Math.sin(t * 5), false, this.light);
    this.part("discInner", h.tipX, h.tipY, -t * 7.3, 1, false, this.light);
    this.part("holeCore", h.tipX, h.tipY, 0, 1 + 0.18 * this.snap);
  }

  /** A living hook wriggles on its rope while you aim. */
  private readonly squirm = (s: Sample) => this.loose * 7 * Math.sin(Math.PI * s.t) * Math.sin(s.d * 0.14 - this.time * 9);

  private kraken(h: HookPose, lashes: readonly Lash[]): void {
    const t = this.time;
    const wave = (s: Sample) => Math.sin(s.d * 0.055 - t * 8) * 6 * s.t * Math.min(1, (1 - s.t) * 12) + this.squirm(s);
    this.lay(["tentacle", "tentacleSucker", "tentacle"], h.path, 4, (s) => 1.05 - 0.45 * s.t, wave);
    this.part("krakenTip", h.tipX, h.tipY, -h.angle + Math.sin(t * 6) * (0.12 + 0.2 * this.loose), 1 + 0.15 * this.snap);
    for (const lash of lashes) {
      const from = { x: h.tipX, y: h.tipY };
      const length = Math.max(1, ropeLength([from, lash.to]));
      this.lay(["tentacle", "tentacle", "tentacleSucker"], [from, lash.to], 0, (s) => 0.5 - 0.28 * s.t, (s) => Math.sin(Math.PI * s.t) * Math.sin(s.t * 9 - t * 30) * 0.05 * length * lash.wiggle);
      const heading = Math.atan2(lash.to.x - from.x, lash.to.y - from.y);
      this.part("krakenTip", lash.to.x, lash.to.y, -heading, 0.55);
    }
  }

  /** The firebird: wings beat on the way out and close around the loot, with fire streaming off it. */
  private phoenix(h: HookPose, dt: number): void {
    const t = this.time;
    this.lay(["flame"], h.path, 26, (s) => 0.55 + 0.45 * s.t + 0.14 * Math.sin(s.d * 0.16 - t * 26), (s) => Math.sin(s.d * 0.05 - t * 12) * 3.5 * Math.sin(Math.PI * s.t), this.light, (s) => 0.55 + 0.4 * s.t);
    const back = { x: -Math.sin(h.angle), y: -Math.cos(h.angle) };
    const side = { x: back.y, y: -back.x };
    this.wake.unshift({ x: h.tipX, y: h.tipY });
    this.wake.length = Math.min(this.wake.length, dt > 0 ? 12 : 1);
    this.wake.forEach((p, i) => {
      const k = 1 - i / 12;
      const flutter = Math.sin(t * 30 + i * 2.1) * 5 * (1 - k);
      this.light.put("fx:glow", p.x + back.x * i * 3 + side.x * flutter, p.y + back.y * i * 3 + side.y * flutter - (1 - k) * 8, 0, 1.25 * k + 0.25, undefined, 0.42 * k, i < 3 ? 0xffe9a0 : i < 7 ? 0xff9a35 : 0xe8451a);
    });
    const beat = Math.sin(t * 15);
    const fold = 0.95 * h.grip;
    const spread = 0.35 * beat * (1 - 0.7 * h.grip) + fold;
    this.part("phoenixTail", h.tipX + back.x * 14, h.tipY + back.y * 14, -h.angle + Math.sin(t * 7) * 0.09, 0.92 + 0.05 * beat);
    for (const s of [1, -1]) {
      const x = h.tipX + back.x * 10 + side.x * -s * 7;
      const y = h.tipY + back.y * 10 + side.y * -s * 7;
      this.part("phoenixWing", x, y, -h.angle + s * spread, 1 + 0.12 * this.snap, s < 0);
    }
    this.part("phoenixBody", h.tipX, h.tipY, -h.angle, 1 + 0.14 * this.snap);
    for (let i = 0; i < 5; i++) {
      const life = (t * 1.9 + i / 5) % 1;
      const a = i * 2.4 + Math.floor(t * 1.9 + i / 5) * 1.7;
      this.light.put("fx:spark", h.tipX + back.x * (12 + life * 40) + Math.cos(a) * (10 + life * 14), h.tipY + back.y * (12 + life * 40) + Math.sin(a) * 9 - life * 14, a, 0.5 * (1 - life), undefined, 1 - life, 0xffc45a);
    }
  }

  private sandworm(h: HookPose): void {
    const t = this.time;
    // A bulge runs down the body after every bite, and a big one when it swallows the whole haul
    const lump = (s: Sample, size: number, left: number) => size * left * Math.exp(-(((1 - s.t) * 5 - (1 - left) * 4) ** 2));
    const gulp = (s: Sample) => 1 + lump(s, 0.45, this.snap) + lump(s, 1.3, this.gulp);
    const feast = 0.55 * Math.sin(Math.PI * this.gulp ** 2); // jaws wide, then shut
    this.lay(["worm"], h.path, 8, (s) => (0.55 + Math.min(0.45, s.d * 0.0045)) * gulp(s), (s) => Math.sin(s.d * 0.07 - t * 11) * Math.min(5, s.d * 0.04) * Math.min(1, (1 - s.t) * 10) + this.squirm(s));
    const chew = h.grip > 0.8 ? 1 + 0.07 * Math.sin(t * 24) : 1.08 - 0.08 * h.grip;
    const nod = 0.14 * this.loose * Math.sin(t * 7);
    this.part("wormHead", h.tipX, h.tipY, -h.angle + nod, chew + feast);
    this.part("wormTeeth", h.tipX, h.tipY, -h.angle + nod + t * 1.6 + this.gulp * 9, feast + 1.08 - 0.3 * h.grip + 0.06 * Math.sin(t * 18));
  }
}
