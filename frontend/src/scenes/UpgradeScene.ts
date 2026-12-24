import Phaser from "phaser";
import type { GameApi } from "../api/game";
import { paintAhead } from "../art/preload";
import { BoardImage } from "../art/plates";
import { sound } from "../audio/sound";
import { matchesFor, matchNote, theBoss } from "../game/against";
import { familyProgress } from "../game/transformations";
import type { BossInfo, RunState, Transformation, Trinket, Upgrade } from "../game/types";
import { kindColor, medal } from "../ui/icon";
import { backdrop, fadeAway, uiCamera, textStyle, titleStyle, UI_FONT } from "../ui/style";
import { forTouch, TOUCH } from "../ui/touch";
import { TRINKET_BAR_W, TrinketBar } from "../ui/trinketBar";

const CARD_W = 394;
const CARD_H = 344;
const GAP = 26;
/** The picture on top of the card sticks out a little. */
const MEDAL_R = 52;
const MEDAL_Y = 38;
const NAME_Y = 112;
/** The chosen card gets this long before the screen goes dark. */
const CELEBRATE_MS = 420;

function cardTheme(upgrade: Upgrade): { tag: string; color: number; text: string } {
  const color = kindColor(upgrade);
  if (upgrade.hook_form) return { tag: "HOOK FORM", color, text: "#ffd54f" };
  if (upgrade.kind === "active") return { tag: "ACTIVE", color, text: "#ffab91" };
  return { tag: "PASSIVE", color, text: "#90caf9" };
}

interface Card {
  card: Phaser.GameObjects.Container;
  picture: Phaser.GameObjects.Container;
  halo: Phaser.GameObjects.Image;
  x: number;
  y: number;
}

/** After passing a level: swap trinkets, then pick 1 of the upgrades the backend offered. */
export class UpgradeScene extends Phaser.Scene {
  private choosing = false;
  /** The run as the backend last confirmed it. */
  private run!: RunState;
  /** Trinket changes still on their way to the backend (picking an upgrade waits for them). */
  private saving: Promise<void> = Promise.resolve();
  private error: Phaser.GameObjects.Text | null = null;
  private cards: Card[] = [];
  /** The last pick didn't get through: say so. */
  private failed = false;

  constructor() {
    super("UpgradeScene");
  }

  create(run: RunState): void {
    this.choosing = false;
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
    const totalW = choices.length * CARD_W + (choices.length - 1) * GAP;
    const choose = async (upgrade: Upgrade) => {
      if (this.choosing) return;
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
        this.registry.set("newUpgrade", upgrade.id);
        this.scene.start("GameScene", next);
      } catch {
        this.failed = true;
        this.scene.restart(this.run);
      }
    };

    const transformations = (this.registry.get("transformations") as Transformation[] | undefined) ?? [];
    const cardY = hasTrinkets ? forTouch(172, 198) : height / 2 - CARD_H / 2 + 50;
    const painters = choices.map((upgrade, i) => {
      const x = (width - totalW) / 2 + i * (CARD_W + GAP);
      return this.drawCard(x, cardY, i + 1, upgrade, run.upgrades[upgrade.id] ?? 0, () => void choose(upgrade), i);
    });
    // Transformation progress and uses per level depend on which trinkets are in use.
    const paintCards = () => choices.forEach((upgrade, i) => painters[i](familyProgress(upgrade, this.run, transformations), this.run.effects.extra_charges));
    paintCards();
    if (hasTrinkets) this.addTrinketBar((width - TRINKET_BAR_W) / 2, cardY + CARD_H + forTouch(16, 22), transformations, paintCards);

    const keys = ["ONE", "TWO", "THREE"];
    choices.forEach((upgrade, i) => this.input.keyboard?.once(`keydown-${keys[i]}`, () => void choose(upgrade)));
    const hint = hasTrinkets
      ? forTouch("Tap a card to pick it     ·     Tap trinkets to swap them", "Pick a card: click or 1 / 2 / 3     ·     Swap trinkets: click, or ← → and Enter")
      : forTouch("Tap a card to pick it", "Click a card or press 1 / 2 / 3");
    if (this.failed) this.showError();
    this.add.text(width / 2, hasTrinkets ? height - 36 : height - 60, hint, textStyle(hasTrinkets ? 19 : 22, "#d7ccc8")).setOrigin(0.5);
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

