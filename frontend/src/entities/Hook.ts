import type { HookParams } from "../game/hookParams";

export type HookState = "swinging" | "shooting" | "reeling";

export interface Grabbable {
  x: number;
  y: number;
  radius: number;
  weight: number;
  /** Small items can share a throw when capacity > 1. */
  small: boolean;
  /** Magnetic items are pulled in when the hook passes nearby (Magnetic Hook). */
  magnetic: boolean;
  /** Homing hooks steer toward these (treasure). */
  homingTarget: boolean;
  /** Black Hole can pull this in (everything except explosives). */
  vacuumable: boolean;
  /** Bore Drill shreds this (rocks). */
  drillable: boolean;
  /** Crumbles when any hook touches it (a cracked plate). */
  brittle?: boolean;
  /** It goes off when the hook goes through it (a powder keg): the update ends right there, so the caller can clear away what it took with it before the hook flies on. */
  bursts?: boolean;
  /** Obstacles (rocks, barrels, snakes): Phase Hook passes through them, Pinball Claw bounces off all but rocks. */
  solid: boolean;
  /** What a Phase Hook or a harpoon goes through, if that isn't simply what's `solid` (a boss's plates are solid, but can always be caught). */
  phased?: boolean;
  /** Gold of any size: Magnetron's magnet pulls it, up to MAGNET_ALL_MAX_WEIGHT. */
  metal?: boolean;
}

export interface Point {
  x: number;
  y: number;
}

export interface HookEvents<T> {
  /** Items grabbed this update (the caller should remove them from the field). */
  grabbed: T[];
  /** Items that reached the miner this update (the caller should award their value). */
  delivered: T[];
  /** Items the hook touched but could not lift. */
  tooHeavy: T[];
  /** Rocks the drill shredded, and cracked ones that crumbled (the caller should remove them from the field). */
  drilled: T[];
  /** Where the hook bounced (walls or obstacles), for effects. */
  bounced: Point[];
  /** Barrels and snakes the Pinball Claw bounced off (the caller sets the barrels off). */
  bumped: T[];
  /** Small loot the Kraken lashed out at and grabbed (also in `grabbed`), for the lash animation. */
  reached: T[];
  /** Items that jumped onto the hook by themselves: magnets, pebbles, the lodestone (also in `grabbed`). */
  stuck: T[];
  /** What the Orbiting Pebbles caught (also in `grabbed` and `stuck`). */
  snagged: T[];
}

export interface Bounds {
  width: number;
  height: number;
}

/** Max simulated time per sub-step, so a fast hook can't skip past small items. */
const MAX_STEP = 1 / 480;
/** The Lead Line's ghost throw runs every frame, so it takes bigger steps. */
const PREVIEW_STEP = 1 / 240;
/** Homing only locks onto treasure within this angle of where the hook is heading. */
export const HOMING_CONE = 0.35;
/** Gravity Well looks for heavy items within this angle and distance. */
const GRAVITY_CONE = 0.6;
const GRAVITY_RANGE = 150;
/** After a bounce (Wanderer's plain one aside), the hook snaps toward the nearest treasure within this angle of its new course. */
const BOUNCE_SEEK_CONE = 0.8;
const BOUNCE_SEEK_RANGE = 420;
/** Serpentine Line: distance between wave crests, px. */
const WAVE_LENGTH = 280;
/**
 * Orbiting Pebbles: how wide the ring is while the hook flies out or brings a find home, and tucked in the rest of the
 * time, px. With a magnet it opens a little wider than the magnet reaches, or there'd be nothing left for the pebbles.
 */
export const ORBIT_RADIUS = 34;
export const ORBIT_PAST_MAGNET = 2;
export const ORBIT_TUCKED = 22;
/** ... how fast it turns (rad/s), and opens and closes (per second). */
export const ORBIT_SPIN = 8;
const ORBIT_OPENS = 16;
/** A point is added to the rope's path every this many px. */
const TRAIL_SPACING = 6;
/** Magnetron pulls gold up to this weight: small and medium gold, not large or giant. */
export const MAGNET_ALL_MAX_WEIGHT = 3;
/** Lodestone Core pulls at most this many items per throw (they also count toward stickCapacity). */
export const LODESTONE_PER_THROW = 1;
/** Kraken: how many times per throw the tentacle lashes out at nearby loot. */
export const LASHES_PER_THROW = 1;
/**
 * Sandworm and Kraken squirm while you aim: the swing hurries, and it surges and slackens in turns, so the
 * moment to fire is harder to judge. It never turns back early or leaves the usual arc.
 */
