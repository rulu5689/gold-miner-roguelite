import Phaser from "phaser";
import { ART_SCALE } from "../art/canvas";
import { BELT_BELOW, GUS, gusImage, LENSES, PAINT } from "../art/gusArt";
import type { BossState } from "../game/types";
import { textStyle } from "../ui/style";
import { drawStunned, type BossBody } from "./bossBody";

type Image = Phaser.GameObjects.Image;
type Point = { x: number; y: number };

/** His floor, below the middle of his furnace. */
const FLOOR = -GUS.furnace.y;
const LID = Phaser.Display.Color.HexStringToColor(PAINT).color;
/** From the elbow to the joint of the claw. */
const FORE = GUS.foreArm + 4;
/** The lever sits on the belt's side, in reach of his left claw. */
const LEVER = { x: -304, y: -288, knob: 58, up: Math.PI + 0.62, down: Math.PI - 0.62 };
/** He pulls it: reaching for it, pulling it down, and letting go again (seconds). */
const REACH = 0.42;
const PULL = 0.2;
const LET_GO = 0.6;
/** After a fright he's awake for this long. */
const FRIGHT_SECONDS = 1.7;
/** Below this share of a full belt he's too worried to sleep. */
const WORRIED = 0.42;
const SNORE = 2.7;
/** A meal on its way from the belt's end into the fire, and how fast it gets to that end (px per second). */
const FALL_MS = 430;
const DRAUGHT = 260;
const CHEW_SECONDS = 1.1;

interface Puff extends Point {
  vx: number;
  life: number;
  whole: number;
  size: number;
}

const toward = (value: number, target: number, step: number) => value + Phaser.Math.Clamp(target - value, -step, step);

/**
 * Big Gus on screen: a fat, lazy furnace robot. He sleeps through most of the fight, starts up when something on his
 * belt bursts, and gets worried as his fire burns low. The core in his furnace is a field item the hook grabs.
 */
export class BigGus implements BossBody {
  private readonly root: Phaser.GameObjects.Container;
  private readonly head: Phaser.GameObjects.Container;
  private readonly eyes: Phaser.GameObjects.Graphics;
  private readonly smoke: Phaser.GameObjects.Graphics;
  private readonly pipe: Image;
  private readonly lever: Image;
  /** Left and right: shoulder to elbow, elbow to claw. */
  private readonly arms: [upper: Image, fore: Image][];
  private readonly fire: Phaser.GameObjects.Graphics;
  private readonly halo: Phaser.GameObjects.Graphics;
  private readonly light: Image;
  private readonly letters: Phaser.GameObjects.Text[];
  private readonly puffs: Puff[] = [];
  /** 1 = he looks left (as he's drawn), -1 = mirrored. */
  private readonly side: 1 | -1;
  private clock = 0;
  /** How high his fire burns: 0 = out, 1 = full. */
  private heat = 1;
  private fuel = 1;
  private surge = 0;
  private fright = 0;
  private chewing = 0;
  private cough = 0;
  private lids = 0.5;
  private nod = -0.13;
  private headY: number = GUS.head.y;
  private pull: { t: number; pulled: boolean; onPull: () => void } | null = null;
  private smoking = 0;
  private dizzy = false;
  private staggered = false;
  private dead = false;

