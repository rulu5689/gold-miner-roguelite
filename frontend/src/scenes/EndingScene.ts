import Phaser from "phaser";
import type { GameApi } from "../api/game";
import { ART_SCALE } from "../art/canvas";
import { Effects } from "../art/effects";
import { CABIN, CHIMNEY, CRATE, DOOR, endingPart, LANTERN, MEADOW, MINE_MOUTH, paintEnding, RAILS, SIGN, SUN, WINDOW } from "../art/endingArt";
import { effectTextures, mineralTexture } from "../art/textures";
import { sound } from "../audio/sound";
import { CartRide } from "../components/cartRide";
import { MinerPuppet } from "../components/minerPuppet";
import { UI_HEIGHT, UI_WIDTH } from "../config";
import type { AchievementTracker } from "../game/achievements";
import { build, figures, rows, runsWon } from "../game/ending";
import type { SaveCodes } from "../game/saveCode";
import { storeSavedRun, type TallyData } from "../game/savedRun";
import type { BossInfo, Mineral, RunState } from "../game/types";
import { isDense, t } from "../i18n";
import { icon } from "../ui/icon";
import { MenuButton } from "../ui/menu";
import { textStyle, titleStyle, uiCamera } from "../ui/style";
import { forTouch } from "../ui/touch";
import { ask, leaveWith, nextScene, takeStep } from "./flow";

/** A won run. `preview`: just to look at (from Practice): nothing counts, and nothing is asked of the backend. */
export type EndingStart = RunState & { preview?: TallyData };

/** The cart stops here; the crates for the trophies stand along the way. */
const STOP = 950;
const CRATE_AT = (i: number) => 318 + i * 113;
const CRATE_Y = 618;
const TROPHY = 33;
/** These stick out of the circle that stands for their size. */
const SMALLER: Readonly<Record<string, number>> = { rex_skull: 0.68, snake_head: 0.92 };
/** What the dark does to colours. */
const NIGHT = Phaser.Display.Color.ValueToColor(0x4a4f8f);
const DAY = Phaser.Display.Color.ValueToColor(0xffffff);
/** Clicking while the cart comes in runs everything this much faster. */
const HURRY = 7;
const MIDDLE = UI_WIDTH / 2;
/** The hands on the cart's rim, and the hat up in the air (seen from between the feet). */
const HOLD = { near: { x: 28, y: -25 }, far: { x: 42, y: -24 } };
const HAT_UP = { x: 31, y: -66 };
const DEPTH = { night: 0.2, rocket: 0.5, land: 1, door: 1.5, crate: 2, trophy: 2.5, cart: 4, mouth: 5, walker: 5.5, dark: 6, words: 20 };

/** After the last boss: home through the evening with a cart full of gold, a trophy of every boss, the run in numbers, and one question. */
export class EndingScene extends Phaser.Scene {
  private run!: EndingStart;
  private cart!: CartRide;
  private effects!: Effects;
  private sky: Phaser.GameObjects.Image[] = [];
  private sun!: Phaser.GameObjects.Image;
  private door!: Phaser.GameObjects.Image;
  private walker: MinerPuppet | null = null;
  private layer!: Phaser.GameObjects.Container;
  private choices: Phaser.GameObjects.Container | null = null;
  /** Everything is there, and the question has been asked. */
  private asked = false;
  private chosen = false;

  constructor() {
    super("EndingScene");
  }

