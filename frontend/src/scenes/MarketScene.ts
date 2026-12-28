import Phaser from "phaser";
import type { GameApi } from "../api/game";
import { marketPart, marketTexture, stall } from "../art/marketArt";
import { paintAhead } from "../art/preload";
import { sound } from "../audio/sound";
import type { AchievementTracker } from "../game/achievements";
import { replacedActive } from "../game/actives";
import { afterBuying, canAfford, onEnter, priceFeel, remark, toGo, type Remark } from "../game/market";
import { familyProgress } from "../game/transformations";
import type { BossInfo, RunState, Transformation, Upgrade } from "../game/types";
import { t } from "../i18n";
import { MenuButton } from "../ui/menu";
import { backdrop, inLanguage, panel, textStyle, titleStyle, UI_FONT, uiCamera } from "../ui/style";
import { forTouch, TOUCH } from "../ui/touch";
import { TRINKET_SHELVES_W } from "../ui/trinketBar";
import { CARD_GAP, CARD_H, CARD_W, cardsWidth, MEDAL_Y, UpgradeCard } from "../ui/upgradeCard";
import { comboNotes } from "./comboNotes";
import { ask, isPlaying, leaveWith, noteNewUpgrade, takeStep } from "./flow";
import { trinketSwaps, type TrinketSwaps } from "./trinketSwaps";

const AWNING = 74;
const COUNTER = 284;
const SHOP_BOTTOM = 730;
const CARD_Y = 326;
const SHELVES_Y = 346;
/** The price tag hangs over the card's bottom edge. */
const TAG_Y = CARD_H - 10;
const TAG_H = 62;

const LOST = "Hm? Lost the connection there. Try again!";

const fmt = (n: number): string => `$${Math.round(n).toLocaleString("en-US")}`;

interface Stand {
  card: UpgradeCard;
  tag: Phaser.GameObjects.Image;
  price: Phaser.GameObjects.Text;
}

/** After beating a boss, in place of the free upgrade: Squint sells a mystery enhancement at a random price. Trinkets can be swapped here too. */
export class MarketScene extends Phaser.Scene {
  private run!: RunState;
  private stands: Stand[] = [];
  /** The offer that's selected: picking it once more buys it. */
  private picked: number | null = null;
  private swaps: TrinketSwaps | null = null;
  private way!: MenuButton;
  /** Leaving didn't work: say so. */
  private lost = false;
  /** Waiting for the backend, or leaving. */
  private busy = false;
  private purse!: Phaser.GameObjects.Text;
  private goal!: Phaser.GameObjects.Text;
  private words!: Phaser.GameObjects.Text;
  private bubble!: Phaser.GameObjects.Container;
  private faces!: { calm: Phaser.GameObjects.Image; joy: Phaser.GameObjects.Image; head: Phaser.GameObjects.Container };
  private said = 0;

  constructor() {
    super("MarketScene");
  }

