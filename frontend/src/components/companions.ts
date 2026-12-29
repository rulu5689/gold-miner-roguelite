import type Phaser from "phaser";
import { ART_SCALE } from "../art/canvas";
import { COMPANION_PARTS, companionPart, companionTexture, type CompanionPart } from "../art/companionArt";
import type { Effects } from "../art/effects";

const K = 1 / ART_SCALE;
/** Seconds between a companion's jobs (a Beastmaster's are quicker). */
const JOB_EVERY = 10;
/** The first job comes sooner, so you see them at work. */
const HEAD_START = 6;
/** The backend's limit per level (twice that for a Beastmaster). */
const JOBS_PER_LEVEL = 10;
/** Where each one hangs out on the surface, x. */
const HOME = { mole: 735, sapper: 530, golem: 640, goose: 1230, pup: 1112, cloud: 1130, mule: 600 };
const WANDER = { golem: [540, 760], goose: [1165, 1390] } as const;
const DIG_SPEED = 520;
/** The sapper: seconds between its jobs (the way there and back included), how long it heaves at something, and its pace underground. */
const SAPPER_EVERY = 8;
const HEAVING = 1.05;
const SAPPER_SPEED = 720;
/** The pup is after a bone, so it's quicker. */
const PUP_SPEED = 640;
/** Its first bone comes this many seconds sooner. */
const PUP_HEAD_START = 2;
const GOLEM_WALK = 190;
/** The storm cloud: how high it hangs, how far it drifts, how fast, and how fast once it has seen something, px. */
const SKY = 44;
const DRIFT = [600, 1290] as const;
const BREEZE = 26;
const GUST = 260;
/** It gathers itself for this long before it strikes, seconds. */
const GATHERING = 0.95;
/** Its first bolt is on its way this soon after the level starts, seconds. */
const FIRST_BOLT = 4;
/** The mule: how far it walks to pull something up, its pace on the way back, px per second, and how high its harness is. */
const MULE_PULL = 62;
const MULE_STROLL = 46;
const HARNESS = 30;
/** The mule grazes for this long now and then, seconds. */
const GRAZING = 2.6;
/** The magpie: where it sits (on the crate of dynamite), how fast it flies, how fast with a nugget, px per second. */
const PERCH = { x: 1022, up: 49 };
const FLIGHT = 780;
const LADEN = 620;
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
  /** A loose bone for the pup. */
  bone(): T | null;
  /** The nugget nearest to a missed throw, for the magpie. */
  nuggetNear(spot: { x: number; y: number }): T | null;
  /** The magpie has it (as with the mole). It's back at the winch with it. */
  pluck(item: T): Phaser.GameObjects.Image | undefined;
  dropped(item: T): void;
  /** Still lying there? */
  isThere(item: T): boolean;
  /** What the sapper would dig out, where it gets its shovel under it, and: heave! */
  treasure(): T | null;
  behind(item: T): { x: number; y: number };
  heave(item: T): void;
  /** The mole has it: off the field with it. Returns its picture, which the mole carries home. */
  take(item: T): Phaser.GameObjects.Image | undefined;
  /** The mole is home with it. */
  delivered(item: T): void;
  /** The pup has it (as with the mole). It's home with it: it chews it up. */
  snatch(item: T): Phaser.GameObjects.Image | undefined;
  stomp(item: T): void;
  /** What the storm cloud would strike from up there at `x`, and whether there's a hook out to pull it onto. */
  below(x: number): T | null;
  hookIsOut(): boolean;
  /** It's gathering itself, and then: a bolt from `from` hits it. */
  rumble(): void;
  strike(item: T, from: { x: number; y: number }): void;
}

export interface CompanionCrew {
  mole: boolean;
  sapper: boolean;
  golem: boolean;
  goose: boolean;
  pup: boolean;
  magpie: boolean;
  /** The mule: heavy loads it still pulls up on this level (null: there's no mule), and whether it's pulling now. */
  mule: { left: number; pulling: boolean } | null;
  /** The storm cloud strikes this often, seconds (0: there's none). */
  cloud: number;
  /** The pup runs off with a loose bone every this many seconds (0: it stays home). */
  boneEvery: number;
  /** 1 = normal, 2 = Beastmaster. */
  pace: number;
  /** Time is up: they finish what they're doing and start nothing new. */
  lastJob: boolean;
}

/** A pause until the next job, and how many were done. */
class Shift {
  private wait: number;
  private done = 0;

  constructor(
    public every = JOB_EVERY,
    headStart = HEAD_START,
  ) {
    this.wait = every - headStart;
  }

  /** True when it's time for another job (never at pace 0). */
  due(dt: number, pace: number): boolean {
    if (pace === 0 || this.done >= JOBS_PER_LEVEL * pace) return false;
    this.wait += dt * pace;
    return this.wait >= this.every;
  }

