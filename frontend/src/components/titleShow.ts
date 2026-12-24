import type Phaser from "phaser";
import { ART_SCALE } from "../art/canvas";
import { PIECES, paintHooks, pieceKey } from "../art/hookArt";
import { logoTexture, rockImage } from "../art/logo";
import { Miner } from "./miner";
import { samples } from "./rope";
import { SpritePool } from "./spritePool";

/** The rock goes up this far, and how long hauling, holding on and slipping back take, seconds. */
const LIFT = 26;
const HAUL = 2.6;
const HOLD = 0.7;
const SLIP = 0.45;
const REST = 1.1;
/** The drum's axle above the ground (as in the game). */
const AXLE = 26;

/** The title: gold letters, and the miner on the surface forever hauling at the rock in the middle of the name. */
export class TitleShow {
  private readonly miner: Miner;
  private readonly rope: SpritePool;
  private readonly rock: { image: Phaser.GameObjects.Image; top: number } | null;
  private readonly home: { x: number; y: number };
  private readonly winch: { x: number; y: number };
  private time = HAUL + HOLD + SLIP;
  private slipped = false;

  /** `ground`: height of the surface; `y`: the logo's middle. */
  constructor(scene: Phaser.Scene, x: number, y: number, ground: number) {
    for (const step of paintHooks(scene)) void step;
    const logo = logoTexture(scene);
    this.home = { x: x + (logo.rock?.x ?? 0), y: y + (logo.rock?.y ?? 0) };
    this.winch = { x: this.home.x, y: ground - AXLE };
    this.miner = new Miner(scene, this.winch.x, this.winch.y, ground);
    this.rope = new SpritePool(scene, 9.05);
    scene.add.image(x, y, logo.key).setScale(logo.width / scene.textures.get(logo.key).getSourceImage().width).setDepth(12);
    this.rock = logo.rock ? rockImage(scene) : null;
    this.rock?.image.setDepth(12.5);
    const update = (_t: number, ms: number) => this.update(Math.min(50, ms) / 1000);
    scene.events.on("update", update);
    scene.events.once("shutdown", () => scene.events.off("update", update));
    this.update(0);
  }

  private update(dt: number): void {
    this.time = (this.time + dt) % (HAUL + HOLD + SLIP + REST);
    const t = this.time;
    const hauling = t < HAUL;
    // Up in heaves, one per turn of the crank; then it slips through their hands
    const heave = (k: number) => (k * 3 - Math.sin(k * 3 * Math.PI * 2) / (Math.PI * 2)) / 3;
    const slip = Math.min(1, Math.max(0, (t - HAUL - HOLD) / SLIP));
    const lift = LIFT * (hauling ? heave(t / HAUL) : 1 - slip * slip);
    const swing = Math.sin(t * 5) * 0.03 * (hauling ? 1 : Math.exp(-Math.max(0, t - HAUL - HOLD - SLIP) * 2));
    const { image, top } = this.rock ?? { image: null, top: 0 };
    const at = { x: this.home.x, y: this.home.y - lift + (slip >= 1 ? Math.sin((t - HAUL - HOLD - SLIP) * 22) * 3 * Math.exp(-(t - HAUL - HOLD - SLIP) * 7) : 0) };
    image?.setPosition(at.x + swing * 60, at.y).setRotation(swing);
    if (slip > 0 && !this.slipped) this.miner.flinch();
    this.slipped = slip > 0;
    this.miner.update(dt, slip > 0 && slip < 1 ? "shooting" : hauling ? "reeling" : "swinging", hauling ? 0.62 : 0, at);

    this.rope.begin();
    if (image) {
      const end = { x: at.x + swing * 60 + Math.sin(swing) * top, y: at.y - top };
      for (const s of samples([this.winch, end], PIECES.rope.step)) this.rope.put(pieceKey("rope"), s.x, s.y, s.heading - Math.PI / 2, 1.35 / ART_SCALE, 1 / ART_SCALE);
    }
    this.rope.end();
  }
}
