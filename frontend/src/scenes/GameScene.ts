import Phaser from "phaser";
import type { GameApi } from "../api/game";
import { drawBlackHole, drawClaw, drawDrill, drawKraken, drawMidasClaw, drawSandworm } from "../components/drawHook";
import { drawMineral } from "../components/drawMineral";
import { drawMiner } from "../components/drawMiner";
import { GAME_HEIGHT, GAME_WIDTH } from "../config";
import { Hook } from "../entities/Hook";
import { ACTIVE_KEYS, canUseActive } from "../game/actives";
import { applyModifiers, DEFAULT_HOOK_PARAMS } from "../game/hookParams";
import { GROUND_Y, HOOK_ORIGIN } from "../game/layout";
import type { FieldItem, Mineral, RunState, Trinket, Upgrade } from "../game/types";

/** A field item plus the flags the hook needs. */
type HookItem = FieldItem & {
  small: boolean;
  magnetic: boolean;
  homingTarget: boolean;
  vacuumable: boolean;
  drillable: boolean;
};

/** Longest frame we simulate in one go (avoids huge jumps after a tab switch). */
const MAX_FRAME_SECONDS = 0.1;

/**
 * Plays one level. The frontend handles the hook, collisions and drawing;
 * every rule decision (money, explosions, level result) comes from the backend.
 */
export class GameScene extends Phaser.Scene {
  private run!: RunState;
  private api!: GameApi;
  private minerals!: Map<string, Mineral>;
  private hook!: Hook<HookItem>;
  private field: HookItem[] = [];
  private sprites = new Map<number, Phaser.GameObjects.Container>();
  private hookGraphics!: Phaser.GameObjects.Graphics;
  private hud!: {
    money: Phaser.GameObjects.Text;
    target: Phaser.GameObjects.Text;
    level: Phaser.GameObjects.Text;
    time: Phaser.GameObjects.Text;
    crit: Phaser.GameObjects.Text;
    status: Phaser.GameObjects.Text;
    upgrades: Phaser.GameObjects.Text;
    trinkets: Phaser.GameObjects.Text;
  };
  private upgradeDefs = new Map<string, Upgrade>();
  private trinketDefs = new Map<string, Trinket>();
  /** Active enhancements owned, in slot order (Q, W, E, ...). */
  private actives: Upgrade[] = [];
  private activeButtons: Phaser.GameObjects.Text[] = [];
  private reelBoostLeft = 0;
  private timeLeft = 0;
  private ended = false;
  /** Backend calls run one after another, so "finish level" always comes after the last collect. */
  private requests: Promise<unknown> = Promise.resolve();

  constructor() {
    super("GameScene");
  }

  init(run: RunState): void {
    this.run = structuredClone(run);
    this.field = [];
    this.sprites.clear();
    this.timeLeft = run.time_limit;
    this.ended = false;
    this.reelBoostLeft = 0;
    this.activeButtons = [];
    this.requests = Promise.resolve();
  }