  create(run: EndingStart): void {
    this.run = run;
    this.asked = this.chosen = false;
    this.walker = null;
    this.choices = null;
    this.tweens.timeScale = this.time.timeScale = 1;
    uiCamera(this);
    effectTextures(this);
    paintEnding(this);
    this.effects = new Effects(this, this.tracker.profile.settings);
    const sky = endingPart(this, "sky", 0, 0, UI_WIDTH);
    this.sun = endingPart(this, "sun", SUN.x - SUN.r - 2, SUN.y - SUN.r - 2, SUN.r * 2 + 4);
    endingPart(this, "land", 0, 0, UI_WIDTH).setDepth(DEPTH.land);
    this.sky = [sky, this.sun];
    this.door = endingPart(this, "door", DOOR.x, DOOR.y, DOOR.w).setDepth(DEPTH.door);
    const sign = this.add.text(SIGN.x, SIGN.y, t("Home sweet hole"), textStyle(14, "#ffe9b8", { fontStyle: "bold", strokeThickness: 3 })).setOrigin(0.5).setDepth(DEPTH.door).setRotation(SIGN.tilt);
    sign.setScale(Math.min(1, (SIGN.w - 20) / sign.width));
    endingPart(this, "mouth", 0, 0, MINE_MOUTH + 50).setDepth(DEPTH.mouth);
    this.bosses.forEach((_, i) => endingPart(this, "crate", CRATE_AT(i) - CRATE.w / 2 - 4, CRATE_Y - CRATE.h - 4, CRATE.w + 8).setDepth(DEPTH.crate));
    this.layer = this.add.container(0, 0).setDepth(DEPTH.words);
    this.cart = new CartRide(this, this.minerals, 20, DEPTH.cart);
    Object.assign(this.cart.rider.pose, HOLD, { lean: -0.14, look: -0.06, mood: "joy" });
    this.cameras.main.fadeIn(600, 0, 0, 0);

    const hurry = () => {
      if (!this.asked) this.tweens.timeScale = this.time.timeScale = HURRY;
    };
    this.time.delayedCall(400, () => {
      this.input.on("pointerdown", hurry);
      this.input.keyboard?.on("keydown-SPACE", hurry);
    });
    this.events.once("shutdown", () => (this.tweens.timeScale = this.time.timeScale = 1));
    void this.comeHome();
  }

  update(_time: number, deltaMs: number): void {
    const dt = Math.min(0.05, deltaMs / 1000) * this.time.timeScale;
    this.cart.update(dt);
    this.walker?.update(dt);
  }

  private get tracker(): AchievementTracker {
    return this.registry.get("tracker") as AchievementTracker;
  }

  private get minerals(): Mineral[] {
    return this.registry.get("minerals") as Mineral[];
  }

  private get bosses(): BossInfo[] {
    return [...((this.registry.get("bosses") as BossInfo[] | undefined) ?? [])].filter((b) => b.levels.length > 0).sort((a, b) => a.levels[0] - b.levels[0]);
  }

  private wait(ms: number): Promise<void> {
    return new Promise((done) => this.time.delayedCall(ms, done));
  }

  private move(config: Phaser.Types.Tweens.TweenBuilderConfig): Promise<void> {
    return new Promise((done) => this.tweens.add({ ...config, onComplete: () => done() }));
  }

  /** Something flies from one place to another in an arc, `high` above the straight line. */
  private toss(thing: { x: number; y: number }, to: { x: number; y: number }, high: number, duration: number, onUpdate: (k: number) => void = () => {}): Promise<void> {
    const from = { x: thing.x, y: thing.y };
    const path = { k: 0 };
    const place = () => {
      thing.x = from.x + (to.x - from.x) * path.k;
      thing.y = from.y + (to.y - from.y) * path.k - high * 4 * path.k * (1 - path.k);
      onUpdate(path.k);
    };
    return this.move({ targets: path, k: 1, duration, onUpdate: place }).then(place);
  }

  // --- The way home ------------------------------------------------------------------------------

  private async comeHome(): Promise<void> {
    const { cart } = this;
    const { pose } = cart.rider;
    sound.homeward();
    await this.wait(350);
    sound.rolling(2.7);
    await this.move({ targets: cart, x: STOP, duration: 2700, ease: "Quad.out" });
    // The buffer
    sound.thud();
    cart.rattle();
    this.effects.dust(STOP + 100, RAILS - 8, 0xd9b48a, 14);
    pose.lean = 0.24;
    this.tweens.add({ targets: cart, tilt: 0.045, duration: 90, yoyo: true, ease: "Quad.out" });
    for (let i = 0; i < 5; i++) this.spill(i);
    await this.wait(260);
    Object.assign(pose, { lean: 0, near: HAT_UP, waved: 1, look: -0.1 });
    this.title();
    this.fireworks(3);
    await this.wait(700);
    for (const [i, boss] of this.bosses.entries()) {
      void this.trophy(boss, i);
      await this.wait(330);
    }
    await this.wait(450);
    Object.assign(pose, { near: HOLD.near, waved: 0, look: 0, mood: "calm" });
    await this.numbers();
    this.askForMore();
  }

