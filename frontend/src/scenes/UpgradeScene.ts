import Phaser from "phaser";
import type { GameApi } from "../api/game";
import { paintAhead } from "../art/preload";
import { sound } from "../audio/sound";
import { replacedActive } from "../game/actives";
import { matchesFor, matchNote, theBoss } from "../game/against";
import { familyProgress } from "../game/transformations";
import type { BossInfo, RunState, Transformation, Trinket, Upgrade } from "../game/types";
import { backdrop, fadeAway, uiCamera, textStyle, titleStyle } from "../ui/style";
import { forTouch } from "../ui/touch";
import { TRINKET_BAR_W, TrinketBar } from "../ui/trinketBar";
import { noteNewUpgrade } from "./flow";
import { CARD_GAP, CARD_H, CARD_W, cardsWidth, MEDAL_Y, UpgradeCard } from "../ui/upgradeCard";

/** A card that costs you your active asks once more; a double click is too quick to be an answer, ms. */
const THINK_MS = 300;
/** The chosen card gets this long before the screen goes dark. */
const CELEBRATE_MS = 420;

/** After passing a level: swap trinkets, then pick 1 of the upgrades the backend offered. */
export class UpgradeScene extends Phaser.Scene {
  private choosing = false;
  /** The card that asked "are you sure?", and when. */
  private asked: { index: number; at: number } | null = null;
  /** The run as the backend last confirmed it. */
  private run!: RunState;
  /** Trinket changes still on their way to the backend (picking an upgrade waits for them). */
  private saving: Promise<void> = Promise.resolve();
  private error: Phaser.GameObjects.Text | null = null;
  private cards: UpgradeCard[] = [];
  /** The last pick didn't get through: say so. */
  private failed = false;

  constructor() {
    super("UpgradeScene");
  }

  create(run: RunState): void {
    this.choosing = false;
    this.asked = null;
    this.run = run;
    this.saving = Promise.resolve();
    this.error = null;
    this.cards = [];
    const { width, height } = uiCamera(this);
    const api = this.registry.get("api") as GameApi;
    backdrop(this, 0.65);
    this.cameras.main.fadeIn(250, 0, 0, 0);
    paintAhead(this, run);

    // With trinkets to manage, everything moves up to make room for them.
    const hasTrinkets = run.trinkets.length > 0;
    this.add.text(width / 2, hasTrinkets ? 62 : 104, "Choose an upgrade", titleStyle(hasTrinkets ? 56 : 62)).setOrigin(0.5);
    this.add.text(width / 2, hasTrinkets ? 116 : 169, `Next: Level ${run.level}   ·   ${run.boss ? `BOSS: ${run.boss.name}` : `Target $${run.target}`}   ·   You have $${run.money}`, textStyle(24, "#f3e5c0")).setOrigin(0.5);

    const choices = run.upgrade_choices;
    const upgrades = (this.registry.get("upgrades") as Upgrade[] | undefined) ?? [];
    const loses = choices.map((upgrade) => replacedActive(upgrade, run.upgrades, upgrades));
    const choose = async (upgrade: Upgrade) => {
      if (this.choosing || (loses[choices.indexOf(upgrade)] && !this.sure(choices.indexOf(upgrade)))) return;
      this.choosing = true;
      sound.fanfare([72, 79]);
      this.celebrate(choices.indexOf(upgrade));
      const seen = new Promise<void>((done) => this.time.delayedCall(CELEBRATE_MS, done));
      const chosen = this.saving.then(() => api.chooseUpgrade(run.run_id, upgrade.id)); // meanwhile
      chosen.catch(() => undefined); // dealt with below
      await seen;
      await fadeAway(this);
      try {
        const next = await chosen;
        noteNewUpgrade(this, upgrade.id);
        this.scene.start("GameScene", next);
      } catch {
        this.failed = true;
        this.scene.restart(this.run);
      }
    };

    const transformations = (this.registry.get("transformations") as Transformation[] | undefined) ?? [];
    const cardY = hasTrinkets ? forTouch(172, 198) : height / 2 - CARD_H / 2 + 50;
    this.cards = choices.map(
      (upgrade, i) =>
        new UpgradeCard(this, (width - cardsWidth(choices.length)) / 2 + i * (CARD_W + CARD_GAP), cardY, upgrade, {
          index: i,
          owned: run.upgrades[upgrade.id] ?? 0,
          bosses: this.bosses,
          nextBoss: run.boss?.id,
          replaces: loses[i],
          locked: () => this.choosing || this.asked?.index === i,
          onPick: () => void choose(upgrade),
        }),
    );
    // Transformation progress and uses per level depend on which trinkets are in use.
    const paintCards = () => this.cards.forEach((card) => card.update(familyProgress(card.upgrade, this.run, transformations), this.run.effects.extra_charges));
    paintCards();
    if (hasTrinkets) this.addTrinketBar((width - TRINKET_BAR_W) / 2, cardY + CARD_H + forTouch(16, 22), transformations, paintCards);

    const keys = ["ONE", "TWO", "THREE"];
    choices.forEach((upgrade, i) => this.input.keyboard?.on(`keydown-${keys[i]}`, (event: KeyboardEvent) => !event.repeat && void choose(upgrade)));
    const hint = hasTrinkets
      ? forTouch("Tap a card to pick it     ·     Tap trinkets to swap them", "Pick a card: click or 1 / 2 / 3     ·     Swap trinkets: click, or ← → and Enter")
      : forTouch("Tap a card to pick it", "Click a card or press 1 / 2 / 3");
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
    this.error = this.add.text(this.cameras.main.midPoint.x, this.run.trinkets.length > 0 ? forTouch(146, 146) : 206, "Could not reach the game server. Try again.", textStyle(22, "#ff8a80")).setOrigin(0.5);
  }

