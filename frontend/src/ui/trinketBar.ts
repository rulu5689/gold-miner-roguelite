import type Phaser from "phaser";
import { clickTrinket, inBag } from "../game/trinkets";
import type { Grade, RunState, Trinket } from "../game/types";
import { t } from "../i18n";
import { gradeColor, icon } from "./icon";
import { readCard } from "./readCard";
import { panel, textStyle, UI_FONT } from "./style";
import { forTouch, TOUCH } from "./touch";

export const TRINKET_BAR_W = 1160;
const BAR_H = forTouch(180, 150);
const PAD = 20;
const SLOT_W = 190;
const SLOT_H = forTouch(56, 50);
const SLOT_GAP = 10;
const CHIP_GAP = 8;
const SHELF_H = 372;
/** From the left edge of the slots' shelf to the left edge of the bag's. */
const SHELF_STEP = 872;
const SHELF_W = 400;
export const TRINKET_SHELVES_W = SHELF_STEP + SHELF_W;

interface Area {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Where everything goes. */
interface Layout {
  panels: readonly Area[];
  /** The first slot, and the step to the next one. */
  slot: Area & { dx: number; dy: number };
  /** The bag's chips; its title is above them. */
  bag: Area;
  message: Area;
  /** A line between the slots and the bag. */
  divided: boolean;
}

/** One wide bar (under the upgrade cards), or two shelves with room for something in between (the market). */
function layout(shape: "bar" | "shelves", slots: number): Layout {
  if (shape === "shelves") {
    const w = SHELF_W - 2 * PAD;
    const under = ROWS_Y + slots * (SLOT_H + SLOT_GAP) + 6;
    return {
      panels: [
        { x: 0, y: 0, w: SHELF_W, h: SHELF_H },
        { x: SHELF_STEP, y: 0, w: SHELF_W, h: SHELF_H },
      ],
      slot: { x: PAD, y: ROWS_Y + 4, w, h: SLOT_H, dx: 0, dy: SLOT_H + SLOT_GAP },
      bag: { x: SHELF_STEP + PAD, y: ROWS_Y + 4, w, h: SHELF_H - ROWS_Y - 14 },
      message: { x: PAD, y: under, w, h: SHELF_H - under - 8 },
      divided: false,
    };
  }
  const slotsW = slots * (SLOT_W + SLOT_GAP) - SLOT_GAP;
  const bagX = PAD + slotsW + SLOT_GAP + 24;
  const under = ROWS_Y + SLOT_H + 10;
  return {
    panels: [{ x: 0, y: 0, w: TRINKET_BAR_W, h: BAR_H }],
    slot: { x: PAD, y: ROWS_Y, w: SLOT_W, h: SLOT_H, dx: SLOT_W + SLOT_GAP, dy: 0 },
    bag: { x: bagX, y: ROWS_Y, w: TRINKET_BAR_W - PAD - bagX, h: BAR_H - ROWS_Y - 8 },
    message: { x: PAD, y: under, w: slotsW, h: BAR_H - under - 6 },
    divided: true,
  };
}
/** Bag chips shrink when there are too many to fit (the bar only has room for the large ones on a touch screen, and smaller ones are too small for a finger)... */
const LARGE = { height: 42, rowGap: 6, font: 17 };
const SMALL = { height: 32, rowGap: 5, font: 15 };
/** All as wide as the widest, in even columns (its name may be squeezed a little, to this). */
const NARROWER = 0.9;
const WIDEST_CHIP = 200;
/** ...and a full bag shows pictures only, in even rows, as large as fits. */
const TILES = forTouch([80, 66, 58, 50, 41], [64, 56, 50, 44, 38, 31]);
const TILE_GAP = 8;
const STRONGEST_FIRST: readonly Grade[] = ["SS", "S", "A", "B"];
const ROWS_Y = 32;

export interface TrinketBarOptions {
  shape?: "bar" | "shelves";
  defs: ReadonlyMap<string, Trinket>;
  /** What a trinket does to one boss in particular ("" for most). */
  note: (id: string) => string;
  /** The next level's boss, and the trinkets that are a match for it. */
  wanted: { ids: readonly string[]; boss: string } | null;
  /** Names of active transformations (a trinket may be holding one together). */
  transformationNames: (run: RunState) => string[];
  /** Trinkets found since the last visit, marked NEW. */
  fresh: ReadonlySet<string>;
  /** No swaps right now (an upgrade was just picked). */
  locked: () => boolean;
  /** The arrow keys moved onto a trinket, or off again. */
  onKeys?: () => void;
  /** The player changed what's in use. */
  onChange: (equipped: string[]) => void;
}

/** Your trinkets between levels: the slots in use on the left, the bag on the right. Click to swap (a tap shows what it does first). */
export class TrinketBar {
  private readonly at: Layout;
  private readonly root: Phaser.GameObjects.Container;
  private readonly content: Phaser.GameObjects.Container;
  private readonly message: Phaser.GameObjects.Text;
  private picked: string | null = null;
  /** The trinket under the mouse or chosen with the arrow keys. */
  private focus: string | null = null;
  /** ...and it was the arrow keys. */
  private byKeys = false;
  private borders = new Map<string, (focused: boolean) => void>();

