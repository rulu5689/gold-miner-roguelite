/** Snake Boots: when what happens as the miner hurls a boot onto the boss snake's tail (no Phaser, so it can be tested). */

/** Seconds: in the miner's hand, through the air, a beat above the tail, down, coming loose, and back home. */
export const WIND_UP = 0.42;
const FLIGHT = 0.48;
const HANG = 0.15;
const SLAM = 0.085;
const LOOSE = 0.16;
const HOME = 0.55;
/** The boot lands this long after the miner reaches for it. */
export const LANDS_AFTER = WIND_UP + FLIGHT + HANG + SLAM;

export type StompPhase = "hand" | "flight" | "hang" | "slam" | "stand" | "loose" | "home" | "over";

/** What the boot is doing `t` seconds in, and how far along that is (0..1). It stands on the tail for `hold` seconds. */
export function stompAt(t: number, hold: number): { phase: StompPhase; k: number } {
  let from = 0;
  const phases: [StompPhase, number][] = [["hand", WIND_UP], ["flight", FLIGHT], ["hang", HANG], ["slam", SLAM], ["stand", hold], ["loose", LOOSE], ["home", HOME]];
  for (const [phase, seconds] of phases) {
    if (t < from + seconds) return { phase, k: Math.max(0, (t - from) / seconds) };
    from += seconds;
  }
  return { phase: "over", k: 1 };
}

/** The snake gets over the shock first, then pulls and pulls. */
const FIRST_TUG = 0.6;
const TUG = 0.68;

/** Which pull this is, `t` seconds after the boot landed (-1: it's still seeing stars). */
export const tugAt = (t: number): number => (t < FIRST_TUG ? -1 : Math.floor((t - FIRST_TUG) / TUG));

/** How hard it pulls (0..1), `t` seconds after the boot landed: it leans in, holds, and springs back, harder every time. */
export function strain(t: number, hold: number): number {
  if (t < FIRST_TUG || t >= hold) return 0;
  const p = ((t - FIRST_TUG) % TUG) / TUG;
  const lean = p < 0.5 ? Math.sin(p * Math.PI) : p < 0.74 ? 1 : 1 - ((p - 0.74) / 0.26) ** 2;
  return lean * (0.5 + 0.5 * (t / hold));
}
