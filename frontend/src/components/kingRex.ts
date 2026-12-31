import Phaser from "phaser";
import { ART_SCALE } from "../art/canvas";
import { GHOST_FIRE, REX_PIVOTS, REX_SCALE, rexTexture, SKULL_EYE } from "../art/rexArt";
import { BELLY, countOn, isOn, Prowl, SKULL } from "../game/fossil";
import type { BossState, FieldItem, FormState, FossilState } from "../game/types";
import { textStyle } from "../ui/style";
import { drawStars, type BossBody } from "./bossBody";
import { RexForm, type Pose } from "./rexForms";

/** World px from his hip to the joints his bones move around. */
const at = (p: { x: number; y: number }) => ({ x: p.x * REX_SCALE, y: p.y * REX_SCALE });
const HIP = at(REX_PIVOTS.hip);
const TAIL = at(REX_PIVOTS.tail);
const NECK = at(REX_PIVOTS.neck);
const HINGE = at({ x: 308, y: -184 });
/** Where the hook would find his mouth, from the hinge of his jaw. */
const MOUTH = { x: 122, y: 36 };
/** Length of a full-size stretch of tail, and of the last bit behind it. */
const TAIL_LENGTH = 116 * REX_SCALE;
const TIP_LENGTH = 18 * REX_SCALE;
/** His feet, below his hip. */
const FEET = 238;
/** How his parts are layered, from his far side to his near side (added to the depth of items). */
const LAYER = { farLeg: -0.12, back: -0.1, amber: -0.08, tip: -0.07, tail: -0.06, front: 0, rib: 0.03, arm: 0.04, leg: 0.06, jaw: 0.08, skull: 0.1, fire: 0.14 };
/** Steps per px he walks, and how far his legs swing. */
const STRIDE = 0.036;
const SWING = 0.3;
/** How fast he turns around (a full turn is 2), sits down, and starts or stops walking, per second. */
const TURN_SPEED = 4.2;
const SIT_SPEED = 3.6;
const GAIT_SPEED = 5;
/** A bone flying back into its place takes this long. */
const RETURN_SECONDS = 0.38;
const RATTLE_SECONDS = 0.35;
/** The sweep itself, after the warning: there and back. */
const LASH_SECONDS = 0.6;
/** How far he can lift and duck his head to get at a rope. */
const HEAD_UP = -0.25;
const HEAD_DOWN = 0.95;
/** Jaw angle from how it's drawn: shut, a little open, wide open. */
const SHUT = -0.3;
const AJAR = -0.2;
const WIDE = 0.14;

/** Once he has changed, his head is all he has to bite with, and it doesn't go down as far. */
const HEAD_LOW = 0.4;
/** He falls apart, lies there in a heap for a moment, and what's left of him comes together again (seconds from the start). */
const FALL_SECONDS = 0.55;
const HEAP_SECONDS = 0.85;
const CHANGE_SECONDS = 1.45;
/** Where the tips of his claw are, from where it's drawn. */
const PINCERS = { x: 46, y: -62 };

export type RexAttack = "stomp" | "sweep" | "bite" | "pinch";
/** What he just did: he's off to his next stop, got there, or has turned into something else. */
export type RexStep = "off" | "there" | "changed";
export interface Worn {
  item: Pick<FieldItem, "id" | "bone" | "x" | "y">;
  sprite: Phaser.GameObjects.Image | undefined;
}

interface Resting {
  x: number;
  y: number;
  rotation: number;
  scale: number;
}

const toward = (value: number, target: number, step: number) => value + Phaser.Math.Clamp(target - value, -step, step);

/**
 * King Rex on screen. The bones that can come off, his skull and the amber are field items: every frame the
 * scene hands over the ones still on him, and he puts them (and their sprites) where they belong. His spine,
 * his hip and the fire in his eye are his own.
 */
export class KingRex implements BossBody {
  readonly prowl: Prowl;
  private readonly fossil: FossilState;
  private readonly back: Phaser.GameObjects.Image;
  private readonly front: Phaser.GameObjects.Image;
  private readonly tip: Phaser.GameObjects.Image;
  private readonly shadow: Phaser.GameObjects.Graphics;
  private readonly fire: Phaser.GameObjects.Graphics;
  private readonly wisps: { x: number; y: number; vx: number; vy: number; life: number; size: number }[] = [];
  private clock = 0;
  /** 1 = facing right, -1 = left, in between while he turns around. */
  private turn: number;
  /** 0 = standing, 1 = sitting on the ground. */
  private sit = 0;
  /** 0 = standing still, 1 = walking. */
  private gait = 0;
  private lean = 0;
  private nod = 0;
  private jaw = AJAR;
  private lift = 0;
  private rattle = 0;
  private wisp = 0;
  private attack: { kind: RexAttack; t: number; struck: boolean; onStrike: (landed: boolean) => void } | null = null;
  /** His jaws are shut on the rope, with his head at this angle. */
  private grip: number | null = null;
  /** The hook is tearing at him: seconds left, and which way it pulls him (1 = right). */
  private tug = { left: 0, side: 1 };
  private pulled = 0;
  /** Rubber Band: he sees stars for this long. */
  private dazeLeft = 0;
  private dead = false;
  /** What he has turned into. */
  private form: RexForm | null = null;
  /** ...or is about to: where his bones were, and where they end up in the heap (item id). */
  private changing: { t: number; from: Map<number, Resting>; heap: Map<number, Resting> } | null = null;
  /** A frog's stomp: what happens the next time it lands. */
  private landing: ((landed: boolean) => void) | null = null;
  /** Dragon: someone took its amber, and it has no idea where to go (seconds left). */
  private lostLeft = 0;
  private readonly mark: Phaser.GameObjects.Text;
  /** The scene's part of what he does. */
  onStep: (step: RexStep) => void = () => undefined;
  /** Bones on their way back to their place: where they came from, and for how long they've been flying. */
  private readonly returning = new Map<number, { x: number; y: number; t: number }>();
  private hipX: number;
  private hipY: number;

