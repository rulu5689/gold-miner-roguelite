import type Phaser from "phaser";
import { clickTrinket, inBag } from "../game/trinkets";
import type { RunState, Trinket } from "../game/types";
import { icon } from "./icon";
import { panel, RARITY_COLOR, textStyle, UI_FONT } from "./style";
import { forTouch, TOUCH } from "./touch";

export const TRINKET_BAR_W = 1160;
export const TRINKET_BAR_H = forTouch(180, 150);
const PAD = 20;
const SLOT_W = 190;
const SLOT_H = forTouch(56, 50);
const SLOT_GAP = 10;
const CHIP_GAP = 8;
/** Bag chips shrink when there are too many to fit. */
const CHIP_SIZES = [
  ...forTouch(
    [
      { height: 42, rowGap: 6, font: 17, maxRows: 3 },
      { height: 32, rowGap: 4, font: 15, maxRows: 4 },
    ],
    [{ height: 32, rowGap: 5, font: 15, maxRows: 3 }],
  ),
  { height: 20, rowGap: 5, font: 12, maxRows: 4 },
];
const ROWS_Y = 32;

export interface TrinketBarOptions {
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
  /** The player changed what's in use. */
  onChange: (equipped: string[]) => void;
}

/** The trinkets on the upgrade screen: the slots in use on the left, the bag on the right. Click to swap. */
export class TrinketBar {
  private readonly root: Phaser.GameObjects.Container;
  private readonly content: Phaser.GameObjects.Container;
  private readonly message: Phaser.GameObjects.Text;
  private picked: string | null = null;
  /** The trinket under the mouse or chosen with the arrow keys. */
  private focus: string | null = null;
  private borders = new Map<string, (focused: boolean) => void>();

  constructor(
    private readonly scene: Phaser.Scene,
    x: number,
    y: number,
    private run: RunState,
    private readonly options: TrinketBarOptions,
  ) {
    this.root = scene.add.container(x, y);
    this.root.add(panel(scene, 0, 0, TRINKET_BAR_W, TRINKET_BAR_H, 0.88));
    this.content = scene.add.container(0, 0);
    const slotsW = run.trinket_slots * (SLOT_W + SLOT_GAP) - SLOT_GAP;
    this.message = scene.add.text(PAD, ROWS_Y + SLOT_H + 10, "", textStyle(forTouch(19, 16), "#f3e5c0", { wordWrap: { width: slotsW } }));
    this.root.add([this.content, this.message]);
    this.draw();
  }

  /** Show the run as the backend now has it. */
  update(run: RunState): void {
    this.run = run;
    this.draw();
  }