  /** Draws an upgrade card; the function it returns sets what depends on trinkets: transformation lines and uses per level. */
  private drawCard(x: number, y: number, key: number, upgrade: Upgrade, owned: number, onPick: () => void, index: number): (family: string[], extraUses: number) => void {
    const theme = cardTheme(upgrade);
    const mid = CARD_W / 2;
    const card = this.add.container(x, y + 46).setAlpha(0);
    this.tweens.add({ targets: card, y, alpha: 1, delay: 60 + index * 110, duration: 380, ease: "Back.out" });

    const board = new BoardImage(this, 0, 0, CARD_W, CARD_H, "card", theme.color);
    const halo = this.add.image(mid, MEDAL_Y, "fx:glow").setScale(4.6).setTint(theme.color).setAlpha(0).setBlendMode("ADD");
    const picture = medal(this, upgrade.id, mid, MEDAL_Y, MEDAL_R, theme.color);
    const inset = this.add.graphics().fillStyle(0x140a04, 0.34).fillRoundedRect(16, NAME_Y + 22, CARD_W - 32, CARD_H - NAME_Y - 38, 12); // calm wood behind the words
    card.add([board.image, inset, halo, picture]);
    this.tweens.add({ targets: picture, scale: { from: 0, to: 1 }, delay: 220 + index * 110, duration: 380, ease: "Back.out" });

    // Key badge and type tag
    const badge = this.add.graphics();
    if (!TOUCH) {
      badge.fillStyle(0x140a04, 0.6).fillRoundedRect(21, 23, 34, 34, 8);
      badge.fillStyle(0xffca28).fillRoundedRect(22, 22, 32, 31, 7).fillStyle(0xffffff, 0.35).fillRoundedRect(25, 24, 26, 11, 5);
      card.add([badge, this.add.text(38, 37, String(key), { fontFamily: UI_FONT, fontSize: "20px", fontStyle: "bold", color: "#2a1607", resolution: 2.5 }).setOrigin(0.5)]);
    }
    card.add(this.add.text(CARD_W - 24, 36, theme.tag, textStyle(14, theme.text, { fontStyle: "bold", strokeThickness: 4 })).setOrigin(1, 0.5));

    const name = this.add.text(mid, NAME_Y, upgrade.name, textStyle(29, "#ffd54f", { fontStyle: "bold" })).setOrigin(0.5);
    name.setScale(Math.min(1, (CARD_W - 40) / name.width));
    const about = this.add.text(mid, 0, upgrade.description, textStyle(19, "#f7ecd2", { align: "center", wordWrap: { width: CARD_W - 48 } })).setOrigin(0.5);
    // What it does to one boss in particular; it stands out when that boss is next
    const next = upgrade.against !== null && upgrade.against.boss === this.run.boss?.id;
    const note = matchNote(upgrade, this.bosses);
    const match = this.add.text(mid, 0, note, textStyle(16, next ? "#ffd54f" : "#ffb199", { align: "center", fontStyle: next ? "bold" : "normal", wordWrap: { width: CARD_W - 52 } })).setOrigin(0.5);
    const usesLine = this.add.text(mid, CARD_H - 62, "", textStyle(17, "#ffab91", { fontStyle: "bold" })).setOrigin(0.5);
    const familyLines = this.add.container(0, 0);
    card.add([name, about, match, usesLine, familyLines]);
    this.levelMark(card, mid, CARD_H - 34, owned, upgrade.max_stacks);

    const zone = this.add.zone(x, y, CARD_W, CARD_H).setOrigin(0).setInteractive({ useHandCursor: true });
    const hover = (on: boolean) => {
      if (this.choosing) return;
      board.look(on ? "cardLit" : "card", theme.color);
      this.tweens.add({ targets: card, y: on ? y - 10 : y, duration: 140, ease: "Quad.out" });
      this.tweens.add({ targets: halo, alpha: on ? 0.55 : 0, duration: 160 });
      this.tweens.add({ targets: picture, scale: on ? 1.12 : 1, duration: 160, ease: "Back.out" });
    };
    zone.on("pointerover", () => hover(true));
    zone.on("pointerout", () => hover(false));
    zone.on("pointerdown", onPick);
    this.cards.push({ card, picture, halo, x, y });

    return (family, extraUses) => {
      if (upgrade.kind === "active") {
        const uses = (upgrade.charges ?? 0) * (owned + 1) + extraUses;
        usesLine.setText(`${uses} use${uses > 1 ? "s" : ""} per level`);
      }
      // The description gets the room between the name and the lines below it, as large as fits.
      const top = NAME_Y + 22;
      const bottom = CARD_H - (upgrade.kind === "active" ? 76 : 52) - family.length * 24;
      let size = forTouch(23, 20);
      const height = () => about.setFontSize(size).height + (note ? match.setFontSize(Math.max(12, size - 3)).height + 8 : 0);
      while (height() > bottom - top && size > 12) size--;
      const first = (top + bottom - height()) / 2;
      about.setY(first + about.height / 2);
      match.setY(first + about.height + 8 + match.height / 2);
      familyLines.removeAll(true);
      family.forEach((line, k) => {
        const ready = line.endsWith("TRANSFORM!");
        const style = textStyle(17, ready ? "#ffd54f" : "#ce93d8", { fontStyle: ready ? "bold" : "normal" });
        familyLines.add(this.add.text(mid, bottom + 12 + k * 24, `★ ${line}`, style).setOrigin(0.5));
      });
    };
  }

  /** "New", or a row of pips: the levels you have, and the one you'd get. */
  private levelMark(card: Phaser.GameObjects.Container, x: number, y: number, owned: number, max: number): void {
    const label = this.add.text(x, y, owned === 0 ? "New" : `Level ${owned + 1}`, textStyle(17, "#a5d6a7", { fontStyle: "bold" })).setOrigin(0.5);
    card.add(label);
    if (max < 2) return;
    const pips = this.add.graphics();
    const w = label.width + 14 + max * 16;
    label.setX(x - w / 2 + label.width / 2);
    for (let i = 0; i < max; i++) {
      const px = x - w / 2 + label.width + 22 + i * 16;
      pips.fillStyle(0x140a04, 0.9).fillCircle(px, y, 7).fillStyle(i < owned ? 0xffc933 : i === owned ? 0x8bd450 : 0x5d4a3a).fillCircle(px, y, 5);
      if (i <= owned) pips.fillStyle(0xffffff, 0.55).fillCircle(px - 1.5, y - 1.8, 1.7);
    }
    card.add(pips);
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