  constructor(
    private readonly scene: Phaser.Scene,
    boss: BossState,
    private readonly depth: number,
  ) {
    if (!boss.fossil) throw new Error(`${boss.name} is not a fossil`);
    this.fossil = boss.fossil;
    this.prowl = new Prowl(boss.fossil);
    const { x, facing } = this.prowl.position;
    this.turn = facing;
    this.hipX = x;
    this.hipY = boss.fossil.hip_y;
    const image = (part: "back" | "front" | "tail_tip", layer: number) => scene.add.image(x, this.hipY, rexTexture(scene, part)).setDepth(depth + layer);
    this.shadow = scene.add.graphics().setDepth(depth - 0.2);
    this.back = image("back", LAYER.back);
    this.tip = image("tail_tip", LAYER.tip);
    this.front = image("front", LAYER.front);
    this.fire = scene.add.graphics().setDepth(depth + LAYER.fire);
    this.mark = scene.add.text(0, 0, "?", textStyle(62, "#ffe082", { fontStyle: "bold" })).setOrigin(0.5).setDepth(depth + LAYER.fire + 0.02).setVisible(false);
    if (boss.fossil.form) this.become(boss.fossil.form);
  }

  // --- Turning into something else --------------------------------------------------------------

  /** How far he has come: what the backend needs to know where he is. */
  get travelled(): number {
    return this.form?.roam.travelled ?? this.prowl.travelled;
  }

  /** The middle of him. */
  get x(): number {
    return this.hipX;
  }

  /** He's a frog, a crab or a dragon now: a hook can take his skull. */
  get changed(): FormState["kind"] | null {
    return this.changing ? null : (this.form?.kind ?? null);
  }

  /** Between the two he's only a heap of bones, and nobody can get hold of him. */
  get inPieces(): boolean {
    return this.changing !== null;
  }

  /** Too few bones to hold him together: down they come. */
  fallApart(worn: readonly Worn[]): void {
    this.breakOff();
    this.tug.left = this.dazeLeft = 0;
    this.prowl.pause(Infinity);
    const middle = this.hipX + this.turn * 60;
    const ground = this.fossil.hip_y + FEET;
    this.changing = { t: 0, from: new Map(), heap: new Map() };
    for (const { item, sprite } of worn) {
      const place = item.bone!;
      this.changing.from.set(item.id, { x: item.x, y: item.y, rotation: sprite?.rotation ?? 0, scale: (sprite?.scaleY ?? 1 / ART_SCALE) * ART_SCALE });
      const [aside, up] = place === SKULL ? [0, 96] : place === BELLY ? [0, 30] : [(Math.random() - 0.5) * 330, 26 + Math.random() * 14];
      this.changing.heap.set(item.id, { x: middle + aside, y: ground - up, rotation: (sprite?.rotation ?? 0) + (Math.random() - 0.5) * (place === SKULL ? 0.5 : 2.6), scale: 1 });
    }
    this.dropBody(400);
  }

  /** His spine and his hip were only good for a T-rex. */
  private dropBody(fadeAfter: number): void {
    const ground = this.fossil.hip_y + FEET - 20;
    [this.tip, this.front, this.back].forEach((part, i) => {
      this.scene.tweens.add({ targets: part, y: ground, rotation: part.rotation + this.turn * (0.35 - i * 0.2), delay: i * 60, duration: 520, ease: "Bounce.out" });
      this.scene.tweens.add({ targets: part, alpha: 0, delay: fadeAfter + i * 80, duration: 500, onComplete: () => part.setVisible(false) });
    });
  }

  /** What's left of him makes a new creature. */
  become(form: FormState): void {
    this.form = new RexForm(form, this.fossil, this.changing ? form.since : this.fossil.travelled);
    if (this.changing) return;
    for (const part of [this.tip, this.front, this.back]) part.setVisible(false);
    this.turn = this.form.facing;
  }

  /** Someone took the dragon's amber. */
  lose(): void {
    if (this.form?.kind !== "dragon" || this.dead) return;
    this.lostLeft = this.form.form.lost_seconds;
    this.breakOff();
    this.form.roam.pause(this.lostLeft);
  }

  get lost(): boolean {
    return this.lostLeft > 0;
  }

  /** A frog on its way: where it comes down. */
  get landingSpot(): { x: number; y: number } | null {
    return this.form?.kind === "frog" && this.form.roam.bones > 0 && (this.form.roam.airborne || this.form.roam.gathering > 0) ? this.form.roam.nextStop : null;
  }

