import Phaser from "phaser";

/**
 * The astronaut and the grapple winch on the station deck. The spool spins with the cable (one way
 * when shooting, the other when reeling), and the astronaut's arm turns the crank while reeling.
 * (The class keeps its old name; it's the game's operator.)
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
    // Metal launch platform with hazard stripes, and two pylons holding the spool
    frame.fillStyle(0x3a4560).fillRoundedRect(x - 120, groundY - 8, 240, 14, 3);
    frame.fillStyle(0x8a97b0).fillRect(x - 120, groundY - 8, 240, 3);
    for (let k = 0; k < 10; k++) {
      frame.fillStyle(k % 2 ? 0x1c2233 : 0xffb300).fillRect(x - 100 + k * 20, groundY - 3, 20, 4);
    }
    for (const side of [-1, 1]) {
      frame.lineStyle(7, 0x56627d).lineBetween(x + side * 34, groundY - 6, x + side * 8, drumY);
      frame.lineStyle(2, 0xc9d3e4).lineBetween(x + side * 33, groundY - 8, x + side * 8, drumY - 1);
    }
    frame.fillStyle(0x80deea).fillCircle(x - 34, groundY - 9, 2.5).fillCircle(x + 34, groundY - 9, 2.5);
    frame.fillStyle(0x1c2233).fillCircle(x, drumY, 5);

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
    g.lineStyle(9, 0xe8edf5).lineBetween(shoulder.x, shoulder.y, elbow.x, elbow.y);
    g.lineStyle(7, 0xd0d8e6).lineBetween(elbow.x, elbow.y, handle.x, handle.y);
    g.fillStyle(0x8a97b0).fillCircle(handle.x, handle.y, 5);
  }

  private drawDrum(): void {
    const g = this.drum.clear();
    const r = this.drumR;
    g.fillStyle(0x2c3448).fillCircle(0, 0, r + 3);
    g.fillStyle(0x6b7894).fillCircle(0, 0, r);
    g.lineStyle(2, 0x1c2233);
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

  /** The astronaut, drawn around the feet at (0, 0): white suit, backpack, round helmet, cyan visor. */
  private drawMinerBody(): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    // Backpack (life support) behind the suit
    g.fillStyle(0xaab4c8).fillRoundedRect(-22, -56, 10, 26, 3);
    g.fillStyle(0x80deea).fillRect(-20, -50, 6, 2);
    // Boots and legs
    g.fillStyle(0x56627d).fillRoundedRect(-14, -6, 12, 7, 2).fillRoundedRect(2, -6, 12, 7, 2);
    g.fillStyle(0xdfe5ef).fillRoundedRect(-12, -27, 10, 22, 3).fillRoundedRect(2, -27, 10, 22, 3);
    g.fillStyle(0xb7c1d3).fillRect(-12, -14, 10, 3).fillRect(2, -14, 10, 3);
    // Suit torso with a chest panel and an orange mission patch
    g.fillStyle(0xeef2f8).fillRoundedRect(-15, -55, 30, 31, 7);
    g.fillStyle(0x3a4560).fillRoundedRect(-8, -46, 16, 10, 2);
    g.fillStyle(0x80deea).fillRect(-6, -44, 4, 2).fillStyle(0xff7043).fillRect(0, -44, 4, 2);
    g.fillStyle(0xff8a3d).fillCircle(10, -50, 3);
    // Back arm (resting)
    g.lineStyle(8, 0xdfe5ef).lineBetween(-13, -50, -17, -33);
    g.fillStyle(0x8a97b0).fillCircle(-17, -31, 4);
    // Helmet: white shell, cyan visor with a reflection, a small lamp
    g.fillStyle(0xeef2f8).fillCircle(0, -67, 13);
    g.lineStyle(2, 0xb7c1d3).strokeCircle(0, -67, 13);
    g.fillStyle(0x1f5f7a).fillEllipse(3, -67, 18, 13);
    g.fillStyle(0x4dd0e1, 0.85).fillEllipse(4, -68, 15, 10);
    g.fillStyle(0xffffff, 0.75).fillEllipse(8, -71, 5, 3);
    g.fillStyle(0xfff59d).fillCircle(-9, -77, 2.5);
    g.fillStyle(0xfff59d, 0.2).fillTriangle(-9, -77, 14, -92, 22, -78);
    return g;
  }
}