  start(): void {
    this.wait = 0;
    this.done++;
  }

  /** Time that counts while it's out. */
  pass(dt: number, pace: number): void {
    this.wait += dt * pace;
  }
}

/**
 * The animals (and one stone golem, and some weather) that help out: a mole that fetches nuggets, one with a
 * shovel that pushes treasure closer, a little golem
 * that stomps rocks, a goose that lays golden eggs, a chest pup that eats rocks, a storm cloud that strikes
 * treasure, a mule that pulls at the rope and a magpie that turns a miss into a nugget. They live on the
 * surface, or just above it.
 */
export class Companions<T extends Target> {
  private time = 0;
  private mole: Mole<T> | null = null;
  private sapper: Sapper<T> | null = null;
  private golem: LittleGolem<T> | null = null;
  private goose: Goose | null = null;
  private pup: ChestPup<T> | null = null;
  private cloud: StormCloud<T> | null = null;
  private mule: PackMule | null = null;
  private magpie: Magpie<T> | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly ground: number,
    private readonly depths: { surface: number; underground: number },
    private readonly effects: Effects,
    private readonly work: CompanionWork<T>,
  ) {}

  /** Someone is in the middle of a job: the moles are underground, the golem has a rock in mind, an egg is on its way, the magpie is out. */
  get busy(): boolean {
    return !!(this.mole?.busy || this.sapper?.busy || this.golem?.busy || this.goose?.busy || this.magpie?.busy);
  }

  update(dt: number, crew: CompanionCrew): void {
    this.time += dt;
    const { scene, ground, depths, effects, work } = this;
    // Standing still, their next job never gets any closer
    const pace = crew.lastJob ? 0 : crew.pace;
    const quick = crew.lastJob ? dt * HURRY : dt;
    if (crew.mole) (this.mole ??= new Mole(scene, ground, depths, effects, work)).update(quick, this.time, pace);
    if (crew.sapper) (this.sapper ??= new Sapper(scene, ground, depths, effects, work)).update(quick, this.time, pace);
    if (crew.golem) (this.golem ??= new LittleGolem(scene, ground, depths.surface, effects, work)).update(quick, this.time, pace);
    if (crew.goose) (this.goose ??= new Goose(scene, ground, depths.surface)).update(dt, this.time);
    if (crew.pup) (this.pup ??= new ChestPup(scene, ground, depths, effects, work, crew.boneEvery)).update(dt, this.time, crew.boneEvery > 0 ? pace : 0);
    if (crew.mule) (this.mule ??= new PackMule(scene, ground, depths.surface - 0.2, effects)).update(dt, this.time, crew.mule);
    if (crew.magpie) (this.magpie ??= new Magpie(scene, ground, depths, effects, work)).update(quick, this.time);
    if (crew.cloud > 0) (this.cloud ??= new StormCloud(scene, depths.surface - 0.4, work, crew.cloud)).update(dt, this.time, pace);
  }

  /** The goose laid an egg: it pops out and flies to `to`. */
  layEgg(to: { x: number; y: number }, onArrive: () => void): void {
    if (this.goose) this.goose.lay(this.effects, to, onArrive);
    else onArrive();
  }

  /** A throw came back with nothing: the magpie takes off, once (or twice, for a Beastmaster). False: there's nothing for it to fetch. */
  missed(spot: { x: number; y: number }, trips: number): boolean {
    return this.magpie?.send(spot, trips) ?? false;
  }

  /** A rock came home: the pup snaps it up (and coughs up treasure when `full`). */
  feedPup(full: boolean): void {
    this.pup?.eat(full);
  }
}

/** What a digger does down there. */
interface Digging<T extends Target> {
  find(): T | null;
  isThere(item: T): boolean;
  /** It has it: the picture to carry home (none: it comes home without). */
  take(item: T): Phaser.GameObjects.Image | undefined;
  home(item: T, loot: Phaser.GameObjects.Image): void;
  /** Where to dig to, and how long to stay there (not said: to the thing itself, and straight back). One that stays has its next job due by the clock. */
  spot?(item: T): { x: number; y: number };
  stay?: number;
}

/** An animal that digs its way down to something in the ground and brings it home. */
class Digger<T extends Target> {
  x: number;
  y: number;
  /** Which way it's digging. */
  left = false;
  tilt = 0;
  private state: "home" | "out" | "there" | "back" = "home";
  private target: T | null = null;
  private staying = 0;
  private loot: Phaser.GameObjects.Image | undefined;
  private crumbs = 0;

  constructor(
    private readonly home: number,
    private readonly ground: number,
    private readonly speed: number,
    private readonly underground: number,
    private readonly effects: Effects,
    private readonly shift: Shift,
    private readonly job: Digging<T>,
  ) {
    this.x = home;
    this.y = ground;
  }