  constructor(
    private readonly scene: Phaser.Scene,
    x: number,
    y: number,
    private run: RunState,
    private readonly options: TrinketBarOptions,
  ) {
    this.root = scene.add.container(x, y);
    this.at = layout(options.shape ?? "bar", run.trinket_slots);
    this.root.add(this.at.panels.map((p) => panel(scene, p.x, p.y, p.w, p.h, 0.88)));
    this.content = scene.add.container(0, 0);
    const { message } = this.at;
    this.message = scene.add.text(message.x, message.y, "", textStyle(forTouch(19, 16), "#f3e5c0", { wordWrap: { width: message.w } }));
    this.root.add([this.content, this.message]);
    this.draw();
  }

  /** Show the run as the backend now has it. */
  update(run: RunState): void {
    this.run = run;
    this.draw();
  }

  /** Arrow keys: step through the trinkets, slots first; past either end they let go. */
  move(step: -1 | 1): void {
    const ids = [null, ...this.run.equipped, ...this.bag];
    this.setFocus(ids[(ids.indexOf(this.focus) + step + ids.length) % ids.length], true);
  }

  letGo(): void {
    this.setFocus(null);
  }

  /** The arrow keys are on a trinket: Enter is for that one. */
  get keyed(): boolean {
    return this.byKeys && this.focus !== null;
  }

  /** Enter: click the trinket the arrow keys are on. */
  confirm(): void {
    if (this.focus) this.click(this.focus);
  }

  private click(id: string): void {
    if (this.options.locked()) return;
    const before = this.run.equipped;
    const { equipped, picked } = clickTrinket(this.run, this.picked, id);
    // After a swap the keyboard stays on the same slot, now holding the other trinket.
    if (this.picked && equipped !== before) this.focus = this.picked;
    this.picked = picked;
    this.run = { ...this.run, equipped };
    this.draw();
    if (equipped !== before) this.options.onChange(equipped);
  }

  /** Touch screens: what a trinket does, and a button to swap it. Halfway through a swap, a tap picks the one that goes. */
  private tap(id: string): void {
    if (this.options.locked()) return;
    const { run } = this;
    const used = run.equipped.includes(id);
    if (this.picked === id || (this.picked && used)) return this.click(id);
    const def = this.options.defs.get(id);
    const label = t(used ? "Put it in the bag" : run.equipped.length < run.trinket_slots ? "Use it" : "Swap it in...");
    const text = [def?.description ?? "", this.options.note(id)].filter(Boolean).join("\n");
    readCard(this.scene, { id, name: this.name(id), grade: def?.grade, color: gradeColor(def), state: t(used ? "In use" : "In your bag: no effect"), text }, { label, go: () => this.click(id) }, this.root.y);
  }

  private setFocus(id: string | null, byKeys = false): void {
    const last = this.focus;
    const wasKeyed = this.keyed;
    this.focus = id;
    this.byKeys = byKeys;
    if (this.keyed !== wasKeyed) this.options.onKeys?.();
    if (last) this.borders.get(last)?.(false);
    if (id) this.borders.get(id)?.(true);
    this.say(this.describe());
  }

  /** As large as fits under the slots. */
  private say(text: string): void {
    let size = forTouch(19, 16);
    this.message.setText(text);
    while (this.message.setFontSize(size).height > this.at.message.h && size > 11) size--;
  }

  /** What waits in the bag, the strongest first. */
  private get bag(): string[] {
    const rank = (id: string) => STRONGEST_FIRST.indexOf(this.options.defs.get(id)?.grade ?? "B");
    return inBag(this.run).sort((a, b) => rank(a) - rank(b));
  }

  private name(id: string): string {
    return this.options.defs.get(id)?.name ?? id;
  }

