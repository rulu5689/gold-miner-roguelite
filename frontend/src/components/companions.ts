import type Phaser from "phaser";
import { ART_SCALE } from "../art/canvas";
import { companionPart, companionTexture } from "../art/companionArt";
import type { Effects } from "../art/effects";

const K = 1 / ART_SCALE;
/** Seconds between a companion's jobs (a Beastmaster's are quicker). */
const JOB_EVERY = 10;
/** The first job comes sooner, so you see them at work. */
const HEAD_START = 6;
/** The backend's limit per level (twice that for a Beastmaster). */
const JOBS_PER_LEVEL = 10;
/** Where each one hangs out on the surface, x. */
const HOME = { mole: 735, golem: 640, goose: 1230, pup: 1112 };
const WANDER = { golem: [540, 760], goose: [1165, 1390] } as const;
const DIG_SPEED = 520;
const GOLEM_WALK = 190;
/** With everyone waiting for them they hurry. */
const HURRY = 1.6;

export interface Target {
  id: number;
  x: number;
  y: number;
}

/** What the companions need from the level. */
export interface CompanionWork<T extends Target> {
  /** The nugget the mole would fetch, and the rock the golem would stomp (null: nothing to do). */
  nugget(): T | null;
  rock(): T | null;
  /** Still lying there? */
  isThere(item: T): boolean;
  /** The mole has it: off the field with it. Returns its picture, which the mole carries home. */
  take(item: T): Phaser.GameObjects.Image | undefined;
  /** The mole is home with it. */
  delivered(item: T): void;
  stomp(item: T): void;
}

export interface CompanionCrew {
  mole: boolean;
  golem: boolean;
  goose: boolean;
  pup: boolean;
  /** 1 = normal, 2 = Beastmaster. */
  pace: number;
  /** Time is up: they finish what they're doing and start nothing new. */
  lastJob: boolean;
}

/** A pause until the next job, and how many were done. */
class Shift {
  private wait = JOB_EVERY - HEAD_START;
  private done = 0;

  /** True when it's time for another job (never at pace 0). */
  due(dt: number, pace: number): boolean {
    if (pace === 0 || this.done >= JOBS_PER_LEVEL * pace) return false;
    this.wait += dt * pace;
    return this.wait >= JOB_EVERY;
  }

  start(): void {
    this.wait = 0;
    this.done++;
  }
}

/**
 * The animals (and one stone golem) that help out: a mole that fetches nuggets, a little golem that stomps
 * rocks, a goose that lays golden eggs and a chest pup that eats rocks. They live on the surface.
 */
export class Companions<T extends Target> {
  private time = 0;
  private mole: Mole<T> | null = null;
  private golem: LittleGolem<T> | null = null;
  private goose: Goose | null = null;
  private pup: ChestPup | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly ground: number,
    private readonly depths: { surface: number; underground: number },
    private readonly effects: Effects,
    private readonly work: CompanionWork<T>,
  ) {}

  /** Someone is in the middle of a job: the mole is underground, the golem has a rock in mind, an egg is on its way. */
  get busy(): boolean {
    return !!(this.mole?.busy || this.golem?.busy || this.goose?.busy);
  }

  update(dt: number, crew: CompanionCrew): void {
    this.time += dt;
    const { scene, ground, depths, effects, work } = this;
    // Standing still, their next job never gets any closer
    const pace = crew.lastJob ? 0 : crew.pace;
    const quick = crew.lastJob ? dt * HURRY : dt;
    if (crew.mole) (this.mole ??= new Mole(scene, ground, depths, effects, work)).update(quick, this.time, pace);
    if (crew.golem) (this.golem ??= new LittleGolem(scene, ground, depths.surface, effects, work)).update(quick, this.time, pace);
    if (crew.goose) (this.goose ??= new Goose(scene, ground, depths.surface)).update(dt, this.time);
    if (crew.pup) (this.pup ??= new ChestPup(scene, ground, depths.surface)).update(dt, this.time);
  }

  /** The goose laid an egg: it pops out and flies to `to`. */
  layEgg(to: { x: number; y: number }, onArrive: () => void): void {
    if (this.goose) this.goose.lay(this.effects, to, onArrive);
    else onArrive();
  }

  /** A rock came home: the pup snaps it up (and coughs up treasure when `full`). */
  feedPup(full: boolean): void {
    this.pup?.eat(this.effects, full);
  }
}

