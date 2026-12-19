import type { Motion } from "./types";

/**
 * Where a creature is, `t` seconds into the level (mirrors backend schemas/run.py Motion):
 * x = x0 + sway * sin(speed * t + phase), y = y0 + bob * sin(2 * speed * t + phase).
 * Also returns which way it is heading (vx > 0 = right), for flipping the sprite.
 */
export function motionAt(x0: number, y0: number, motion: Motion, t: number): { x: number; y: number; vx: number } {
  const a = motion.speed * t + motion.phase;
  return {
    x: x0 + motion.sway * Math.sin(a),
    y: y0 + motion.bob * Math.sin(2 * a),
    vx: motion.sway * motion.speed * Math.cos(a),
  };
}