  get busy(): boolean {
    return this.state !== "home";
  }

  /** How far along its work it is, 0 to 1 (null: it's not at it). */
  get working(): number | null {
    return this.state === "there" && this.job.stay ? 1 - this.staying / this.job.stay : null;
  }

  /** Whether it's just going in or coming out. */
  get atSurface(): boolean {
    return Math.abs(this.y - this.ground) < 26;
  }

  /** Set out if there's a job, or dig on. True while it's away from home. */
  update(dt: number, time: number, pace: number): boolean {
    if (this.state === "home") {
      if (!this.shift.due(dt, pace)) return false;
      this.target = this.job.find();
      if (!this.target) return false;
      this.shift.start();
      this.state = "out";
      this.effects.dust(this.x, this.ground, 0x8d6e63, 14);
    }
    if (this.job.stay) this.shift.pass(dt, pace);
    if (this.state === "there") return this.stayThere(dt);
    const goal = this.state === "out" && this.target ? (this.job.spot?.(this.target) ?? this.target) : { x: this.home, y: this.ground };
    const dx = goal.x - this.x;
    const dy = goal.y - this.y;
    const far = Math.hypot(dx, dy);
    const step = this.speed * dt;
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
    this.left = dx < 0;
    this.tilt = Math.atan2(dy, Math.abs(dx) + 0.01) * 0.8;
    this.loot?.setPosition(this.x + (this.left ? 16 : -16) * Math.cos(this.tilt), this.y - 4).setDepth(this.underground + 0.1);
    return true;
  }

  /** At work: it stays with the thing, wherever that goes. */
  private stayThere(dt: number): boolean {
    this.staying -= dt;
    if (!this.target || this.staying <= 0 || !this.job.isThere(this.target)) {
      this.state = "back";
      return true;
    }
    const spot = this.job.spot?.(this.target) ?? this.target;
    this.x = spot.x;
    this.y = spot.y;
    this.left = this.target.x < spot.x;
    this.tilt = Math.atan2(this.target.y - spot.y, Math.abs(this.target.x - spot.x) + 0.01) * 0.8;
    return true;
  }

  /** Its body while it digs. */
  pose(body: Phaser.GameObjects.Image, time: number): void {
    body.setDepth(this.underground).setPosition(this.x, this.y + 12).setFlipX(this.left).setRotation(this.left ? -this.tilt : this.tilt);
    body.setScale(K * (1 + 0.06 * Math.sin(time * 40)), K * (1 - 0.06 * Math.sin(time * 40)));
  }

  private arrive(): void {
    if (this.state === "back") {
      this.state = "home";
      this.effects.dust(this.x, this.ground, 0x8d6e63, 14);
      if (this.target && this.loot) this.job.home(this.target, this.loot);
      this.loot = undefined;
      this.target = null;
      return;
    }
    // Someone may have been quicker: then try the next one
    if (this.target && !this.job.isThere(this.target)) {
      this.target = this.job.find();
      if (this.target) return;
    }
    this.state = this.target && this.job.stay ? "there" : "back";
    this.staying = this.job.stay ?? 0;
    if (!this.target) return;
    this.loot = this.job.take(this.target);
    this.effects.burst(this.x, this.y, 0xffe082, 5);
  }
}

class Mole<T extends Target> {
  private readonly body: Phaser.GameObjects.Image;
  private readonly heap: Phaser.GameObjects.Image;
  private readonly digger: Digger<T>;

  constructor(
    scene: Phaser.Scene,
    private readonly ground: number,
    private readonly depths: { surface: number; underground: number },
    effects: Effects,
    work: CompanionWork<T>,
  ) {
    this.body = companionPart(scene, "moleBody").setDepth(depths.surface);
    this.heap = companionPart(scene, "moleDigging").setDepth(depths.surface + 0.01).setVisible(false);
    this.digger = new Digger<T>(HOME.mole, ground, DIG_SPEED, depths.underground, effects, new Shift(), {
      find: () => work.nugget(),
      isThere: (item) => work.isThere(item),
      take: (item) => work.take(item),
      home: (item) => work.delivered(item),
    });
  }

  get busy(): boolean {
    return this.digger.busy;
  }

  update(dt: number, time: number, pace: number): void {
    const away = this.digger.update(dt, time, pace);
    this.heap.setVisible(away && this.digger.busy && this.digger.atSurface).setPosition(this.digger.x, this.ground + 2);
    if (away) return this.digger.pose(this.body, time);
    this.body.setPosition(HOME.mole, this.ground + 1).setRotation(0).setFlipX(false).setDepth(this.depths.surface);
    this.body.setScale(K * (1 + 0.02 * Math.sin(time * 4)), K * (1 - 0.03 * Math.sin(time * 4)));
  }
}