class Mole<T extends Target> {
  private readonly body: Phaser.GameObjects.Image;
  private readonly heap: Phaser.GameObjects.Image;
  private readonly shift = new Shift();
  private state: "home" | "out" | "back" = "home";
  private x = HOME.mole;
  private y: number;
  private target: T | null = null;
  private loot: Phaser.GameObjects.Image | undefined;
  private crumbs = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly ground: number,
    private readonly depths: { surface: number; underground: number },
    private readonly effects: Effects,
    private readonly work: CompanionWork<T>,
  ) {
    this.y = ground;
    this.body = companionPart(scene, "moleBody").setDepth(depths.surface);
    this.heap = companionPart(scene, "moleDigging").setDepth(depths.surface + 0.01).setVisible(false);
  }

  get busy(): boolean {
    return this.state !== "home";
  }

  update(dt: number, time: number, pace: number): void {
    if (this.state === "home") {
      this.body.setPosition(this.x, this.ground + 1).setRotation(0).setFlipX(false).setDepth(this.depths.surface);
      this.body.setScale(K * (1 + 0.02 * Math.sin(time * 4)), K * (1 - 0.03 * Math.sin(time * 4)));
      if (!this.shift.due(dt, pace)) return;
      this.target = this.work.nugget();
      if (!this.target) return;
      this.shift.start();
      this.state = "out";
      this.effects.dust(this.x, this.ground, 0x8d6e63, 14);
    }
    const goal = this.state === "out" && this.target ? this.target : { x: HOME.mole, y: this.ground };
    const dx = goal.x - this.x;
    const dy = goal.y - this.y;
    const far = Math.hypot(dx, dy);
    const step = DIG_SPEED * dt;
    if (far > step) {
      // A wavy tunnel, straight at the end
      const sway = Math.sin(time * 13) * Math.min(1, far / 160) * 1.6;
      this.x += (dx / far) * step + (-dy / far) * sway;
      this.y += (dy / far) * step + (dx / far) * sway;
    } else {
      this.x = goal.x;
      this.y = goal.y;
      this.arrive();
    }
    this.crumbs += dt;
    if (this.crumbs > 0.05) {
      this.crumbs = 0;
      this.effects.dust(this.x, this.y, 0x7a5236, 2);
    }
    const left = dx < 0;
    const tilt = Math.atan2(dy, Math.abs(dx) + 0.01) * 0.8;
    this.body.setDepth(this.depths.underground).setPosition(this.x, this.y + 12).setFlipX(left).setRotation(left ? -tilt : tilt);
    this.body.setScale(K * (1 + 0.06 * Math.sin(time * 40)), K * (1 - 0.06 * Math.sin(time * 40)));
    this.loot?.setPosition(this.x + (left ? 16 : -16) * Math.cos(tilt), this.y - 4).setDepth(this.depths.underground + 0.1);
    this.heap.setVisible(far > step && Math.abs(this.y - this.ground) < 26).setPosition(this.x, this.ground + 2);
  }

  private arrive(): void {
    if (this.state === "back") {
      this.state = "home";
      this.effects.dust(this.x, this.ground, 0x8d6e63, 14);
      if (this.target && this.loot) this.work.delivered(this.target);
      this.loot = undefined;
      this.target = null;
      return;
    }
    // The hook may have been quicker: then try the next one
    if (this.target && !this.work.isThere(this.target)) {
      this.target = this.work.nugget();
      if (this.target) return;
    }
    this.state = "back";
    if (!this.target) return;
    this.loot = this.work.take(this.target);
    this.effects.burst(this.x, this.y, 0xffe082, 5);
  }
}

class LittleGolem<T extends Target> {
  private readonly parts: Record<"body" | "armL" | "armR" | "legL" | "legR", Phaser.GameObjects.Image>;
  private readonly shift = new Shift();
  private x = HOME.golem;
  private goal = HOME.golem;
  private rest = 1;
  private target: T | null = null;
  private jump = -1;
  private left = false;

