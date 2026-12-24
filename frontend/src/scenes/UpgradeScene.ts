import Phaser from "phaser";
import type { GameApi } from "../api/game";
import { paintAhead } from "../art/preload";
import { sound } from "../audio/sound";
import { familyProgress } from "../game/transformations";
import type { RunState, Transformation, Trinket, Upgrade } from "../game/types";
import { backdrop, fadeAway, uiCamera, textStyle, titleStyle, UI_FONT } from "../ui/style";
import { forTouch } from "../ui/touch";
import { TRINKET_BAR_W, TrinketBar } from "../ui/trinketBar";

const CARD_W = 360;
const CARD_H = 340;
const GAP = 40;

/** Card colors by kind: passive blue, active orange, hook form gold. */
function cardTheme(upgrade: Upgrade): { tag: string; color: number; text: string } {
  if (upgrade.hook_form) return { tag: "HOOK FORM", color: 0xffb300, text: "#ffd54f" };
  if (upgrade.kind === "active") return { tag: "ACTIVE", color: 0xff7043, text: "#ffab91" };
  return { tag: "PASSIVE", color: 0x64b5f6, text: "#90caf9" };
}

/** After passing a level: swap trinkets, then pick 1 of the upgrades the backend offered. */
export class UpgradeScene extends Phaser.Scene {
  private choosing = false;
  /** The run as the backend last confirmed it. */
  private run!: RunState;
  /** Trinket changes still on their way to the backend (picking an upgrade waits for them). */
  private saving: Promise<void> = Promise.resolve();
  private error: Phaser.GameObjects.Text | null = null;

  constructor() {
    super("UpgradeScene");
  }

  create(run: RunState): void {
    this.choosing = false;
    this.run = run;
    this.saving = Promise.resolve();
    this.error = null;
    const { width, height } = uiCamera(this);
    const api = this.registry.get("api") as GameApi;
    backdrop(this, 0.65);
    this.cameras.main.fadeIn(250, 0, 0, 0);
    paintAhead(this, run);

    // With trinkets to manage, everything moves up to make room for them.
    const hasTrinkets = run.trinkets.length > 0;
    this.add.text(width / 2, hasTrinkets ? 78 : 110, "Choose an upgrade", titleStyle(62)).setOrigin(0.5);
    this.add.text(width / 2, hasTrinkets ? 140 : 175, `Next: Level ${run.level}   ·   Target $${run.target}   ·   You have $${run.money}`, textStyle(24, "#f3e5c0")).setOrigin(0.5);

    const choices = run.upgrade_choices;
    const totalW = choices.length * CARD_W + (choices.length - 1) * GAP;
    const choose = async (upgrade: Upgrade) => {
      if (this.choosing) return;
      this.choosing = true;
      sound.fanfare([72, 79]);
      await this.saving;
      const dark = fadeAway(this); // covers the trip to the server
      try {
        const [next] = await Promise.all([api.chooseUpgrade(run.run_id, upgrade.id), dark]);
        this.scene.start("GameScene", next);
      } catch {
        await dark;
        this.cameras.main.fadeIn(200, 0, 0, 0);
        this.choosing = false;
        this.showError();
      }
    };

    const transformations = (this.registry.get("transformations") as Transformation[] | undefined) ?? [];
    const cardY = hasTrinkets ? forTouch(200, 238) : height / 2 - CARD_H / 2 + 50;
    const painters = choices.map((upgrade, i) => {
      const x = (width - totalW) / 2 + i * (CARD_W + GAP);
      return this.drawCard(x, cardY, i + 1, upgrade, run.upgrades[upgrade.id] ?? 0, () => void choose(upgrade), i);
    });
    // Transformation progress and uses per level depend on which trinkets are in use.
    const paintCards = () => choices.forEach((upgrade, i) => painters[i](familyProgress(upgrade, this.run, transformations), this.run.effects.extra_charges));
    paintCards();
    if (hasTrinkets) this.addTrinketBar((width - TRINKET_BAR_W) / 2, cardY + CARD_H + forTouch(18, 24), transformations, paintCards);

    const keys = ["ONE", "TWO", "THREE"];
    choices.forEach((upgrade, i) => this.input.keyboard?.once(`keydown-${keys[i]}`, () => void choose(upgrade)));
    const hint = hasTrinkets
      ? forTouch("Tap a card to pick it     ·     Tap trinkets to swap them", "Pick a card: click or 1 / 2 / 3     ·     Swap trinkets: click, or ← → and Enter")
      : forTouch("Tap a card to pick it", "Click a card or press 1 / 2 / 3");
    this.add.text(width / 2, hasTrinkets ? height - 36 : height - 60, hint, textStyle(hasTrinkets ? 19 : 22, "#d7ccc8")).setOrigin(0.5);
  }

