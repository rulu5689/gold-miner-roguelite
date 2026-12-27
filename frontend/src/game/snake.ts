import type { BossState, FieldItem, SnakeState } from "./types";

/** After losing a stone the snake recoils: this much slower for this long. */
const FLINCH_MULT = 0.35;
const FLINCH_SECONDS = 0.45;
/** A lump (a swallowed rock) runs down the body this fast, px/s. */
export const LUMP_SPEED = 900;
/** Snake Charmer: every so many seconds the charm confuses the snake, and it stays put for a while (every 0: never). */
export interface Charm {
  every: number;
  seconds: number;
}

/** Half the distance over which the body's direction is measured, px. */
const HEADING_SPAN = 9;

/**
 * While the snake travels `moved` px, stones behind a gap slide forward until they're back in line, so a
 * snake that lost some really gets shorter. `stones` are the ones still riding on it. The backend
 * (engine/boss_engine.py _close_up) does exactly the same, so both agree on what a blast hits.
 */
export function closeUp(boss: BossState, stones: Pick<FieldItem, "mineral_id" | "behind">[], moved: number): void {
  if (!boss.snake) return;
  let place = boss.snake.head_gap;
  for (const stone of [...stones].sort((a, b) => a.behind! - b.behind!)) {
    stone.behind = Math.max(place, stone.behind! - boss.snake.close_up * moved);
    place += boss.layers.find((layer) => layer.plate === stone.mineral_id)?.spacing ?? 0;
  }
}

/**
 * How a boss snake slides along its loop. The backend sends the loop as evenly spaced points; everything
 * on the snake sits some distance `behind` its head along it. `travelled` is the one number both sides
 * need to agree on where the snake is, so the scene sends it along with blasts, grabs and attacks.
 */
export class Slither {
  travelled: number;
  /** The head can be taken: the snake drags itself along. */
  staggered = false;
  private dashLeft = 0;
  private flinchLeft = 0;
  /** Someone stands on its tail: seconds left. */
  private pinLeft = 0;
  /** Seconds until the charm confuses it (again), and how much longer it is. */
  private untilConfused: number;
  private confusedLeft = 0;

  constructor(
    private readonly snake: SnakeState,
    private readonly charm: Charm = { every: 0, seconds: 0 },
  ) {
    this.travelled = snake.travelled;
    this.untilConfused = charm.every > 0 ? charm.every : Infinity;
  }

  get dashing(): boolean {
    return this.dashLeft > 0 && !this.staggered;
  }

  get pinned(): boolean {
    return this.pinLeft > 0;
  }

  /** It has no idea where it was going. */
  get confused(): boolean {
    return this.confusedLeft > 0;
  }

  /** Current speed, px/s. */
  get speed(): number {
    const { speed, stagger_mult, dash_mult } = this.snake;
    if (this.pinned || this.confused) return 0;
    if (this.flinchLeft > 0) return speed * FLINCH_MULT;
    if (this.staggered) return speed * stagger_mult;
    return this.dashing ? speed * dash_mult : speed;
  }

  /** Slide on. Returns how far it got (px), for `closeUp`. */
  update(dt: number): number {
    const moved = this.speed * dt;
    this.travelled += moved;
    this.pinLeft = Math.max(0, this.pinLeft - dt);
    if (this.flinchLeft > 0) this.flinchLeft -= dt;
    else if (this.dashLeft > 0) this.dashLeft -= dt;
    this.confusedLeft = Math.max(0, this.confusedLeft - dt);
    this.untilConfused -= dt;
    if (this.untilConfused <= 0) {
      this.untilConfused += this.charm.every;
      this.confusedLeft = this.charm.seconds;
      this.dashLeft = 0;
    }
    return moved;
  }

  dash(): void {
    if (this.confused) return;
    this.dashLeft = this.snake.dash_seconds;
  }

  /** The ground shook under it: it stays where it is for this long. */
  daze(seconds: number): void {
    this.confusedLeft = Math.max(this.confusedLeft, seconds);
    this.dashLeft = 0;
  }

  /** Snake Boots: it can't go anywhere for this long. */
  pin(seconds: number): void {
    this.pinLeft = seconds;
    this.dashLeft = 0;
  }

  flinch(): void {
    this.flinchLeft = FLINCH_SECONDS;
  }

  /** Where the part this far behind the head is, and which way it's heading (radians, 0 = right). */
  at(behind: number): { x: number; y: number; heading: number } {
    const d = this.travelled - behind;
    const ahead = this.point(d + HEADING_SPAN);
    const back = this.point(d - HEADING_SPAN);
    return { ...this.point(d), heading: Math.atan2(ahead.y - back.y, ahead.x - back.x) };
  }

  /** The point `distance` px along the loop (it wraps around both ways). */
  private point(distance: number): { x: number; y: number } {
    const { path, path_step } = this.snake;
    const n = path.length;
    const k = distance / path_step;
    const i = Math.floor(k);
    const f = k - i;
    const [ax, ay] = path[((i % n) + n) % n];
    const [bx, by] = path[(((i + 1) % n) + n) % n];
    return { x: ax + (bx - ax) * f, y: ay + (by - ay) * f };
  }
}