  /** Gold rolls off the cart when it stops. */
  private spill(i: number): void {
    const gold = this.cart.spare(this.minerals, i % 3 ? "gold_small" : "gold_medium", i % 3 ? 9 : 13);
    if (!gold) return;
    gold.setDepth(DEPTH.cart + 0.1);
    const x = STOP + 128 + i * 21 - (i % 2) * 64;
    const y = RAILS + 13 + ((i * 37) % 22);
    void this.toss(gold, { x, y }, 34 + 12 * i, 420 + i * 50, () => (gold.rotation += 0.14)).then(() => {
      sound.pebble();
      return this.toss(gold, { x: x + 16, y }, 9, 190);
    });
  }

  private title(): void {
    sound.fanfare();
    const rays = this.add.image(MIDDLE, 84, "fx:rays").setBlendMode("ADD").setTint(0xffc46a).setAlpha(0).setScale(0.5);
    this.tweens.add({ targets: rays, alpha: 0.5, scale: 2.5, duration: 600, ease: "Cubic.out" });
    this.tweens.add({ targets: rays, angle: 360, duration: 30000, repeat: -1 });
    const words = this.add.text(MIDDLE, 82, t("You made it!"), titleStyle(82)).setOrigin(0.5).setScale(0.3).setAlpha(0);
    this.tweens.add({ targets: words, scale: 1, alpha: 1, duration: 420, ease: "Back.out" });
    const sub = this.add.text(MIDDLE, 146, t("{levels} levels, {bosses} bosses, one very tired miner.", { levels: this.run.level - 1, bosses: this.bosses.length }), textStyle(22, "#ffe9c4")).setOrigin(0.5).setAlpha(0);
    this.tweens.add({ targets: sub, alpha: 1, delay: 350, duration: 300 });
    this.layer.add([rays, words, sub]);
  }

  private fireworks(count: number): void {
    const few = this.tracker.profile.settings.effects === "reduced";
    for (let i = 0; i < (few ? 1 : count); i++) this.time.delayedCall(i * 420, () => void this.firework());
  }

  private async firework(): Promise<void> {
    const side = Math.random() < 0.5 ? 0 : 1;
    const to = { x: side ? 1010 + Math.random() * 330 : 90 + Math.random() * 330, y: 90 + Math.random() * 170 };
    const rocket = this.add.image(to.x - 50 + Math.random() * 100, MEADOW - 20, "fx:spark").setTint(0xffe0a0).setBlendMode("ADD").setScale(0.5).setDepth(DEPTH.rocket);
    await this.move({ targets: rocket, x: to.x, y: to.y, duration: 620, ease: "Cubic.out", onUpdate: () => Math.random() < 0.5 && this.effects.sparkle(rocket.x, rocket.y, 0xffb060) });
    rocket.destroy();
    const tint = Phaser.Utils.Array.GetRandom([0xffd54f, 0xff8a65, 0x80deea, 0xce93d8, 0xa5d6a7]);
    this.effects.flare(to.x, to.y, 90, tint, 320, 0.9);
    this.effects.ring(to.x, to.y, 8, 90, tint, 480, 0.6);
    this.effects.burst(to.x, to.y, tint, 26);
    this.effects.burst(to.x, to.y, 0xffffff, 8);
    sound.pop();
  }