  /** `depth`: that of the things he eats. */
  constructor(
    private readonly scene: Phaser.Scene,
    boss: BossState,
    private readonly depth: number,
  ) {
    this.side = boss.belt?.mirrored ? -1 : 1;
    const x = boss.x - GUS.furnace.x * this.side;
    const y = boss.y + FLOOR;
    this.smoke = scene.add.graphics();
    this.pipe = gusImage(scene, "pipe", 112, -290);
    this.pipe.setOrigin((112 - 66) / 112, (450 - 290) / 190);
    this.eyes = scene.add.graphics();
    this.head = scene.add.container(GUS.head.x, GUS.head.y, [gusImage(scene, "head"), this.eyes]);
    this.lever = gusImage(scene, "lever", LEVER.x, LEVER.y).setRotation(LEVER.up);
    this.arms = [-1, 1].map((s) => [gusImage(scene, "upper", s * GUS.shoulder.x, GUS.shoulder.y), gusImage(scene, s < 0 ? "fore_broken" : "fore")]);
    this.root = scene.add
      .container(x, y, [this.smoke, this.pipe, gusImage(scene, "body"), this.head, gusImage(scene, "feet"), this.lever, gusImage(scene, "lever_box", LEVER.x, LEVER.y), ...this.arms.flatMap(([upper, fore]) => [upper, fore])])
      .setScale(this.side, 1)
      .setDepth(depth - 2);
    this.light = scene.add.image(boss.x, boss.y, "fx:glow").setBlendMode("ADD").setTint(0xff7a1e).setScale(9).setAlpha(0.2).setDepth(depth - 1.9);
    this.halo = scene.add.graphics().setDepth(depth - 0.5);
    this.fire = scene.add.graphics().setDepth(depth + 0.2);
    this.letters = [0, 1, 2].map(() => scene.add.text(0, 0, "Z", textStyle(40, "#fff3d6", { fontStyle: "bold" })).setOrigin(0.5).setDepth(depth - 1.8).setVisible(false));
    this.update(0, 1);
  }

  /** From his own units to the world. */
  private world = ({ x, y }: Point): Point => ({ x: this.root.x + x * this.side, y: this.root.y + y });

  /** Where his head is (for stars around it). */
  get brow(): Point {
    return this.world({ x: GUS.head.x, y: this.headY - 20 });
  }

  /** `fuel`: how much is left on the belt, from 1 (as at the start) down to 0 (his fire is out). */
  update(dt: number, fuel: number, dizzy = false): void {
    this.clock += dt;
    this.fuel = fuel;
    this.dizzy = dizzy;
    this.fright = Math.max(0, this.fright - dt);
    this.chewing = Math.max(0, this.chewing - dt);
    this.cough = Math.max(0, this.cough - dt);
    this.surge = Math.max(0, this.surge - dt * 0.9);
    this.heat = toward(this.heat, this.staggered || this.dead ? 0 : 0.4 + 0.6 * fuel, dt * 1.6);
    if (!this.dead) {
      this.breathe();
      this.moveHead(dt);
      this.moveArms(dt);
      this.drawEyes(dt);
    }
    this.drawFire();
    this.drawSmoke(dt);
    this.snore();
  }

  private get asleep(): boolean {
    return !this.staggered && !this.dead && !this.dizzy && this.fright <= 0 && this.chewing <= 0 && !this.pull && this.cough <= 0 && this.fuel > WORRIED;
  }

  /** In and out, slowly; a fat belly wobbles after every bite. */
  private breathe(): void {
    const chew = this.chewing > 0 ? Math.sin(this.chewing * 17) * 0.022 * (this.chewing / CHEW_SECONDS) : 0;
    const breath = this.staggered ? 0 : 0.008 * Math.sin((this.clock / SNORE) * Math.PI * 2);
    this.root.setScale(this.side * (1 - breath * 0.6 + chew), 1 + breath - chew);
    const cough = this.cough > 0 ? Math.sin(this.cough * 24) * 0.14 * Math.min(1, this.cough * 2.4) : 0;
    this.pipe.setScale((1 + cough) / ART_SCALE, (1 - cough) / ART_SCALE);
  }

  private moveHead(dt: number): void {
    const breath = Math.sin((this.clock / SNORE) * Math.PI * 2);
    let turn = -0.13 + breath * 0.035;
    let y: number = GUS.head.y - breath * 3;
    if (this.staggered) [turn, y] = [-0.3 + Math.sin(this.clock * 1.6) * 0.03, GUS.head.y + 20];
    else if (this.dizzy) turn = Math.sin(this.clock * 5) * 0.16;
    else if (this.fright > 0) [turn, y] = [0.03 + Math.sin(this.clock * 40) * 0.035 * Math.max(0, this.fright - 1), GUS.head.y - 14];
    else if (this.chewing > 0) y += Math.sin(this.clock * 21) * 4;
    else if (this.pull) turn = -0.02;
    else if (!this.asleep) turn = -0.05 + Math.sin(this.clock * 7) * 0.012;
    const quick = this.fright > 0 ? 14 : 5;
    this.nod += (turn - this.nod) * Math.min(1, dt * quick);
    this.headY += (y - this.headY) * Math.min(1, dt * quick);
    this.head.setRotation(this.nod).setY(this.headY);
  }