  /** A bone's place in what he is now. */
  private formPlace(w: Worn): void {
    const form = this.form!;
    const place = w.item.bone!;
    const slot = this.slot(place);
    let pose: Pose | null;
    if (place === SKULL) pose = { x: 0, y: 0, turn: this.nod, scale: 1 };
    else if (place === BELLY) {
      const spot = form.roam.at(form.form.treasure_ahead);
      pose = { x: spot.x, y: spot.y + Math.sin(this.clock * 4) * 9, turn: Math.sin(this.clock * 2.2) * 0.2, scale: 1.05 + 0.05 * Math.sin(this.clock * 5), world: true };
    } else if (slot?.part === "jaw") {
      const [hx, hy] = this.turned(HINGE.x - this.fossil.skull[0], HINGE.y - this.fossil.skull[1], this.nod);
      const [dx, dy] = this.turned(slot.x - HINGE.x, slot.y - HINGE.y, this.nod + this.jaw);
      pose = { x: hx + dx, y: hy + dy, turn: this.nod + this.jaw + slot.turn, scale: slot.scale };
    } else pose = form.pose(place);
    if (pose) this.show(w, pose);
  }

  private turned(x: number, y: number, by: number): [number, number] {
    return [x * Math.cos(by) - y * Math.sin(by), x * Math.sin(by) + y * Math.cos(by)];
  }

  private show(w: Worn, pose: Pose): void {
    if (!pose.world) return this.place(w, pose.x, pose.y, pose.turn, pose.scale, pose.mirrored);
    w.sprite?.setPosition(pose.x, pose.y).setFlipX(pose.mirrored ?? false).setRotation(pose.turn).setScale(pose.scale / ART_SCALE);
    this.settled(w, { x: pose.x, y: pose.y });
  }

  /** In a heap, or on its way out of it to its new place `there`. */
  private tumble(w: Worn, there: { x: number; y: number } | null): { x: number; y: number } {
    const { t, from, heap } = this.changing!;
    const a = from.get(w.item.id);
    const b = heap.get(w.item.id);
    if (!a || !b) return there ?? w.item;
    const down = Math.min(1, t / FALL_SECONDS);
    const drop = Phaser.Math.Easing.Bounce.Out(down);
    const shiver = t > FALL_SECONDS ? Math.sin(this.clock * 60 + w.item.id) * 3 * Math.min(1, (t - FALL_SECONDS) * 4) : 0;
    const spot = { x: a.x + (b.x - a.x) * down + shiver, y: a.y + (b.y - a.y) * drop };
    let rotation = a.rotation + (b.rotation - a.rotation) * down;
    let scale = a.scale + (b.scale - a.scale) * down;
    if (there && w.sprite) {
      const k = Phaser.Math.Easing.Back.Out(Phaser.Math.Clamp((t - HEAP_SECONDS) / (CHANGE_SECONDS - HEAP_SECONDS), 0, 1));
      spot.y += (there.y - spot.y) * k - Math.sin(Math.min(1, k) * Math.PI) * 60;
      spot.x += (there.x - spot.x) * k;
      rotation += (w.sprite.rotation - rotation) * k;
      scale += (w.sprite.scaleY * ART_SCALE - scale) * k;
    }
    w.sprite?.setPosition(spot.x, spot.y).setRotation(rotation).setScale((Math.sign(w.sprite.scaleX || 1) * scale) / ART_SCALE, scale / ART_SCALE);
    return spot;
  }

  // --- What the scene asks ----------------------------------------------------------------------

  /** Which layer a bone (or his skull) is on while he wears it. */
  depthOf(place: string): number {
    if (place === SKULL) return this.depth + LAYER.skull;
    if (place === BELLY) return this.depth + LAYER.amber;
    const slot = this.slot(place);
    if (!slot) return this.depth;
    return this.depth + (slot.part === "leg" && place !== this.nearLeg ? LAYER.farLeg : LAYER[slot.part]);
  }

  /** How big a bone is in its place (the tail gets thinner). */
  scaleOf = (place: string): number => this.form?.pose(place)?.scale ?? this.slot(place)?.scale ?? 1;

  /** The roar and what follows it. `onStrike` is always called once: when it lands, or with false when it never will. */
  strike(kind: RexAttack, onStrike: (landed: boolean) => void): void {
    if (this.dead || this.changing || this.attack || this.landing || this.dazed || this.lost) return onStrike(false);
    if (this.form && kind === "stomp") {
      this.landing = onStrike;
      return;
    }
    this.attack = { kind, t: 0, struck: false, onStrike };
    if (kind !== "pinch") this.pause(this.fossil.warning_seconds + (kind === "bite" ? this.fossil.bite_patience : LASH_SECONDS));
  }

  /** Something stops him in the middle of an attack. */
  private breakOff(): void {
    const { attack, landing } = this;
    this.attack = this.grip = this.landing = null;
    if (attack && !attack.struck) attack.onStrike(false);
    landing?.(false);
  }

  /** He stays where he is for this long (in the middle of a leap: once he's down). */
  private pause(seconds: number): void {
    if (this.form) this.form.roam.pause(seconds);
    else this.prowl.pause(seconds);
  }

  /** His jaws (or his claw) are open, waiting for a rope to come near. */
  get gaping(): boolean {
    return (this.attack?.kind === "bite" || this.attack?.kind === "pinch") && this.attack.struck && this.grip === null;
  }

  get pinching(): boolean {
    return this.attack?.kind === "pinch";
  }