const SQUIRM_HURRY = 0.25;
const SQUIRM_SURGES = [
  { size: 0.45, pace: 4.7 },
  { size: 0.2, pace: 8.3 },
];
/** Steady Hands: a swing (-1..1) that is slower through the middle and quicker at the ends, at the same beat. */
function evened(swing: number, evenness: number): number {
  return evenness > 0 ? Math.asin(evenness * swing) / Math.asin(evenness) : swing;
}

/** Longest flight before the hook gives up and reels in. */
const MAX_FLIGHT = 4000;

const dirX = (heading: number) => Math.sin(heading);
const dirY = (heading: number) => Math.cos(heading);

/**
 * Hook state machine with no Phaser dependency.
 *
 * Angles: 0 points straight down, positive swings to the right. While swinging, the tip hangs
 * `restLength` below the winch at `angle`. When fired, the tip flies along `heading`, which
 * trajectory modifiers (curve, wave, homing, gravity, bounces, chain leaps) can change mid-flight;
 * the rope follows the path it took, and reeling brings it back along that path.
 */
export class Hook<T extends Grabbable> {
  state: HookState = "swinging";
  /** Aim angle (the swing). */
  angle = 0;
  /** Current travel direction while out. */
  heading = 0;
  /** Rope length: rest length plus how far the tip has flown along its path. */
  length: number;
  carried: T[] = [];
  /** Temporary reel-speed multiplier (Turbo Reel). */
  reelBoost = 1;
  /** How fast the swing goes, 1 = as usual (Handbrake). */
  swingPace = 1;
  /** Harpoon Gun: the swing stands still and the hook points where `point` tells it to, until `letSwing`. */
  private held = false;
  /** Someone else is doing the lifting on this throw: what's on the hook weighs nothing (Pack Mule). */
  hauled = false;
  /** Items the magnet stuck to the hook: they ride along and don't use up capacity. */
  private magnetized = new Set<T>();
  private swingTime = 0;
  /** Running clock (black-hole orbits, pebbles). */
  private clock = 0;

  // Flight state
  private pos: Point = { x: 0, y: 0 };
  /**
   * Serpentine: the point on the course line level with the tip. The weaving tip crosses the line
   * you aimed along only now and then, so the serpent also snaps at treasure right on that line.
   */
  private axis: Point = { x: 0, y: 0 };
  /** Serpentine: which way the first weave turns (toward the middle, so it never starts upward). */
  private waveSide = 1;
  /** Path from the launch point to the tip (excluding the tip itself). */
  private trail: Point[] = [];
  /** Heading before the serpentine wave is added. */
  private course = 0;
  private flown = 0;
  private curveSide = 1;
  private wallBounces = 0;
  /** Wanderer's bounce: off a wall like a ball, without taking aim... */
  private plainBounces = 0;
  /** ...and from there on nothing steers the hook any more: no pull, no curve, no weave. */
  private straight = false;
  private obstacleBounces = 0;
  private chainTarget: T | null = null;
  private chainUsed = false;
  private lashesLeft = 0;
  /** Items stuck this throw (magnet, pebbles, lodestone). */
  private stuck = 0;
  /** Orbiting Pebbles: the one that caught something this throw is gone until the hook is home (-1: none yet). */
  private spent = -1;
  /** ... its find goes round in its place. */
  private find: T | null = null;
  /** ... and how wide their ring is right now. */
  private ring = ORBIT_TUCKED;
  private lodestoneLeft = 0;
  /** False for the Lead Line's ghost throw, which steers but never grabs or bumps into anything. */
  private touchesItems = true;