  /** Light behind his lenses, and shutters that are half down most of the time. The right one is on its way out. */
  private drawEyes(dt: number): void {
    const doze = 0.52 + 0.34 * Math.max(0, Math.sin(this.clock * 0.8)); // now and then his eyes nearly fall shut
    const lids = this.staggered ? 0.36 : this.fright > 0 ? 0.02 : this.pull || this.chewing > 0 ? 0.34 : this.asleep ? doze : 0.16;
    this.lids += (lids - this.lids) * Math.min(1, dt * (this.fright > 0 ? 22 : 7));
    const g = this.eyes.clear();
    const flicker = Math.sin(this.clock * 31) + Math.sin(this.clock * 7.3) > 0.4;
    LENSES.forEach(({ x, y, r }, i) => {
      const on = this.staggered ? flicker && Math.sin(this.clock * 2.1 + i) > 0.5 : i === 0 || this.fright > 0 || (!this.asleep && flicker);
      if (on) {
        const dim = this.staggered ? 0.35 : 1;
        g.fillStyle(0xd06a14, dim).fillCircle(x, y, r);
        g.fillStyle(0xffc13d, dim).fillCircle(x, y + 1, r * 0.76);
        g.fillStyle(0xfff0b4, dim).fillCircle(x, y + 2, r * 0.42);
      } else {
        g.fillStyle(this.staggered ? 0x2c2320 : 0x7a4a22, 1).fillCircle(x, y, r);
        if (!this.staggered) g.lineStyle(3, 0xffcf5c, flicker ? 1 : 0.55).beginPath().moveTo(x - 13, y + 13).lineTo(x - 4, y + 17).lineTo(x + 2, y + 11).lineTo(x + 12, y + 16).strokePath();
      }
      const edge = y - r + 2 * r * this.lids; // the bottom of the shutter
      if (this.lids < 0.05) return;
      const a = Math.asin(Phaser.Math.Clamp((edge - y) / r, -1, 1));
      const reach = Math.cos(a) * r;
      g.fillStyle(LID, 1).beginPath().arc(x, y, r + 0.6, Math.PI - a, Math.PI * 2 + a).closePath().fillPath();
      g.lineStyle(4.5, 0x13211f, 1).lineBetween(x - reach, edge, x + reach, edge);
    });
  }

  /** His claws hang there, unless he reaches for the lever (or holds on to his head because he's worried). */
  private moveArms(dt: number): void {
    const sway = Math.sin((this.clock / SNORE) * Math.PI * 2);
    const shiver = !this.asleep && this.fuel <= WORRIED && !this.staggered ? Math.sin(this.clock * 34) * 1.6 : 0;
    const start = this.fright > 0 ? -34 * Math.min(1, this.fright * 1.4) : 0;
    const rest = (s: number): Point => ({ x: s * (GUS.claw.x + sway * 2 - start * 0.5) + shiver, y: GUS.claw.y - sway * 3 + start });
    this.reach(0, this.pull ? this.grip(rest(-1), dt) : rest(-1));
    this.reach(1, rest(1));
    if (!this.pull) this.lever.rotation = toward(this.lever.rotation, LEVER.up, dt * 2.2);
  }

  /** Where his left claw is while he pulls the lever. */
  private grip(rest: Point, dt: number): Point {
    const pull = this.pull!;
    pull.t += dt;
    const knob = (turn: number): Point => ({ x: LEVER.x + Math.sin(turn) * LEVER.knob, y: LEVER.y - Math.cos(turn) * LEVER.knob - 34 });
    const blend = (a: Point, b: Point, k: number): Point => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
    if (pull.t < REACH) return blend(rest, knob(LEVER.up), Phaser.Math.Easing.Sine.InOut(pull.t / REACH));
    if (!pull.pulled) {
      pull.pulled = true;
      pull.onPull();
    }
    const down = Math.min(1, (pull.t - REACH) / PULL);
    this.lever.rotation = LEVER.up + (LEVER.down - LEVER.up) * Phaser.Math.Easing.Back.Out(down);
    if (pull.t < REACH + PULL) return knob(this.lever.rotation);
    const back = Math.min(1, (pull.t - REACH - PULL) / LET_GO);
    if (back >= 1) this.pull = null;
    return blend(knob(LEVER.down), rest, Phaser.Math.Easing.Sine.InOut(back));
  }

