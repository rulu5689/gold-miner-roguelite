/** How a throw ended: with something on the hook, with nothing on it but something done (TNT, a crystal...), or with nothing at all. */
export type ThrowEnd = "haul" | "hit" | "empty";

/** Momentum: every throw in a row that brings something back makes the reel faster. */
export class Momentum {
  constructor(
    /** Reel speed per throw, 0.1 = +10% (0: the player doesn't have it). */
    private readonly step: number,
    /** ... and altogether, 1 = twice as fast. */
    private readonly most: number,
    /** Throws in a row so far. */
    public streak = 0,
  ) {}

  /** Extra reel speed right now, 0.4 = 40% faster. */
  get boost(): number {
    return Math.min(this.most, this.step * this.streak);
  }

  get full(): boolean {
    return this.step > 0 && this.boost >= this.most - 1e-9;
  }

  /** A throw is over. Returns what that changed: the last step was made, or the speed is lost. */
  end(how: ThrowEnd): "full" | "lost" | null {
    const before = { full: this.full, boost: this.boost };
    if (how === "haul") this.streak++;
    else if (how === "empty") this.streak = 0;
    if (this.full && !before.full) return "full";
    return before.boost > 0 && this.boost === 0 ? "lost" : null;
  }
}