  constructor(
    readonly originX: number,
    readonly originY: number,
    public params: HookParams,
    readonly bounds: Bounds,
    /** For things left to chance (Chain Hook). */
    private readonly random: () => number = Math.random,
  ) {
    this.length = params.restLength;
  }

  get tipX(): number {
    return this.state === "swinging" ? this.originX + dirX(this.angle) * this.params.restLength : this.pos.x;
  }

  get tipY(): number {
    return this.state === "swinging" ? this.originY + dirY(this.angle) * this.params.restLength : this.pos.y;
  }

  /** The rope from the winch to the tip, for drawing. */
  get path(): Point[] {
    return [{ x: this.originX, y: this.originY }, ...(this.state === "swinging" ? [] : this.trail), { x: this.tipX, y: this.tipY }];
  }

  /** Orbiting Pebbles: where they are, and which is which (`k`); without the one that has caught something. */
  get pebbles(): (Point & { k: number })[] {
    const n = this.params.orbiters;
    return Array.from({ length: n }, (_, k) => ({ ...this.onRing(k), k })).filter(({ k }) => k !== this.spent);
  }

  private onRing(k: number): Point {
    const a = this.clock * ORBIT_SPIN + (k * Math.PI * 2) / this.params.orbiters;
    return { x: this.tipX + Math.cos(a) * this.ring, y: this.tipY + Math.sin(a) * this.ring };
  }

  /** How wide the pebbles' ring opens. */
  private get openRing(): number {
    const { magnetRadius } = this.params;
    return magnetRadius > 0 ? Math.max(ORBIT_RADIUS, magnetRadius + ORBIT_PAST_MAGNET) : ORBIT_RADIUS;
  }

  /** Pebbles still have their one catch of this throw. */
  private get pebblesReady(): boolean {
    return this.params.orbiters > 0 && this.spent < 0;
  }

  /** What's on the hook altogether. */
  get load(): number {
    return this.carried.reduce((sum, item) => sum + item.weight, 0);
  }

  /** Current reel-in speed; heavier loads are slower, and an empty hook may be extra fast (Safety Net). */
  get currentReelSpeed(): number {
    const { reelSpeed, strength, emptyReel } = this.params;
    const speed = reelSpeed * this.reelBoost;
    if (this.carried.length === 0) return speed * (1 + emptyReel);
    return this.hauled ? speed : (speed * strength) / (strength + this.load);
  }

  /** Black Hole: carries any size and keeps going until full. */
  get vacuum(): boolean {
    return this.params.vacuumRadius > 0;
  }

  /** Black Hole and Kraken carry several items of any size. */
  get anySize(): boolean {
    return this.vacuum || this.params.grabAnySize;
  }

  /** Where the swing will be in this many seconds. */
  angleIn(seconds: number): number {
    const { maxAngle, swingSpeed, squirm, evenness } = this.params;
    const t = this.swingTime + seconds;
    const surges = SQUIRM_SURGES.reduce((sum, { size, pace }) => sum + (size / pace) * Math.sin(pace * t), 0);
    return maxAngle * evened(Math.sin(swingSpeed * (t + squirm * (SQUIRM_HURRY * t + surges))), evenness);
  }

  /** Harpoon Gun: stop the swing and point this way (as far to the side as the hook swings). */
  point(angle: number): void {
    if (this.state !== "swinging") return;
    const { maxAngle } = this.params;
    this.held = true;
    this.angle = Math.max(-maxAngle, Math.min(maxAngle, angle));
  }

  /** The swing goes on, from where the hook points now. */
  letSwing(): void {
    if (!this.held) return;
    this.held = false;
    const beat = (2 * Math.PI) / this.params.swingSpeed;
    let [best, off] = [0, Infinity];
    for (let t = 0; t < beat; t += beat / 720) {
      const d = Math.abs(this.angleIn(t) - this.angle);
      if (d < off) [best, off] = [t, d];
    }
    this.swingTime += best;
  }

