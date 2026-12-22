import Phaser from "phaser";
import type { GameApi } from "../api/game";
import { sound } from "../audio/sound";
import { familyProgress } from "../game/transformations";
import type { RunState, Transformation, Upgrade } from "../game/types";
import { backdrop, uiCamera, textStyle, titleStyle, UI_FONT } from "../ui/style";

const CARD_W = 360;
const CARD_H = 340;
const GAP = 40;

/** Card colors by kind: passive blue, active orange, hook form gold. */
function cardTheme(upgrade: Upgrade): { tag: string; color: number; text: string } {
  if (upgrade.hook_form) return { tag: "HOOK FORM", color: 0xffb300, text: "#ffd54f" };
  if (upgrade.kind === "active") return { tag: "ACTIVE", color: 0xff7043, text: "#ffab91" };
  return { tag: "PASSIVE", color: 0x64b5f6, text: "#90caf9" };
}

/** After passing a level: pick 1 of the upgrades the backend offered. */
export class UpgradeScene extends Phaser.Scene {
  private choosing = false;

  constructor() {
    super("UpgradeScene");
  }

  create(run: RunState): void {
    this.choosing = false;
    const { width, height } = uiCamera(this);
    const api = this.registry.get("api") as GameApi;
    backdrop(this, 0.65);
    this.cameras.main.fadeIn(250, 0, 0, 0);

    this.add.text(width / 2, 110, "Choose an upgrade", titleStyle(62)).setOrigin(0.5);
    this.add.text(width / 2, 175, `Next: Level ${run.level}   ·   Target $${run.target}   ·   You have $${run.money}`, textStyle(24, "#d6e2f5")).setOrigin(0.5);

    const choices = run.upgrade_choices;
    const totalW = choices.length * CARD_W + (choices.length - 1) * GAP;
    const choose = async (upgrade: Upgrade) => {
      if (this.choosing) return;
      this.choosing = true;
      sound.fanfare([72, 79]);
      try {
        this.scene.start("GameScene", await api.chooseUpgrade(run.run_id, upgrade.id));
      } catch {
        this.choosing = false;
        this.add.text(width / 2, height - 60, "Could not reach the backend. Try again.", textStyle(22, "#ff8a80")).setOrigin(0.5);
      }
    };

    const transformations = (this.registry.get("transformations") as Transformation[] | undefined) ?? [];
    choices.forEach((upgrade, i) => {
      const x = (width - totalW) / 2 + i * (CARD_W + GAP);
      const family = familyProgress(upgrade, run, transformations);
      this.drawCard(x, height / 2 - CARD_H / 2 + 50, i + 1, upgrade, run.upgrades[upgrade.id] ?? 0, family, () => void choose(upgrade), i);
    });

    const keys = ["ONE", "TWO", "THREE"];
    choices.forEach((upgrade, i) => this.input.keyboard?.once(`keydown-${keys[i]}`, () => void choose(upgrade)));
    this.add.text(width / 2, height - 60, "Click a card or press 1 / 2 / 3", textStyle(22, "#b0bed6")).setOrigin(0.5);
  }

  private drawCard(x: number, y: number, key: number, upgrade: Upgrade, owned: number, family: string[], onPick: () => void, index: number): void {
    const theme = cardTheme(upgrade);
    const card = this.add.container(x, y + 30).setAlpha(0);
    this.tweens.add({ targets: card, y, alpha: 1, delay: index * 90, duration: 320, ease: "Cubic.out" });

    const bg = this.add.graphics();
    const paint = (hover: boolean) => {
      bg.clear();
      bg.fillStyle(0x000000, 0.35).fillRoundedRect(4, 8, CARD_W, CARD_H, 18);
      bg.fillStyle(hover ? 0x1c2d55 : 0x121d3a, 0.96).fillRoundedRect(0, 0, CARD_W, CARD_H, 18);
      bg.fillStyle(theme.color, 0.9).fillRoundedRect(0, 0, CARD_W, 10, { tl: 18, tr: 18, bl: 0, br: 0 });
      bg.lineStyle(hover ? 4 : 2, hover ? 0xffe082 : theme.color, hover ? 1 : 0.8).strokeRoundedRect(0, 0, CARD_W, CARD_H, 18);
    };
    paint(false);
    card.add(bg);

    // Key badge and type pill
    const badge = this.add.graphics();
    badge.fillStyle(0xffca28).fillCircle(30, 38, 16);
    card.add(badge);
    card.add(this.add.text(30, 38, String(key), { fontFamily: UI_FONT, fontSize: "20px", fontStyle: "bold", color: "#081020" }).setOrigin(0.5));
    const pill = this.add.graphics();
    pill.fillStyle(theme.color, 0.25).fillRoundedRect(CARD_W - 140, 24, 120, 28, 14);
    pill.lineStyle(1.5, theme.color, 0.9).strokeRoundedRect(CARD_W - 140, 24, 120, 28, 14);
    card.add(pill);
    card.add(this.add.text(CARD_W - 80, 38, theme.tag, textStyle(15, theme.text, { fontStyle: "bold", strokeThickness: 3 })).setOrigin(0.5));

    card.add(this.add.text(CARD_W / 2, 92, upgrade.name, textStyle(32, "#ffd54f", { fontStyle: "bold" })).setOrigin(0.5));
    card.add(
      this.add
        .text(CARD_W / 2, 162, upgrade.description, textStyle(19, "#d6e2f5", { align: "center", wordWrap: { width: CARD_W - 44 } }))
        .setOrigin(0.5),
    );
    if (upgrade.kind === "active") {
      const uses = (upgrade.charges ?? 0) * (owned + 1);
      card.add(this.add.text(CARD_W / 2, CARD_H - 70, `${uses} use${uses > 1 ? "s" : ""} per level`, textStyle(18, "#ffab91")).setOrigin(0.5));
    }
    family.forEach((line, k) => {
      const ready = line.endsWith("TRANSFORM!");
      const style = textStyle(17, ready ? "#ffd54f" : "#ce93d8", { fontStyle: ready ? "bold" : "normal" });
      card.add(this.add.text(CARD_W / 2, CARD_H - 100 - k * 24, `★ ${line}`, style).setOrigin(0.5));
    });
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
  }
}
