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
}

export interface HookEvents<T> {
  /** Items grabbed this update (the caller should remove them from the field). */
  grabbed: T[];
  /** Items that reached the miner this update (the caller should award their value). */
  delivered: T[];
  /** Items the hook touched but could not lift. */
  tooHeavy: T[];
  /** Rocks the drill shredded (the caller should remove them from the field). */
  drilled: T[];
}

export interface Bounds {
  width: number;
  height: number;
}

/** Max simulated time per sub-step, so a fast hook can't skip past small items. */
const MAX_STEP = 1 / 480;
/** Homing only locks onto treasure within this angle of where the hook is heading. */
export const HOMING_CONE = 0.35;

/**
 * Hook state machine with no Phaser dependency.
 * Angle 0 points straight down; positive angles swing to the right.
 */
export class Hook<T extends Grabbable> {
  state: HookState = "swinging";
  angle = 0;
  length: number;
  carried: T[] = [];
  /** Items the magnet stuck to the hook: they ride along and don't use up capacity. */
  private magnetized = new Set<T>();
  /** Temporary reel-speed multiplier (Turbo Reel). */
  reelBoost = 1;
  private swingTime = 0;
  /** Running clock, used to orbit loot around a black hole. */
  private clock = 0;

  constructor(
    readonly originX: number,
    readonly originY: number,
    public params: HookParams,
    readonly bounds: Bounds,
  ) {
    this.length = params.restLength;
  }

  get tipX(): number {
    return this.originX + Math.sin(this.angle) * this.length;
  }

  get tipY(): number {
    return this.originY + Math.cos(this.angle) * this.length;
  }

  /** Current reel-in speed; heavier loads are slower. */
  get currentReelSpeed(): number {
    const load = this.carried.reduce((sum, item) => sum + item.weight, 0);
    const { reelSpeed, strength } = this.params;
    return (reelSpeed * this.reelBoost * strength) / (strength + load);
  }

  /** Fire the hook. Only works while swinging. Returns whether it fired. */
  fire(): boolean {
    if (this.state !== "swinging") return false;
    this.state = "shooting";
    return true;
  }

  /** Let go of everything carried (e.g. an exploding barrel). The hook keeps reeling in. */
  dropAll(): T[] {
    const dropped = this.carried;
    this.carried = [];
    this.magnetized.clear();
    return dropped;
  }

  /** Let go of specific carried items (e.g. blown up while on the hook). */
  drop(items: readonly T[]): void {
    this.carried = this.carried.filter((item) => !items.includes(item));
    items.forEach((item) => this.magnetized.delete(item));
  }

  update(dt: number, items: readonly T[]): HookEvents<T> {
    const events: HookEvents<T> = { grabbed: [], delivered: [], tooHeavy: [], drilled: [] };
    let remaining = dt;
    while (remaining > 0) {
      const step = Math.min(remaining, MAX_STEP);
      this.step(step, items, events);
      remaining -= step;
    }
    return events;
  }

  /** Black Hole: carries any size and keeps going until full. */
  get vacuum(): boolean {
    return this.params.vacuumRadius > 0;
  }

  /** Black Hole and Kraken carry several items of any size. */
  get anySize(): boolean {
    return this.vacuum || this.params.grabAnySize;
  }

  private step(dt: number, items: readonly T[], events: HookEvents<T>): void {
    this.clock += dt;
    switch (this.state) {
      case "swinging":
        this.swingTime += dt;
        this.angle = this.params.maxAngle * Math.sin(this.swingTime * this.params.swingSpeed);
        break;

      case "shooting":
        if (this.params.homing > 0) this.steer(dt, items);
        this.length += this.params.shootSpeed * dt;
        this.checkGrabs(items, events);
        if (this.state === "shooting" && this.isOutOfBounds()) this.state = "reeling";
        break;

      case "reeling":
        this.length -= this.currentReelSpeed * dt;
        if (this.length <= this.params.restLength) {
          this.length = this.params.restLength;
          events.delivered.push(...this.carried);
          this.carried = [];
          this.magnetized.clear();
          this.state = "swinging";
        }
        break;
    }
    this.positionCarried();
  }

  /** Homing: turn a little toward the closest-in-angle treasure ahead of the hook. */
  private steer(dt: number, items: readonly T[]): void {
    let best: number | null = null;
    for (const item of items) {
      if (!item.homingTarget || this.carried.includes(item)) continue;
      const dx = item.x - this.originX;
      const dy = item.y - this.originY;
      if (Math.hypot(dx, dy) <= this.length) continue; // already behind the tip
      const diff = Math.atan2(dx, dy) - this.angle;
      if (Math.abs(diff) <= HOMING_CONE && (best === null || Math.abs(diff) < Math.abs(best))) best = diff;
    }
    if (best === null) return;
    const maxTurn = this.params.homing * dt;
    this.angle += Math.max(-maxTurn, Math.min(maxTurn, best));
  }

  private checkGrabs(items: readonly T[], events: HookEvents<T>): void {
    const free = (item: T) => !this.carried.includes(item) && !events.drilled.includes(item);
    const distance = (item: T) => Math.hypot(item.x - this.tipX, item.y - this.tipY) - item.radius;

    // Magnetic Hook: small gold nearby jumps onto the hook.
    if (this.params.magnetRadius > 0) {
      for (const item of items) {
        if (this.state !== "shooting") return;
        if (item.magnetic && free(item) && distance(item) <= this.params.magnetRadius) this.stick(item, events);
      }
    }

    // Black Hole: everything liftable nearby is sucked in, rocks included.
    if (this.vacuum) {
      for (const item of items) {
        if (this.state !== "shooting") return;
        const liftable = item.weight <= this.params.maxLiftWeight;
        if (item.vacuumable && liftable && free(item) && distance(item) <= this.params.vacuumRadius) this.grab(item, events);
      }
    }

    const hit = items.find((item) => free(item) && distance(item) <= this.params.grabRadius);
    if (!hit) return;

    if (this.params.drill && hit.drillable) {
      // Bore Drill: shred the rock and keep going, however heavy it is.
      events.drilled.push(hit);
    } else if (hit.weight > this.params.maxLiftWeight) {
      events.tooHeavy.push(hit);
      this.state = "reeling";
    } else if (this.grabbedCount > 0 && !hit.small && !this.anySize) {
      // Double Hook: already carrying a small item, a bigger one just stops the hook.
      this.state = "reeling";
    } else {
      this.grab(hit, events);
    }
  }

  /** Items grabbed on purpose (magnet pickups don't count). */
  private get grabbedCount(): number {
    return this.carried.length - this.magnetized.size;
  }

  private grab(item: T, events: HookEvents<T>): void {
    this.carried.push(item);
    events.grabbed.push(item);
    // Keep going only while carrying small items and there is room for more.
    const canTakeMore = (item.small || this.anySize) && this.grabbedCount < this.params.capacity;
    if (!canTakeMore) this.state = "reeling";
  }

  /** Magnet: the item sticks to the hook, which keeps going toward what it was aimed at. */
  private stick(item: T, events: HookEvents<T>): void {
    this.carried.push(item);
    this.magnetized.add(item);
    events.grabbed.push(item);
  }

  private isOutOfBounds(): boolean {
    const x = this.tipX;
    const y = this.tipY;
    return x < 0 || x > this.bounds.width || y > this.bounds.height;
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
    const dx = Math.sin(this.angle);
    const dy = Math.cos(this.angle);
    let offset = 0;
    for (const item of this.carried) {
      offset += item.radius;
      item.x = this.tipX + dx * offset;
      item.y = this.tipY + dy * offset;
      offset += item.radius;
    }
  }
}
