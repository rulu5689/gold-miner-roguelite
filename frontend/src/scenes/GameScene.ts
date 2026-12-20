import Phaser from "phaser";
import type { GameApi } from "../api/game";
import { decorTexture } from "../art/decor";
import { Effects } from "../art/effects";
import { ART_SCALE, backgroundTexture, effectTextures, mineralTexture } from "../art/textures";
import { drawBlackHole, drawClaw, drawDrill, drawKraken, drawMidasClaw, drawPebbles, drawSandworm, type HookPose } from "../components/drawHook";
import { Miner } from "../components/miner";
import { GAME_HEIGHT, GAME_WIDTH, UI_HEIGHT, UI_SCALE, UI_WIDTH } from "../config";
import { Hook } from "../entities/Hook";
import { ACTIVE_KEYS, canUseActive } from "../game/actives";
import { applyModifiers, DEFAULT_HOOK_PARAMS } from "../game/hookParams";
import { GROUND_Y, HOOK_ORIGIN } from "../game/layout";
import { motionAt } from "../game/motion";
import type { FieldItem, Mineral, RunState, Trinket, Upgrade } from "../game/types";
import { ActiveButton, Hud } from "../ui/hud";
import { panel, textStyle } from "../ui/style";

/** A field item plus the flags the hook needs. */
type HookItem = FieldItem & {
  small: boolean;
  magnetic: boolean;
  homingTarget: boolean;
  vacuumable: boolean;
  drillable: boolean;
  solid: boolean;
};