/** The mole with the shovel: it digs its way under a treasure, and heaves. */
class Sapper<T extends Target> {
  private readonly body: Phaser.GameObjects.Image;
  private readonly shovel: Phaser.GameObjects.Image;
  private readonly heap: Phaser.GameObjects.Image;
  private readonly digger: Digger<T>;

  constructor(
    scene: Phaser.Scene,
    private readonly ground: number,
    private readonly depths: { surface: number; underground: number },
    effects: Effects,
    work: CompanionWork<T>,
  ) {
    this.body = companionPart(scene, "sapperBody").setDepth(depths.surface);
    this.shovel = companionPart(scene, "sapperShovel").setDepth(depths.surface + 0.02);
    this.heap = companionPart(scene, "sapperDigging").setDepth(depths.surface + 0.01).setVisible(false);
    this.digger = new Digger<T>(HOME.sapper, ground, SAPPER_SPEED, depths.underground, effects, new Shift(SAPPER_EVERY, 5), {
      find: () => work.treasure(),
      isThere: (item) => work.isThere(item),
      spot: (item) => work.behind(item),
      stay: HEAVING,
      take: (item) => {
        work.heave(item);
        return undefined;
      },
      home: () => undefined,
    });
  }

  get busy(): boolean {
    return this.digger.busy;
  }

