/** A frame that takes longer than this (ms) can't be kept smooth anyway. */
const SLOW_FRAME = 40;
/** Even then, show the player something this often (ms). */
const LONGEST_SLICE = 100;

/** How long to work per frame while loading, if the rest of a frame takes `between` ms: half the time on a slow computer. */
export const hurriedSlice = (ms: number, between: number): number => (between > SLOW_FRAME ? Math.max(ms, Math.min(between, LONGEST_SLICE)) : ms);

/** Work done a little at a time between frames (painting, mostly), so nothing on screen stutters. */
export class Slices {
  private done = false;
  /** Steps finished so far, for progress bars. */
  steps = 0;

  constructor(
    private readonly work: Iterator<unknown>,
    private readonly now: () => number = () => performance.now(),
  ) {}

  /** Go on for about `ms` milliseconds (always at least one step). True once there's nothing left. */
  run(ms: number): boolean {
    const until = this.now() + ms;
    while (!this.done) {
      if (this.work.next().done) this.done = true;
      else this.steps++;
      if (this.now() >= until) break;
    }
    return this.done;
  }
}
