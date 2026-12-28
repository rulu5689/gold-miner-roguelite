import type Phaser from "phaser";
import type { Effects } from "../art/effects";

/** The color of the deep (Deep Diver): what shines like this is worth more. */
export const DEEP_BLUE = 0x7fd4ff;
/** How long the light stays once the treasure is there, ms. */
const FADE_MS = 520;

interface Lifted {
  x: number;
  y: number;
  radius: number;
}

/**
 * Mine Elevator: treasure that's lifted out of the deep takes some of its light along. A blue glow goes up with it
 * and draws a beam behind it; once it's there the light goes out in a ring. `here`: nobody took it on the way.
 */
export function deepLight(scene: Phaser.Scene, effects: Effects, item: Lifted, { delay, duration }: { delay: number; duration: number }, depth: number, here: () => boolean): void {
  const from = { x: item.x, y: item.y };
  const last = { ...from };
  const size = item.radius / 32;
  const beam = scene.add.graphics().setDepth(depth).setBlendMode("ADD");
  const glow = scene.add.image(from.x, from.y, "fx:glow").setDepth(depth).setBlendMode("ADD").setTint(DEEP_BLUE).setAlpha(0).setScale(size);
  let sparks = 0;
  const draw = (light: number) => {
    const { x, y } = last;
    beam.clear();
    const long = Math.hypot(x - from.x, y - from.y);
    if (long < 4) return;
    const [nx, ny] = [(y - from.y) / long, (from.x - x) / long]; // across the beam
    for (const [width, alpha] of [[0.85, 0.16], [0.5, 0.2], [0.2, 0.3]]) {
      const w = item.radius * width;
      beam.fillStyle(DEEP_BLUE, alpha * light).fillTriangle(from.x, from.y, x + nx * w, y + ny * w, x - nx * w, y - ny * w);
    }
  };
  scene.tweens.addCounter({
    from: 0,
    to: 1,
    delay,
    duration,
    onUpdate: (tween) => {
      const k = tween.getValue() ?? 1;
      if (here()) [last.x, last.y] = [item.x, item.y];
      glow.setPosition(last.x, last.y).setAlpha(Math.min(0.95, k * 5)).setScale(size * (2 + 0.7 * Math.sin(k * Math.PI)));
      draw(Math.min(1, k * 4));
      if (k * 7 < sparks) return;
      sparks++;
      effects.sparkle(last.x + (Math.random() - 0.5) * item.radius * 1.6, last.y + Math.random() * item.radius, DEEP_BLUE);
    },
    onComplete: () => {
      if (here()) {
        effects.ring(last.x, last.y, item.radius * 0.7, item.radius * 2.6, DEEP_BLUE, 460, 0.85);
        effects.burst(last.x, last.y, DEEP_BLUE, 7);
      }
      scene.tweens.add({ targets: glow, alpha: 0, duration: FADE_MS, onComplete: () => glow.destroy() });
      scene.tweens.addCounter({ from: 1, to: 0, duration: FADE_MS, onUpdate: (tween) => draw(tween.getValue() ?? 0), onComplete: () => beam.destroy() });
    },
  });
}