  /** What's left of a boss goes on its crate. */
  private async trophy(boss: BossInfo, i: number): Promise<void> {
    const mineral = this.minerals.find((m) => m.id === boss.heart);
    const size = TROPHY * (SMALLER[boss.heart] ?? 1);
    const at = { x: CRATE_AT(i), y: CRATE_Y - CRATE.h - size + 3 };
    if (mineral) {
      const scale = size / mineral.radius / ART_SCALE;
      const won = this.add.image(STOP - 30, RAILS - 150, mineralTexture(this, mineral)).setScale(scale * 0.6).setDepth(DEPTH.mouth + 0.1);
      await this.toss(won, at, 120, 560, (k) => won.setRotation((1 - k) * -7).setScale(scale * (0.6 + 0.4 * k)));
      won.setDepth(DEPTH.trophy).setRotation(0);
      this.tweens.add({ targets: won, scaleY: scale * 0.8, y: at.y + size * 0.2, duration: 70, yoyo: true, ease: "Quad.out" });
    }
    sound.stomp();
    this.effects.dust(at.x, CRATE_Y - CRATE.h, 0xe2bd8e, 8);
    const name = this.add.text(at.x, CRATE_Y - CRATE.h / 2, boss.name, textStyle(15, "#fff0cf", { fontStyle: "bold", align: "center", strokeThickness: 4, lineSpacing: -3, ...(!isDense && { wordWrap: { width: CRATE.w - 4 } }) })).setOrigin(0.5).setDepth(DEPTH.trophy).setAlpha(0);
    name.setScale(Math.min(1, (CRATE.w + 14) / name.width));
    this.tweens.add({ targets: name, alpha: 1, duration: 200 });
  }

  /** The run in numbers, and everything it was played with. */
  private async numbers(): Promise<void> {
    const { money, biggestHaul, throws, treasure } = figures(this.run, this.run.preview ?? this.tracker.tallies().run_tally);
    const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
    const shown: [label: string, value: number, unit: string][] = [[t("Money"), money, "$"], [t("Biggest haul"), biggestHaul, "$"], [t("Throws"), throws, ""], [t("Treasures"), treasure, ""]];
    shown.forEach(([label, value, unit], i) => {
      const x = MIDDLE + (i - 1.5) * 206;
      const number = this.add.text(x, 198, `${unit}0`, textStyle(36, "#ffe082", { fontStyle: "bold" })).setOrigin(0.5);
      const name = this.add.text(x, 229, label, textStyle(17, "#ffe9c4")).setOrigin(0.5);
      this.layer.add([number, name]);
      for (const part of [number, name]) this.tweens.add({ targets: part.setAlpha(0), alpha: 1, delay: i * 90, duration: 220 });
      const count = { n: 0 };
      this.tweens.add({ targets: count, n: value, delay: i * 90, duration: 800, ease: "Cubic.out", onUpdate: () => number.setText(`${unit}${fmt(count.n)}`), onComplete: () => number.setText(`${unit}${fmt(value)}`) });
    });
    const size = forTouch(38, 34);
    let n = 0;
    rows(build(this.run), 22).forEach((row, r) =>
      row.forEach((id, i) => {
        const sign = icon(this, id, MIDDLE + (i - (row.length - 1) / 2) * (size + 8), 276 + r * (size + 8), size);
        const { scale } = sign;
        this.layer.add(sign);
        this.tweens.add({ targets: sign.setScale(0), scale, delay: 350 + 28 * n++, duration: 200, ease: "Back.out" });
      }),
    );
    for (let k = 0; k < 6; k++) this.time.delayedCall(k * 110, () => sound.coin(60 + k * 40));
    await this.wait(700 + 28 * n);
  }

  // --- Go home, or one more rock? ------------------------------------------------------------------

