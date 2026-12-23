/** What a boss's body can do on screen. Its armour and heart are field items the hook grabs. */
export interface BossBody {
  /** Wind up and hurl rocks: returns where they fly from. */
  throwRock(): { x: number; y: number };
  /** Lost some armour. */
  hurt(): void;
  /** Grew some armour back. */
  regrow(): void;
  /** The heart is exposed (true) or covered again (false). */
  setStaggered(on: boolean): void;
  /** Defeated: fall apart. `onDust` gets spots for dust clouds. */
  crumble(onDust: (x: number, y: number) => void): void;
}
