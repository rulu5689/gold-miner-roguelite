import Phaser from "phaser";
import { sound } from "../audio/sound";

const DEPTH = 15;

/** What the effects need from the player's settings (read live, so changes apply at once). */
export interface EffectSettings {
  screenShake: boolean;
  effects: "full" | "reduced";
}

/** Particle effects shared by the game scene. Textures come from art/textures.ts (effectTextures). */
export class Effects {
  private dustEmitter: Phaser.GameObjects.Particles.ParticleEmitter;
  private sparkEmitter: Phaser.GameObjects.Particles.ParticleEmitter;
  private fireEmitter: Phaser.GameObjects.Particles.ParticleEmitter;

  constructor(
    private scene: Phaser.Scene,
    private settings: EffectSettings = { screenShake: true, effects: "full" },
  ) {
    this.dustEmitter = scene.add.particles(0, 0, "fx:dust", {
      emitting: false,
      speed: { min: 40, max: 160 },
      angle: { min: 0, max: 360 },
      scale: { start: 0.7, end: 0 },
      alpha: { start: 0.65, end: 0 },
      lifespan: { min: 350, max: 650 },
      gravityY: 120,
    }).setDepth(DEPTH);
    this.sparkEmitter = scene.add.particles(0, 0, "fx:spark", {
      emitting: false,
      speed: { min: 0, max: 20 },
      scale: { start: 0.55, end: 0 },
      alpha: { start: 1, end: 0 },
      rotate: { min: 0, max: 90 },
      lifespan: 600,
      blendMode: Phaser.BlendModes.ADD,
    }).setDepth(DEPTH);
    this.fireEmitter = scene.add.particles(0, 0, "fx:dust", {
      emitting: false,
      speed: { min: 80, max: 340 },
      angle: { min: 0, max: 360 },
      scale: { start: 1.3, end: 0 },
      alpha: { start: 0.9, end: 0 },
      tint: [0xffeb3b, 0xffa726, 0xff7043, 0xffffff],
      lifespan: { min: 300, max: 700 },
      blendMode: Phaser.BlendModes.ADD,
    }).setDepth(DEPTH + 1);
  }

  /** Dirt puff, e.g. when the hook grabs something. */
  dust(x: number, y: number, tint = 0xc8a27a, count = 10): void {
    this.dustEmitter.setParticleTint(tint);
    this.dustEmitter.explode(this.count(count), x, y);
  }

  /** A single twinkle on treasure. */
  sparkle(x: number, y: number): void {
    this.sparkEmitter.explode(1, x, y);
  }

  /** Flash, fire, smoke and a shockwave ring. */
  explosion(x: number, y: number, radius: number): void {
    const flash = this.scene.add.circle(x, y, radius * 0.6, 0xfff3c4, 0.9).setDepth(DEPTH + 2).setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({ targets: flash, scale: 1.8, alpha: 0, duration: 260, onComplete: () => flash.destroy() });
    const ring = this.scene.add.circle(x, y, radius, 0, 0).setStrokeStyle(4, 0xffcc80, 0.9).setDepth(DEPTH + 2).setScale(0.2);
    this.scene.tweens.add({ targets: ring, scale: 1, alpha: 0, duration: 420, ease: "Cubic.out", onComplete: () => ring.destroy() });
    this.fireEmitter.explode(this.count(Math.round(18 + radius / 4)), x, y);
    this.dust(x, y, 0x5d4037, 16);
    this.shake(220, 0.007);
    sound.explosion();
  }

  /**
   * A light blast for effects that fire on every grab (Blasting Cap): a thin ring that shows the
   * radius, a few sparks and a quiet pop. No screen shake and no big flash, so it doesn't get
   * tiring when it repeats.
   */
  minorExplosion(x: number, y: number, radius: number): void {
    const ring = this.scene.add.circle(x, y, radius, 0, 0).setStrokeStyle(2, 0xffcc80, 0.6).setDepth(DEPTH + 2).setScale(0.3);
    this.scene.tweens.add({ targets: ring, scale: 1, alpha: 0, duration: 300, ease: "Cubic.out", onComplete: () => ring.destroy() });
    this.fireEmitter.explode(this.count(6), x, y);
    this.dust(x, y, 0x5d4037, 6);
    sound.pop();
  }

  /** Camera shake, unless the player turned it off. */
  shake(ms: number, intensity: number): void {
    const camera = this.scene.cameras.main;
    if (this.settings.screenShake) camera.shake(ms, intensity / camera.zoom);
  }

  /** Particle count after the "reduced effects" setting. */
  private count(n: number): number {
    return this.settings.effects === "reduced" ? Math.max(1, Math.round(n * 0.35)) : n;
  }

  /** Coins fly from (x, y) to the HUD; `onArrive` runs when the first one lands. */
  coins(x: number, y: number, to: { x: number; y: number }, count: number, onArrive: () => void): void {
    let arrived = false;
    for (let i = 0; i < count; i++) {
      const coin = this.scene.add.image(x + (Math.random() - 0.5) * 30, y, "fx:coin").setScale(0.55).setDepth(40);
      this.scene.tweens.add({
        targets: coin,
        x: to.x,
        y: to.y,
        scale: 0.45,
        delay: i * 55,
        duration: 520,
        ease: "Cubic.in",
        onComplete: () => {
          coin.destroy();
          if (!arrived) {
            arrived = true;
            onArrive();
          }
        },
      });
    }
  }
}