  /** Bend an arm so its claw gets to `to`: the elbow goes to the outside. */
  private reach(arm: 0 | 1, to: Point): void {
    const s = arm ? 1 : -1;
    const [upper, fore] = this.arms[arm];
    const [dx, dy] = [to.x - upper.x, to.y - upper.y];
    const far = Phaser.Math.Clamp(Math.hypot(dx, dy), GUS.upperArm - FORE + 4, GUS.upperArm + FORE - 1);
    const bend = Math.acos((GUS.upperArm ** 2 + far ** 2 - FORE ** 2) / (2 * GUS.upperArm * far));
    const a = Math.atan2(dy, dx) - s * bend;
    const elbow = { x: upper.x + Math.cos(a) * GUS.upperArm, y: upper.y + Math.sin(a) * GUS.upperArm };
    upper.setRotation(a - Math.PI / 2);
    fore.setPosition(elbow.x, elbow.y).setRotation(Math.atan2(to.y - elbow.y, to.x - elbow.x) - Math.PI / 2);
  }

  // --- Fire and smoke ---------------------------------------------------------------------------

  /** The fire in his belly: as high as there's food on the belt. */
  private drawFire(): void {
    const { r } = GUS.furnace;
    const { x, y } = this.world(GUS.furnace);
    const heat = Math.min(1.25, this.heat + (this.heat > 0.05 ? this.surge * 0.5 : 0));
    const flicker = 1 + 0.05 * Math.sin(this.clock * 13) + 0.04 * Math.sin(this.clock * 23.7);
    const g = this.fire.clear();
    const back = this.halo.clear();
    this.light.setAlpha(0.22 * heat * flicker);
    if (this.staggered && !this.dead) drawStunned(back, x, y, this.clock, 56);
    if (heat <= 0.02) return;
    for (const [size, down, color] of [[1, 0, 0x5a1809], [0.86, 0.1, 0x8a2a0c], [0.68, 0.24, 0xc24b14], [0.5, 0.38, 0xea6a1c]]) back.fillStyle(color, Math.min(1, heat * 1.4)).fillCircle(x, y + r * down, (r - 4) * size);
    // Tongues of fire, cut off where the hole ends
    const inside = (px: number, py: number) => {
      const far = Math.hypot(px, py);
      const k = far > r - 5 ? (r - 5) / far : 1;
      return new Phaser.Math.Vector2(x + px * k, y + py * k);
    };
    const tongue = (at: number, w: number, high: number, color: number, k: number) => {
      const lean = Math.sin(this.clock * (5 + k) + k * 2.1) * w * 0.3;
      const h = high * heat * (1 + 0.13 * Math.sin(this.clock * (9 + k * 1.7) + k * 4));
      const points: Phaser.Math.Vector2[] = [];
      for (let i = 0; i <= 8; i++) points.push(inside(at - w * (1 - (i / 8) ** 1.7) + lean * (i / 8) ** 2, r - (h * i) / 8));
      for (let i = 8; i >= 0; i--) points.push(inside(at + w * (1 - (i / 8) ** 1.7) + lean * (i / 8) ** 2, r - (h * i) / 8));
      g.fillStyle(color, 1).fillPoints(points, true);
    };
    ([[-56, 38, 98], [2, 44, 144], [58, 36, 90]] as const).forEach(([at, w, h], k) => tongue(at, w, h, 0xff9a2b, k));
    ([[-32, 25, 62], [22, 29, 84]] as const).forEach(([at, w, h], k) => tongue(at, w, h, 0xffe27a, k + 3));
  }