  create(): void {
    this.api = this.registry.get("api") as GameApi;
    this.minerals = new Map((this.registry.get("minerals") as Mineral[]).map((m) => [m.id, m]));
    this.upgradeDefs = new Map(((this.registry.get("upgrades") as Upgrade[] | undefined) ?? []).map((u) => [u.id, u]));
    this.trinketDefs = new Map(((this.registry.get("trinkets") as Trinket[] | undefined) ?? []).map((t) => [t.id, t]));
    this.actives = Object.keys(this.run.active_charges)
      .map((id) => this.upgradeDefs.get(id))
      .filter((u): u is Upgrade => u !== undefined)
      .slice(0, ACTIVE_KEYS.length);
    this.field = this.run.items.map((item) => {
      const m = this.mineral(item);
      return {
        ...item,
        small: m.size === "small",
        magnetic: m.size === "small" && m.category === "gold",
        homingTarget: m.category === "gold" || m.category === "gem" || m.category === "chest",
        vacuumable: m.category !== "explosive",
        drillable: m.category === "rock",
      };
    });

    // Sky and dirt
    this.add.rectangle(0, 0, GAME_WIDTH, GROUND_Y, 0x7fa7c9).setOrigin(0);
    this.add.rectangle(0, GROUND_Y, GAME_WIDTH, GAME_HEIGHT - GROUND_Y, 0x5a3d22).setOrigin(0);
    this.add.rectangle(0, GROUND_Y, GAME_WIDTH, 4, 0x3b2410).setOrigin(0);
    drawMiner(this, HOOK_ORIGIN.x, GROUND_Y);

    for (const item of this.field) {
      this.sprites.set(item.id, drawMineral(this, this.mineral(item)).setPosition(item.x, item.y));
    }

    const params = applyModifiers(DEFAULT_HOOK_PARAMS, this.run.hook);
    this.hook = new Hook<HookItem>(HOOK_ORIGIN.x, HOOK_ORIGIN.y, params, { width: GAME_WIDTH, height: GAME_HEIGHT });
    this.hookGraphics = this.add.graphics().setDepth(10);

    const style = { fontFamily: "monospace", fontSize: "20px", color: "#1d1a14" };
    this.hud = {
      money: this.add.text(16, 12, "", style),
      target: this.add.text(16, 40, "", style),
      level: this.add.text(GAME_WIDTH - 16, 12, "", style).setOrigin(1, 0),
      time: this.add.text(GAME_WIDTH - 16, 40, "", style).setOrigin(1, 0),
      crit: this.add.text(GAME_WIDTH - 16, 68, "", { ...style, fontSize: "16px", color: "#8e0038" }).setOrigin(1, 0),
      status: this.add.text(GAME_WIDTH / 2 + 60, 14, "", { ...style, fontSize: "16px", color: "#0d47a1" }),
      upgrades: this.add.text(16, GAME_HEIGHT - 10, "", { ...style, fontSize: "14px", color: "#e8d9b8" }).setOrigin(0, 1),
      trinkets: this.add.text(16, GAME_HEIGHT - 28, "", { ...style, fontSize: "14px", color: "#d1b3ff" }).setOrigin(0, 1),
    };
    this.hud.upgrades.setText(this.upgradeSummary());
    this.hud.trinkets.setText(this.trinketSummary());
    this.createActiveButtons();

    const fire = () => this.hook.fire();
    this.input.keyboard?.on("keydown-SPACE", fire);
    this.input.keyboard?.on("keydown-DOWN", fire);
    // Clicking an active button must not also fire the hook.
    this.input.on("pointerdown", (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length === 0) fire();
    });
    this.actives.forEach((_, i) => this.input.keyboard?.on(`keydown-${ACTIVE_KEYS[i]}`, () => this.useActive(i)));