  private showError(): void {
    this.error?.destroy();
    this.error = this.add.text(this.cameras.main.midPoint.x, this.run.trinkets.length > 0 ? forTouch(174, 192) : 232, "Could not reach the game server. Try again.", textStyle(22, "#ff8a80")).setOrigin(0.5);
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
    const bar = new TrinketBar(this, x, y, this.run, {
      defs: new Map(((this.registry.get("trinkets") as Trinket[] | undefined) ?? []).map((t) => [t.id, t])),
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
    const card = this.add.container(x, y + 30).setAlpha(0);
    this.tweens.add({ targets: card, y, alpha: 1, delay: index * 90, duration: 320, ease: "Cubic.out" });

    const bg = this.add.graphics();
    const paint = (hover: boolean) => {
      bg.clear();
      bg.fillStyle(0x000000, 0.35).fillRoundedRect(4, 8, CARD_W, CARD_H, 18);
      bg.fillStyle(hover ? 0x4a3019 : 0x352211, 0.96).fillRoundedRect(0, 0, CARD_W, CARD_H, 18);
      bg.fillStyle(theme.color, 0.9).fillRoundedRect(0, 0, CARD_W, 10, { tl: 18, tr: 18, bl: 0, br: 0 });
      bg.lineStyle(hover ? 4 : 2, hover ? 0xffe082 : theme.color, hover ? 1 : 0.8).strokeRoundedRect(0, 0, CARD_W, CARD_H, 18);
    };
    paint(false);
    card.add(bg);

    // Key badge and type pill
    const badge = this.add.graphics();
    badge.fillStyle(0xffca28).fillCircle(30, 38, 16);
    card.add(badge);
    card.add(this.add.text(30, 38, String(key), { fontFamily: UI_FONT, fontSize: "20px", fontStyle: "bold", color: "#2a1607" }).setOrigin(0.5));
    const pill = this.add.graphics();
    pill.fillStyle(theme.color, 0.25).fillRoundedRect(CARD_W - 140, 24, 120, 28, 14);
    pill.lineStyle(1.5, theme.color, 0.9).strokeRoundedRect(CARD_W - 140, 24, 120, 28, 14);
    card.add(pill);
    card.add(this.add.text(CARD_W - 80, 38, theme.tag, textStyle(15, theme.text, { fontStyle: "bold", strokeThickness: 3 })).setOrigin(0.5));

    card.add(this.add.text(CARD_W / 2, 92, upgrade.name, textStyle(32, "#ffd54f", { fontStyle: "bold" })).setOrigin(0.5));
    const about = this.add.text(CARD_W / 2, 162, upgrade.description, textStyle(19, "#f3e5c0", { align: "center", wordWrap: { width: CARD_W - 44 } })).setOrigin(0.5);
    card.add(about);
    const usesLine = this.add.text(CARD_W / 2, CARD_H - 70, "", textStyle(18, "#ffab91")).setOrigin(0.5);
    card.add(usesLine);
    const familyLines = this.add.container(0, 0);
    card.add(familyLines);
    const level = upgrade.max_stacks === 1 ? "New" : owned === 0 ? `New · max ${upgrade.max_stacks}` : `Lv ${owned} → ${owned + 1} / ${upgrade.max_stacks}`;
    card.add(this.add.text(CARD_W / 2, CARD_H - 36, level, textStyle(18, "#a5d6a7")).setOrigin(0.5));

    const zone = this.add.zone(x, y, CARD_W, CARD_H).setOrigin(0).setInteractive({ useHandCursor: true });
    zone.on("pointerover", () => {
      paint(true);
      this.tweens.add({ targets: card, y: y - 8, duration: 120 });
    });
    zone.on("pointerout", () => {
      paint(false);
      this.tweens.add({ targets: card, y, duration: 120 });
    });
    zone.on("pointerdown", onPick);

    return (family, extraUses) => {
      if (upgrade.kind === "active") {
        const uses = (upgrade.charges ?? 0) * (owned + 1) + extraUses;
        usesLine.setText(`${uses} use${uses > 1 ? "s" : ""} per level`);
      }
      // The description gets the room between the name and the lines below it, as large as fits.
      const top = 116;
      const bottom = family.length > 0 ? CARD_H - 88 - family.length * 24 : CARD_H - (upgrade.kind === "active" ? 84 : 54);
      let size = forTouch(24, 19);
      while (about.setFontSize(size).height > bottom - top && size > 12) size--;
      about.setY(Math.max(162, top + about.height / 2));
      familyLines.removeAll(true);
      family.forEach((line, k) => {
        const ready = line.endsWith("TRANSFORM!");
        const style = textStyle(17, ready ? "#ffd54f" : "#ce93d8", { fontStyle: ready ? "bold" : "normal" });
        familyLines.add(this.add.text(CARD_W / 2, CARD_H - 100 - k * 24, `★ ${line}`, style).setOrigin(0.5));
      });
    };
  }
}
