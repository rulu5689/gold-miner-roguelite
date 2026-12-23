/** Playing with fingers (phone, tablet): no keyboard or hover, so say "tap", and make small targets bigger. */
export const TOUCH: boolean = typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)").matches ?? false);

/** Pick the wording (or size) for fingers or for keyboard and mouse. */
export const forTouch = <T>(touch: T, desktop: T): T => (TOUCH ? touch : desktop);

/** Which way a tap on a "◀ value ▶" button goes: the outer thirds step back and forward, the middle is a plain press. */
export function tapStep(localX: number, width: number): -1 | 0 | 1 {
  if (localX < width / 3) return -1;
  return localX > (width * 2) / 3 ? 1 : 0;
}
