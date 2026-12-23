import type { SnakeState } from "./types";

/** After losing a stone the snake recoils: this much slower for this long. */
const FLINCH_MULT = 0.35;
const FLINCH_SECONDS = 0.45;
/** Half the distance over which the body's direction is measured, px. */
const HEADING_SPAN = 9;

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

  constructor(private readonly snake: SnakeState) {
    this.travelled = snake.travelled;
  }

  get dashing(): boolean {
    return this.dashLeft > 0 && !this.staggered;
  }

  /** Current speed, px/s. */
  get speed(): number {
    const { speed, stagger_mult, dash_mult } = this.snake;
    if (this.flinchLeft > 0) return speed * FLINCH_MULT;
    if (this.staggered) return speed * stagger_mult;
    return this.dashing ? speed * dash_mult : speed;
  }

  update(dt: number): void {
    this.travelled += this.speed * dt;
    if (this.flinchLeft > 0) this.flinchLeft -= dt;
    else if (this.dashLeft > 0) this.dashLeft -= dt;
  }

  dash(): void {
    this.dashLeft = this.snake.dash_seconds;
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
