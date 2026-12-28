import Phaser from "phaser";
import type { GameApi } from "../api/game";
import { paintAhead } from "../art/preload";
import { sound } from "../audio/sound";
import { replacedActive } from "../game/actives";
import { offeredOnce } from "../game/offers";
import { familyProgress } from "../game/transformations";
import type { BossInfo, RunState, Transformation, Upgrade } from "../game/types";
import { t } from "../i18n";
import { backdrop, uiCamera, textStyle, titleStyle } from "../ui/style";
import { forTouch } from "../ui/touch";
import { TRINKET_BAR_W } from "../ui/trinketBar";
import { comboNotes } from "./comboNotes";
import { isPlaying, leaveWith, noteNewUpgrade, takeStep } from "./flow";
import { trinketSwaps } from "./trinketSwaps";
import { CARD_GAP, CARD_H, CARD_W, cardsScale, cardsWidth, MEDAL_Y, UpgradeCard } from "../ui/upgradeCard";

/** A card that costs you your active asks once more; a double click is too quick to be an answer, ms. */
const THINK_MS = 300;
/** Cards without a Pact of Echoes. */
const CHOICES = 3;
/** The chosen card gets this long before the screen goes dark. */
const CELEBRATE_MS = 420;

/** After passing a level (a boss opens the market instead): swap trinkets, then pick 1 of the upgrades the backend offered. */
export class UpgradeScene extends Phaser.Scene {
  private choosing = false;
  /** The card that asked "are you sure?", and when. */
  private asked: { index: number; at: number } | null = null;
  /** The run as the backend last confirmed it. */
  private run!: RunState;
  private error: Phaser.GameObjects.Text | null = null;
  private cards: UpgradeCard[] = [];
  /** Four cards are drawn smaller than three. */
  private scaling = 1;
  /** The last pick didn't get through: say so. */
  private failed = false;

  constructor() {
    super("UpgradeScene");
  }

  create(run: RunState): void {
    this.choosing = false;
    this.asked = null;
    this.run = run;
    let saved = () => Promise.resolve(); // trinket changes on their way to the backend: picking an upgrade waits for them
    this.error = null;
    this.cards = [];
    const { width, height } = uiCamera(this);
    const api = this.registry.get("api") as GameApi;
    backdrop(this, 0.65);
    this.cameras.main.fadeIn(250, 0, 0, 0);
    paintAhead(this, run);

    // With trinkets to manage, everything moves up to make room for them.
    const hasTrinkets = run.trinkets.length > 0;
    this.add.text(width / 2, hasTrinkets ? 62 : 104, t("Choose an upgrade"), titleStyle(hasTrinkets ? 56 : 62)).setOrigin(0.5);
    this.add.text(width / 2, hasTrinkets ? 116 : 169, [t("Next: Level {n}", { n: run.level }), run.boss ? t("BOSS: {name}", { name: run.boss.name }) : t("Target ${n}", { n: run.target }), t("You have ${n}", { n: run.money })].join("   ·   "), textStyle(24, "#f3e5c0")).setOrigin(0.5);

    const choices = run.upgrade_choices;
    const upgrades = (this.registry.get("upgrades") as Upgrade[] | undefined) ?? [];
    const loses = choices.map((upgrade) => replacedActive(upgrade, run.upgrades, upgrades));
    const choose = async (upgrade: Upgrade) => {
      if (this.choosing || (loses[choices.indexOf(upgrade)] && !this.sure(choices.indexOf(upgrade)))) return;
      this.choosing = true;
      sound.fanfare([72, 79]);
      this.celebrate(choices.indexOf(upgrade));
      try {
        const next = await leaveWith(this, () => saved().then(() => takeStep(api, run.run_id, () => api.chooseUpgrade(run.run_id, upgrade.id), isPlaying)), CELEBRATE_MS);
        noteNewUpgrade(this, upgrade.id);
        this.scene.start("GameScene", next);
      } catch {
        this.failed = true;
        this.scene.restart(this.run);
      }
    };

    const transformations = (this.registry.get("transformations") as Transformation[] | undefined) ?? [];
    const cardY = hasTrinkets ? forTouch(172, 198) : height / 2 - CARD_H / 2 + 50;
    const scale = cardsScale(choices.length, width - 44);
    this.scaling = scale;
    this.cards = choices.map(
      (upgrade, i) =>
        new UpgradeCard(this, width / 2 + (i * (CARD_W + CARD_GAP) - cardsWidth(choices.length) / 2) * scale, cardY + (CARD_H * (1 - scale)) / 2, upgrade, {
          index: i,
          scale,
          owned: run.upgrades[upgrade.id] ?? 0,
          bosses: this.bosses,
          nextBoss: run.boss?.id,
          replaces: loses[i],
          once: offeredOnce(upgrade, run.upgrades),
          locked: () => this.choosing || this.asked?.index === i,
          onPick: () => void choose(upgrade),
        }),
    );
    // Transformation progress, uses per level and pairs depend on which trinkets are in use.
    const paintCards = () => {
      const combos = comboNotes(this.registry, this.run);
      this.cards.forEach((card) => card.update(familyProgress(card.upgrade, this.run, transformations), this.run.effects.extra_charges, combos(card.upgrade.id)));
    };
    paintCards();
    if (choices.length > CHOICES) this.echo(this.cards.slice(CHOICES - 1));
    if (hasTrinkets) {
      const swaps = trinketSwaps(this, (width - TRINKET_BAR_W) / 2, cardY + CARD_H + forTouch(16, 22), run, {
        locked: () => this.choosing,
        onRun: (now) => {
          this.run = now;
          this.error?.destroy();
        },
        onSaved: paintCards,
        onError: () => this.showError(),
      });
      saved = swaps.saved;
      this.input.keyboard?.on("keydown-ENTER", () => swaps.bar.confirm());
    }

    const hint = hasTrinkets
      ? forTouch([t("Tap a card to pick it"), t("Tap a trinket to read or swap it")], [t("Click a card to pick it"), t("Swap trinkets: click, or ← → and Enter")]).join("     ·     ")
      : forTouch(t("Tap a card to pick it"), t("Click a card to pick it"));
    if (this.failed) this.showError();
    this.add.text(width / 2, hasTrinkets ? height - 36 : height - 60, hint, textStyle(hasTrinkets ? 19 : 22, "#d7ccc8")).setOrigin(0.5);
  }