  constructor(
    scene: Phaser.Scene,
    private readonly ground: number,
    depth: number,
    private readonly effects: Effects,
    private readonly work: CompanionWork<T>,
  ) {
    const add = (part: "golemBody" | "golemArm" | "golemLeg", at: number) => companionPart(scene, part).setDepth(depth + at);
    this.parts = { armL: add("golemArm", 0.05), legL: add("golemLeg", 0.06), legR: add("golemLeg", 0.07), body: add("golemBody", 0.08), armR: add("golemArm", 0.09) };
  }

  get busy(): boolean {
    return this.target !== null || this.jump >= 0;
  }

  update(dt: number, time: number, pace: number): void {
    if (this.jump >= 0) this.stomping(dt);
    else {
      if (!this.target && this.shift.due(dt, pace)) this.target = this.work.rock();
      if (this.target && !this.work.isThere(this.target)) this.target = this.work.rock();
      if (this.target) this.goal = this.target.x;
      this.walk(dt);
    }
    const walking = this.jump < 0 && Math.abs(this.goal - this.x) > 2;
    const swing = walking ? Math.sin(time * 13) * 0.55 : 0;
    // Up in the air with both fists, then down hard
    const up = this.jump >= 0 ? Math.max(0, Math.sin(Math.min(1, this.jump / 0.45) * Math.PI)) * 52 : walking ? Math.abs(Math.sin(time * 13)) * 2 : 0;
    const y = this.ground - 9 - up;
    const s = this.left ? -1 : 1;
    const squash = this.jump > 0.45 ? 1 - 0.18 * (1 - (this.jump - 0.45) / 0.25) : 1 + 0.015 * Math.sin(time * 3);
    const put = (part: Phaser.GameObjects.Image, dx: number, dy: number, turn: number) => part.setPosition(this.x + s * dx, y + dy * squash).setRotation(s * turn).setFlipX(this.left);
    const fists = this.jump >= 0 ? (this.jump < 0.38 ? -2.5 : 0.3) : 0;
    put(this.parts.body, 0, 0, walking ? Math.sin(time * 6.5) * 0.05 : 0).setScale(K * (2 - squash), K * squash);
    put(this.parts.legL, -6, -1, swing);
    put(this.parts.legR, 7, -1, -swing);
    put(this.parts.armL, -15, -19, fists - swing);
    put(this.parts.armR, 16, -18, fists + swing);
  }

  private walk(dt: number): void {
    const dx = this.goal - this.x;
    if (Math.abs(dx) > 2) {
      this.left = dx < 0;
      const speed = this.target ? GOLEM_WALK * 1.6 : GOLEM_WALK * 0.3;
      this.x += Math.sign(dx) * Math.min(Math.abs(dx), speed * dt);
      return;
    }
    if (this.target) {
      this.shift.start();
      this.jump = 0;
      return;
    }
    this.rest -= dt;
    if (this.rest > 0) return;
    this.rest = 1.5 + Math.random() * 3;
    this.goal = WANDER.golem[0] + Math.random() * (WANDER.golem[1] - WANDER.golem[0]);
  }

  private stomping(dt: number): void {
    const before = this.jump;
    this.jump += dt;
    if (before < 0.45 && this.jump >= 0.45) {
      this.effects.dust(this.x - 14, this.ground, 0x8d6e63, 10);
      this.effects.dust(this.x + 14, this.ground, 0x8d6e63, 10);
      this.effects.ring(this.x, this.ground, 10, 60, 0xffd9a0, 300, 0.7);
      if (this.target && this.work.isThere(this.target)) this.work.stomp(this.target);
      this.target = null;
    }
    if (this.jump < 0.7) return;
    this.jump = -1;
    this.rest = 0.6;
    this.goal = this.x;
  }
}