  /** What he has hold of the rope with. */
  get teeth(): { x: number; y: number } {
    return this.attack?.kind === "pinch" ? this.pincers : this.mouth;
  }

  private get pincers(): { x: number; y: number } {
    const [x, y] = this.form!.form.seats.arm ?? [0, 0];
    return this.world(x + PINCERS.x, y + PINCERS.y);
  }

  get gripping(): boolean {
    return this.grip !== null;
  }

  /**
   * Snap at something: `from` tells how far a spot is from it. He lifts or ducks his head to where his mouth
   * comes closest; true if that's within `reach`, and then he holds on to it.
   */
  snapAt(from: (spot: { x: number; y: number }) => number, reach = this.fossil.bite_reach): boolean {
    if (this.attack?.kind === "pinch") {
      if (!this.gaping || from(this.pincers) > this.form!.form.pinch_reach) return false;
      return this.hold(0);
    }
    let best = { nod: 0, far: Infinity };
    for (let nod = HEAD_UP; nod <= (this.form ? HEAD_LOW : HEAD_DOWN); nod += 0.1) {
      const far = from(this.mouthAt(nod));
      if (far < best.far) best = { nod, far };
    }
    return this.gaping && best.far <= reach && this.hold(best.nod);
  }

  private hold(nod: number): true {
    this.grip = nod;
    this.attack!.t = this.fossil.warning_seconds;
    this.pause(this.fossil.bite_seconds);
    return true;
  }

  /** The hook got hold of one of his bones at `x`, and it takes this long to tear off. */
  tugged(seconds: number, x: number): void {
    this.tug = { left: seconds, side: x < this.hipX ? 1 : -1 };
    if (this.form) this.form.roam.hold(seconds);
    else this.prowl.pause(seconds);
  }

  /** It tore off: he staggers back. */
  letGo(): void {
    this.tug.left = 0;
    this.form?.roam.letGo();
    this.rattle = RATTLE_SECONDS;
  }

  /** The rope snapped back at him: he lets go, and for this long he just stands there. */
  daze(seconds: number): void {
    if (this.dead || this.changing) return;
    this.dazeLeft = seconds;
    this.breakOff();
    this.rattle = RATTLE_SECONDS * 1.6;
    this.pause(seconds);
  }

  get dazed(): boolean {
    return this.dazeLeft > 0;
  }

  /** His tail is whipping around right now. */
  get lashing(): boolean {
    return this.attack?.kind === "sweep" && this.attack.struck;
  }

  get skull(): { x: number; y: number } {
    return this.form || this.changing ? { x: this.hipX, y: this.hipY } : this.world(this.fossil.skull[0], this.fossil.skull[1]);
  }

  get mouth(): { x: number; y: number } {
    return this.mouthAt(this.nod);
  }

  private mouthAt(nod: number): { x: number; y: number } {
    if (this.form) return this.world(...this.turned(HINGE.x + MOUTH.x - this.fossil.skull[0], HINGE.y + MOUTH.y - this.fossil.skull[1], nod));
    const dx = HINGE.x + MOUTH.x - NECK.x;
    const dy = HINGE.y + MOUTH.y - NECK.y;
    return this.world(NECK.x + dx * Math.cos(nod) - dy * Math.sin(nod), NECK.y + dx * Math.sin(nod) + dy * Math.cos(nod));
  }

  get feet(): { x: number; y: number }[] {
    if (this.form) return [-90, 40].map((dx) => ({ x: this.hipX + this.turn * dx, y: this.fossil.hip_y + FEET }));
    return [-20, 60].map((dx) => ({ x: this.hipX + this.turn * dx, y: this.hipY + FEET }));
  }

  /** A loose bone flies back to its place from (x, y). */
  welcomeBack(id: number, x: number, y: number): void {
    this.returning.set(id, { x, y, t: 0 });
  }

  // --- Every frame ------------------------------------------------------------------------------

  /**
   * Walk on for `dt`, and put everything he wears in its place. `loose`: his bones on the ground that he can
   * reach. Returns true when he just stopped to rest.
   */
  update(dt: number, worn: readonly Worn[], loose: readonly { x: number; y: number; radius: number }[] = []): boolean {
    if (this.dead) return false;
    this.clock += dt;
    this.dazeLeft = Math.max(0, this.dazeLeft - dt);
    if (this.form || this.changing) return this.updateForm(dt, worn);
    const items = worn.map((w) => w.item);
    this.prowl.legs = countOn(this.fossil, items, "leg");
    const stopped = this.prowl.update(dt);
    this.move(dt);
    this.act(dt);

    const skull = worn.find((w) => w.item.bone === SKULL);
    this.put(this.back, 0, 0, 0, 1);
    this.put(this.front, 0, 0, 0, 1);
    this.putTail(worn.filter((w) => this.slot(w.item.bone)?.part === "tail"));
    for (const w of worn) if (this.slot(w.item.bone)?.part !== "tail") this.putBone(w, dt);
    for (const id of [...this.returning.keys()]) if (!items.some((i) => i.id === id)) this.returning.delete(id);

    this.drawShadow();
    this.drawFire(dt, skull?.sprite, loose);
    return stopped;
  }