  private askForMore(): void {
    this.asked = true;
    this.tweens.timeScale = this.time.timeScale = 1;
    const box = (this.choices = this.add.container(0, 0).setDepth(DEPTH.words));
    const [w, h] = [350, forTouch(74, 60)];
    const y = UI_HEIGHT - 46 - h;
    const option = (x: number, key: string, label: string, note: string, left: boolean, choose: () => void) => {
      const button: MenuButton = new MenuButton(this, box, x, y, w, h, forTouch(label, `${label}  (${key})`), () => void (!this.chosen && choose()), 27);
      const words = this.add.text(x + w / 2, y + h + 18, note, textStyle(17, "#ffe9c4")).setOrigin(0.5);
      box.add(words.setScale(Math.min(1, w / words.width)));
      button.zone.on("pointerover", () => {
        button.setFocus(true);
        if (!this.chosen) this.face(left);
      });
      button.zone.on("pointerout", () => button.setFocus(false));
      this.input.keyboard?.on(`keydown-${key}`, () => !this.chosen && choose());
    };
    option(MIDDLE - w - 16, "R", t("One more rock"), t("Level {n} is waiting. Your win is safe.", { n: this.run.level }), true, () => void this.digOn());
    option(MIDDLE + 16, "H", t("Go home"), t("The run ends here, won."), false, () => void this.goHome());
    this.tweens.add({ targets: box.setAlpha(0).setY(30), alpha: 1, y: 0, duration: 300, ease: "Quad.out" });
    this.time.addEvent({ delay: 2600, loop: true, callback: () => !this.chosen && this.fireworks(1) });
  }

  /** The miner looks back at the mine, or ahead at the cabin. */
  private face(left: boolean): void {
    const { root } = this.cart.rider;
    const turned = Math.abs(root.scaleX) * (left ? -1 : 1);
    if (Math.sign(root.scaleX) !== Math.sign(turned)) this.tweens.add({ targets: root, scaleX: turned, duration: 130 });
  }

  private choose(): void {
    this.chosen = true;
    const { choices } = this;
    this.tweens.add({ targets: choices, alpha: 0, y: 30, duration: 200, onComplete: () => choices?.destroy() });
  }

  /** Can't help it: back down the line, faster and faster. */
  private async digOn(): Promise<void> {
    this.choose();
    const { cart } = this;
    this.face(true);
    Object.assign(cart.rider.pose, { mood: "joy", lean: 0.2, near: HAT_UP, waved: 0 });
    const cry = this.add.text(cart.x, RAILS - 282, `${t("One more rock")}!`, titleStyle(34)).setOrigin(0.5).setDepth(DEPTH.words).setScale(0.4);
    this.tweens.add({ targets: cry, scale: 1, duration: 260, ease: "Back.out" });
    sound.heehaw();
    await this.wait(650);
    Object.assign(cart.rider.pose, HOLD, { lean: -0.16 });
    sound.rolling(1.9);
    this.tweens.add({ targets: cart, tilt: -0.04, duration: 220, yoyo: true });
    this.tweens.add({ targets: cry, alpha: 0, x: cry.x - 90, delay: 420, duration: 420 });
    this.effects.dust(cart.x + 90, RAILS - 8, 0xd9b48a, 16);
    cart.rattle();
    await this.move({ targets: cart, x: -40, duration: 1900, ease: "Quad.in" });
    if (this.run.preview) return void this.scene.start("PracticeScene");
    const api = this.registry.get("api") as GameApi;
    const { run_id } = this.run;
    try {
      const run = await leaveWith(this, () => takeStep(api, run_id, () => api.keepDigging(run_id), (now) => now.status !== "won"));
      this.scene.start(nextScene(run), run);
    } catch {
      this.scene.start("BootScene"); // the run can be continued from there
    }
  }