  private describe(): string {
    const { run, picked, focus } = this;
    const shown = focus ?? picked;
    if (shown) return t("{name}: {description}. {note}", { name: this.name(shown), description: this.options.defs.get(shown)?.description ?? "", note: this.options.note(shown) });
    if (inBag(run).length === 0) return forTouch(t("Tap a trinket to see what it does."), "");
    const { wanted } = this.options;
    const helper = wanted && inBag(run).find((id) => wanted.ids.includes(id));
    if (helper) return t(forTouch("Next is {boss}: {name} is a match for it! Tap it to put it in a slot.", "Next is {boss}: {name} is a match for it! Click it to put it in a slot."), { boss: wanted.boss, name: this.name(helper) });
    if (run.equipped.length < run.trinket_slots) return t(forTouch("You have a free slot: tap a trinket in your bag to use it.", "You have a free slot: click a trinket in your bag to use it."));
    if (run.trinkets.length >= run.max_trinkets) return t("You hold {n} trinkets, the most you can carry: no more will turn up.", { n: run.trinkets.length });
    return t(forTouch("Tap a trinket to see what it does, or to swap it.", "Every slot is taken. Click a trinket in your bag to swap it in."));
  }

  private draw(): void {
    const { scene, run } = this;
    const { slot, bag: sack, divided } = this.at;
    this.content.removeAll(true);
    this.borders.clear();
    const forms = this.options.transformationNames(run);
    const inUse = this.picked
      ? t(forTouch("Now tap the trinket {name} should replace", "Now click the trinket {name} should replace"), { name: this.name(this.picked) })
      : `${t("Trinkets in use")}  ${run.equipped.length}/${run.trinket_slots}${forms.length ? `     ★ ${forms.join(" · ")}` : ""}`;
    const title = scene.add.text(slot.x, 7, inUse, textStyle(17, this.picked ? "#ffb74d" : "#ffd54f", { fontStyle: "bold" }));
    if (title.width > this.at.message.w) title.setScale(this.at.message.w / title.width);
    this.content.add(title);
    for (let i = 0; i < run.trinket_slots; i++) {
      const x = slot.x + i * slot.dx;
      const y = slot.y + i * slot.dy;
      const id = run.equipped[i];
      if (id) this.chip(id, x, y, slot.w, slot.h, 17);
      else {
        this.content.add(scene.add.graphics().fillStyle(0x000000, 0.3).fillRoundedRect(x, y, slot.w, slot.h, 10).lineStyle(1.5, 0x8d6e63, 0.6).strokeRoundedRect(x, y, slot.w, slot.h, 10));
        this.content.add(scene.add.text(x + slot.w / 2, y + slot.h / 2, t("Empty slot"), textStyle(15, "#8d7f74")).setOrigin(0.5));
      }
    }

    if (divided) this.content.add(scene.add.graphics().lineStyle(1.5, 0xd4a017, 0.35).lineBetween(sack.x - 18, 14, sack.x - 18, BAR_H - 14));
    const { bag } = this;
    this.content.add(scene.add.text(sack.x, 7, bag.length ? t("In your bag  ({n}, no effect)", { n: bag.length }) : t("Your bag is empty"), textStyle(17, "#bcaaa4", { fontStyle: "bold" })));
    this.drawBag(bag, sack);
    this.say(this.describe());
  }

  private drawBag(bag: string[], area: Area): void {
    const { x: left, y: top, w: width, h: height } = area;
    for (const size of TOUCH ? [LARGE] : this.at.divided ? [SMALL] : [LARGE, SMALL]) {
      const rows = Math.floor((height + size.rowGap) / (size.height + size.rowGap));
      const widest = Math.max(0, ...bag.map((id) => this.chipWidth(id, size.font) * NARROWER));
      const columns = Math.max(1, Math.floor((width + CHIP_GAP) / (widest + CHIP_GAP)));
      if (Math.ceil(bag.length / columns) > rows) continue;
      const w = Math.min(WIDEST_CHIP, (width + CHIP_GAP) / columns - CHIP_GAP);
      bag.forEach((id, i) => this.chip(id, left + (i % columns) * (w + CHIP_GAP), top + Math.floor(i / columns) * (size.height + size.rowGap), w, size.height, size.font));
      return;
    }
    const perRow = (size: number) => Math.floor((width + TILE_GAP) / (size + TILE_GAP));
    const size = TILES.find((s) => perRow(s) * Math.floor((height + TILE_GAP) / (s + TILE_GAP)) >= bag.length) ?? TILES[TILES.length - 1];
    bag.forEach((id, i) => this.tile(id, left + (i % perRow(size)) * (size + TILE_GAP), top + Math.floor(i / perRow(size)) * (size + TILE_GAP), size));
  }