  /** Fire the hook. Only works while swinging. Returns whether it fired. */
  fire(): boolean {
    if (this.state !== "swinging") return false;
    this.pos = { x: this.tipX, y: this.tipY }; // read before leaving "swinging" (tipX depends on the state)
    this.state = "shooting";
    this.course = this.angle;
    this.heading = this.angle;
    this.trail = [{ ...this.pos }];
    this.flown = 0;
    this.curveSide = this.angle > 0 ? -1 : 1; // Boomerang curls back toward the middle
    this.waveSide = this.angle > 0 ? -1 : 1;
    this.axis = { ...this.pos };
    this.wallBounces = this.params.wallBounces;
    this.plainBounces = this.params.plainBounces;
    this.straight = false;
    this.obstacleBounces = this.params.obstacleBounces;
    this.chainTarget = null;
    this.chainUsed = false;
    this.lashesLeft = LASHES_PER_THROW;
    this.stuck = 0;
    this.spent = -1;
    this.find = null;
    this.lodestoneLeft = LODESTONE_PER_THROW;
    this.hauled = false;
    return true;
  }

  /**
   * Lead Line: where a throw at the current aim would go if nothing stopped it. It steers like a real
   * throw (curves, waves, wall bounces, homing, gravity) but touches nothing. Points every `spacing`
   * px. The default length reaches past the walls (up to ~1000 px away), so bounces show.
   */
  previewPath(items: readonly T[] = [], maxLength = 1500, spacing = 16): Point[] {
    const ghost = new Hook<T>(this.originX, this.originY, this.params, this.bounds);
    ghost.touchesItems = false;
    ghost.angle = this.angle;
    ghost.fire();
    const points: Point[] = [];
    const events: HookEvents<T> = { grabbed: [], delivered: [], tooHeavy: [], drilled: [], bounced: [], bumped: [], reached: [], stuck: [], snagged: [] };
    let next = 0;
    while (ghost.state === "shooting" && ghost.flown < maxLength) {
      ghost.step(PREVIEW_STEP, items, events);
      if (ghost.flown >= next) {
        points.push({ ...ghost.pos });
        next += spacing;
      }
    }
    return points;
  }

  /** Turn around right now, wherever it is on its way out (photo finish). */
  comeHome(): void {
    if (this.state === "shooting") this.state = "reeling";
  }

  /** Let go of everything carried (e.g. an exploding barrel). The hook keeps reeling in. */
  dropAll(): T[] {
    const dropped = this.carried;
    this.carried = [];
    this.magnetized.clear();
    return dropped;
  }

  /**
   * Stick items to the hook from outside (Static Charge lightning). They ride along without using
   * capacity. Only works while the hook is out; returns whether they were attached.
   */
  attach(items: readonly T[]): boolean {
    if (this.state === "swinging") return false;
    for (const item of items) {
      if (this.carried.includes(item)) continue;
      this.carried.push(item);
      this.magnetized.add(item);
    }
    this.positionCarried();
    return true;
  }

  /** Let go of specific carried items (e.g. blown up while on the hook). */
  drop(items: readonly T[]): void {
    this.carried = this.carried.filter((item) => !items.includes(item));
    items.forEach((item) => this.magnetized.delete(item));
  }

  update(dt: number, items: readonly T[]): HookEvents<T> {
    const events: HookEvents<T> = { grabbed: [], delivered: [], tooHeavy: [], drilled: [], bounced: [], bumped: [], reached: [], stuck: [], snagged: [] };
    let remaining = dt;
    while (remaining > 0) {
      const step = Math.min(remaining, MAX_STEP);
      this.step(step, items, events);
      if (events.drilled.some((item) => item.bursts)) break;
      remaining -= step;
    }
    return events;
  }

  private step(dt: number, items: readonly T[], events: HookEvents<T>): void {
    this.clock += dt;
    const wide = this.state === "shooting" || this.spent >= 0;
    this.ring += ((wide ? this.openRing : ORBIT_TUCKED) - this.ring) * Math.min(1, dt * ORBIT_OPENS);
    switch (this.state) {
      case "swinging":
        if (this.held) break;
        this.swingTime += dt * this.swingPace;
        this.angle = this.angleIn(0);
        break;
      case "shooting":
        this.fly(dt, items, events);
        break;
      case "reeling":
        this.reel(dt, items, events);
        break;
    }
    this.positionCarried();
  }

  // --- Flying out ------------------------------------------------------------------------------