  /** Enough: into the cabin, the lamp goes on, and night falls over the mine. */
  private async goHome(): Promise<void> {
    this.choose();
    const settled = this.endRun();
    this.face(false);
    const { root } = this.cart.rider;
    const walker = (this.walker = new MinerPuppet(this, this.cart.x + root.x, this.cart.root.y + root.y, Math.abs(root.scaleX)));
    walker.root.setDepth(DEPTH.walker);
    root.setVisible(false);
    Object.assign(walker.pose, { mood: "joy", lean: 0.1, near: { x: 24, y: -44 }, far: { x: 30, y: -40 } });
    sound.jump(1);
    // Off the cart, and on to the door in a few happy hops
    const step = async (to: { x: number; y: number }, high: number, ms: number) => {
      await this.toss(walker.root, to, high, ms);
      sound.pebble();
      this.effects.dust(to.x, to.y, 0xd9b48a, 5);
      this.tweens.add({ targets: walker.root, scaleY: walker.root.scaleX * 0.9, duration: 60, yoyo: true });
    };
    const doorway = { x: DOOR.x + DOOR.w / 2 - 2, y: CABIN.y - 3 };
    await step({ x: 1078, y: RAILS - 12 }, 64, 430);
    sound.door();
    this.tweens.add({ targets: this.door, scaleX: this.door.scaleX * 0.14, duration: 380, ease: "Quad.out" });
    await step({ x: 1118, y: RAILS - 28 }, 22, 270);
    await step(doorway, 20, 270);
    Object.assign(walker.pose, { lean: 0, near: HAT_UP, waved: 1, far: { x: 26, y: -24 } });
    await this.wait(1100);
    Object.assign(walker.pose, { near: { x: 12, y: -26 }, waved: 0 });
    await this.wait(260);
    await this.move({ targets: walker.root, alpha: 0, scale: walker.root.scaleX * 0.94, duration: 260 });
    sound.door();
    await this.move({ targets: this.door, scaleX: DOOR.w / this.door.width, duration: 300, ease: "Quad.in" });
    await this.nightFalls();
    await settled;
    this.theEnd();
  }

  private async nightFalls(): Promise<void> {
    sound.lullaby();
    const glow = this.add.image(WINDOW.x + WINDOW.w / 2, WINDOW.y + WINDOW.h / 2, "fx:glow").setTint(0xffb95a).setBlendMode("ADD").setAlpha(0).setDepth(DEPTH.dark + 0.2);
    glow.setScale(330 / glow.width);
    const lit = endingPart(this, "lit", WINDOW.x, WINDOW.y, WINDOW.w).setAlpha(0).setDepth(DEPTH.dark + 0.3);
    const frame = this.add.graphics().setDepth(DEPTH.dark + 0.5).setAlpha(0);
    frame.fillStyle(0x6c3f22).fillRect(WINDOW.x + WINDOW.w / 2 - 2.5, WINDOW.y, 5, WINDOW.h).fillRect(WINDOW.x, WINDOW.y + WINDOW.h / 2 - 2.5, WINDOW.w, 5);
    this.tweens.add({ targets: [lit, frame], alpha: 1, duration: 260 });
    this.tweens.add({ targets: glow, alpha: 0.75, duration: 500 });
    this.add.particles(CHIMNEY.x, CHIMNEY.y - 4, "fx:smoke", { speedY: { min: -34, max: -22 }, speedX: { min: 4, max: 15 }, scale: { start: 0.14, end: 0.75 }, alpha: { start: 0.45, end: 0 }, rotate: { min: 0, max: 360 }, lifespan: 4200, frequency: 330, tint: 0xd8d0e0 }).setDepth(DEPTH.dark + 0.1);
    const lantern = this.add.image(LANTERN.x, LANTERN.y, "fx:glow").setTint(0xffc062).setBlendMode("ADD").setAlpha(0).setDepth(DEPTH.dark + 0.2);
    lantern.setScale(210 / lantern.width);
    this.tweens.add({ targets: lantern, alpha: 0.65, delay: 900, duration: 900 });
    const stars = endingPart(this, "night", 0, 0, UI_WIDTH).setDepth(DEPTH.night).setAlpha(0);
    this.tweens.add({ targets: this.sun, y: MEADOW, duration: 2300, ease: "Sine.in" });
    this.tweens.add({ targets: stars, alpha: 1, delay: 500, duration: 2100 });
    const dims = this.lit([glow, lit, lantern, stars, ...this.sky]);
    const dark = { k: 0 };
    this.tweens.add({ targets: this.layer, alpha: 0, duration: 700 });
    await this.move({
      targets: dark,
      k: 1,
      duration: 2500,
      ease: "Sine.inOut",
      onUpdate: () => {
        const c = Phaser.Display.Color.Interpolate.ColorWithColor(DAY, NIGHT, 1, dark.k);
        for (const thing of dims) thing.setTint(Phaser.Display.Color.GetColor(c.r, c.g, c.b));
      },
    });
    // Lights out, after a while
    this.time.delayedCall(4200, () => {
      sound.click();
      this.tweens.add({ targets: [lit, frame, glow], alpha: 0, duration: 120 });
      this.time.addEvent({ delay: 1500, repeat: -1, callback: () => this.snore() });
      this.snore();
    });
  }