/** Longest frame we simulate in one go (avoids huge jumps after a tab switch). */
const MAX_FRAME_SECONDS = 0.1;
const ITEM_DEPTH = 5;
const CREATURE_DEPTH = 6;
const TREASURE = new Set(["gold", "gem", "chest", "creature", "crystal", "pot"]);
const HOOK_DEPTH = 11;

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
  private sprites = new Map<number, Phaser.GameObjects.Image>();
  /** Where each creature's path is centred (the backend's x, y). */
  private homes = new Map<number, { x: number; y: number }>();
  /** Seconds since the level started (drives creature paths). */
  private clock = 0;
  private hookGraphics!: Phaser.GameObjects.Graphics;
  private miner!: Miner;
  private hud!: Hud;
  private effects!: Effects;
  private upgradeDefs = new Map<string, Upgrade>();
  private trinketDefs = new Map<string, Trinket>();
  /** Active enhancements owned, in slot order (Q, W, E, ...). */
  private actives: Upgrade[] = [];
  private activeButtons: ActiveButton[] = [];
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
    this.homes.clear();
    this.clock = 0;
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
    this.field = this.run.items.map((item) => this.toHookItem(item));

    // Scenery: deeper levels get a little darker underground
    effectTextures(this);
    this.add.image(0, 0, backgroundTexture(this)).setOrigin(0);
    const gloom = Math.min(0.32, 0.04 * (this.run.level - 1));
    if (gloom > 0) this.add.rectangle(0, GROUND_Y + 12, GAME_WIDTH, GAME_HEIGHT - GROUND_Y, 0x0b0603, gloom).setOrigin(0);
    this.add.image(0, 0, decorTexture(this, this.run.seed, this.run.level)).setOrigin(0);
    this.miner = new Miner(this, HOOK_ORIGIN.x, HOOK_ORIGIN.y, GROUND_Y);

    for (const item of this.field) this.sprites.set(item.id, this.makeSprite(item));

    const params = applyModifiers(DEFAULT_HOOK_PARAMS, this.run.hook);
    this.hook = new Hook<HookItem>(HOOK_ORIGIN.x, HOOK_ORIGIN.y, params, { width: GAME_WIDTH, height: GAME_HEIGHT });
    this.hookGraphics = this.add.graphics().setDepth(HOOK_DEPTH);
    this.effects = new Effects(this);

    this.hud = new Hud(this);
    this.hud.setUpgrades(this.upgradeSummary());
    this.hud.setTrinkets(this.trinketSummary());
    this.createActiveButtons();

    // Treasure twinkles now and then
    this.time.addEvent({ delay: 180, loop: true, callback: () => this.twinkle() });

    const fire = () => this.hook.fire();
    this.input.keyboard?.on("keydown-SPACE", fire);
    this.input.keyboard?.on("keydown-DOWN", fire);
    // Clicking an active button must not also fire the hook.
    this.input.on("pointerdown", (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length === 0) fire();
    });
    this.actives.forEach((_, i) => this.input.keyboard?.on(`keydown-${ACTIVE_KEYS[i]}`, () => this.useActive(i)));

    this.cameras.main.fadeIn(300, 0, 0, 0);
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

    this.clock += dt;
    this.moveCreatures();

    const { grabbed, delivered, tooHeavy, drilled, bounced } = this.hook.update(dt, this.field);
    for (const b of bounced) {
      this.effects.sparkle(b.x, b.y);
      this.effects.dust(b.x, b.y, 0xffe082, 5);
    }
    for (const rock of drilled) this.shred(rock);
    if (tooHeavy.length > 0) this.popup("Too heavy!", "#ff8a80", this.hook.tipX, this.hook.tipY - 30);
    if (grabbed.length > 0) {
      this.field = this.field.filter((item) => !grabbed.includes(item));
      for (const item of grabbed) {
        const m = this.mineral(item);
        if (m.category === "explosive") this.detonate(item);
        else if (m.category === "hazard") this.bite(item);
        else if (m.category === "crystal") this.shatterCrystal(item);
        else {
          this.effects.dust(item.x, item.y, m.category === "rock" ? 0x9e9e9e : 0xc8a27a, 8);
          if (m.category === "rock" && this.run.hook_form === "midas_claw") this.goldify(item);
        }
      }
    }
    for (const item of this.hook.carried) this.sprites.get(item.id)?.setPosition(item.x, item.y);
    for (const item of delivered) this.collect(item);

    this.miner.update(dt, this.hook.state);
    this.updateHud();
    this.drawHook();
  }

  private mineral(item: FieldItem): Mineral {
    return this.minerals.get(item.mineral_id)!;
  }

  private toHookItem(item: FieldItem): HookItem {
    const m = this.mineral(item);
    if (item.motion) this.homes.set(item.id, { x: item.x, y: item.y });
    return {
      ...item,
      small: m.size === "small",
      magnetic: m.size === "small" && m.category === "gold",
      homingTarget: TREASURE.has(m.category),
      vacuumable: m.category !== "explosive" && m.category !== "hazard",
      drillable: m.category === "rock",
      solid: m.category === "rock" || m.category === "explosive" || m.category === "hazard",
    };
  }

  private makeSprite(item: FieldItem, variant?: "gold"): Phaser.GameObjects.Image {
    const key = mineralTexture(this, this.mineral(item), item.id, variant);
    return this.add.image(item.x, item.y, key).setScale(1 / ART_SCALE).setDepth(item.motion ? CREATURE_DEPTH : ITEM_DEPTH);
  }

  /** Creatures follow their paths (carried ones go where the hook takes them). */
  private moveCreatures(): void {
    for (const item of this.field) {
      if (!item.motion) continue;
      const home = this.homes.get(item.id);
      if (!home) continue;
      const pos = motionAt(home.x, home.y, item.motion, this.clock);
      item.x = pos.x;
      item.y = pos.y;
      const sprite = this.sprites.get(item.id);
      if (!sprite) continue;
      sprite.setPosition(pos.x, pos.y).setFlipX(pos.vx < 0);
      // A little life: snakes ripple, everything else bobs its step
      const wobble = this.mineral(item).shape === "snake" ? Math.sin(this.clock * 9 + item.id) * 0.06 : Math.abs(Math.sin(this.clock * 8 + item.id)) * 0.05;
      sprite.setScale((1 / ART_SCALE) * (1 + wobble), (1 / ART_SCALE) * (1 - wobble));
    }
  }

  /** Snake: it bites, the hook yanks back empty, and the clock loses some seconds. */
  private bite(snake: HookItem): void {
    this.hook.drop([snake]);
    this.field.push(snake);
    this.hook.state = "reeling";
    const seconds = this.mineral(snake).bite_seconds ?? 0;
    this.timeLeft = Math.max(0, this.timeLeft - seconds);
    this.popup(`Snake bite!  -${seconds}s`, "#ff8a80", this.hook.tipX, this.hook.tipY - 34, 28);
    this.cameras.main.shake(160, 0.004);
    const sprite = this.sprites.get(snake.id);
    sprite?.setTint(0xff6e6e);
    this.time.delayedCall(450, () => sprite?.clearTint());
  }

  /** Crystal: it shatters into shards that scatter nearby (the backend decides where). */
  private shatterCrystal(crystal: HookItem): void {
    this.hook.drop([crystal]);
    this.removeSprite(crystal.id);
    this.effects.dust(crystal.x, crystal.y, 0xb388ff, 14);
    for (let i = 0; i < 5; i++) this.effects.sparkle(crystal.x + (Math.random() - 0.5) * 40, crystal.y + (Math.random() - 0.5) * 40);
    void this.send(() => this.api.shatter(this.run.run_id, crystal.id)).then(({ shards }) => {
      for (const shard of shards) {
        const item = this.toHookItem(shard);
        this.field.push(item);
        const sprite = this.makeSprite(item).setPosition(crystal.x, crystal.y);
        this.sprites.set(item.id, sprite);
        this.tweens.add({ targets: sprite, x: item.x, y: item.y, duration: 320, ease: "Back.out" });
      }
    });
  }

  private twinkle(): void {
    const shiny = this.field.filter((i) => i.homingTarget);
    if (shiny.length === 0 || this.ended) return;
    const item = shiny[Math.floor(Math.random() * shiny.length)];
    const a = Math.random() * Math.PI * 2;
    const d = Math.random() * item.radius * 0.7;
    this.effects.sparkle(item.x + Math.cos(a) * d, item.y + Math.sin(a) * d);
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
      this.run.crit_chance = res.crit_chance;
      this.run.gold_rush_items = res.gold_rush_items;
      const arrive = () => {
        this.run.money = res.money;
        this.hud.pulseMoney();
      };
      if (res.trinket) {
        this.run.money = res.money;
        this.run.trinkets.push(res.trinket.id);
        this.trinketDefs.set(res.trinket.id, res.trinket);
        this.run.hook = res.hook;
        this.hook.params = applyModifiers(DEFAULT_HOOK_PARAMS, res.hook);
        this.hud.setTrinkets(this.trinketSummary());
        this.popup(`Trinket: ${res.trinket.name}!`, "#e1bee7", HOOK_ORIGIN.x, GROUND_Y - 55, 30);
        return;
      }
      const eaten = res.eaten > 0 ? `  (worm ate $${res.eaten})` : "";
      if (res.critical) this.popup(`CRITICAL x2!  +$${res.value}${eaten}`, "#ff80ab", HOOK_ORIGIN.x + 50, GROUND_Y - 55, 30);
      else this.popup(`+$${res.value}${eaten}`, "#b9f6ca", HOOK_ORIGIN.x + 50, GROUND_Y - 55, 28);
      if (res.value > 0) {
        const coins = Math.min(10, Math.max(2, Math.round(res.value / 60)));
        this.effects.coins(HOOK_ORIGIN.x, HOOK_ORIGIN.y, this.hud.coinTarget, coins, arrive);
      } else {
        arrive();
      }
    });
  }

  private detonate(barrel: HookItem): void {
    // Only the barrel leaves the hook; anything else carried stays (unless the blast destroys it).
    this.hook.drop([barrel]);
    this.removeSprite(barrel.id);
    this.effects.explosion(barrel.x, barrel.y, this.mineral(barrel).explosion_radius ?? 0);
    void this.send(() => this.api.explode(this.run.run_id, barrel.id)).then(({ destroyed_ids }) => this.removeDestroyed(destroyed_ids));
  }

  /** Midas Claw: a grabbed rock turns to gold (the backend pays it like gold). */
  private goldify(rock: HookItem): void {
    const sprite = this.sprites.get(rock.id);
    sprite?.setTexture(mineralTexture(this, this.mineral(rock), rock.id, "gold"));
    for (let i = 0; i < 4; i++) this.effects.sparkle(rock.x + (Math.random() - 0.5) * rock.radius, rock.y + (Math.random() - 0.5) * rock.radius);
  }

  /** Bore Drill: the rock crumbles and the hook keeps going. */
  private shred(rock: HookItem): void {
    this.field = this.field.filter((item) => item !== rock);
    this.removeSprite(rock.id);
    this.effects.dust(rock.x, rock.y, parseInt(this.mineral(rock).color.slice(1), 16), 16);
    void this.send(() => this.api.drill(this.run.run_id, rock.id));
  }

  /** Remove destroyed items from the field, and from the hook if they were being carried. */
  private removeDestroyed(ids: number[]): void {
    for (const id of ids) {
      const item = this.field.find((i) => i.id === id) ?? this.hook.carried.find((i) => i.id === id);
      if (item) this.effects.dust(item.x, item.y, 0x8d6e63, 10);
    }
    this.field = this.field.filter((item) => !ids.includes(item.id));
    this.hook.drop(this.hook.carried.filter((item) => ids.includes(item.id)));
    ids.forEach((id) => this.removeSprite(id));
  }

  // --- Active enhancements ----------------------------------------------------

  private createActiveButtons(): void {
    const w = 250;
    const h = 44;
    this.actives.forEach((_, i) => {
      const y = UI_HEIGHT - 14 - (this.actives.length - i) * (h + 8);
      this.activeButtons.push(new ActiveButton(this, this.hud.root, UI_WIDTH - 16 - w, y, w, h, ACTIVE_KEYS[i], () => this.useActive(i)));
    });
  }

  private updateActiveButtons(): void {
    this.actives.forEach((active, i) => {
      const charges = this.run.active_charges[active.id] ?? 0;
      const usable = charges > 0 && active.action !== null && canUseActive(active.action, this.hook.state, this.hook.carried.length);
      this.activeButtons[i].set(active.name, charges, usable);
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
        this.effects.explosion(this.hook.tipX, this.hook.tipY, 45);
        items.forEach((item) => this.removeSprite(item.id));
        break;
      }
      case "add_time":
        this.timeLeft += p.seconds;
        this.popup(`+${p.seconds}s`, "#80d8ff", (UI_WIDTH - 180) * UI_SCALE, 150 * UI_SCALE, 32);
        break;
      case "boost_reel":
        this.hook.reelBoost = p.mult;
        this.reelBoostLeft = p.seconds;
        this.popup("Turbo!", "#80d8ff", HOOK_ORIGIN.x, GROUND_Y - 55, 30);
        break;
      case "value_boost":
        this.popup(`Gold Rush! Next ${p.items} items x${p.mult}`, "#ffcc80", HOOK_ORIGIN.x, GROUND_Y - 55, 30);
        break;
      case "explode_at_hook":
        body.x = this.hook.tipX;
        body.y = this.hook.tipY;
        this.effects.explosion(body.x, body.y, p.radius);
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
    void this.send(() => this.api.finishLevel(this.run.run_id)).then((result) => {
      this.cameras.main.fadeOut(250, 0, 0, 0);
      this.cameras.main.once("camerafadeoutcomplete", () => this.scene.start("LevelEndScene", result));
    });
  }

  private removeSprite(id: number): void {
    this.sprites.get(id)?.destroy();
    this.sprites.delete(id);
  }

  private popup(text: string, color: string, x: number, y: number, size = 26): void {
    const label = this.add.text(x, y, text, textStyle(size, color, { fontStyle: "bold" })).setOrigin(0.5).setDepth(35).setScale(0.6 * UI_SCALE);
    this.tweens.add({ targets: label, scale: UI_SCALE, duration: 160, ease: "Back.out" });
    this.tweens.add({ targets: label, y: y - 40, alpha: 0, delay: 500, duration: 700, onComplete: () => label.destroy() });
  }

  private showError(): void {
    this.ended = true;
    panel(this, UI_WIDTH / 2 - 330, UI_HEIGHT / 2 - 70, 660, 140, 0.95).setDepth(50).setScale(UI_SCALE);
    this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT / 2, "Lost connection to the backend.\nRestart it and refresh the page.", textStyle(28, "#ff8a80", { align: "center" }))
      .setOrigin(0.5)
      .setScale(UI_SCALE)
      .setDepth(51);
  }

  private updateHud(): void {
    const status: string[] = [];
    if (this.reelBoostLeft > 0) status.push(`Turbo ${Math.ceil(this.reelBoostLeft)}s`);
    if (this.run.gold_rush_items > 0) status.push(`Gold Rush x${this.run.gold_rush_mult} (${this.run.gold_rush_items})`);
    let critLine = "";
    if (this.run.crits_disabled) critLine = "No crits";
    else if (this.run.crit_chance > 0) critLine = `Crit ${Math.round(this.run.crit_chance * 100)}%`;
    this.hud.update({
      money: this.run.money,
      target: this.run.target,
      level: this.run.level,
      timeLeft: this.timeLeft,
      timeLimit: this.run.time_limit,
      critLine,
      status: status.join("   "),
    });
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
    const h = this.hook;
    const { tipX, tipY } = h;
    const pose: HookPose = {
      originX: h.originX,
      originY: h.originY,
      tipX,
      tipY,
      angle: h.state === "swinging" ? h.angle : h.heading,
      path: h.path,
    };
    if (this.run.hook_form === "sandworm") drawSandworm(g, pose, this.time.now);
    else if (this.run.hook_form === "bore_drill") drawDrill(g, pose, this.time.now);
    else if (this.run.hook_form === "midas_claw") drawMidasClaw(g, pose, this.time.now);
    else if (this.run.hook_form === "kraken") drawKraken(g, pose, this.time.now);
    else if (this.run.hook_form === "black_hole") drawBlackHole(g, pose, this.time.now, h.params.vacuumRadius, h.state === "shooting");
    else drawClaw(g, pose);
    drawPebbles(g, h.pebbles);

    // Magnetic Hook: show the pull range while the hook is out.
    if (this.hook.params.magnetRadius > 0 && this.hook.state === "shooting") {
      g.lineStyle(2, 0x64b5f6, 0.5).strokeCircle(tipX, tipY, this.hook.params.magnetRadius);
    }
  }
}