  create(run: RunState): void {
    this.run = run;
    this.stands = [];
    this.picked = null;
    this.busy = false;
    this.said = run.seed + run.level;
    const { width, height } = uiCamera(this);
    backdrop(this, 0.6);
    this.cameras.main.fadeIn(250, 0, 0, 0);
    paintAhead(this, run, 900);

    const { back, front } = stall(this, width, AWNING, COUNTER, SHOP_BOTTOM);
    this.addSquint(back, front, width / 2);
    this.add.text(width / 2, 34, t("Squint's Market"), titleStyle(44)).setOrigin(0.5);

    panel(this, 116, AWNING + 26, 366, 146, 0.94);
    this.add.text(140, AWNING + 52, t("To spend"), textStyle(19, "#d7ccc8")).setOrigin(0, 0.5);
    this.purse = this.add.text(140, AWNING + 82, "", textStyle(30, "#ffd54f", { fontStyle: "bold" })).setOrigin(0, 0.5);
    this.add.text(140, AWNING + 118, t("To earn on level {n}", { n: run.level }), textStyle(19, "#d7ccc8")).setOrigin(0, 0.5);
    this.goal = this.add.text(140, AWNING + 146, "", textStyle(24, "#fff3d6", { fontStyle: "bold" })).setOrigin(0, 0.5);

    const offers = run.market?.offers ?? [];
    const x0 = (width - cardsWidth(offers.length)) / 2;
    const combos = comboNotes(this.registry, run);
    offers.forEach((offer, i) => {
      const card = new UpgradeCard(this, x0 + i * (CARD_W + CARD_GAP), CARD_Y, offer.upgrade, {
        index: i,
        owned: (run.upgrades[offer.upgrade.id] ?? 0) - (offer.sold ? 1 : 0),
        bosses: (this.registry.get("bosses") as BossInfo[] | undefined) ?? [],
        nextBoss: run.boss?.id,
        combo: combos(offer.upgrade.id),
        below: TAG_Y + TAG_H - CARD_H,
        mystery: !offer.sold,
        replaces: offer.sold ? null : this.held(offer.upgrade),
        locked: () => this.busy || this.picked === i || Boolean(this.run.market?.offers[i].sold),
        onPick: () => this.pick(i),
      });
      const tag = marketPart(this, "tag", CARD_W / 2, TAG_Y);
      const price = this.add.text(CARD_W / 2 + 13, TAG_Y + 32, "", { fontFamily: UI_FONT, fontSize: "27px", fontStyle: "bold", color: "#3a2010", resolution: 2.6 }).setOrigin(0.5);
      card.card.add([tag, price]);
      this.stands.push({ card, tag, price });
      if (offer.sold) this.stamp(i, false);
    });
    this.way = new MenuButton(this, this.add.container(0, 0), width / 2 - 190, height - 72, 380, forTouch(62, 52), "", () => void this.leave(), 22);
    // One card leaves room for the shelves with your trinkets on either side of it
    this.swaps = null;
    if (run.trinkets.length > 0 && offers.length <= 1) {
      this.swaps = trinketSwaps(this, (width - TRINKET_SHELVES_W) / 2, SHELVES_Y, run, {
        shape: "shelves",
        locked: () => this.busy,
        onRun: (now) => (this.run = now),
        onSaved: () => this.refresh(),
        onError: () => this.speak(LOST),
        onKeys: () => this.refresh(),
      });
    }
    this.refresh();
    if (this.lost) this.speak(LOST);
    else this.say("hello");
    this.lost = false;

    this.input.keyboard?.on("keydown-ENTER", (event: KeyboardEvent) => !event.repeat && this.enter());
  }

  private enter(): void {
    const { enters } = this;
    if (enters === "swap") this.swaps?.bar.confirm();
    else if (enters === "buy") this.pick(this.picked!);
    else void this.leave();
  }

  private get enters(): ReturnType<typeof onEnter> {
    return onEnter(this.swaps?.bar.keyed ?? false, this.picked !== null);
  }