  /** The same once he falls apart. (A changed King Rex calls nothing back, so he never "stops to rest".) */
  private updateForm(dt: number, worn: readonly Worn[]): false {
    const { form, changing } = this;
    if (changing) changing.t = Math.min(changing.t + dt, form ? CHANGE_SECONDS : HEAP_SECONDS); // (until the backend says what he is now)
    this.rattle = Math.max(0, this.rattle - dt);
    this.lostLeft = Math.max(0, this.lostLeft - dt);
    const step = form && !changing ? form.update(dt, worn.map((w) => w.item), worn.some((w) => w.item.bone === BELLY)) : null;
    const skull = worn.find((w) => w.item.bone === SKULL);
    if (form) {
      this.tug.left -= dt;
      this.pulled = this.tug.left > 0 ? toward(this.pulled, 1, 5 * dt) : toward(this.pulled, 0, 7 * dt);
      const shiver = this.rattle > 0 ? Math.sin(this.clock * 70) * 0.04 * (this.rattle / RATTLE_SECONDS) : 0;
      this.turn = toward(this.turn, form.facing, TURN_SPEED * dt);
      this.hipX = form.x;
      this.hipY = form.y - 12 * this.pulled * (1 + 0.12 * Math.sin(this.clock * 46));
      this.lean = form.lean + shiver + (this.dazed ? Math.sin(this.clock * 2.7) * 0.08 : 0);
      this.act(dt);
      form.claw = toward(form.claw, this.attack?.kind === "pinch" ? 1 : 0, 5 * dt);
      for (const w of worn) this.formPlace(w);
      this.putTip(form, worn);
    } else for (const w of worn) this.settled(w, w.item);
    if (changing && skull) [this.hipX, this.hipY] = [skull.item.x, skull.item.y];
    this.drawFormShadow(worn);
    this.drawFire(dt, skull?.sprite, []);
    this.drawMark(skull !== undefined);
    if (this.landing && (step === "there" || (form && !form.roam.airborne && form.roam.bones === 0))) {
      this.landing(step === "there");
      this.landing = null;
    }
    if (step) this.onStep(step);
    if (changing && changing.t >= CHANGE_SECONDS) {
      this.changing = null;
      this.rattle = RATTLE_SECONDS;
      this.onStep("changed");
    }
    return false;
  }

  /** A dragon's last bit of tail (its picture lay in the heap with the rest of him). */
  private putTip(form: RexForm, worn: readonly Worn[]): void {
    const tail = worn.filter((w) => this.slot(w.item.bone)?.part === "tail").map((w) => w.item.bone!).sort();
    if (form.kind !== "dragon" || this.changing) return;
    this.tip.setVisible(tail.length > 0);
    if (tail.length === 0) return;
    this.scene.tweens.killTweensOf(this.tip);
    const { x, y, turn, scale, mirrored } = form.tip(tail[tail.length - 1]);
    this.tip.setAlpha(1).setPosition(x, y).setFlipX(mirrored ?? false).setRotation(turn).setScale(scale / ART_SCALE);
  }

  private drawFormShadow(worn: readonly Worn[]): void {
    const g = this.shadow.clear();
    const ground = this.fossil.hip_y + FEET + 10;
    const high = Phaser.Math.Clamp((ground - this.hipY) / 500, 0, 1);
    if (this.form?.kind !== "dragon" || this.changing) g.fillStyle(0x140800, 0.4 - 0.2 * high).fillEllipse(this.hipX - this.turn * 20, ground, 360 - 200 * high, 34 - 12 * high);
    if (!this.form || this.changing) return;
    const spot = this.landingSpot;
    if (spot) {
      // Where he'll come down, and the way he takes there
      const { stretch, gathering } = this.form.roam;
      const near = stretch > 0 ? stretch : 0.25 * gathering;
      g.fillStyle(0x140800, 0.2 + 0.25 * near).fillEllipse(spot.x, ground, 150 + 170 * near, 20 + 14 * near);
      for (let k = 1; k < 22; k++) {
        const f = k / 22;
        if (f <= stretch + 0.12) continue;
        const [ax, bx] = [(this.form.x - spot.x * stretch) / (1 - stretch), spot.x];
        const rise = this.form.form.leap * Math.abs(bx - ax) * 4 * f * (1 - f);
        g.fillStyle(0xf0dcb0, 0.4 * (stretch > 0 ? 1 : gathering)).fillCircle(ax + (bx - ax) * f, spot.y + 60 - rise, 4.5);
      }
    }
    const pulse = 0.5 + 0.5 * Math.sin(this.clock * 7);
    if (worn.some((w) => w.item.bone === SKULL)) for (let k = 0; k < 8; k++) g.fillStyle(0xffd54f, 0.026 + 0.018 * pulse).fillEllipse(this.hipX, this.hipY + 8, 330 + k * 15 + pulse * 12, 250 + k * 14 + pulse * 12);
    const pearl = worn.find((w) => w.item.bone === BELLY)?.item;
    if (pearl) for (let k = 4; k > 0; k--) g.fillStyle(0xffb52e, 0.07).fillCircle(pearl.x, pearl.y, 36 + k * 15 + pulse * 5);
  }

