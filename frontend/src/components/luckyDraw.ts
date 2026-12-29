import type Phaser from "phaser";
import type { Effects } from "../art/effects";
import { sound } from "../audio/sound";

/** How often the light jumps, and how long the first and the last stop take, ms. */
const FULL = { jumps: 12, first: 55, last: 250 };
/** From the second draw of a level on it's over sooner. */
const QUICK = { jumps: 5, first: 60, last: 150 };
/** The winner stands in the light this long, ms. */
const SHOW_MS = 480;
/** How dark it gets around the light. */
const DARK = 0.58;

/** Something in the ground that's in the draw. */
export interface Lot {
  sprite: Phaser.GameObjects.Image;
  radius: number;
}

/** Where the light stops on its way, the winner last. Never twice in a row at the same one, if there's a choice. */
export function lightPath<T>(lots: readonly T[], winner: T, jumps: number, random: () => number = Math.random): T[] {
  const path = [winner];
  while (path.length < jumps && lots.length > 1) {
    const others = lots.filter((lot) => lot !== path[0]);
    path.unshift(others[Math.floor(random() * others.length)]);
  }
  return path;
}

/** How long each stop takes, ms: longer and longer. */
export function stops(count: number, first: number, last: number): number[] {
  return Array.from({ length: count }, (_, k) => (count > 1 ? first + (last - first) * (k / (count - 1)) ** 2 : last));
}

/**
 * Lucky Dip: it gets dark in the ground, and a light jumps from one thing to the next, slower and slower, until it
 * stops at the one that comes up. The game waits meanwhile.
 */
export class LuckyDraw {
  private draws = 0;

  /** The ground reaches from `top` to `height`. `depth`: over everything that lies in it. */
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly effects: Effects,
    private readonly area: { width: number; top: number; height: number },
    private readonly depth: number,
  ) {}

  /** Resolves when everyone has seen who won. `good`: something to be happy about. */
  async run(lots: readonly Lot[], winner: Lot, good: boolean): Promise<void> {
    const pace = this.draws++ === 0 ? FULL : QUICK;
    const { width, top, height } = this.area;
    const night = this.scene.add.rectangle(0, top, width, height - top, 0x0b0503).setOrigin(0).setDepth(this.depth).setAlpha(0);
    this.scene.tweens.add({ targets: night, alpha: DARK, duration: 140 });
    const path = lightPath(lots, winner, pace.jumps);
    const waits = stops(path.length, pace.first, pace.last);
    for (const [k, lot] of path.entries()) {
      if (k === path.length - 1) break;
      sound.jump(k / path.length);
      this.light(lot, waits[k] + 170);
      await this.wait(waits[k]);
    }
    sound.drawn(good);
    this.light(winner, SHOW_MS + 160, true);
    await this.wait(SHOW_MS);
    this.scene.tweens.add({ targets: night, alpha: 0, duration: 200, onComplete: () => night.destroy() });
  }

  /** One thing stands in the light, and the light goes out behind it. */
  private light({ sprite, radius }: Lot, ms: number, won = false): void {
    const { x, y } = sprite;
    const glow = this.scene.add.image(x, y, "fx:glow").setDepth(this.depth + 0.1).setBlendMode("ADD").setTint(won ? 0xffd76a : 0xfff0c0).setScale((radius + 46) / 32).setAlpha(won ? 1 : 0.75);
    const copy = this.scene.add
      .image(x, y, sprite.texture.key, sprite.frame.name)
      .setOrigin(sprite.originX, sprite.originY)
      .setScale(sprite.scaleX, sprite.scaleY)
      .setRotation(sprite.rotation)
      .setFlipX(sprite.flipX)
      .setDepth(this.depth + 0.2);
    const ring = this.scene.add.image(x, y, "fx:ring").setDepth(this.depth + 0.3).setTint(won ? 0xffd76a : 0xffffff).setScale((radius + 18) / 60);
    const all = [glow, copy, ring];
    if (won) {
      this.effects.rays(x, y, radius + 110, 0xffd76a, ms + 300, this.depth + 0.05);
      this.effects.ring(x, y, radius + 18, radius + 110, 0xffd76a, 480);
      const { scaleX, scaleY } = copy;
      this.scene.tweens.add({ targets: copy, scaleX: { from: scaleX * 1.35, to: scaleX }, scaleY: { from: scaleY * 1.35, to: scaleY }, duration: 300, ease: "Back.out" });
    }
    this.scene.tweens.add({ targets: all, alpha: 0, delay: ms - 170, duration: 170, onComplete: () => all.forEach((part) => part.destroy()) });
  }

  private wait(ms: number): Promise<void> {
    return new Promise((done) => this.scene.time.delayedCall(ms, done));
  }
}
