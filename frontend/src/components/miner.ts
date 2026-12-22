import Phaser from "phaser";

/**
 * The miner and the winch. The drum spins with the rope (one way when shooting, the other when
 * reeling), and the miner's arm turns the crank while reeling.
 */
export class Miner {
  private drum: Phaser.GameObjects.Graphics;
  private arm: Phaser.GameObjects.Graphics;
  private body: Phaser.GameObjects.Container;
  private drumAngle = 0;
  private time = 0;
  /** Extra offsets driven by tweens: a hop when cheering, a shake when flinching. */
  private hop = { y: 0 };
  private shake = { x: 0 };
  private readonly drumR = 17;

  constructor(
    private scene: Phaser.Scene,
    private readonly x: number,
    private readonly drumY: number,
    groundY: number,
  ) {
    const frame = scene.add.graphics().setDepth(8);
    // Wooden platform and A-frame posts holding the drum
    frame.fillStyle(0x5d3a1a).fillRoundedRect(x - 120, groundY - 6, 240, 12, 3);
    frame.fillStyle(0x7b4f27).fillRect(x - 120, groundY - 6, 240, 4);
    for (const side of [-1, 1]) {
      frame.lineStyle(7, 0x4e3015).lineBetween(x + side * 34, groundY - 4, x + side * 8, drumY);
      frame.lineStyle(3, 0x8b5e34).lineBetween(x + side * 33, groundY - 6, x + side * 8, drumY - 1);
    }
    frame.fillStyle(0x3b2410).fillCircle(x, drumY, 5);

    this.drum = scene.add.graphics({ x, y: drumY }).setDepth(9);
    this.drawDrum();

    this.body = scene.add.container(x - 54, groundY).setDepth(9);
    this.body.add(this.drawMinerBody());
    this.arm = scene.add.graphics().setDepth(10);
    this.update(0, "swinging");
  }

  /** A happy hop (big haul, trinket). */
  cheer(): void {
    this.scene.tweens.add({ targets: this.hop, y: 14, duration: 140, yoyo: true, repeat: 1, ease: "Quad.out" });
  }

  /** A startled jolt (snake bite). */
  flinch(): void {
    this.scene.tweens.add({ targets: this.shake, x: { from: -5, to: 5 }, duration: 50, yoyo: true, repeat: 3, onComplete: () => (this.shake.x = 0) });
  }

  /**
   * Call every frame with the hook's state. `strain` (0..1) is how heavy the load is: the crank
   * turns slower and the miner heaves harder.
   */
  update(dt: number, state: "swinging" | "shooting" | "reeling", strain = 0): void {
    this.time += dt;
    if (state === "shooting") this.drumAngle += dt * 9;
    if (state === "reeling") this.drumAngle -= dt * 7 * (1 - 0.7 * strain);
    this.drum.setRotation(this.drumAngle);

    // Idle bob; heaving on the crank while reeling (bigger, slower heaves for heavy loads)
    const bob = state === "reeling" ? Math.sin(this.time * (14 - 7 * strain)) * (1.5 + 3 * strain) : Math.sin(this.time * 2.5) * 1;
    this.body.setY(this.drumY + 26 + bob - this.hop.y);
    this.body.setX(this.x - 54 + this.shake.x);
    this.body.setRotation(-0.12 * strain);

    // Arm from the shoulder to the crank handle on the drum
    const handle = { x: this.x + Math.cos(this.drumAngle) * (this.drumR + 6), y: this.drumY + Math.sin(this.drumAngle) * (this.drumR + 6) };
    const shoulder = { x: this.x - 46, y: this.body.y - 46 };
    const elbow = { x: (shoulder.x + handle.x) / 2 - 2, y: Math.max(shoulder.y, handle.y) + 6 };
    const g = this.arm.clear();
    g.lineStyle(9, 0xc62828).lineBetween(shoulder.x, shoulder.y, elbow.x, elbow.y);
    g.lineStyle(7, 0xf1c27d).lineBetween(elbow.x, elbow.y, handle.x, handle.y);
    g.fillStyle(0xf1c27d).fillCircle(handle.x, handle.y, 5);
  }

  private drawDrum(): void {
    const g = this.drum.clear();
    const r = this.drumR;
    g.fillStyle(0x6d4321).fillCircle(0, 0, r + 3);
    g.fillStyle(0x9c6a35).fillCircle(0, 0, r);
    g.lineStyle(2, 0x4e2f12);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.lineBetween(0, 0, Math.cos(a) * r, Math.sin(a) * r);
    }
    g.lineStyle(3, 0xb0bec5).strokeCircle(0, 0, r + 2);
    g.fillStyle(0x455a64).fillCircle(0, 0, 4);
    // Crank arm on the drum
    g.lineStyle(4, 0x78909c).lineBetween(0, 0, r + 6, 0);
    g.fillStyle(0x37474f).fillCircle(r + 6, 0, 3);
  }

  /** Miner drawn around his feet at (0, 0). */
  private drawMinerBody(): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    // Boots and legs
    g.fillStyle(0x3e2723).fillRoundedRect(-14, -6, 12, 7, 2).fillRoundedRect(2, -6, 12, 7, 2);
    g.fillStyle(0x283593).fillRect(-12, -26, 9, 21).fillRect(3, -26, 9, 21);
    // Shirt, overalls and straps
    g.fillStyle(0xc62828).fillRoundedRect(-15, -54, 30, 30, 6);
    g.fillStyle(0x303f9f).fillRoundedRect(-13, -40, 26, 18, 3);
    g.lineStyle(3, 0x303f9f).lineBetween(-9, -40, -6, -54).lineBetween(9, -40, 6, -54);
    g.fillStyle(0xffd54f).fillCircle(-7, -41, 1.8).fillCircle(7, -41, 1.8);
    // Back arm (resting)
    g.lineStyle(7, 0xc62828).lineBetween(-13, -50, -17, -34);
    g.fillStyle(0xf1c27d).fillCircle(-17, -32, 4);
    // Head, beard, eye and nose
    g.fillStyle(0xf1c27d).fillCircle(0, -64, 11);
    g.fillStyle(0x6d4c41).fillEllipse(2, -57, 18, 10);
    g.fillStyle(0x3e2723).fillCircle(5, -66, 1.6);
    g.fillStyle(0xe0a070).fillCircle(9, -62, 2.4);
    // Helmet with lamp
    g.fillStyle(0xffc107).fillEllipse(0, -72, 26, 13);
    g.fillStyle(0xffb300).fillRect(-14, -70, 28, 4);
    g.fillStyle(0xfff59d).fillCircle(9, -73, 3.5);
    g.fillStyle(0xfff59d, 0.25).fillTriangle(11, -73, 40, -84, 40, -62);
    return g;
  }
}