  /** Arrow keys: step through the trinkets, slots first. */
  move(step: -1 | 1): void {
    const ids = [...this.run.equipped, ...inBag(this.run)];
    const at = this.focus ? ids.indexOf(this.focus) : -1;
    this.setFocus(ids[at < 0 ? (step > 0 ? 0 : ids.length - 1) : (at + step + ids.length) % ids.length]);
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

  private setFocus(id: string | null): void {
    const last = this.focus;
    this.focus = id;
    if (last) this.borders.get(last)?.(false);
    if (id) this.borders.get(id)?.(true);
    this.say(this.describe());
  }

  /** As large as fits under the slots. */
  private say(text: string): void {
    let size = forTouch(19, 16);
    this.message.setText(text);
    while (this.message.setFontSize(size).height > TRINKET_BAR_H - this.message.y - 6 && size > 11) size--;
  }

  private name(id: string): string {
    return this.options.defs.get(id)?.name ?? id;
  }

  private describe(): string {
    const { run, picked, focus } = this;
    const shown = focus ?? picked;
    if (shown) return `${this.name(shown)}: ${this.options.defs.get(shown)?.description ?? ""}. ${this.options.note(shown)}`;
    if (inBag(run).length === 0) return "";
    const { wanted } = this.options;
    const helper = wanted && inBag(run).find((id) => wanted.ids.includes(id));
    if (helper) return `Next is ${wanted.boss}: ${this.name(helper)} is a match for it! ${forTouch("Tap", "Click")} it to put it in a slot.`;
    if (run.equipped.length < run.trinket_slots) return `You have a free slot: ${forTouch("tap", "click")} a trinket in your bag to use it.`;
    return `Every slot is taken. ${forTouch("Tap", "Click")} a trinket in your bag to swap it in.`;
  }

  private draw(): void {
    const { scene, run } = this;
    this.content.removeAll(true);
    this.borders.clear();
    const forms = this.options.transformationNames(run);
    const inUse = this.picked ? `Now ${forTouch("tap", "click")} the trinket ${this.name(this.picked)} should replace` : `Trinkets in use  ${run.equipped.length}/${run.trinket_slots}${forms.length ? `     ★ ${forms.join(" · ")}` : ""}`;
    this.content.add(scene.add.text(PAD, 7, inUse, textStyle(17, this.picked ? "#ffb74d" : "#ffd54f", { fontStyle: "bold" })));
    for (let i = 0; i < run.trinket_slots; i++) {
      const x = PAD + i * (SLOT_W + SLOT_GAP);
      const id = run.equipped[i];
      if (id) this.chip(id, x, ROWS_Y, SLOT_W, SLOT_H, 17);
      else {
        this.content.add(scene.add.graphics().fillStyle(0x000000, 0.3).fillRoundedRect(x, ROWS_Y, SLOT_W, SLOT_H, 10).lineStyle(1.5, 0x8d6e63, 0.6).strokeRoundedRect(x, ROWS_Y, SLOT_W, SLOT_H, 10));
        this.content.add(scene.add.text(x + SLOT_W / 2, ROWS_Y + SLOT_H / 2, "Empty slot", textStyle(15, "#8d7f74")).setOrigin(0.5));
      }
    }

    const left = PAD + run.trinket_slots * (SLOT_W + SLOT_GAP) + 24;
    this.content.add(scene.add.graphics().lineStyle(1.5, 0xd4a017, 0.35).lineBetween(left - 18, 14, left - 18, TRINKET_BAR_H - 14));
    const bag = inBag(run);
    this.content.add(scene.add.text(left, 7, bag.length ? `In your bag  (${bag.length}, no effect)` : "Your bag is empty", textStyle(17, "#bcaaa4", { fontStyle: "bold" })));
    this.drawBag(bag, left);
    this.say(this.describe());
  }

  private drawBag(bag: string[], left: number): void {
    for (const size of CHIP_SIZES) {
      const spots: { id: string; x: number; w: number; row: number }[] = [];
      let x = left;
      let row = 0;
      for (const id of bag) {
        const w = this.chipWidth(id, size.font);
        if (x + w > TRINKET_BAR_W - PAD && x > left) {
          x = left;
          row++;
        }
        spots.push({ id, x, w, row });
        x += w + CHIP_GAP;
      }
      if (row >= size.maxRows && size !== CHIP_SIZES[CHIP_SIZES.length - 1]) continue;
      for (const s of spots) this.chip(s.id, s.x, ROWS_Y + s.row * (size.height + size.rowGap), s.w, size.height, size.font);
      return;
    }
  }

  /** A little tag on the corner of a trinket that's new here, or a match for the next boss. */
  private cornerTag(right: number, bottom: number, text: string, color: number): void {
    const tag = this.scene.add.text(right - 7, bottom - 1, text, { fontFamily: UI_FONT, fontSize: "11px", fontStyle: "bold", color: "#12300f", resolution: 2.5 }).setOrigin(1, 0.5);
    const g = this.scene.add.graphics().fillStyle(0x140a04, 0.8).fillRoundedRect(tag.x - tag.width - 6, bottom - 9.5, tag.width + 12, 18, 9).fillStyle(color).fillRoundedRect(tag.x - tag.width - 5, bottom - 8.5, tag.width + 10, 15, 7.5);
    this.content.add([g, tag]);
  }

  private chipHeight(font: number): number {
    return CHIP_SIZES.find((size) => size.font === font)?.height ?? SLOT_H;
  }

  private chipWidth(id: string, font: number): number {
    const probe = this.scene.add.text(0, 0, this.name(id), textStyle(font));
    const w = probe.width + 26 + Math.min(this.chipHeight(font) - 6, font * 2.5);
    probe.destroy();
    return w;
  }

  private chip(id: string, x: number, y: number, w: number, h: number, size: number): void {
    const { scene } = this;
    const active = this.run.equipped.includes(id);
    const color = RARITY_COLOR[this.options.defs.get(id)?.rarity ?? "common"];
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
    const pic = Math.min(h - 6, size * 2.5);
    this.content.add(icon(scene, id, x + 7 + pic / 2, y + h / 2, pic).setAlpha(active ? 1 : 0.8));
    const room = w - pic - 20;
    const text = scene.add.text(x + pic + 12, y + h / 2, this.name(id), textStyle(size, active ? "#fff3d6" : "#cbbdb2")).setOrigin(0, 0.5);
    if (text.width > room) text.setScale(room / text.width);
    this.content.add(text);
    if (this.options.wanted?.ids.includes(id)) this.cornerTag(x + w, y + h, "FOR THE BOSS", 0xffc24a);
    else if (this.options.fresh.has(id)) this.cornerTag(x + w, y + h, "NEW", 0x9be07a);
    const reach = forTouch(active ? 12 : 2, 0);
    const zone = scene.add.zone(x, y - reach, w, h + 2 * reach).setOrigin(0).setInteractive({ useHandCursor: true });
    if (TOUCH) {
      zone.on("pointerdown", () => {
        this.focus = id; // no hover: what it does stays on show after the tap
        this.click(id);
      });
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