  /** Without its amber a dragon hasn't got a clue. */
  private drawMark(hasSkull: boolean): void {
    const puzzled = hasSkull && !this.changing && this.form?.kind === "dragon" && !this.form.roam.chasing && !this.dazed && !this.attack && (this.lost || (this.form.roam.resting && this.form.roam.bones > 0));
    this.mark.setVisible(puzzled);
    if (puzzled) this.mark.setPosition(this.hipX + Math.sin(this.clock * 3) * 8, this.hipY - 205 + Math.sin(this.clock * 5) * 5).setRotation(Math.sin(this.clock * 3) * 0.14);
  }

  private drawShadow(): void {
    this.shadow.clear();
    this.shadow.fillStyle(0x140800, 0.4).fillEllipse(this.hipX + this.turn * 38, this.fossil.hip_y + FEET + 10, 470 - 60 * this.sit, 36);
  }

  private move(dt: number): void {
    const { x, facing } = this.prowl.position;
    this.hipX = x;
    this.turn = toward(this.turn, facing, TURN_SPEED * dt);
    this.sit = toward(this.sit, this.prowl.legs === 0 ? 1 : 0, SIT_SPEED * dt);
    this.gait = toward(this.gait, this.prowl.speed > 0 ? 1 : 0, GAIT_SPEED * dt);
    this.rattle = Math.max(0, this.rattle - dt);
    const step = this.prowl.travelled * STRIDE;
    const limping = this.prowl.legs === 1;
    const bob = limping ? Math.abs(Math.sin(step * 1.4)) * 20 : Math.abs(Math.sin(step)) * 7;
    const breath = Math.sin(this.clock * 2.1) * 2;
    // Dragged up by the rope, then dropping back with a bounce
    this.tug.left -= dt;
    this.pulled = this.tug.left > 0 ? toward(this.pulled, 1, 5 * dt) : toward(this.pulled, 0, 7 * dt);
    const strain = this.pulled * (1 + 0.12 * Math.sin(this.clock * 46));
    this.hipY = -14 * strain + this.fossil.hip_y + this.fossil.sit_drop * this.sit * this.sit - bob * this.gait + breath * (1 - this.gait);
    const shiver = this.rattle > 0 ? Math.sin(this.clock * 70) * 0.03 * (this.rattle / RATTLE_SECONDS) : 0;
    const sway = this.dazed ? Math.sin(this.clock * 2.7) * 0.055 : Math.sin(step) * (limping ? 0.05 : 0.018) * this.gait;
    this.lean = sway + shiver + 0.045 * strain * this.tug.side * this.turn;
  }

  /** The attack he's in the middle of, and what his head does meanwhile. */
  private act(dt: number): void {
    const a = this.attack;
    let jaw = AJAR + Math.sin(this.clock * 1.7) * 0.04;
    let nod = !this.form && this.prowl.resting ? 0.1 + Math.sin(this.clock * 9) * 0.028 : Math.sin(this.clock * 1.2) * 0.03;
    let lift = 0;
    let quick = 3.2;
    if (this.dazed) [jaw, nod, quick] = [WIDE * 0.6 + Math.sin(this.clock * 3) * 0.05, 0.3 + Math.sin(this.clock * 2.7 + 0.8) * 0.1, 7];
    if (this.form && this.lost) [jaw, nod] = [AJAR + 0.12, Math.sin(this.clock * 2.4) * 0.22]; // now where did it go?
    if (a && !(this.form?.roam.airborne && !a.struck)) {
      a.t += dt;
      const warned = a.t >= this.fossil.warning_seconds;
      if (!warned) {
        if (a.kind !== "pinch") [jaw, nod] = [WIDE + Math.sin(this.clock * 38) * 0.02, -0.17];
        lift = 1;
      } else {
        const over = a.t - this.fossil.warning_seconds;
        quick = 16;
        if (a.kind === "pinch") quick = 3.2;
        else if (a.kind !== "bite") [jaw, nod] = [AJAR, 0.02];
        else if (this.grip !== null) [jaw, nod] = [SHUT + Math.sin(this.clock * 40) * 0.025, this.grip + Math.sin(this.clock * 31) * 0.02];
        else [jaw, nod] = [WIDE, Math.sin(over * 7) * 0.2]; // looking for something to get his teeth into
        lift = a.kind === "sweep" ? Math.cos((over / LASH_SECONDS) * Math.PI * 2) * -1.1 : 0;
        if (!a.struck) {
          a.struck = true;
          a.onStrike(true);
        }
        const lasts = a.kind !== "bite" && a.kind !== "pinch" ? LASH_SECONDS : this.gripping ? this.fossil.bite_seconds : this.fossil.bite_patience;
        if (over >= lasts) this.attack = this.grip = null;
      }
    }
    this.jaw = toward(this.jaw, jaw, quick * dt);
    this.nod = toward(this.nod, nod, quick * (this.gripping ? 0.8 : 0.5) * dt);
    this.lift = toward(this.lift, lift, quick * dt);
  }

  // --- Where his parts go -----------------------------------------------------------------------

  private slot(place: string | null | undefined) {
    return this.fossil.bones.find((slot) => slot.id === place);
  }

  /** The first leg in the list is the one on his near side. */
  private get nearLeg(): string | undefined {
    return this.fossil.bones.find((slot) => slot.part === "leg")?.id;
  }

  /** A spot on his skeleton (px from the hip, as if he faced right) in the world, leaning and turning with him. */
  private world(dx: number, dy: number): { x: number; y: number } {
    const c = Math.cos(this.lean);
    const s = Math.sin(this.lean);
    return { x: this.hipX + this.turn * (dx * c - dy * s), y: this.hipY + dx * s + dy * c };
  }

