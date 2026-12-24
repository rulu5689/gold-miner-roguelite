import type Phaser from "phaser";

/** Images that are laid out anew every frame (rope pieces, sparks): reused instead of created. */
export class SpritePool {
  private readonly images: Phaser.GameObjects.Image[] = [];
  private used = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly depth: number,
    private readonly blend: Phaser.BlendModes | "NORMAL" | "ADD" = "NORMAL",
  ) {}

  /** Start laying out a frame. */
  begin(): void {
    this.used = 0;
  }

  put(key: string, x: number, y: number, rotation: number, scaleX: number, scaleY = scaleX, alpha = 1, tint = 0xffffff): Phaser.GameObjects.Image {
    let image = this.images[this.used];
    if (!image) this.images.push((image = this.scene.add.image(0, 0, key).setDepth(this.depth).setBlendMode(this.blend)));
    this.used++;
    if (image.texture.key !== key) image.setTexture(key);
    return image.setOrigin(0.5).setFlipX(false).setPosition(x, y).setRotation(rotation).setScale(scaleX, scaleY).setAlpha(alpha).setTint(tint).setVisible(true);
  }

  /** Hide what this frame didn't use. */
  end(): void {
    for (let i = this.used; i < this.images.length; i++) this.images[i].setVisible(false);
  }
}