  /** Puffs out of his pipe: fewer and thinner as the fire goes down. */
  private drawSmoke(dt: number): void {
    this.smoking += dt * (this.dead ? 0 : this.staggered ? 0.5 : 0.7 + this.heat);
    if (this.smoking >= 1) {
      this.smoking = 0;
      this.puff(1);
    }
    const g = this.smoke.clear();
    for (const p of this.puffs) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y -= (44 + 26 * (1 - p.life / p.whole)) * dt;
      const k = p.life / p.whole;
      g.fillStyle(0xc4bab2, 0.55 * (1 - k)).fillCircle(p.x, p.y, p.size * (0.7 + 1.3 * k));
    }
    for (let i = this.puffs.length - 1; i >= 0; i--) if (this.puffs[i].life >= this.puffs[i].whole) this.puffs.splice(i, 1);
  }

  private puff(count: number): void {
    for (let i = 0; i < count; i++) {
      const wide = count > 1 ? 80 : 14;
      this.puffs.push({ x: GUS.pipe.x + (Math.random() - 0.5) * 16, y: GUS.pipe.y - 14, vx: 6 + (Math.random() - 0.5) * wide, life: 0, whole: 1.5 + Math.random() * 0.8, size: 13 + Math.random() * 8 });
    }
  }

  /** Zzz: the letters rise one after another, growing as they go. */
  private snore(): void {
    const { asleep } = this;
    this.letters.forEach((letter, i) => {
      const k = (this.clock / (SNORE * 1.15) + i / 3) % 1;
      const at = this.world({ x: GUS.head.x - 112 - 40 * Math.sin(k * 2.6), y: GUS.head.y - 30 - 110 * k });
      const fade = Math.min(1, k * 5) * Math.min(1, (1 - k) * 2.4);
      const alpha = toward(letter.alpha, asleep ? fade * 0.95 : 0, asleep ? 1 : 0.12);
      letter.setPosition(at.x, at.y).setScale(0.55 + 0.75 * k).setRotation(-0.14).setAlpha(alpha).setVisible(alpha > 0.01);
    });
  }

  // --- What happens to him -----------------------------------------------------------------------

  /** Something on his belt burst: he starts up out of his sleep. */
  hurt(): void {
    if (this.dead || this.staggered) return;
    if (this.fright <= 0) this.mark("!");
    this.fright = FRIGHT_SECONDS;
  }

  private mark(sign: string): void {
    const { x, y } = this.world({ x: GUS.head.x - 20, y: GUS.head.y - 118 });
    const text = this.scene.add.text(x, y, sign, textStyle(64, "#ffe082", { fontStyle: "bold" })).setOrigin(0.5).setDepth(this.depth + 3).setScale(0.3);
    this.scene.tweens.add({ targets: text, scale: 1, y: y - 16, duration: 160, ease: "Back.out" });
    this.scene.tweens.add({ targets: text, alpha: 0, delay: 620, duration: 260, onComplete: () => text.destroy() });
  }

  /** The draught of his fire pulls the front piece over the `edge` of the belt, and in it goes. */
  swallow(sprite: Image, edge: Point, onSwallowed: () => void): void {
    const { x, y } = this.world({ x: GUS.furnace.x, y: GUS.furnace.y + 34 });
    const from = { x: edge.x, y: sprite.y + (edge.y - sprite.y - BELT_BELOW) };
    const slide = Math.abs(edge.x - sprite.x) / DRAUGHT;
    const turn = sprite.rotation + this.side * (Math.abs(edge.x - sprite.x) / (sprite.displayWidth / 3.4));
    this.scene.tweens.add({ targets: sprite, x: from.x, y: from.y, rotation: turn, duration: slide * 1000, ease: "Quad.in" });
    this.scene.tweens.add({
      targets: sprite,
      scale: 0.62 / ART_SCALE,
      delay: slide * 1000,
      duration: FALL_MS,
      ease: "Sine.in",
      onUpdate: (tween) => {
        const k = tween.progress;
        sprite.setPosition(from.x + (x - from.x) * k, from.y + (y - from.y) * k ** 2.1 - 26 * Math.sin(k * Math.PI) * (1 - k)).setRotation(turn + this.side * k * 2.4);
      },
      onComplete: () => {
        sprite.destroy();
        onSwallowed();
      },
    });
  }

  /** A piece flies off the belt, lands on his head and bounces off. */
  bonk(sprite: Image, delay: number, onHit: (x: number, y: number) => void): void {
    const from = { x: sprite.x, y: sprite.y };
    const reach = Math.abs(this.brow.x - from.x);
    sprite.setDepth(this.depth + 2).setVisible(true);
    this.scene.tweens.add({
      targets: sprite,
      angle: `+=${this.side * 400}`,
      delay,
      duration: 380 + reach * 0.35,
      onUpdate: (tween) => {
        const { x, y } = this.brow;
        const k = tween.progress;
        sprite.setPosition(from.x + (x - from.x) * k, from.y + (y - 30 - from.y) * k - (90 + reach * 0.12) * 4 * k * (1 - k));
      },
      onComplete: () => {
        onHit(sprite.x, sprite.y);
        this.hurt();
        this.scene.tweens.add({ targets: sprite, x: `+=${this.side * 120}`, angle: `+=${this.side * 200}`, duration: 620 });
        this.scene.tweens.add({ targets: sprite, y: "-=70", duration: 230, ease: "Quad.out", yoyo: true });
        this.scene.tweens.add({ targets: sprite, alpha: 0, delay: 320, duration: 300, onComplete: () => sprite.destroy() });
      },
    });
  }

  /** ...and more comes out of the pit. */
  regrow(): void {
    if (this.dead) return;
    this.chewing = CHEW_SECONDS;
    this.surge = 1;
    this.puff(2);
  }

  /** He pulls the lever. `onPull` is called when it goes down. */
  pullLever(onPull: () => void): void {
    if (this.dead || this.staggered || this.pull) return;
    this.pull = { t: 0, pulled: false, onPull };
  }

  /** He coughs, and cinders fly out of his pipe. */
  throwRock(): Point {
    if (!this.dead) {
      this.cough = 0.7;
      this.puff(9);
    }
    return this.world({ x: GUS.pipe.x, y: GUS.pipe.y });
  }

  setStaggered(on: boolean): void {
    this.staggered = on;
    if (on) this.pull = null;
    else this.surge = 1;
  }

  /** Without his core he's scrap: the arms drop, the head rolls off, the rest sags. */
  crumble(onDust: (x: number, y: number) => void): void {
    if (this.dead) return;
    this.dead = true;
    const { tweens, time } = this.scene;
    const landed = (at: Point, delay: number) => time.delayedCall(delay, () => onDust(this.world(at).x, this.world(at).y));
    this.eyes.clear();
    for (const { x, y, r } of LENSES) this.eyes.fillStyle(0x2c2320, 1).fillCircle(x, y, r).lineStyle(4, 0x8a7f78, 1).lineBetween(x - 8, y - 8, x + 8, y + 8).lineBetween(x - 8, y + 8, x + 8, y - 8);
    this.arms.forEach(([upper, fore], i) => {
      const s = i ? 1 : -1;
      const delay = 160 + i * 190;
      tweens.add({ targets: fore, x: s * 262, y: -34, rotation: s * -1.5, duration: 420, delay, ease: "Bounce.out" });
      tweens.add({ targets: upper, x: s * 226, y: -52, rotation: s * -1.1, duration: 520, delay: delay + 40, ease: "Bounce.out" });
      landed({ x: s * 250, y: -20 }, delay + 200);
    });
    // The head hops off, and rolls to a stop on the floor in front of him
    tweens.add({ targets: this.head, x: -196, duration: 900, delay: 420, ease: "Quad.out" });
    tweens.add({ targets: this.head, rotation: -Math.PI * 2 - 0.5, duration: 900, delay: 420, ease: "Quad.out" });
    tweens.chain({ targets: this.head, tweens: [{ y: GUS.head.y - 70, duration: 220, delay: 420, ease: "Quad.out" }, { y: -66, duration: 640, ease: "Bounce.out" }] });
    this.root.bringToTop(this.head);
    landed({ x: -190, y: -10 }, 900);
    tweens.add({ targets: this.pipe, rotation: 0.7, y: "+=14", duration: 520, delay: 640, ease: "Bounce.out" });
    tweens.add({ targets: this.root, scaleY: 0.94, duration: 600, delay: 520, ease: "Bounce.out" });
    landed({ x: 40, y: -6 }, 700);
    this.puff(8);
  }
}