  private fly(dt: number, items: readonly T[], events: HookEvents<T>): void {
    if (this.chainTarget && !this.stillThere(this.chainTarget, items, events)) {
      this.chainTarget = null;
      this.state = "reeling";
      return;
    }
    const p = this.params;
    const courseBefore = this.course;
    // Steering: each trajectory nudges the course; they all stack.
    if (this.chainTarget) {
      this.course = Math.atan2(this.chainTarget.x - this.pos.x, this.chainTarget.y - this.pos.y);
    } else if (!this.straight) {
      if (p.curveRadius > 0) this.course += this.curveSide * (p.shootSpeed / p.curveRadius) * dt;
      if (p.homing > 0) this.steerToward(dt, p.homing, this.homingTarget(items));
      if (p.gravity > 0) this.steerToward(dt, p.gravity, this.gravityTarget(items));
    }
    // Serpentine: a cosine on the heading makes the path weave evenly to both sides of the course.
    const weave = p.wave > 0 && !this.straight ? this.waveSide * p.wave * Math.cos((this.flown / WAVE_LENGTH) * Math.PI * 2) : 0;
    this.heading = this.course + weave;
    if (Math.abs(this.course - courseBefore) > 0.05) this.axis = { ...this.pos }; // a sharp turn starts a new line

    const d = p.shootSpeed * dt;
    this.pos = { x: this.pos.x + dirX(this.heading) * d, y: this.pos.y + dirY(this.heading) * d };
    const along = d * Math.cos(weave);
    this.axis = { x: this.axis.x + dirX(this.course) * along, y: this.axis.y + dirY(this.course) * along };
    this.flown += d;
    this.length = p.restLength + this.flown;
    const last = this.trail[this.trail.length - 1];
    if (Math.hypot(this.pos.x - last.x, this.pos.y - last.y) >= TRAIL_SPACING) this.trail.push({ ...this.pos });

    const bouncesBefore = events.bounced.length;
    if (this.touchesItems) this.checkGrabs(items, events);
    const aimed = this.state !== "shooting" || this.checkWalls(events);
    if (events.bounced.length > bouncesBefore) {
      if (aimed) this.seekAfterBounce(items);
      this.axis = { ...this.pos };
    }
  }

  /**
   * Chain Hook: whether the item it's leaping to can still be caught. It may have been blown up or fetched on the
   * way, shredded by the drill, or already be on the hook (a magnet got it first).
   */
  private stillThere(item: T, items: readonly T[], events: HookEvents<T>): boolean {
    return items.includes(item) && !this.carried.includes(item) && !events.drilled.includes(item);
  }

  /** Bank shots find gold: after a bounce, aim at the nearest treasure ahead. */
  private seekAfterBounce(items: readonly T[]): void {
    const target = this.pickAhead(
      items,
      BOUNCE_SEEK_CONE,
      BOUNCE_SEEK_RANGE,
      (i) => i.homingTarget && !this.passesThrough(i),
      (i) => -Math.hypot(i.x - this.pos.x, i.y - this.pos.y),
    );
    if (target) this.course = Math.atan2(target.x - this.pos.x, target.y - this.pos.y);
  }