  /** The trinket slots and bag; every change goes to the backend, one at a time. */
  private addTrinketBar(x: number, y: number, transformations: Transformation[], onSaved: () => void): void {
    const api = this.registry.get("api") as GameApi;
    const { run_id, trinkets } = this.run;
    const seen = this.registry.get("trinketsSeen") as { run: string; ids: string[] } | undefined;
    const known = new Set(seen?.run === run_id ? seen.ids : []);
    this.registry.set("trinketsSeen", { run: run_id, ids: [...trinkets] });
    const names = new Map(transformations.map((t) => [t.id, t.name]));
    let changes = 0;
    const defs = new Map(((this.registry.get("trinkets") as Trinket[] | undefined) ?? []).map((t) => [t.id, t]));
    const { boss } = this.run;
    const bar = new TrinketBar(this, x, y, this.run, {
      defs,
      note: (id) => matchNote(defs.get(id), this.bosses),
      wanted: boss ? { ids: matchesFor(defs.values(), boss.id).map((t) => t.id), boss: theBoss(boss.name) } : null,
      transformationNames: (run) => run.transformations.map((id) => names.get(id) ?? id),
      fresh: new Set(trinkets.filter((id) => !known.has(id))),
      locked: () => this.choosing,
      onChange: (equipped) => {
        sound.click();
        const change = ++changes;
        this.saving = this.saving.then(async () => {
          try {
            this.run = await api.equipTrinkets(run_id, equipped);
            this.error?.destroy();
          } catch {
            this.showError();
          }
          if (change !== changes || !this.scene.isActive()) return; // a newer click is on its way
          bar.update(this.run);
          onSaved();
        });
      },
    });
    this.input.keyboard?.on("keydown-LEFT", () => bar.move(-1));
    this.input.keyboard?.on("keydown-RIGHT", () => bar.move(1));
    this.input.keyboard?.on("keydown-ENTER", () => bar.confirm());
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
      const at = { x: x + CARD_W / 2, y: y + MEDAL_Y };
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