  private put(sprite: Phaser.GameObjects.Image | undefined, dx: number, dy: number, rotation: number, scale: number, mirrored = false): { x: number; y: number } {
    const p = this.world(dx, dy);
    const side = this.turn < 0 ? -1 : 1;
    sprite
      ?.setPosition(p.x, p.y)
      .setFlipX(side < 0 !== mirrored)
      .setRotation(side * (this.lean + rotation))
      .setScale((scale * Math.max(0.12, Math.abs(this.turn))) / ART_SCALE, scale / ART_SCALE);
    return p;
  }

  /** The tail hangs together: every stretch starts where the one before it ends. */
  private putTail(tail: Worn[]): void {
    const slots = this.fossil.bones.filter((slot) => slot.part === "tail");
    let { x, y } = TAIL;
    let turn = 0;
    let scale = 1;
    slots.forEach((slot, i) => {
      const w = tail.find((other) => other.item.bone === slot.id);
      if (!w) return; // it closed up, so there's nothing behind this one either
      const sway = Math.sin(this.clock * (this.prowl.speed > 0 ? 3.1 : 1.6) - i * 0.75) * 0.035 * (i + 1);
      turn = slot.turn + sway + this.lift * (this.attack?.kind === "sweep" ? 0.17 : 0.05) * (i + 1);
      scale = slot.scale;
      const length = TAIL_LENGTH * scale;
      this.place(w, x - (Math.cos(turn) * length) / 2, y - (Math.sin(turn) * length) / 2, turn, scale);
      x -= Math.cos(turn) * length;
      y -= Math.sin(turn) * length;
    });
    this.tip.setVisible(tail.length > 0);
    this.put(this.tip, x - Math.cos(turn) * TIP_LENGTH, y - Math.sin(turn) * TIP_LENGTH, turn + 0.12, Math.min(1, scale * 1.5));
  }

  private putBone(w: Worn, dt: number): void {
    const place = w.item.bone!;
    const flying = this.returning.get(w.item.id);
    if (flying) flying.t += dt;
    if (place === SKULL) {
      return this.swing(w, this.fossil.skull[0], this.fossil.skull[1], NECK, this.nod, 0, 1);
    }
    if (place === BELLY) return this.place(w, this.fossil.treasure_at[0], this.fossil.treasure_at[1], 0, 1 + 0.03 * Math.sin(this.clock * 3));
    const slot = this.slot(place);
    if (!slot) return;
    if (slot.part === "leg") {
      const near = place === this.nearLeg;
      const step = this.prowl.travelled * STRIDE + (near ? 0 : Math.PI);
      const alone = this.prowl.legs === 1;
      const stomping = this.attack?.kind === "stomp" && !this.attack.struck && (near || alone);
      const swing = Math.sin(step) * SWING * this.gait * (alone ? 0.5 : 1) + (near || alone ? 0.04 : -0.16) - (stomping ? 0.45 * this.lift : 0);
      const up = Math.max(0, Math.cos(step)) * 10 * this.gait + (stomping ? 34 * this.lift : 0);
      return this.swing(w, slot.x, slot.y - up, { x: HIP.x + (near ? 0 : 46), y: HIP.y - up }, swing, 0, slot.scale);
    }
    if (slot.part === "jaw") {
      // It hangs from the skull, so it nods along and then opens on its own hinge
      const c = Math.cos(this.nod);
      const s = Math.sin(this.nod);
      const hinge = { x: NECK.x + (HINGE.x - NECK.x) * c - (HINGE.y - NECK.y) * s, y: NECK.y + (HINGE.x - NECK.x) * s + (HINGE.y - NECK.y) * c };
      const from = { x: slot.x - HINGE.x + hinge.x, y: slot.y - HINGE.y + hinge.y };
      return this.swing(w, from.x, from.y, hinge, this.nod + this.jaw, slot.turn, slot.scale);
    }
    if (slot.part === "arm") return this.swing(w, slot.x, slot.y, { x: slot.x - 24, y: slot.y - 30 }, Math.sin(this.clock * 4) * 0.08 * (1 + this.gait), 0, slot.scale);
    this.place(w, slot.x, slot.y, slot.turn, slot.scale);
  }

  /** Put a bone where it ends up after turning by `angle` around `pivot`. */
  private swing(w: Worn, dx: number, dy: number, pivot: { x: number; y: number }, angle: number, turn: number, scale: number): void {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const rx = dx - pivot.x;
    const ry = dy - pivot.y;
    this.place(w, pivot.x + rx * c - ry * s, pivot.y + rx * s + ry * c, angle + turn, scale);
  }

  private place(w: Worn, dx: number, dy: number, rotation: number, scale: number, mirrored = false): void {
    this.settled(w, this.put(w.sprite, dx, dy, rotation, scale, mirrored));
  }