    this.updateHud();
    this.drawHook();
  }

  update(_time: number, deltaMs: number): void {
    if (this.ended) return;
    const dt = Math.min(deltaMs / 1000, MAX_FRAME_SECONDS);

    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.endLevel();
      return;
    }

    if (this.reelBoostLeft > 0) {
      this.reelBoostLeft -= dt;
      if (this.reelBoostLeft <= 0) this.hook.reelBoost = 1;
    }

    const { grabbed, delivered, tooHeavy, drilled } = this.hook.update(dt, this.field);
    for (const rock of drilled) this.shred(rock);
    if (tooHeavy.length > 0) this.popup("Too heavy!", "#b71c1c", this.hook.tipX, this.hook.tipY - 20);
    if (grabbed.length > 0) {
      this.field = this.field.filter((item) => !grabbed.includes(item));
      for (const item of grabbed) {
        if (this.mineral(item).category === "explosive") this.detonate(item);
        else if (this.mineral(item).category === "rock" && this.run.hook_form === "midas_claw") this.goldify(item);
      }
    }
    for (const item of this.hook.carried) this.sprites.get(item.id)?.setPosition(item.x, item.y);
    for (const item of delivered) this.collect(item);

    this.updateHud();
    this.drawHook();
  }

  private mineral(item: FieldItem): Mineral {
    return this.minerals.get(item.mineral_id)!;
  }

  private send<T>(call: () => Promise<T>): Promise<T> {
    const next = this.requests.then(call);
    this.requests = next.catch(() => undefined);
    next.catch(() => this.showError());
    return next;
  }

  private collect(item: FieldItem): void {
    this.removeSprite(item.id);
    void this.send(() => this.api.collect(this.run.run_id, item.id)).then((res) => {
      this.run.money = res.money;
      this.run.crit_chance = res.crit_chance;
      this.run.gold_rush_items = res.gold_rush_items;
      if (res.trinket) {
        this.run.trinkets.push(res.trinket.id);
        this.trinketDefs.set(res.trinket.id, res.trinket);
        this.run.hook = res.hook;
        this.hook.params = applyModifiers(DEFAULT_HOOK_PARAMS, res.hook);
        this.hud.trinkets.setText(this.trinketSummary());
        this.popup(`Trinket: ${res.trinket.name}!`, "#6a1b9a");
      } else {
        const eaten = res.eaten > 0 ? `  (worm ate $${res.eaten})` : "";
        if (res.critical) this.popup(`CRITICAL x2!  +$${res.value}${eaten}`, "#c2185b");
        else this.popup(`+$${res.value}${eaten}`, "#2e7d32");
      }
    });
  }

  private detonate(barrel: HookItem): void {
    // Only the barrel leaves the hook; anything else carried stays (unless the blast destroys it).
    this.hook.drop([barrel]);
    this.removeSprite(barrel.id);
    this.blastEffect(barrel.x, barrel.y, this.mineral(barrel).explosion_radius ?? 0);
    void this.send(() => this.api.explode(this.run.run_id, barrel.id)).then(({ destroyed_ids }) => this.removeDestroyed(destroyed_ids));
  }

  /** Midas Claw: a grabbed rock turns to gold (the backend pays it like gold). */
  private goldify(rock: HookItem): void {
    const m = this.mineral(rock);
    this.removeSprite(rock.id);
    const golden: Mineral = { ...m, category: "gold", color: "#f5c022" };
    this.sprites.set(rock.id, drawMineral(this, golden).setPosition(rock.x, rock.y));
    const flash = this.add.circle(rock.x, rock.y, rock.radius + 8, 0xfff59d, 0.8).setDepth(15);
    this.tweens.add({ targets: flash, scale: 1.6, alpha: 0, duration: 300, onComplete: () => flash.destroy() });
  }

  /** Bore Drill: the rock crumbles and the hook keeps going. */
  private shred(rock: HookItem): void {
    this.field = this.field.filter((item) => item !== rock);
    this.removeSprite(rock.id);
    const color = parseInt(this.mineral(rock).color.slice(1), 16);
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI * 2 * i) / 8;
      const bit = this.add.circle(rock.x, rock.y, 3 + (i % 3), color).setDepth(15);
      this.tweens.add({
        targets: bit,
        x: rock.x + Math.cos(a) * (rock.radius + 18),
        y: rock.y + Math.sin(a) * (rock.radius + 18),
        alpha: 0,
        duration: 350,
        onComplete: () => bit.destroy(),
      });
    }
    void this.send(() => this.api.drill(this.run.run_id, rock.id));
  }

  private blastEffect(x: number, y: number, radius: number): void {
    const blast = this.add.circle(x, y, radius, 0xff8c1a, 0.7).setDepth(15).setScale(0.2);
    this.tweens.add({ targets: blast, scale: 1, alpha: 0, duration: 450, onComplete: () => blast.destroy() });
    this.cameras.main.shake(200, 0.006);
  }

  /** Remove destroyed items from the field, and from the hook if they were being carried. */
  private removeDestroyed(ids: number[]): void {
    this.field = this.field.filter((item) => !ids.includes(item.id));
    this.hook.drop(this.hook.carried.filter((item) => ids.includes(item.id)));
    ids.forEach((id) => this.removeSprite(id));
  }

  // --- Active enhancements ----------------------------------------------------

  private createActiveButtons(): void {
    this.actives.forEach((_, i) => {
      const button = this.add
        .text(GAME_WIDTH - 12, GAME_HEIGHT - 12 - (this.actives.length - 1 - i) * 34, "", {
          fontFamily: "monospace",
          fontSize: "16px",
          color: "#fff3d6",
          backgroundColor: "#6d4c1f",
          padding: { x: 10, y: 6 },
        })
        .setOrigin(1, 1)
        .setDepth(25)
        .setAlpha(0.85) // items underneath stay visible
        .setInteractive({ useHandCursor: true });
      button.on("pointerdown", () => this.useActive(i));
      this.activeButtons.push(button);
    });
  }

  private updateActiveButtons(): void {
    this.actives.forEach((active, i) => {
      const charges = this.run.active_charges[active.id] ?? 0;
      const usable = charges > 0 && active.action !== null && canUseActive(active.action, this.hook.state, this.hook.carried.length);
      this.activeButtons[i]
        .setText(`[${ACTIVE_KEYS[i]}] ${active.name} ×${charges}`)
        .setBackgroundColor(usable ? "#6d4c1f" : "#3a2f24")
        .setColor(usable ? "#fff3d6" : "#8c8073");
    });
  }

  private useActive(index: number): void {
    const active = this.actives[index];
    if (!active || !active.action || this.ended) return;
    const charges = this.run.active_charges[active.id] ?? 0;
    if (charges <= 0 || !canUseActive(active.action, this.hook.state, this.hook.carried.length)) return;
    this.run.active_charges[active.id] = charges - 1;

    const body: { enhancement_id: string; item_ids?: number[]; x?: number; y?: number } = { enhancement_id: active.id };
    const p = active.params;
    switch (active.action) {
      case "destroy_carried": {
        const items = this.hook.dropAll();
        body.item_ids = items.map((item) => item.id);
        this.blastEffect(this.hook.tipX, this.hook.tipY, 40);
        items.forEach((item) => this.removeSprite(item.id));
        break;
      }
      case "add_time":
        this.timeLeft += p.seconds;
        this.popup(`+${p.seconds}s`, "#0d47a1");
        break;
      case "boost_reel":
        this.hook.reelBoost = p.mult;
        this.reelBoostLeft = p.seconds;
        break;
      case "value_boost":
        this.popup(`Gold Rush! Next ${p.items} items x${p.mult}`, "#ef6c00");
        break;
      case "explode_at_hook":
        body.x = this.hook.tipX;
        body.y = this.hook.tipY;
        this.blastEffect(body.x, body.y, p.radius);
        break;
    }

    void this.send(() => this.api.useActive(this.run.run_id, body)).then((res) => {
      this.run.active_charges[active.id] = res.charges_left;
      this.run.gold_rush_items = res.gold_rush_items;
      this.run.gold_rush_mult = res.params.mult ?? this.run.gold_rush_mult;
      if (res.destroyed_ids.length > 0) this.removeDestroyed(res.destroyed_ids);
    });
  }

  private endLevel(): void {
    this.ended = true;
    this.updateHud();
    void this.send(() => this.api.finishLevel(this.run.run_id)).then((result) => this.scene.start("LevelEndScene", result));
  }

  private removeSprite(id: number): void {
    this.sprites.get(id)?.destroy();
    this.sprites.delete(id);
  }

  private popup(text: string, color: string, x = HOOK_ORIGIN.x + 40, y = GROUND_Y - 40): void {
    const label = this.add
      .text(x, y, text, { fontFamily: "monospace", fontSize: "24px", color, fontStyle: "bold" })
      .setOrigin(0, 0.5)
      .setDepth(20);
    this.tweens.add({ targets: label, y: label.y - 30, alpha: 0, duration: 900, onComplete: () => label.destroy() });
  }

  private showError(): void {
    this.ended = true;
    this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2, "Lost connection to the backend.\nRestart it and refresh the page.", {
        fontFamily: "monospace",
        fontSize: "22px",
        color: "#ffffff",
        backgroundColor: "#b71c1c",
        align: "center",
        padding: { x: 16, y: 12 },
      })
      .setOrigin(0.5)
      .setDepth(30);
  }

  private updateHud(): void {
    this.hud.money.setText(`Money  $${this.run.money}`);
    this.hud.target.setText(`Target $${this.run.target}`);
    this.hud.level.setText(`Level ${this.run.level}`);
    this.hud.time.setText(`Time ${Math.ceil(this.timeLeft)}`).setColor(this.timeLeft <= 10 ? "#b71c1c" : "#1d1a14");
    if (this.run.crits_disabled) this.hud.crit.setText("No crits");
    else this.hud.crit.setText(this.run.crit_chance > 0 ? `Crit ${Math.round(this.run.crit_chance * 100)}%` : "");
    const status: string[] = [];
    if (this.reelBoostLeft > 0) status.push(`Turbo ${Math.ceil(this.reelBoostLeft)}s`);
    if (this.run.gold_rush_items > 0) status.push(`Gold Rush x${this.run.gold_rush_mult} (${this.run.gold_rush_items})`);
    this.hud.status.setText(status.join("  "));
    this.updateActiveButtons();
  }

  private trinketSummary(): string {
    const names = this.run.trinkets.map((id) => this.trinketDefs.get(id)?.name ?? id);
    return names.length ? `Trinkets: ${names.join(" · ")}` : "";
  }

  private upgradeSummary(): string {
    const owned = Object.entries(this.run.upgrades)
      .filter(([id]) => this.upgradeDefs.get(id)?.kind !== "active") // actives have their own buttons
      .map(([id, n]) => `${this.upgradeDefs.get(id)?.name ?? id}${n > 1 ? ` x${n}` : ""}`);
    return owned.length ? `Upgrades: ${owned.join(" · ")}` : "";
  }

  private drawHook(): void {
    const g = this.hookGraphics.clear();
    const { tipX, tipY } = this.hook;
    if (this.run.hook_form === "sandworm") drawSandworm(g, this.hook, this.time.now);
    else if (this.run.hook_form === "bore_drill") drawDrill(g, this.hook, this.time.now);
    else if (this.run.hook_form === "midas_claw") drawMidasClaw(g, this.hook, this.time.now);
    else if (this.run.hook_form === "kraken") drawKraken(g, this.hook, this.time.now);
    else if (this.run.hook_form === "black_hole")
      drawBlackHole(g, this.hook, this.time.now, this.hook.params.vacuumRadius, this.hook.state === "shooting");
    else drawClaw(g, this.hook);

    // Magnetic Hook: show the pull range while the hook is out.
    if (this.hook.params.magnetRadius > 0 && this.hook.state === "shooting") {
      g.lineStyle(1, 0x64b5f6, 0.6).strokeCircle(tipX, tipY, this.hook.params.magnetRadius);
    }
  }
}
