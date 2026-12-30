import Phaser from "phaser";
import { sound } from "../audio/sound";

const DEPTH = 15;
const ADD = Phaser.BlendModes.ADD;

/** What the effects need from the player's settings (read live, so changes apply at once). */
export interface EffectSettings {
  screenShake: boolean;
  effects: "full" | "reduced";
}

type Emitter = Phaser.GameObjects.Particles.ParticleEmitter;

/** Particle effects shared by the game scene. Textures come from art/textures.ts (effectTextures). */
export class Effects {
  private readonly dustEmitter: Emitter;
  private readonly sparkEmitter: Emitter;
  private readonly burstEmitter: Emitter;
  private readonly fireEmitter: Emitter;
  private readonly smokeEmitter: Emitter;
  private readonly chipEmitter: Emitter;

  /** Demolitionist: every explosion is a show. */
  grand = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly settings: EffectSettings = { screenShake: true, effects: "full" },
  ) {
    const emitter = (key: string, depth: number, config: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig) => scene.add.particles(0, 0, key, { emitting: false, ...config }).setDepth(depth);
    this.dustEmitter = emitter("fx:smoke", DEPTH, {
      speed: { min: 20, max: 130 },
      scale: { start: 0.16, end: 0.5 },
      alpha: { start: 0.7, end: 0 },
      rotate: { min: 0, max: 360 },
      lifespan: { min: 350, max: 750 },
      gravityY: 60,
    });
    this.chipEmitter = emitter("fx:chip", DEPTH, {
      speed: { min: 90, max: 260 },
      angle: { min: 200, max: 340 },
      scale: { min: 0.25, max: 0.6 },
      alpha: { start: 1, end: 0, ease: "Quad.in" },
      rotate: { start: 0, end: 540 },
      lifespan: { min: 400, max: 800 },
      gravityY: 620,
    });
    this.sparkEmitter = emitter("fx:spark", DEPTH, {
      speed: { min: 0, max: 20 },
      scale: { start: 0.4, end: 0 },
      alpha: { start: 1, end: 0 },
      rotate: { min: 0, max: 90 },
      lifespan: 600,
      blendMode: ADD,
    });
    this.burstEmitter = emitter("fx:spark", DEPTH + 1, {
      speed: { min: 60, max: 260 },
      scale: { start: 0.5, end: 0 },
      alpha: { start: 1, end: 0.2 },
      rotate: { start: 0, end: 200 },
      lifespan: { min: 350, max: 750 },
      gravityY: 160,
      blendMode: ADD,
    });
    this.smokeEmitter = emitter("fx:smoke", DEPTH + 0.5, {
      speed: { min: 20, max: 120 },
      scale: { start: 0.7, end: 2 },
      alpha: { start: 0.55, end: 0 },
      rotate: { min: 0, max: 360 },
      tint: [0x6b625c, 0x4a423d, 0x857a70],
      lifespan: { min: 600, max: 1100 },
      gravityY: -70,
    });
    this.fireEmitter = emitter("fx:glow", DEPTH + 1, {
      speed: { min: 60, max: 330 },
      scale: { start: 0.85, end: 0 },
      alpha: { start: 0.95, end: 0 },
      tint: [0xffeb3b, 0xffa726, 0xff7043, 0xffffff],
      lifespan: { min: 260, max: 620 },
      blendMode: ADD,
    });
  }

  private get full(): boolean {
    return this.settings.effects === "full";
  }

  /** Dirt puff, e.g. when the hook grabs something. */
  dust(x: number, y: number, tint = 0xc8a27a, count = 10): void {
    this.dustEmitter.setParticleTint(tint);
    this.dustEmitter.explode(this.count(Math.ceil(count * 0.6)), x, y);
    this.chips(x, y, tint, Math.ceil(count * 0.5));
  }

  /** Bits of rock flying up and falling. */
  chips(x: number, y: number, tint: number, count: number): void {
    this.chipEmitter.setParticleTint(tint);
    this.chipEmitter.explode(this.count(count), x, y);
  }

  /**
   * A rock breaks: it swells for a blink, then its four pieces fly apart (away from `from`, the nearest rock first)
   * and drop. The sprite is used up. (No flash and no shaking: Blasting Cap does this on every throw.)
   */
  breakApart(sprite: Phaser.GameObjects.Image, from: { x: number; y: number } = sprite): void {
    const { tweens } = this.scene;
    tweens.killTweensOf(sprite);
    const [dx, dy] = [sprite.x - from.x, sprite.y - from.y];
    const far = Math.hypot(dx, dy);
    tweens.add({ targets: sprite, scaleX: sprite.scaleX * 1.08, scaleY: sprite.scaleY * 1.08, duration: 60 });
    this.scene.time.delayedCall(Math.min(130, 50 + far * 0.6), () => {
      if (!sprite.active) return;
      this.dust(sprite.x, sprite.y, 0x9e9e9e, 8);
      const push = far > 1 ? 60 / far : 0;
      const [w, h] = [sprite.width, sprite.height];
      const [cutX, cutY] = [0.42 + Math.random() * 0.16, 0.42 + Math.random() * 0.16];
      for (const [left, right] of [[0, cutX], [cutX, 1]]) {
        for (const [top, bottom] of [[0, cutY], [cutY, 1]]) {
          const [ox, oy] = [(left + right) / 2, (top + bottom) / 2];
          const [px, py] = [(ox - 0.5) * sprite.displayWidth, (oy - 0.5) * sprite.displayHeight];
          const [c, s] = [Math.cos(sprite.rotation), Math.sin(sprite.rotation)];
          const [outX, outY] = [px * c - py * s, px * s + py * c];
          const [x, y, turn] = [sprite.x + outX, sprite.y + outY, sprite.rotation];
          const piece = this.scene.add
            .image(x, y, sprite.texture.key, sprite.frame.name)
            .setCrop(left * w, top * h, (right - left) * w, (bottom - top) * h)
            .setOrigin(ox, oy)
            .setScale(sprite.scaleX, sprite.scaleY)
            .setRotation(turn)
            .setDepth(sprite.depth + 0.5);
          const [vx, vy] = [outX * 1.9 + dx * push + (Math.random() - 0.5) * 24, outY * 1.5 + dy * push * 0.6 - 46 - Math.random() * 26];
          const spin = (Math.random() - 0.5) * 3.4;
          tweens.addCounter({
            from: 0,
            to: 1,
            duration: 560 + Math.random() * 120,
            onUpdate: (tween) => {
              const k = tween.getValue() ?? 1;
              piece.setPosition(x + vx * k, y + vy * k + 150 * k * k).setRotation(turn + spin * k).setAlpha(Math.min(1, (1 - k) * 2.6));
            },
            onComplete: () => piece.destroy(),
          });
        }
      }
      sprite.destroy();
    });
  }

  /** A single twinkle on treasure. */
  sparkle(x: number, y: number, tint = 0xffffff): void {
    this.sparkEmitter.setParticleTint(tint);
    this.sparkEmitter.explode(1, x, y);
  }

  /** Stars flying out: treasure caught, a crystal breaking, a critical payout. */
  burst(x: number, y: number, tint: number, count = 10): void {
    this.burstEmitter.setParticleTint(tint);
    this.burstEmitter.explode(this.count(count), x, y);
  }

  /** Something burned up: sparks and drops of fire fly off it, and smoke rises. */
  embers(x: number, y: number, radius: number): void {
    this.fireEmitter.explode(this.count(Math.round(6 + radius / 4)), x, y);
    this.burst(x, y, 0xffb347, Math.round(8 + radius / 4));
    this.smokeEmitter.explode(this.count(Math.round(radius / 12)), x, y - radius * 0.4);
  }

  /** A spark off a burning fuse. */
  fuse(x: number, y: number): void {
    this.fireEmitter.explode(1, x, y);
  }

  /** A ring growing (or closing) around a spot. */
  ring(x: number, y: number, from: number, to: number, tint: number, ms = 360, alpha = 0.9): void {
    const ring = this.scene.add.image(x, y, "fx:ring").setDepth(DEPTH + 2).setBlendMode(ADD).setTint(tint).setAlpha(alpha).setScale(from / 60);
    this.scene.tweens.add({ targets: ring, scale: to / 60, alpha: 0, duration: ms, ease: "Cubic.out", onComplete: () => ring.destroy() });
  }

  /** A soft light that flares up and fades. */
  flare(x: number, y: number, radius: number, tint: number, ms = 260, alpha = 1): void {
    const flash = this.scene.add.image(x, y, "fx:glow").setDepth(DEPTH + 2).setBlendMode(ADD).setTint(tint).setAlpha(alpha).setScale((radius / 32) * 0.6);
    this.scene.tweens.add({ targets: flash, scale: radius / 32, alpha: 0, duration: ms, onComplete: () => flash.destroy() });
  }

  /** Light turning behind something worth looking at. */
  rays(x: number, y: number, radius: number, tint: number, ms = 1100, depth = 34): void {
    const rays = this.scene.add.image(x, y, "fx:rays").setDepth(depth).setBlendMode(ADD).setTint(tint).setAlpha(0).setScale((radius / 128) * 0.4);
    this.scene.tweens.add({ targets: rays, scale: radius / 128, duration: 300, ease: "Back.out" });
    this.scene.tweens.add({ targets: rays, angle: 70, duration: ms, onComplete: () => rays.destroy() });
    this.scene.tweens.add({ targets: rays, alpha: { from: 0, to: 0.75 }, duration: 160, hold: Math.max(0, ms - 560), yoyo: true });
  }

  /** Flash, fireball, smoke, flying rock, a shockwave as far as the blast reaches, and a scorched patch. */
  explosion(x: number, y: number, radius: number): void {
    if (this.grand) this.fireworks(x, y, radius);
    const scorch = this.scene.add.image(x, y, "fx:smoke").setTint(0x100603).setDepth(0.5).setScale(radius / 38).setAlpha(0.5);
    this.scene.tweens.add({ targets: scorch, alpha: 0, delay: 900, duration: 1600, onComplete: () => scorch.destroy() });
    this.flare(x, y, radius * 1.7, 0xffe0a0, 300);
    this.flare(x, y, radius * 0.8, 0xffffff, 160);
    this.ring(x, y, radius * 0.25, radius, 0xffc47a, 430, 1);
    this.ring(x, y, radius * 0.2, radius * 0.9, 0xffffff, 330, 1);
    // The fireball: puffs that boil outward, from yellow through red to soot
    const puffs = this.count(Math.round(9 + radius / 14));
    for (let i = 0; i < puffs; i++) {
      const a = (i / puffs) * Math.PI * 2 + Math.random() * 0.7;
      const d = radius * (0.12 + Math.random() * 0.6);
      const puff = this.scene.add.image(x, y, "fx:smoke").setDepth(DEPTH + 0.8).setTint(0xffd76a).setScale(radius / 170).setAngle(Math.random() * 360);
      const size = (radius / 90) * (0.55 + Math.random() * 0.6);
      const ms = 620 + Math.random() * 420;
      this.scene.tweens.add({ targets: puff, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d - 14, scale: size, angle: "+=90", duration: ms, ease: "Quart.out", onComplete: () => puff.destroy() });
      this.scene.tweens.add({ targets: puff, alpha: 0, delay: ms * 0.45, duration: ms * 0.55 });
      this.scene.tweens.addCounter({
        from: 0,
        to: 1,
        duration: ms * 0.75,
        onUpdate: (t) => puff.active && puff.setTint(fireColor(t.getValue() ?? 1)),
      });
    }
    this.fireEmitter.explode(this.count(Math.round(14 + radius / 5)), x, y);
    this.smokeEmitter.explode(this.count(7), x, y);
    this.chips(x, y, 0x9a7a5c, Math.round(8 + radius / 16));
    this.shake(220, 0.007);
    sound.explosion();
  }

  /** Golden streaks that arc out of a blast and rain down, and a second ring of fire behind the first. */
  private fireworks(x: number, y: number, radius: number): void {
    const streaks = this.count(16);
    for (let i = 0; i < streaks; i++) {
      const a = (i / streaks) * Math.PI * 2 + Math.random() * 0.3;
      const speed = radius * (2.1 + Math.random() * 1.1);
      const spark = this.scene.add.image(x, y, "fx:glow").setDepth(DEPTH + 1.5).setBlendMode(ADD).setTint(i % 3 ? 0xffc04a : 0xfff2b0);
      const ms = 700 + Math.random() * 350;
      this.scene.tweens.addCounter({
        from: 0,
        to: 1,
        duration: ms,
        onUpdate: (tween) => {
          const t = tween.getValue() ?? 1;
          const far = speed * 0.5 * (1 - (1 - t) ** 3);
          const vx = Math.cos(a) * speed * (1 - t) ** 2;
          const vy = Math.sin(a) * speed * (1 - t) ** 2 + 150 * t;
          spark.setPosition(x + Math.cos(a) * far, y + Math.sin(a) * far + 75 * t * t).setRotation(Math.atan2(vy, vx)).setScale(0.18 + 0.75 * (1 - t), 0.12 * (1.4 - t)).setAlpha(Math.min(1, (1 - t) * 2));
        },
        onComplete: () => spark.destroy(),
      });
    }
    this.scene.time.delayedCall(110, () => this.ring(x, y, radius * 0.4, radius * 1.25, 0xff9a3a, 480, 0.8));
  }

  /**
   * A light blast for effects that fire on every grab (Blasting Cap): a thin ring that shows the
   * radius, a few sparks and a quiet pop. No screen shake and no big flash, so it doesn't get
   * tiring when it repeats.
   */
  minorExplosion(x: number, y: number, radius: number): void {
    this.ring(x, y, radius * 0.3, radius, 0xffcc80, 300, 0.55);
    this.fireEmitter.explode(this.count(5), x, y);
    this.dust(x, y, 0x8d6e63, 6);
    sound.pop();
  }

  /** Camera shake, unless the player turned it off. */
  shake(ms: number, intensity: number): void {
    const camera = this.scene.cameras.main;
    if (this.settings.screenShake) camera.shake(ms, intensity / camera.zoom);
  }

  /** Particle count after the "reduced effects" setting. */
  private count(n: number): number {
    return this.full ? n : Math.max(1, Math.round(n * 0.35));
  }

  /** Coins spin out of (x, y) and curve over to the HUD; `onArrive` runs when the first one lands. */
  coins(x: number, y: number, to: { x: number; y: number }, count: number, onArrive: () => void): void {
    let arrived = false;
    for (let i = 0; i < count; i++) {
      const coin = this.scene.add.image(x, y, "fx:coin").setScale(0).setDepth(40);
      // First a little toss, then the long pull home
      const toss = { x: x + (Math.random() - 0.5) * 110, y: y - 25 - Math.random() * 55 };
      const curve = new Phaser.Curves.CubicBezier(new Phaser.Math.Vector2(x, y), new Phaser.Math.Vector2(toss.x, toss.y - 30), new Phaser.Math.Vector2((toss.x + to.x) / 2, Math.min(toss.y, to.y) - 40 + Math.random() * 90), new Phaser.Math.Vector2(to.x, to.y));
      const point = new Phaser.Math.Vector2();
      const spin = Math.random() * 6;
      this.scene.tweens.addCounter({
        from: 0,
        to: 1,
        delay: i * 45,
        duration: 640,
        ease: "Sine.in",
        onUpdate: (tween) => {
          const t = tween.getValue() ?? 1;
          curve.getPoint(t, point);
          const size = 0.42 * Math.min(1, t * 9);
          coin.setPosition(point.x, point.y).setScale(size * (0.25 + 0.75 * Math.abs(Math.cos(spin + t * 11))), size);
        },
        onComplete: () => {
          coin.destroy();
          this.sparkle(to.x + (Math.random() - 0.5) * 20, to.y + (Math.random() - 0.5) * 20);
          if (!arrived) {
            arrived = true;
            onArrive();
          }
        },
      });
    }
  }
}

/** Fire cooling down: white-yellow, orange, red, soot. */
function fireColor(t: number): number {
  const stops = [
    [255, 236, 160],
    [255, 160, 50],
    [214, 84, 34],
    [128, 112, 102],
  ];
  const at = Math.min(2.999, Math.max(0, t) * 3);
  const i = Math.floor(at);
  const mix = (c: number) => Math.round(stops[i][c] + (stops[i + 1][c] - stops[i][c]) * (at - i));
  return (mix(0) << 16) | (mix(1) << 8) | mix(2);
}