  /** Its picture is where it belongs: that's where the hook finds it too, unless it's still on its way there. */
  private settled(w: Worn, p: { x: number; y: number }): void {
    if (this.changing) p = this.tumble(w, this.form ? p : null);
    const flying = this.returning.get(w.item.id);
    if (flying) {
      const k = Math.min(1, flying.t / RETURN_SECONDS);
      const e = k * k * (3 - 2 * k);
      p.x = flying.x + (p.x - flying.x) * e;
      p.y = flying.y + (p.y - flying.y) * e - Math.sin(k * Math.PI) * 40;
      w.sprite?.setPosition(p.x, p.y).setRotation((1 - k) * 4);
      if (k >= 1) {
        this.returning.delete(w.item.id);
        this.rattle = RATTLE_SECONDS;
      }
    }
    if (isOn(w.item) && w.item.bone !== this.nearLeg && this.slot(w.item.bone)?.part === "leg") w.sprite?.setTint(0x9a8268);
    w.item.x = p.x;
    w.item.y = p.y;
    w.sprite?.setDepth(this.depthOf(w.item.bone!));
  }

  // --- The fire ---------------------------------------------------------------------------------

  /** Green fire in his eye, wisps behind it, and a shimmer around the bones it's about to call back. */
  private drawFire(dt: number, skull: Phaser.GameObjects.Image | undefined, loose: readonly { x: number; y: number; radius: number }[]): void {
    const g = this.fire.clear();
    if (this.dazed && skull) drawStars(g, this.skull.x, this.skull.y - 30, this.clock, 96);
    else {
      const beat = 0.5 + 0.5 * Math.sin(this.clock * 6);
      const strength = this.prowl.resting ? 1 : 0.45;
      for (const bone of loose) {
        g.fillStyle(GHOST_FIRE, 0.07 * strength).fillCircle(bone.x, bone.y, bone.radius + 16 + beat * 6);
        g.lineStyle(3, GHOST_FIRE, (0.35 + 0.35 * beat) * strength).strokeCircle(bone.x, bone.y, bone.radius + 8 + beat * 5);
      }
    }
    if (!skull) return;
    const side = skull.flipX ? -1 : 1;
    const c = Math.cos(skull.rotation);
    const s = Math.sin(skull.rotation);
    const ex = SKULL_EYE.x * REX_SCALE * side * Math.abs(skull.scaleX * ART_SCALE);
    const ey = SKULL_EYE.y * REX_SCALE;
    const x = skull.x + ex * c - ey * s;
    const y = skull.y + ex * s + ey * c;
    const roaring = this.attack !== null && !this.attack.struck;
    const together = this.changing ? Phaser.Math.Clamp((this.changing.t - FALL_SECONDS) * 3, 0.35, 1.7) : 1; // it nearly goes out, then flares up
    const size = 17 * together * (roaring ? 1.45 : 1) * (1 + 0.08 * Math.sin(this.clock * 23));
    this.wisp += dt * (roaring || together > 1.2 ? 26 : 11);
    for (; this.wisp >= 1; this.wisp--) {
      this.wisps.push({ x: x + (Math.random() - 0.5) * size, y: y - size * 0.4, vx: -side * (18 + Math.random() * 40), vy: -34 - Math.random() * 44, life: 1, size: size * (0.22 + Math.random() * 0.24) });
    }
    for (const w of this.wisps) {
      w.life -= dt * 1.35;
      w.x += (w.vx + Math.sin(this.clock * 7 + w.y * 0.05) * 22) * dt;
      w.y += w.vy * dt;
      if (w.life > 0) g.fillStyle(GHOST_FIRE, w.life * 0.55).fillCircle(w.x, w.y, w.size * (0.4 + w.life * 0.8));
    }
    while (this.wisps.length > 0 && this.wisps[0].life <= 0) this.wisps.shift();
    for (let k = 3; k > 0; k--) g.fillStyle(GHOST_FIRE, 0.07).fillCircle(x, y, size * (0.9 + k * 0.5));
    // A flame: rounds getting smaller toward a tip that licks up and back
    const layers = [
      { color: 0x138a45, wide: 1, tall: 2.5 },
      { color: GHOST_FIRE, wide: 0.72, tall: 1.9 },
      { color: 0xeafff0, wide: 0.4, tall: 1 },
    ];
    for (const { color, wide, tall } of layers) {
      g.fillStyle(color, 0.92);
      for (let k = 0; k <= 9; k++) {
        const f = k / 9;
        const lick = Math.sin(this.clock * 11 - f * 4) * size * 0.28 * f - side * f * f * size * 0.55;
        g.fillCircle(x + lick, y + size * 0.25 * wide - f * size * tall, size * wide * Math.sqrt(1 - f) * (1 - 0.35 * f) + 0.6);
      }
    }
  }

  // --- BossBody ---------------------------------------------------------------------------------

  throwRock(): { x: number; y: number } {
    return this.mouth;
  }

  /** Bones came off: the rest of him rattles. */
  hurt(): void {
    this.rattle = RATTLE_SECONDS;
  }

  regrow(): void {
    this.rattle = RATTLE_SECONDS;
  }

  /** (When his skull can be had, he has turned into something else: `changed`.) */
  setStaggered(): void {}

  /** The skull is gone: what's left of him comes down. */
  crumble(onDust: (x: number, y: number) => void): void {
    if (this.dead) return;
    this.dead = true;
    this.fire.clear();
    this.shadow.clear();
    this.mark.setVisible(false);
    const ground = this.fossil.hip_y + FEET - 20;
    this.dropBody(1300);
    for (let k = 0; k < 6; k++) this.scene.time.delayedCall(300 + k * 110, () => onDust(this.hipX + (k - 2.5) * 90, ground + 10));
  }
}