  update(dt: number, time: number, pace: number): void {
    const { digger, body, shovel } = this;
    const away = digger.update(dt, time, pace);
    this.heap.setVisible(away && digger.busy && digger.atSurface).setPosition(digger.x, this.ground + 2);
    if (away) digger.pose(body, time);
    else {
      body.setPosition(HOME.sapper, this.ground + 1).setRotation(0).setFlipX(false).setDepth(this.depths.surface);
      body.setScale(K * (1 + 0.02 * Math.sin(time * 4 + 1)), K * (1 - 0.03 * Math.sin(time * 4 + 1)));
    }
    // The shovel: over the shoulder at home, out in front underground, and under the treasure it heaves at
    const side = body.flipX ? -1 : 1;
    const at = digger.working;
    const heave = at === null ? 0 : Math.sin(Math.min(1, at * 1.6) * Math.PI);
    const lean = away ? 1.15 - 0.95 * heave + (at === null ? 0.35 * Math.sin(time * 16) : 0) : -0.42 + 0.03 * Math.sin(time * 4 + 1);
    const turn = body.rotation;
    const [dx, dy] = away ? [15 * side, -13 - 6 * heave] : [3 * side, -11];
    shovel.setPosition(body.x + dx * Math.cos(turn) - dy * Math.sin(turn), body.y + dx * Math.sin(turn) + dy * Math.cos(turn));
    shovel.setRotation(turn + side * lean).setDepth(body.depth + 0.02);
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
      if (!this.target || Math.abs(this.goal - this.x) > 2) return; // (a snake's stone moves on: jump as soon as it's caught up with)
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
    if (this.jump < 0.45 && this.target) this.x = this.target.x; // comes down on what moves on underneath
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

/** It drifts about, looking sleepy, until it has seen something: then it turns dark, swells up and lets go once there's a hook to pull it onto. */
class StormCloud<T extends Target> {
  private readonly calm: Phaser.GameObjects.Image;
  private readonly stormy: Phaser.GameObjects.Image;
  private readonly light: Phaser.GameObjects.Image;
  private readonly shift: Shift;
  private x = HOME.cloud;
  private goal = HOME.cloud;
  /** Seconds since it saw something (below 0: it hasn't). */
  private gathering = -1;
  /** How dark it is, 0 to 1, and how long ago it struck. */
  private dark = 0;
  private relief = 9;

  constructor(
    scene: Phaser.Scene,
    depth: number,
    private readonly work: CompanionWork<T>,
    every: number,
  ) {
    this.shift = new Shift(every, FIRST_BOLT);
    this.calm = companionPart(scene, "cloudCalm").setDepth(depth);
    this.light = scene.add.image(0, 0, "fx:glow").setDepth(depth + 0.02).setBlendMode("ADD").setTint(0x7cc4ff);
    this.stormy = companionPart(scene, "cloudStormy").setDepth(depth + 0.01);
  }

  update(dt: number, time: number, pace: number): void {
    this.relief += dt;
    const target = this.gathering >= 0 || this.shift.due(dt, pace) ? this.work.below(this.x) : null;
    if (!target || pace === 0) this.gathering = -1; // nothing (left) to strike
    else if (this.gathering < 0) {
      this.gathering = 0;
      this.work.rumble();
    }
    if (target && this.gathering >= 0) {
      this.gathering += dt;
      this.goal = Math.max(DRIFT[0], Math.min(DRIFT[1], target.x));
      if (this.gathering >= GATHERING && this.work.hookIsOut()) {
        this.gathering = -1;
        this.relief = 0;
        this.shift.start();
        this.work.strike(target, { x: this.x, y: SKY + 14 });
      }
    } else if (Math.abs(this.goal - this.x) < 4) this.goal = DRIFT[0] + Math.random() * (DRIFT[1] - DRIFT[0]);
    const step = (this.gathering >= 0 ? GUST : BREEZE) * dt;
    this.x += Math.max(-step, Math.min(step, this.goal - this.x));
    this.pose(dt, time);
  }

  private pose(dt: number, time: number): void {
    const angry = this.gathering >= 0;
    this.dark += ((angry || this.relief < 0.3 ? 1 : 0) - this.dark) * Math.min(1, dt * (angry ? 7 : 3));
    const k = angry ? Math.min(1, this.gathering / GATHERING) : 0;
    // It swells and trembles, and a bolt squeezes it flat
    const kick = this.relief < 0.5 ? Math.sin((this.relief / 0.5) * Math.PI * 3) * (1 - this.relief / 0.5) : 0;
    const wide = 1 + 0.16 * k + 0.2 * kick + 0.015 * Math.sin(time * 2.1);
    const high = 1 + 0.1 * k - 0.24 * kick + 0.02 * Math.sin(time * 2.1 + 1);
    const x = this.x + Math.sin(time * 47) * 1.6 * k;
    const y = SKY + Math.sin(time * 1.3) * 3;
    for (const part of [this.calm, this.stormy]) part.setPosition(x, y).setScale(K * wide, K * high);
    this.stormy.setAlpha(this.dark);
    // Light flickers inside it
    const flicker = angry ? Math.max(0, Math.sin(time * 31) * Math.sin(time * 13.7)) * k : Math.max(0, 1 - this.relief / 0.28);
    this.light.setPosition(x, y + 2).setScale(2.6 * wide, 1.35 * high).setAlpha(flicker).setVisible(flicker > 0.01);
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

class ChestPup<T extends Target> {
  private readonly body: Phaser.GameObjects.Image;
  private readonly digger: Digger<T>;
  private munch = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly ground: number,
    private readonly depths: { surface: number; underground: number },
    private readonly effects: Effects,
    work: CompanionWork<T>,
    boneEvery: number,
  ) {
    this.body = companionPart(scene, "pupShut").setDepth(depths.surface + 0.15);
    this.digger = new Digger<T>(HOME.pup, ground, PUP_SPEED, depths.underground, effects, new Shift(boneEvery, PUP_HEAD_START), {
      find: () => work.bone(),
      isThere: (item) => work.isThere(item),
      take: (item) => work.snatch(item),
      home: (_, bone) => this.chew(bone),
    });
  }

  update(dt: number, time: number, pace: number): void {
    if (this.digger.update(dt, time, pace)) {
      this.body.setTexture(companionTexture(Math.sin(time * 16) > 0 ? "pupOpen" : "pupShut"));
      return this.digger.pose(this.body, time);
    }
    this.munch = Math.max(0, this.munch - dt);
    const eating = this.munch > 0;
    const open = eating ? Math.sin(this.munch * 26) > 0 : (time + 3) % 5 < 0.35; // it yaps now and then
    const hop = eating ? Math.abs(Math.sin(this.munch * 13)) * 7 : Math.max(0, Math.sin(time * 2.6)) * 1.5;
    this.body.setTexture(companionTexture(open ? "pupOpen" : "pupShut")).setPosition(HOME.pup, this.ground + 1 - hop).setFlipX(true).setDepth(this.depths.surface + 0.15);
    this.body.setScale(K * (1 + hop * 0.008), K * (1 - hop * 0.008)).setRotation(Math.sin(time * 5) * 0.03);
  }

  eat(full: boolean): void {
    this.munch = full ? 1.2 : 0.7;
    this.effects.dust(HOME.pup - 14, this.ground - 14, 0x9e9e9e, 6);
    if (full) this.effects.burst(HOME.pup - 14, this.ground - 20, 0xffe082, 12);
  }

  /** Home with a bone: it's gone in a few happy bites. */
  private chew(bone: Phaser.GameObjects.Image): void {
    this.munch = 1.3;
    const chips = () => this.effects.dust(HOME.pup - 16, this.ground - 14, 0xf0dcb0, 5);
    bone.setPosition(HOME.pup - 18, this.ground - 14).setDepth(this.depths.surface + 0.16);
    this.scene.tweens.add({ targets: bone, scale: 0, duration: 1100, ease: "Stepped", easeParams: [4], onComplete: () => bone.destroy() });
    for (let k = 0; k < 4; k++) this.scene.time.delayedCall(k * 270, chips);
  }
}

/** It grazes by the winch until something heavy is on the hook: then it takes the rope and walks off with it. */
class PackMule {
  private readonly rope: Phaser.GameObjects.Graphics;
  private readonly parts: Record<"body" | "head" | "earL" | "earR" | "tail", Phaser.GameObjects.Image>;
  private readonly legs: Phaser.GameObjects.Image[];
  private x = HOME.mule;
  /** 0 at ease, 1 leaning into the harness. */
  private strain = 0;
  private stride = 0;
  private graze = 3;
  private hoof = 0;
  private flick = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly ground: number,
    depth: number,
    private readonly effects: Effects,
  ) {
    this.rope = scene.add.graphics().setDepth(depth - 0.9); // behind the miner
    const add = (part: "muleBody" | "muleHead" | "muleEar" | "muleTail" | "muleLeg", at: number) => companionPart(scene, part).setDepth(depth + at);
    this.legs = [-19, 13, -13, 19].map((_, i) => add("muleLeg", i < 2 ? 0.01 : 0.03)); // the far ones first
    this.legs.slice(0, 2).forEach((leg) => leg.setTint(0xb8a79a));
    this.parts = { tail: add("muleTail", 0), earL: add("muleEar", 0.015), body: add("muleBody", 0.02), earR: add("muleEar", 0.05), head: add("muleHead", 0.04) };
  }

  update(dt: number, time: number, { left, pulling }: { left: number; pulling: boolean }): void {
    this.strain += ((pulling ? 1 : 0) - this.strain) * Math.min(1, dt * 9);
    // It walks off to the left with the rope, and strolls back afterwards
    const goal = pulling ? HOME.mule - MULE_PULL : HOME.mule;
    const speed = pulling ? (MULE_PULL + this.x - HOME.mule) * 1.5 + 6 : MULE_STROLL;
    const dx = goal - this.x;
    const step = Math.sign(dx) * Math.min(Math.abs(dx), speed * dt);
    this.x += step;
    const walking = pulling || Math.abs(dx) > 1;
    this.stride += dt * (pulling ? 15 : walking ? 9 : 0);
    if (pulling && (this.hoof += dt) > 0.13) {
      this.hoof = 0;
      this.effects.dust(this.x + 14, this.ground, 0xb99470, 3);
    }
    this.graze -= dt;
    if (this.graze < -GRAZING || walking) this.graze = 3 + Math.random() * 5;
    this.flick -= dt;
    if (this.flick < -0.25) this.flick = 1 + Math.random() * 3;

    const s = pulling || this.strain > 0.5 ? -1 : 1; // it turns its back on the winch to pull
    const tired = left === 0 && !pulling;
    const bob = walking ? Math.abs(Math.sin(this.stride)) * 1.8 : Math.sin(time * 2.2) * 0.5;
    const y = this.ground - 25 - bob + this.strain * 3;
    const lean = this.strain * 0.13;
    const at = (part: Phaser.GameObjects.Image, px: number, py: number, turn: number) => {
      // Everything hangs on the leaning body
      const [rx, ry] = [px * Math.cos(lean) - py * Math.sin(lean), px * Math.sin(lean) + py * Math.cos(lean)];
      part.setPosition(this.x + s * rx, y + ry).setRotation(s * turn).setFlipX(s < 0);
      return part;
    };
    const { body, head, earL, earR, tail } = this.parts;
    flipPivot(at(body, 0, 0, lean), "muleBody", s < 0);
    flipPivot(at(tail, -26, -11, lean + 0.35 * Math.sin(time * (tired ? 1.4 : 3.1)) * (1 - this.strain * 0.6) + 0.1), "muleTail", s < 0);
    this.legs.forEach((leg, i) => {
      const hip = [-19, 13, -13, 19][i];
      const swing = walking ? Math.sin(this.stride + [0, Math.PI, Math.PI, 0][i]) * (0.42 + 0.14 * this.strain) : 0;
      flipPivot(at(leg, hip, 4, swing + this.strain * 0.24), "muleLeg", s < 0);
    });
    // Head: down in the grass now and then, low and forward when it pulls, hanging when its work is done
    const down = this.graze < 0 && !walking ? Math.min(1, -this.graze * 4, (GRAZING + this.graze) * 4) : 0;
    const nod = down * (1.05 + 0.05 * Math.sin(time * 9)) + this.strain * (0.62 + 0.1 * Math.sin(this.stride)) + (tired && !down ? 0.3 : 0) + 0.03 * Math.sin(time * 1.7);
    flipPivot(at(head, 19, -9, nod), "muleHead", s < 0);
    const twitch = this.flick < 0 ? Math.sin(-this.flick * 40) * 0.35 : 0;
    const back = this.strain * -0.9 + (tired ? -0.5 : 0);
    for (const [ear, ex, rest] of [[earL, 8, 0.22], [earR, 3.5, -0.16]] as const) {
      const [cx, cy] = [ex, -33];
      flipPivot(at(ear, 19 + cx * Math.cos(nod) - cy * Math.sin(nod), -9 + cx * Math.sin(nod) + cy * Math.cos(nod), nod + rest + back + twitch), "muleEar", s < 0);
    }
    this.drawRope(time);
  }

  /** From the harness over the ground to the winch: it trembles while there's a load on it. */
  private drawRope(time: number): void {
    const g = this.rope.clear();
    if (this.strain < 0.04) return;
    const from = { x: this.x + 24, y: this.ground - HARNESS + 5 };
    const to = { x: ROPE_END.x, y: this.ground - ROPE_END.up };
    const slack = (1 - this.strain) * 30 + Math.sin(time * 60) * 0.7;
    const points = Array.from({ length: 13 }, (_, i) => {
      const k = i / 12;
      return { x: from.x + (to.x - from.x) * k, y: Math.min(this.ground - 1, from.y + (to.y - from.y) * k + slack * 4 * k * (1 - k)) };
    });
    for (const [width, color] of [[6, 0x2a1408], [3.2, 0xd8b079]] as const) g.lineStyle(width, color, Math.min(1, this.strain * 2)).strokePoints(points as Phaser.Math.Vector2[]);
  }
}

/** Where the mule's rope goes round the winch. */
const ROPE_END = { x: 912, up: 30 };

/** A part that looks the other way turns around the same spot. */
function flipPivot(image: Phaser.GameObjects.Image, part: CompanionPart, flipped: boolean): void {
  const { w, h, px, py } = COMPANION_PARTS[part];
  image.setOrigin(flipped ? 1 - px / w : px / w, py / h);
}

/** It sits on the crate, watching. A throw that comes back empty is its moment: off it goes, and it's back with something shiny. */
class Magpie<T extends Target> {
  private readonly body: Phaser.GameObjects.Image;
  private readonly wing: Phaser.GameObjects.Image;
  private readonly far: Phaser.GameObjects.Image;
  private readonly legs: Phaser.GameObjects.Image;
  private x = PERCH.x;
  private y: number;
  private left = true;
  private state: "perched" | "out" | "back" | "landing" = "perched";
  private target: T | null = null;
  private loot: Phaser.GameObjects.Image | undefined;
  /** Where this leg of the flight started, which way it bends, and how much of it is done, 0 to 1. */
  private from = { x: 0, y: 0 };
  private bend = 0;
  private k = 0;
  /** Trips still to make, and where they start looking. */
  private trips = 0;
  private spot = { x: 0, y: 0 };
  private done = 0;
  private look = 1;
  private proud = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly ground: number,
    private readonly depths: { surface: number; underground: number },
    private readonly effects: Effects,
    private readonly work: CompanionWork<T>,
  ) {
    this.y = ground - PERCH.up;
    this.far = companionPart(scene, "magpieWing").setTint(0x8a93b8);
    this.legs = companionPart(scene, "magpieLegs");
    this.body = companionPart(scene, "magpieBody");
    this.wing = companionPart(scene, "magpieWing");
  }

  get busy(): boolean {
    return this.state !== "perched";
  }

  send(spot: { x: number; y: number }, trips: number): boolean {
    if (this.state === "out" || this.state === "back") return false;
    const limit = JOBS_PER_LEVEL * trips - this.done;
    this.target = limit > 0 ? this.work.nuggetNear(spot) : null;
    if (!this.target) return false;
    this.spot = spot;
    this.trips = Math.min(trips, limit);
    this.takeOff();
    return true;
  }

  private takeOff(): void {
    this.done++;
    this.trips--;
    this.effects.dust(this.x, this.y + 6, 0x27304f, 5); // a few feathers
    this.fly("out");
  }

  private fly(state: "out" | "back" | "landing"): void {
    this.state = state;
    this.from = { x: this.x, y: this.y };
    this.k = 0;
    this.bend = state === "landing" ? -46 : (Math.random() < 0.5 ? -1 : 1) * (50 + Math.random() * 70);
  }

  update(dt: number, time: number): void {
    if (this.state === "perched") return this.sit(dt, time);
    if (this.state === "out" && this.target && !this.work.isThere(this.target)) {
      this.target = this.work.nuggetNear(this.spot); // someone was quicker
      if (this.target) this.fly("out");
    }
    const goal = this.state === "out" && this.target ? this.target : this.state === "landing" ? { x: PERCH.x, y: this.ground - PERCH.up } : { x: DROP.x, y: this.ground - DROP.up };
    const far = Math.max(30, Math.hypot(goal.x - this.from.x, goal.y - this.from.y));
    this.k = Math.min(1, this.k + ((this.loot ? LADEN : FLIGHT) * dt) / far);
    const e = this.k < 0.5 ? 2 * this.k * this.k * 0.6 + this.k * 0.4 : 1 - (2 * (1 - this.k) ** 2 * 0.6 + (1 - this.k) * 0.4);
    const side = Math.sin(e * Math.PI) * this.bend;
    const [nx, ny] = [-(goal.y - this.from.y) / far, (goal.x - this.from.x) / far];
    const x = this.from.x + (goal.x - this.from.x) * e + nx * side;
    const y = this.from.y + (goal.y - this.from.y) * e + ny * side;
    const [vx, vy] = [x - this.x, y - this.y];
    this.x = x;
    this.y = y;
    if (Math.abs(vx) > 0.2) this.left = vx < 0;
    this.pose(Math.max(-0.9, Math.min(0.9, Math.atan2(vy, Math.abs(vx) + 0.01) * 0.75)), time, dt);
    if (this.k >= 1) this.arrive();
  }

  private arrive(): void {
    if (this.state === "landing") {
      this.state = "perched";
      this.look = 0.6;
      return;
    }
    if (this.state === "out") {
      if (this.target) {
        this.loot = this.work.pluck(this.target);
        this.effects.burst(this.x, this.y, 0xffe082, 7);
      }
      return this.fly("back");
    }
    if (this.target) this.work.dropped(this.target);
    if (this.target) this.proud = 1.1;
    this.loot = undefined;
    this.target = this.trips > 0 ? this.work.nuggetNear(this.spot) : null;
    if (this.target) this.takeOff();
    else this.fly("landing");
  }

  /** In the air: the wings beat, less when it dives. */
  private pose(tilt: number, time: number, dt: number): void {
    const s = this.left ? -1 : 1;
    const depth = this.y > this.ground - 20 ? this.depths.underground + 0.2 : this.depths.surface + 0.3;
    const diving = tilt > 0.35 && !this.loot;
    const beat = diving ? 0.5 + 0.14 * Math.sin(time * 40) : 0.15 + Math.sin(time * (this.loot ? 34 : 27)) * 0.95;
    this.place(this.x, this.y - Math.sin(time * 27) * 1.5, s, tilt, beat, depth);
    this.legs.setVisible(false);
    this.loot?.setPosition(this.x + s * 24 * Math.cos(tilt), this.y + 24 * Math.sin(tilt) + 4).setRotation(0.2 * Math.sin(time * 12)).setDepth(depth + 0.05);
    this.proud = Math.max(0, this.proud - dt);
  }

  /** On the crate: it looks about, hops now and then, and struts when it brought something home. */
  private sit(dt: number, time: number): void {
    this.look -= dt;
    if (this.look <= 0) {
      this.look = 0.7 + Math.random() * 2.2;
      this.left = !this.left;
    }
    this.proud = Math.max(0, this.proud - dt);
    const hop = this.proud > 0 ? Math.abs(Math.sin(this.proud * 12)) * 7 : 0;
    const s = this.left ? -1 : 1;
    const y = this.ground - PERCH.up - hop;
    const tip = -0.28 + 0.06 * Math.sin(time * 2.4) + (this.look < 0.25 ? 0.3 : 0); // a bow before it turns
    this.x = PERCH.x;
    this.y = this.ground - PERCH.up;
    this.place(this.x, y, s, tip, -0.18 + (this.proud > 0 ? 0.5 * Math.sin(this.proud * 24) : 0), this.depths.surface + 0.3);
    this.far.setVisible(this.proud > 0);
    this.legs.setVisible(true).setPosition(this.x + s * 2, y + 6).setDepth(this.depths.surface + 0.29);
  }

  private place(x: number, y: number, s: number, tilt: number, beat: number, depth: number): void {
    const flipped = s < 0;
    this.body.setPosition(x, y).setRotation(s * tilt).setFlipX(flipped).setDepth(depth + 0.02);
    flipPivot(this.body, "magpieBody", flipped);
    const [wx, wy] = [4 * Math.cos(tilt) + 6 * Math.sin(tilt), 4 * Math.sin(tilt) - 6 * Math.cos(tilt)];
    for (const [wing, turn, at] of [[this.far, beat + 0.25, 0.01], [this.wing, beat, 0.03]] as const) {
      wing.setVisible(true).setPosition(x + s * wx, y + wy).setRotation(s * (tilt + turn)).setFlipX(flipped).setDepth(depth + at);
      flipPivot(wing, "magpieWing", flipped);
    }
  }
}

/** The magpie lets go of its nugget over the winch. */
const DROP = { x: 950, up: 64 };