  /** Turn the course toward `target` by at most `rate * dt`. */
  private steerToward(dt: number, rate: number, target: T | null): void {
    if (!target) return;
    let diff = Math.atan2(target.x - this.pos.x, target.y - this.pos.y) - this.course;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff)); // wrap to [-pi, pi]
    const maxTurn = rate * dt;
    this.course += Math.max(-maxTurn, Math.min(maxTurn, diff));
  }

  /** Homing: the treasure ahead that needs the smallest turn. */
  private homingTarget(items: readonly T[]): T | null {
    return this.pickAhead(items, HOMING_CONE, Infinity, (i) => i.homingTarget, (_i, diff) => -Math.abs(diff));
  }

  /** Gravity Well: the heaviest liftable item ahead and nearby. */
  private gravityTarget(items: readonly T[]): T | null {
    return this.pickAhead(items, GRAVITY_CONE, GRAVITY_RANGE, (i) => i.homingTarget && i.weight <= this.params.maxLiftWeight, (i) => i.weight);
  }

  private pickAhead(items: readonly T[], cone: number, range: number, ok: (i: T) => boolean, score: (i: T, diff: number) => number): T | null {
    let best: T | null = null;
    let bestScore = -Infinity;
    for (const item of items) {
      if (!ok(item) || this.carried.includes(item)) continue;
      const dx = item.x - this.pos.x;
      const dy = item.y - this.pos.y;
      if (Math.hypot(dx, dy) > range) continue;
      let diff = Math.atan2(dx, dy) - this.course;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      if (Math.abs(diff) > cone) continue;
      const s = score(item, diff);
      if (s > bestScore) {
        bestScore = s;
        best = item;
      }
    }
    return best;
  }

  /** Whether a bounce off a wall takes aim (Ricochet Hook) or not (Wanderer). */
  private checkWalls(events: HookEvents<T>): boolean {
    const { width, height } = this.bounds;
    const { x, y } = this.pos;
    const hitSide = x < 0 || x > width;
    const hitBottom = y > height;
    if ((hitSide || hitBottom) && this.wallBounces + this.plainBounces > 0) {
      // Mirror the course off the wall.
      const aimed = this.wallBounces > 0;
      if (aimed) this.wallBounces--;
      else {
        this.plainBounces--;
        this.straight = true;
      }
      this.course = hitSide ? -this.course : Math.PI - this.course;
      this.pos = { x: Math.min(Math.max(x, 1), width - 1), y: Math.min(y, height - 1) };
      events.bounced.push({ ...this.pos });
      return aimed;
    }
    // Out of the field, or back above the surface (a boomerang coming home): reel in.
    if (hitSide || hitBottom || y < this.originY || this.flown > MAX_FLIGHT) this.state = "reeling";
    return true;
  }

  // --- Grabbing --------------------------------------------------------------------------------

  private checkGrabs(items: readonly T[], events: HookEvents<T>): void {
    const p = this.params;
    const free = (item: T) => !this.carried.includes(item) && !events.drilled.includes(item) && !events.bumped.includes(item);
    const ghosted = (item: T) => this.passesThrough(item);
    // (Math.sqrt: twice as fast as Math.hypot, and the balance simulator asks millions of times)
    const distance = (item: T, from: Point = this.pos) => Math.sqrt((item.x - from.x) ** 2 + (item.y - from.y) ** 2) - item.radius;

    // Magnetic Hook: small gold nearby jumps onto the hook (Magnetron: medium gold too).
    if (p.magnetRadius > 0) {
      for (const item of items) {
        if (this.state !== "shooting") return;
        if (this.isMagnetic(item) && free(item) && distance(item) <= p.magnetRadius) this.stick(item, events);
      }
    }

    // Orbiting Pebbles: the first small item one of them touches comes along. What the hook is about to
    // hit is left to the hook, so it's always something extra.
    if (this.pebblesReady) {
      const pebbles = this.pebbles;
      for (const item of items) {
        if (!item.small || item.solid || !free(item) || this.isAhead(item)) continue;
        const touching = pebbles.find((pebble) => distance(item, pebble) <= 0);
        if (!touching || !this.stick(item, events, true)) continue;
        this.spent = touching.k;
        this.find = item;
        events.snagged.push(item);
        break;
      }
    }

    // Black Hole: everything liftable nearby is sucked in, rocks included.
    if (this.vacuum) {
      for (const item of items) {
        if (this.state !== "shooting") return;
        const liftable = item.weight <= p.maxLiftWeight;
        if (item.vacuumable && liftable && free(item) && !ghosted(item) && distance(item) <= p.vacuumRadius) this.grab(item, events);
      }
    }

    // Kraken: once a throw, the tentacle lashes out at small loot close to the tip (it counts as a grab).
    if (p.reach > 0 && this.lashesLeft > 0) {
      for (const item of items) {
        if (this.state !== "shooting") return;
        if (this.lashesLeft <= 0) break;
        if (!item.small || item.solid || !free(item) || ghosted(item) || item.weight > p.maxLiftWeight) continue;
        if (distance(item) > p.reach) continue;
        this.lashesLeft--;
        events.reached.push(item);
        this.grab(item, events, items);
      }
    }

    const touching = (item: T) => distance(item) <= p.grabRadius || (p.wave > 0 && distance(item, this.axis) <= p.grabRadius);
    const hit = items.find((item) => free(item) && !ghosted(item) && touching(item));
    if (!hit) return;

    if (hit.brittle || (p.drill && hit.drillable)) {
      // Bore Drill: shred the rock and keep going, however heavy it is. Cracked plates don't even need a drill.
      events.drilled.push(hit);
    } else if (hit.solid && !hit.drillable && this.obstacleBounces > 0) {
      this.bounceOff(hit, events);
    } else if (hit.weight > p.maxLiftWeight) {
      events.tooHeavy.push(hit);
      this.state = "reeling";
    } else if (this.grabbedCount > 0 && !hit.small && !this.anySize && hit !== this.chainTarget) {
      // Double Hook: already carrying a small item, a bigger one just stops the hook.
      this.state = "reeling";
    } else {
      this.grab(hit, events, items);
    }
  }

  /** Pinball Claw: reflect off an obstacle's surface. */
  private bounceOff(obstacle: T, events: HookEvents<T>): void {
    this.obstacleBounces--;
    events.bumped.push(obstacle);
    const nx0 = this.pos.x - obstacle.x;
    const ny0 = this.pos.y - obstacle.y;
    const n = Math.hypot(nx0, ny0) || 1;
    const nx = nx0 / n;
    const ny = ny0 / n;
    const dx = dirX(this.course);
    const dy = dirY(this.course);
    const dot = dx * nx + dy * ny;
    this.course = Math.atan2(dx - 2 * dot * nx, dy - 2 * dot * ny);
    const out = obstacle.radius + this.params.grabRadius + 1;
    this.pos = { x: obstacle.x + nx * out, y: obstacle.y + ny * out };
    events.bounced.push({ ...this.pos });
  }

  /** Items grabbed on purpose (magnet and pebble pickups don't count). */
  private get grabbedCount(): number {
    return this.carried.length - this.magnetized.size;
  }

  private grab(item: T, events: HookEvents<T>, items: readonly T[] = []): void {
    this.carried.push(item);
    events.grabbed.push(item);
    if (item === this.chainTarget) {
      this.chainTarget = null;
      this.state = "reeling";
      return;
    }
    // Keep going only while carrying small items (or anything, for some forms) and there is room.
    const canTakeMore = (item.small || this.anySize) && this.grabbedCount < this.params.capacity;
    if (canTakeMore) return;
    // Chain Hook: with some luck, leap once to the nearest item close by instead of reeling in.
    const lucky = !this.chainUsed && this.params.chainRadius > 0 && this.random() < this.params.chainChance;
    const next = lucky ? this.nearestFree(items, this.params.chainRadius, events) : null;
    if (next) {
      this.chainTarget = next;
      this.chainUsed = true;
    } else {
      this.state = "reeling";
    }
  }

  /** Phase Hook, and a shot from the Harpoon Gun. */
  private passesThrough(item: T): boolean {
    return this.params.phase && (item.phased ?? item.solid ?? false);
  }

  private nearestFree(items: readonly T[], radius: number, events: HookEvents<T>): T | null {
    let best: T | null = null;
    let bestD = Infinity;
    for (const item of items) {
      if (this.carried.includes(item) || events.grabbed.includes(item) || events.drilled.includes(item)) continue;
      if (this.passesThrough(item)) continue;
      if (item.weight > this.params.maxLiftWeight) continue;
      const d = Math.hypot(item.x - this.pos.x, item.y - this.pos.y) - item.radius;
      if (d <= radius && d < bestD) {
        bestD = d;
        best = item;
      }
    }
    return best;
  }

  private isMagnetic(item: T): boolean {
    if (item.magnetic) return true;
    const p = this.params;
    return p.magnetAll && item.metal === true && item.weight <= Math.min(MAGNET_ALL_MAX_WEIGHT, p.maxLiftWeight);
  }

  /** On the line the hook flies along, close enough for it to grab. */
  private isAhead(item: T): boolean {
    const dx = item.x - this.axis.x;
    const dy = item.y - this.axis.y;
    const ahead = dx * dirX(this.course) + dy * dirY(this.course);
    const aside = Math.abs(dx * dirY(this.course) - dy * dirX(this.course));
    return ahead > 0 && aside <= item.radius + this.params.grabRadius;
  }

  /**
   * Magnet: the item sticks to the hook, which keeps going toward what it was aimed at. Magnets,
   * pebbles and the lodestone share `stickCapacity` per throw, but on the way out magnets leave the
   * pebbles their one (Magnetron takes whatever comes). Returns whether there was room.
   */
  private stick(item: T, events: HookEvents<T>, byPebble = false): boolean {
    const saved = !byPebble && this.pebblesReady && this.state === "shooting" && !this.params.magnetAll ? 1 : 0;
    if (this.stuck >= this.params.stickCapacity - saved) return false;
    this.stuck++;
    this.carried.push(item);
    this.magnetized.add(item);
    events.grabbed.push(item);
    events.stuck.push(item);
    return true;
  }

  // --- Reeling in ------------------------------------------------------------------------------

  private reel(dt: number, items: readonly T[], events: HookEvents<T>): void {
    this.lodestone(items, events);
    let budget = this.currentReelSpeed * dt;
    // Curves and waves pull taut and snap straight home; bounce paths retrace the way they came.
    if (this.params.curveRadius > 0 || this.params.wave > 0) this.trail = this.trail.slice(0, 1);
    while (budget > 0 && this.trail.length > 0) {
      const target = this.trail[this.trail.length - 1];
      const dx = target.x - this.pos.x;
      const dy = target.y - this.pos.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.0001) this.heading = Math.atan2(-dx, -dy); // carried items hang away from the winch
      if (dist <= budget) {
        this.pos = { ...target };
        budget -= dist;
        this.trail.pop();
        this.flown = Math.max(0, this.flown - dist);
      } else {
        this.pos = { x: this.pos.x + (dx / dist) * budget, y: this.pos.y + (dy / dist) * budget };
        this.flown = Math.max(0, this.flown - budget);
        budget = 0;
      }
    }
    this.length = this.params.restLength + this.flown;
    if (this.trail.length === 0) {
      this.length = this.params.restLength;
      events.delivered.push(...this.carried);
      this.carried = [];
      this.magnetized.clear();
      this.state = "swinging";
      this.spent = -1;
      this.find = null;
    }
  }

  /** Lodestone Core: on the way back, carried items pull nearby small gold onto themselves. */
  private lodestone(items: readonly T[], events: HookEvents<T>): void {
    const r = this.params.lodestoneRadius;
    if (r <= 0 || this.carried.length === 0 || this.lodestoneLeft <= 0) return;
    const carriers = [...this.carried];
    for (const item of items) {
      if (!item.magnetic || this.carried.includes(item)) continue;
      const near = carriers.some((c) => Math.hypot(item.x - c.x, item.y - c.y) - item.radius - c.radius <= r);
      if (!near || this.stuck >= this.params.stickCapacity) continue;
      this.stick(item, events);
      if (--this.lodestoneLeft <= 0) return;
    }
  }

  /** Carried items hang past the tip along the rope (or orbit it, for a black hole). */
  private positionCarried(): void {
    if (this.vacuum) {
      this.carried.forEach((item, i) => {
        const a = this.clock * 3 + (i * Math.PI * 2) / this.carried.length;
        const r = 10 + item.radius * 0.6;
        item.x = this.tipX + Math.cos(a) * r;
        item.y = this.tipY + Math.sin(a) * r;
      });
      return;
    }
    const h = this.state === "swinging" ? this.angle : this.heading;
    const dx = dirX(h);
    const dy = dirY(h);
    let offset = 0;
    for (const item of this.carried) {
      if (item === this.find) {
        Object.assign(item, this.onRing(this.spent));
        continue;
      }
      offset += item.radius;
      item.x = this.tipX + dx * offset;
      item.y = this.tipY + dy * offset;
      offset += item.radius;
    }
  }
}