  /** This card takes the place of your active. The first pick only asks; true once it's picked again. */
  private sure(index: number): boolean {
    const now = this.time.now;
    const before = this.asked;
    if (before?.index === index) return now - before.at >= THINK_MS;
    if (before) {
      this.cards[before.index].light(false);
      this.cards[before.index].warn(false);
    }
    this.asked = { index, at: now };
    this.cards[index].light(true);
    this.cards[index].warn(true);
    sound.nope();
    return false;
  }

  private get bosses(): BossInfo[] {
    return (this.registry.get("bosses") as BossInfo[] | undefined) ?? [];
  }

  private showError(): void {
    this.failed = false;
    this.error?.destroy();
    this.error = this.add.text(this.cameras.main.midPoint.x, this.run.trinkets.length > 0 ? forTouch(146, 146) : 206, t("Could not reach the game server. Try again."), textStyle(22, "#ff8a80")).setOrigin(0.5);
  }

  /** Pact of Echoes: the card after the third is its echo. Ghosts of it slide out until the last one stays. */
  private echo([third, ...more]: UpgradeCard[]): void {
    const w = CARD_W * this.scaling;
    const h = CARD_H * this.scaling;
    for (const card of more) {
      const mid = { x: card.x + w / 2, y: card.y + h / 2 };
      for (let k = 0; k < 3; k++) {
        const ghost = this.add.graphics({ x: third.x + w / 2, y: mid.y }).fillStyle(0x8a4fe0, 0.45).fillRoundedRect(-w / 2, -h / 2, w, h, 16).lineStyle(4, 0xd9b8ff).strokeRoundedRect(-w / 2, -h / 2, w, h, 16).setBlendMode("ADD").setAlpha(0);
        this.children.moveBelow(ghost, card.card);
        this.tweens.add({ targets: ghost, x: mid.x, delay: 330 + k * 120, duration: 420, ease: "Cubic.out" });
        this.tweens.add({ targets: ghost, alpha: { from: 0.55 - k * 0.12, to: 0 }, delay: 330 + k * 120, duration: 760, ease: "Quad.in", onComplete: () => ghost.destroy() });
      }
      const aura = this.add.image(mid.x, mid.y, "fx:glow").setTint(0x9a5cff).setBlendMode("ADD").setAlpha(0).setDisplaySize(w * 1.7, h * 1.6);
      this.children.moveBelow(aura, card.card);
      this.tweens.add({ targets: aura, alpha: 0.5, delay: 420, duration: 500 });
      this.tweens.add({ targets: aura, alpha: 0.28, delay: 950, duration: 1400, yoyo: true, repeat: -1, ease: "Sine.inOut" });
      this.time.delayedCall(360, () => sound.echo());
    }
  }

  /** The chosen card comes forward in a burst of light; the others drop away. */
  private celebrate(index: number): void {
    this.cards.forEach(({ card, picture, halo, x, y }, i) => {
      this.tweens.killTweensOf([card, picture, halo]);
      card.setAlpha(1);
      if (i !== index) {
        this.tweens.add({ targets: card, y: y + 90, alpha: 0, angle: i < index ? -5 : 5, duration: 260, ease: "Quad.in" });
        return;
      }
      const at = { x: x + (CARD_W / 2) * this.scaling, y: y + MEDAL_Y * this.scaling };
      const rays = this.add.image(at.x, at.y, "fx:rays").setBlendMode("ADD").setTint(0xffe08a).setAlpha(0).setScale(1);
      this.children.moveBelow(rays, card);
      this.tweens.add({ targets: rays, alpha: 0.8, scale: 3.4, angle: 70, duration: 520, ease: "Cubic.out" });
      picture.setScale(1);
      halo.setAlpha(0.8);
      this.tweens.add({ targets: card, y: y - 14, duration: 180, ease: "Back.out" });
      this.tweens.add({ targets: picture, scale: 1.35, duration: 240, ease: "Back.out" });
      const sparks = this.add.particles(at.x, at.y, "fx:spark", { speed: { min: 90, max: 330 }, scale: { start: 0.75, end: 0 }, lifespan: { min: 350, max: 700 }, rotate: { min: 0, max: 180 }, tint: [0xffffff, 0xffe082, 0xffc107], blendMode: "ADD", emitting: false });
      sparks.explode(26);
    });
  }
}