class Goose {
  private readonly body: Phaser.GameObjects.Image;
  private readonly wing: Phaser.GameObjects.Image;
  private readonly legs: Phaser.GameObjects.Image[];
  private x = HOME.goose;
  private goal = HOME.goose;
  private rest = 2;
  private flap = 0;
  private eggs = 0;
  private left = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly ground: number,
    private readonly depth: number,
  ) {
    this.legs = [0, 1].map(() => companionPart(scene, "gooseLeg").setDepth(depth + 0.1));
    this.body = companionPart(scene, "gooseBody").setDepth(depth + 0.11);
    this.wing = companionPart(scene, "gooseWing").setDepth(depth + 0.12);
  }

  get busy(): boolean {
    return this.eggs > 0;
  }

  update(dt: number, time: number): void {
    const dx = this.goal - this.x;
    const walking = Math.abs(dx) > 2 && this.flap <= 0;
    if (walking) {
      this.left = dx < 0;
      this.x += Math.sign(dx) * Math.min(Math.abs(dx), 34 * dt);
    } else if (this.flap <= 0 && (this.rest -= dt) <= 0) {
      this.rest = 1.5 + Math.random() * 4;
      this.goal = WANDER.goose[0] + Math.random() * (WANDER.goose[1] - WANDER.goose[0]);
    }
    this.flap = Math.max(0, this.flap - dt);
    const s = this.left ? -1 : 1;
    const step = walking ? Math.sin(time * 11) : 0;
    const hop = this.flap > 0 ? Math.abs(Math.sin(this.flap * 14)) * 9 : 0;
    const y = this.ground - 9 - hop;
    this.legs.forEach((leg, i) => leg.setPosition(this.x + s * (i * 7 - 4), y - 1).setRotation(s * (i ? step : -step) * 0.5).setFlipX(this.left));
    this.body.setPosition(this.x, y).setRotation(s * step * 0.07).setFlipX(this.left).setOrigin(this.left ? 1 - 28 / 60 : 28 / 60, 42 / 60);
    const beat = this.flap > 0 ? 0.9 + Math.sin(this.flap * 38) * 0.8 : 0.03 * Math.sin(time * 2);
    this.wing.setPosition(this.x + s * 5, y - 14).setRotation(s * beat).setFlipX(this.left).setOrigin(this.left ? 1 - 28 / 34 : 28 / 34, 9 / 24);
  }

  lay(effects: Effects, to: { x: number; y: number }, onArrive: () => void): void {
    this.flap = 0.9;
    this.eggs++;
    const s = this.left ? -1 : 1;
    const x = this.x - s * 20;
    const egg = companionPart(this.scene, "goldenEgg").setDepth(this.depth + 0.2).setPosition(x, this.ground - 10).setScale(0);
    this.scene.tweens.add({ targets: egg, scale: K, y: this.ground, duration: 260, ease: "Back.out" });
    effects.burst(x, this.ground - 10, 0xffe082, 10);
    this.scene.tweens.add({ targets: egg, angle: { from: -12, to: 12 }, duration: 90, yoyo: true, repeat: 2, delay: 260 });
    this.scene.tweens.add({
      targets: egg,
      x: to.x,
      y: to.y,
      scale: K * 0.6,
      delay: 820,
      duration: 480,
      ease: "Cubic.in",
      onComplete: () => {
        egg.destroy();
        this.eggs--;
        onArrive();
      },
    });
  }
}

class ChestPup {
  private readonly body: Phaser.GameObjects.Image;
  private munch = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly ground: number,
    depth: number,
  ) {
    this.body = companionPart(scene, "pupShut").setDepth(depth + 0.15);
  }

  update(dt: number, time: number): void {
    this.munch = Math.max(0, this.munch - dt);
    const eating = this.munch > 0;
    const open = eating ? Math.sin(this.munch * 26) > 0 : (time + 3) % 5 < 0.35; // it yaps now and then
    const hop = eating ? Math.abs(Math.sin(this.munch * 13)) * 7 : Math.max(0, Math.sin(time * 2.6)) * 1.5;
    this.body.setTexture(companionTexture(open ? "pupOpen" : "pupShut")).setPosition(HOME.pup, this.ground + 1 - hop).setFlipX(true);
    this.body.setScale(K * (1 + hop * 0.008), K * (1 - hop * 0.008)).setRotation(Math.sin(time * 5) * 0.03);
  }

  eat(effects: Effects, full: boolean): void {
    this.munch = full ? 1.2 : 0.7;
    effects.dust(HOME.pup - 14, this.ground - 14, 0x9e9e9e, 6);
    if (full) effects.burst(HOME.pup - 14, this.ground - 20, 0xffe082, 12);
  }
}
