import type Phaser from "phaser";

type Spot = { x: number; y: number };

/** The spot `by` px behind `item`, as seen from `eye`. */
export function beyond(eye: Spot, item: Spot, by: number): Spot {
  const away = Math.hypot(item.x - eye.x, item.y - eye.y) || 1;
  return { x: item.x + ((item.x - eye.x) / away) * by, y: item.y + ((item.y - eye.y) / away) * by };
}

interface Way {
  duration: number;
  ease: string;
  delay?: number;
  onStart?: () => void;
  onDone?: () => void;
}

/**
 * Things in the ground that move to a new place (an earthquake, the Mole Sapper). Whatever moves one last has it:
 * two never pull at the same thing.
 */
export class Glides<T extends Spot> {
  private readonly under = new Map<T, Phaser.Tweens.Tween>();

  /** `follow` puts an item's picture where it is; it says false once someone took it. */
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly follow: (item: T) => boolean,
  ) {}

  move(item: T, to: Spot, { duration, ease, delay = 0, onStart, onDone }: Way): void {
    this.under.get(item)?.stop();
    const from = { x: item.x, y: item.y };
    const tween = this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      delay,
      duration,
      ease,
      onStart,
      onUpdate: (own) => {
        const k = own.getValue() ?? 1;
        const before = { x: item.x, y: item.y };
        item.x = from.x + (to.x - from.x) * k;
        item.y = from.y + (to.y - from.y) * k;
        if (this.follow(item)) return;
        [item.x, item.y] = [before.x, before.y]; // it's on its way up already
        own.stop();
      },
      onComplete: () => {
        this.under.delete(item);
        onDone?.();
      },
    });
    this.under.set(item, tween);
  }
}