  /** Behind the counter: Squint, breathing and peering about. */
  private addSquint(back: Phaser.GameObjects.Image, front: Phaser.GameObjects.Image, x: number): void {
    const body = marketPart(this, "body", x, COUNTER + 4);
    const calm = marketPart(this, "head");
    const joy = marketPart(this, "headJoy").setVisible(false);
    const head = this.add.container(x, COUNTER - 74, [calm, joy]);
    this.faces = { calm, joy, head };
    const paws = [-78, 78].map((dx) => marketPart(this, "paw", x + dx, COUNTER + 2).setFlipX(dx > 0));
    this.children.moveAbove(body, back);
    this.children.moveAbove(head, body);
    this.children.moveAbove(front, head);
    paws.forEach((paw) => this.children.moveAbove(paw, front));
    this.tweens.add({ targets: [body, head], scaleY: "*=1.02", duration: 1500, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    this.tweens.add({ targets: head, angle: { from: -2.5, to: 2.5 }, x: { from: x - 4, to: x + 4 }, duration: 2600, yoyo: true, repeat: -1, ease: "Sine.inOut" });
    this.words = this.add.text(208, 0, "", inLanguage({ fontFamily: UI_FONT, fontSize: "21px", color: "#3a2010", align: "center", wordWrap: { width: 320 }, resolution: 2.6 })).setOrigin(0.5);
    this.bubble = this.add.container(x + 100, COUNTER - 112, [marketPart(this, "bubble"), this.words]);
  }

  private say(kind: Remark): void {
    this.speak(remark(kind, this.said++));
  }

  private speak(words: string): void {
    this.words.setText(words);
    this.tweens.killTweensOf(this.bubble);
    this.tweens.add({ targets: this.bubble, scale: { from: 0.86, to: 1 }, duration: 220, ease: "Back.out" });
  }

  /** Amounts and price tags; what a selected offer would leave is shown before you buy it. */
  private refresh(): void {
    const { market } = this.run;
    if (!market) return;
    const offer = this.picked === null ? null : market.offers[this.picked];
    const left = offer && afterBuying(this.run, offer.price);
    const arrow = (now: string, then: string | null) => (then === null || then === now ? now : `${now}  →  ${then}`);
    this.purse.setText(arrow(fmt(market.purse), left && fmt(left.purse)));
    this.goal.setText(arrow(fmt(toGo(this.run)), left && fmt(left.toGo)));
    const bought = market.offers.some((o) => o.sold);
    this.way.setText(`${bought || !offer ? t("On to level {n}", { n: this.run.level }) : t("Leave without it")}${TOUCH || this.enters !== "leave" ? "" : "  (Enter)"}`);
    this.goal.setColor((left?.toGo ?? toGo(this.run)) > toGo(this.run) ? "#ffab91" : "#fff3d6");
    this.stands.forEach(({ card, tag, price }, i) => {
      const o = market.offers[i];
      const ok = canAfford(this.run, o);
      tag.setTexture(marketTexture(this, ok ? (i === this.picked ? "tagPicked" : "tag") : "tagOff"));
      price.setText(i === this.picked ? t("Buy for {price}?", { price: fmt(o.price) }) : fmt(o.price)).setAlpha(ok || o.sold ? 1 : 0.75);
      price.setScale(Math.min(1, 166 / price.width)).setX(CARD_W / 2 + (o.sold ? -16 : 13)); // room for the stamp
      const transformations = (this.registry.get("transformations") as Transformation[] | undefined) ?? [];
      card.update(o.sold ? [] : familyProgress(card.upgrade, this.run, transformations), this.run.effects.extra_charges);
    });
  }

  /** Once to select (it shows what you'd have left), once more to buy. */
  private pick(i: number): void {
    const offer = this.run.market?.offers[i];
    if (this.busy || !offer || offer.sold) return;
    this.swaps?.bar.letGo();
    if (!canAfford(this.run, offer)) {
      sound.nope();
      this.select(null);
      this.say("poor");
      const { price } = this.stands[i];
      this.tweens.add({ targets: price, x: { from: price.x - 6, to: price.x }, duration: 260, ease: "Elastic.out" });
      return;
    }
    if (this.picked === i) return void this.buy(i);
    sound.click();
    this.select(i);
    const held = this.held(offer.upgrade);
    if (held) this.speak(t("That's an active, and you can only carry one. Your {name} would have to go!", { name: held.name }));
    else this.say(`look_${priceFeel(offer.price, this.run.market?.quota ?? 0)}`);
  }

  /** The active you hold, if the offer is an active too. Even if it's more of the same: that's for you to find out. */
  private held(offer: Upgrade): { name: string; levels: number } | null {
    const upgrades = (this.registry.get("upgrades") as Upgrade[] | undefined) ?? [];
    return replacedActive({ id: "", kind: offer.kind }, this.run.upgrades, upgrades);
  }

  private select(i: number | null): void {
    if (this.picked !== null && this.picked !== i) this.stands[this.picked].card.light(false);
    this.picked = i;
    if (i !== null) this.stands[i].card.light(true);
    this.refresh();
  }

  private async buy(i: number): Promise<void> {
    const offer = this.run.market!.offers[i];
    const api = this.registry.get("api") as GameApi;
    this.busy = true;
    try {
      await this.swaps?.saved();
      const { run_id } = this.run;
      const sold = (now: RunState) => Boolean(now.market?.offers.some((o) => o.sold && o.upgrade.id === offer.upgrade.id));
      this.run = await ask(this, () => takeStep(api, run_id, () => api.buy(run_id, offer.upgrade.id), sold));
    } catch {
      if (!this.scene.isActive()) return;
      this.busy = false;
      this.select(null);
      this.speak(LOST);
      return;
    }
    noteNewUpgrade(this, offer.upgrade.id);
    (this.registry.get("tracker") as AchievementTracker).add("market_buys");
    if (!this.scene.isActive()) return;
    this.busy = false;
    this.select(null);
    this.stamp(i, true);
    sound.sold();
    this.stands[i].card.reveal(() => this.burst(i));
    this.say(`sold_${priceFeel(offer.price, this.run.market?.quota ?? 0)}`);
    this.cheer();
    this.swaps?.bar.update(this.run); // it may have completed a transformation
  }

  private cheer(): void {
    const { calm, joy, head } = this.faces;
    calm.setVisible(false);
    joy.setVisible(true);
    this.tweens.add({ targets: head, y: COUNTER - 88, duration: 130, yoyo: true, repeat: 2, ease: "Quad.out" });
    this.time.delayedCall(1700, () => {
      calm.setVisible(true);
      joy.setVisible(false);
    });
  }

  /** What was behind the question mark, in a burst of light. */
  private burst(i: number): void {
    const { card } = this.stands[i];
    const at = { x: card.x + CARD_W / 2, y: card.y + MEDAL_Y };
    sound.fanfare([72, 79]);
    const rays = this.add.image(at.x, at.y, "fx:rays").setBlendMode("ADD").setTint(0xffe08a).setAlpha(0);
    this.children.moveBelow(rays, card.card);
    this.tweens.add({ targets: rays, alpha: { from: 0.8, to: 0 }, scale: { from: 1, to: 3.2 }, angle: 80, duration: 900, ease: "Cubic.out", onComplete: () => rays.destroy() });
    this.add.particles(at.x, at.y, "fx:spark", { speed: { min: 90, max: 330 }, scale: { start: 0.75, end: 0 }, lifespan: { min: 350, max: 700 }, rotate: { min: 0, max: 180 }, tint: [0xffffff, 0xffe082, 0xffc107], blendMode: "ADD", emitting: false }).explode(26);
  }

  /** SOLD, on the price tag: the card itself now says what you got. */
  private stamp(i: number, fresh: boolean): void {
    const { card } = this.stands[i];
    const mark = marketPart(this, "sold", CARD_W / 2 + 120, TAG_Y + 30);
    const scale = mark.scale * 0.52;
    card.card.add(mark.setScale(scale));
    if (!fresh) return;
    this.tweens.add({ targets: mark, scale: { from: scale * 2.2, to: scale }, alpha: { from: 0, to: 1 }, duration: 190, ease: "Quad.in" });
    const at = { x: card.x + CARD_W / 2, y: card.y + TAG_Y + 30 };
    this.add.particles(at.x, at.y, "fx:coin", { speed: { min: 120, max: 320 }, angle: { min: 210, max: 330 }, gravityY: 700, scale: { min: 0.2, max: 0.4 }, rotate: { start: 0, end: 540 }, lifespan: 900, emitting: false }).explode(12);
  }

  private async leave(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const api = this.registry.get("api") as GameApi;
    const { run_id } = this.run;
    try {
      this.scene.start("GameScene", await leaveWith(this, () => Promise.resolve(this.swaps?.saved()).then(() => takeStep(api, run_id, () => api.leaveMarket(run_id), isPlaying))));
    } catch {
      this.lost = true;
      this.scene.restart(this.run);
    }
  }
}