  /** Everything out there that the night makes darker. */
  private lit(except: Phaser.GameObjects.GameObject[]): (Phaser.GameObjects.Image | Phaser.GameObjects.Text)[] {
    const inside = (things: Phaser.GameObjects.GameObject[]): Phaser.GameObjects.GameObject[] => things.flatMap((o) => (o instanceof Phaser.GameObjects.Container ? inside(o.list) : [o]));
    return inside(this.children.list.filter((o) => o !== this.layer && !except.includes(o))).filter((o) => o instanceof Phaser.GameObjects.Image || o instanceof Phaser.GameObjects.Text);
  }

  private snore(): void {
    const z = this.add.text(WINDOW.x + WINDOW.w * 0.6, WINDOW.y - 2, "z", textStyle(20, "#cfd8ff", { fontStyle: "bold" })).setOrigin(0.5).setDepth(DEPTH.words).setAlpha(0);
    this.tweens.add({ targets: z, alpha: { from: 0, to: 0.9 }, duration: 300, yoyo: true, hold: 1300 });
    this.tweens.add({ targets: z, x: z.x + 46, y: z.y - 110, scale: 2, duration: 1900, ease: "Sine.out", onComplete: () => z.destroy() });
  }

  private theEnd(): void {
    const words = this.add.text(MIDDLE, 176, t("The End"), titleStyle(92, "#fff0c2")).setOrigin(0.5).setDepth(DEPTH.words).setAlpha(0);
    const thanks = this.add.text(MIDDLE, 258, t("Thanks for playing!"), textStyle(27, "#ffe9c4")).setOrigin(0.5).setDepth(DEPTH.words).setAlpha(0);
    const won = this.add.text(MIDDLE, 300, t("Runs won: {n}", { n: Math.max(1, runsWon(this.tracker.profile)) }), textStyle(20, "#ffd54f")).setOrigin(0.5).setDepth(DEPTH.words).setAlpha(0);
    [words, thanks, won].forEach((part, i) => this.tweens.add({ targets: part, alpha: 1, delay: i * 450, duration: 700 }));
    const prompt = this.add.text(MIDDLE, UI_HEIGHT - 52, t(forTouch("Tap to continue", "Press SPACE or click to continue")), textStyle(24)).setOrigin(0.5).setDepth(DEPTH.words).setAlpha(0);
    this.tweens.add({ targets: prompt, alpha: 0.9, delay: 1500, duration: 700, yoyo: true, repeat: -1 });
    const leave = () => {
      this.cameras.main.fadeOut(400, 0, 0, 0);
      this.cameras.main.once("camerafadeoutcomplete", () => this.scene.start(this.run.preview ? "PracticeScene" : "BootScene"));
    };
    this.time.delayedCall(900, () => {
      this.input.once("pointerdown", leave);
      this.input.keyboard?.once("keydown-SPACE", leave);
    });
  }

  /** The run is over, and won. */
  private async endRun(): Promise<void> {
    if (this.run.preview) return;
    const api = this.registry.get("api") as GameApi;
    const { run_id } = this.run;
    try {
      await ask(this, () => takeStep(api, run_id, () => api.goHome(run_id), (now) => now.status === "game_over"));
    } catch {
      // The backend doesn't know the run any more: it's won all the same
    }
    this.tracker.add("went_home");
    this.tracker.flush();
    storeSavedRun(null);
    (this.registry.get("saveCodes") as SaveCodes | undefined)?.refresh();
  }
}