  /** A little tag on the corner of a trinket that's new here, or a match for the next boss. */
  private cornerTag(right: number, bottom: number, text: string, color: number): void {
    const tag = this.scene.add.text(right - 7, bottom - 1, text, { fontFamily: UI_FONT, fontSize: "11px", fontStyle: "bold", color: "#12300f", resolution: 2.5 }).setOrigin(1, 0.5);
    const g = this.scene.add.graphics().fillStyle(0x140a04, 0.8).fillRoundedRect(tag.x - tag.width - 6, bottom - 9.5, tag.width + 12, 18, 9).fillStyle(color).fillRoundedRect(tag.x - tag.width - 5, bottom - 8.5, tag.width + 10, 15, 7.5);
    this.content.add([g, tag]);
  }

  private chipHeight(font: number): number {
    return [LARGE, SMALL].find((size) => size.font === font)?.height ?? SLOT_H;
  }

  private chipWidth(id: string, font: number): number {
    const probe = this.scene.add.text(0, 0, this.name(id), textStyle(font));
    const w = probe.width + 26 + Math.min(this.chipHeight(font) - 6, font * 2.5);
    probe.destroy();
    return w;
  }

  /** A trinket with its name next to it. */
  private chip(id: string, x: number, y: number, w: number, h: number, size: number): void {
    const { scene } = this;
    const active = this.run.equipped.includes(id);
    this.plate(id, x, y, w, h);
    const pic = Math.min(h - 6, size * 2.5);
    this.content.add(icon(scene, id, x + 7 + pic / 2, y + h / 2, pic).setAlpha(active ? 1 : 0.8));
    const room = w - pic - 20;
    const text = scene.add.text(x + pic + 12, y + h / 2, this.name(id), textStyle(size, active ? "#fff3d6" : "#cbbdb2")).setOrigin(0, 0.5);
    if (text.width > room) text.setScale(room / text.width);
    this.content.add(text);
    if (this.options.wanted?.ids.includes(id)) this.cornerTag(x + w, y + h, t("FOR THE BOSS"), 0xffc24a);
    else if (this.options.fresh.has(id)) this.cornerTag(x + w, y + h, t("NEW"), 0x9be07a);
    this.reactTo(id, x, y, w, h, forTouch(active ? 12 : 2, 0));
  }

  /** Just its picture: its name comes up when you point at it. */
  private tile(id: string, x: number, y: number, size: number): void {
    this.plate(id, x, y, size, size);
    this.content.add(icon(this.scene, id, x + size / 2, y + size / 2, size - 10).setAlpha(0.92));
    if (this.options.wanted?.ids.includes(id)) this.cornerTag(x + size + 4, y + size - 2, "!", 0xffc24a);
    else if (this.options.fresh.has(id)) this.cornerTag(x + size + 4, y + size - 2, t("NEW"), 0x9be07a);
    this.reactTo(id, x, y, size, size, 0);
  }

  /** The little board it lies on, in the color of its grade. */
  private plate(id: string, x: number, y: number, w: number, h: number): void {
    const { scene } = this;
    const active = this.run.equipped.includes(id);
    const color = gradeColor(this.options.defs.get(id));
    const g = scene.add.graphics();
    const paint = (focused: boolean) => {
      const held = id === this.picked;
      const target = this.picked !== null && active; // the next click swaps this one out
      g.clear();
      g.fillStyle(0x000000, 0.35).fillRoundedRect(x + 1, y + 3, w, h, 10);
      g.fillStyle(active ? 0x5e3b1f : 0x24160c, 1).fillRoundedRect(x, y, w, h, 10);
      g.fillStyle(color, active ? 0.42 : 0.2).fillRoundedRect(x, y, w, h, 10);
      g.fillStyle(0xffffff, active ? 0.12 : 0.05).fillRoundedRect(x + 3, y + 2, w - 6, h * 0.42, 8);
      g.lineStyle(focused || held ? 3 : 2, held ? 0xffd54f : focused ? 0xfff3d6 : target ? 0xffb74d : color, focused || held || target ? 1 : active ? 0.9 : 0.45).strokeRoundedRect(x, y, w, h, 10);
    };
    paint(id === this.focus);
    this.borders.set(id, paint);
    this.content.add(g);
  }

  /** Pointing at it says what it does, a click swaps it (a tap opens its card). `reach`: a finger may miss it by this much. */
  private reactTo(id: string, x: number, y: number, w: number, h: number, reach: number): void {
    const zone = this.scene.add.zone(x, y - reach, w, h + 2 * reach).setOrigin(0).setInteractive({ useHandCursor: true });
    if (TOUCH) {
      zone.on("pointerdown", () => this.tap(id));
      this.content.add(zone);
      return;
    }
    zone.on("pointerover", () => this.setFocus(id));
    zone.on("pointerout", () => this.focus === id && this.setFocus(null));
    zone.on("pointerdown", () => {
      this.click(id);
      this.setFocus(null); // the trinkets may have moved: highlight again when the mouse does
    });
    this.content.add(zone);
  }
}
