import type Phaser from "phaser";
import { BoardImage } from "../art/plates";
import { matchNote } from "../game/against";
import type { Profile } from "../game/profile";
import type { Achievement, BossInfo, Grade, RunState, Transformation, Trinket, Upgrade } from "../game/types";
import { gradeBadge, gradeColor, icon, kindColor, medal, TRANSFORMATION_COLOR } from "./icon";
import { tabs } from "./menu";
import { panel, textStyle, titleStyle } from "./style";
import { forTouch } from "./touch";

export interface ItemsContext {
  upgrades: Upgrade[];
  trinkets: Trinket[];
  transformations: Transformation[];
  bosses: readonly BossInfo[];
  achievements: readonly Achievement[];
  profile: Profile;
  /** The run in progress (null on the title screen). */
  run: RunState | null;
}

interface Entry {
  id: string;
  name: string;
  kind: string;
  /** How strong it is (a transformation has no grade). */
  grade?: Grade;
  description: string;
  /** What it does to one boss in particular ("" for most). */
  note?: string;
  color: number;
  owned: number;
  /** Owned, but in the bag: a trinket that has no effect right now. */
  bagged?: boolean;
  known: boolean;
  /** Why it can't be found yet (achievement-locked trinkets). */
  locked: string;
}

/** The room for tiles. */
const GRID = { top: 192, height: 434, width: 1200 };
const TILE_MAX = 112;
const TILE_GAP = 9;

/** The largest tiles that all fit, and how many go in a row. */
export function tileSize(count: number, { width, height }: { width: number; height: number } = GRID, gap = TILE_GAP, max = TILE_MAX): { size: number; columns: number } {
  for (let size = max; size > 24; size--) {
    const columns = Math.floor((width + gap) / (size + gap));
    if (Math.ceil(count / columns) * (size + gap) - gap <= height) return { size, columns: Math.min(columns, Math.max(1, count)) };
  }
  return { size: 24, columns: Math.floor((width + gap) / (24 + gap)) };
}

/** The Items screen: every live enhancement, trinket and transformation, what you own this run, and what you've found so far. */
export function itemsView(
  scene: Phaser.Scene,
  parent: Phaser.GameObjects.Container,
  ctx: ItemsContext,
  tab: number,
  onTab: (i: number) => void,
  width: number,
): void {
  const groups = [enhancementEntries(ctx), trinketEntries(ctx), transformationEntries(ctx)];
  const entries = groups[tab];
  const known = entries.filter((e) => e.known).length;
  parent.add(scene.add.text(width / 2, 50, "Items", titleStyle(54)).setOrigin(0.5));
  parent.add(scene.add.text(width / 2, 100, `Found ${known} / ${entries.length}${ctx.run ? (tab === 1 ? "   ·   bright = in use, dim = in your bag" : "   ·   bright = owned this run") : ""}`, textStyle(20, "#f3e5c0")).setOrigin(0.5));
  const labels = ["Enhancements", "Trinkets", "Transformations"].map((l, i) => `${l} ${groups[i].filter((e) => e.known).length}/${groups[i].length}`);
  tabs(scene, parent, width / 2 - 330, 130, labels, tab, onTab);

  // What the item under the mouse does, at the bottom
  const dy = 648;
  const dx = width / 2 - 600;
  parent.add(panel(scene, dx, dy, 1200, 128));
  const picture = scene.add.container(dx + 70, dy + 64);
  const title = scene.add.text(dx + 132, dy + 16, tab === 2 ? `Own ${ctx.transformations[0]?.needs ?? 3} pieces of a family and you transform` : forTouch("Tap an item to see what it does", "Point at an item to see what it does"), textStyle(23, "#ffe082", { fontStyle: "bold" }));
  const body = scene.add.text(dx + 132, dy + 48, "", textStyle(18, "#f3e5c0", { wordWrap: { width: 1040 } }));
  parent.add([picture, title, body]);
  const show = (e: Entry) => {
    picture.removeAll(true);
    const frame = medal(scene, e.id, 0, 0, 46, e.known ? e.color : UNKNOWN);
    if (!e.known) hide(frame.list[1] as Phaser.GameObjects.Image);
    picture.add(frame);
    let [name, text] = ["???", e.locked ? `Locked. ${e.locked}` : "Not found yet. Own it in a run to add it to your collection."];
    if (e.known) {
      name = `${e.name}   ·   ${e.grade ? `Grade ${e.grade}   ·   ` : ""}${e.kind}${e.bagged ? "   ·   in your bag" : e.owned ? `   ·   owned${e.owned > 1 ? ` ×${e.owned}` : ""}` : ""}`;
      text = `${e.description}${e.bagged ? ". No effect while it's in your bag: swap it in on the upgrade screen after a level." : ""}${e.note ? `\n${e.note}` : ""}`;
    }
    title.setText(name);
    body.setText(text);
    let size = forTouch(20, 18);
    while (body.setFontSize(size).height > 72 && size > 12) size--;
  };

  const cursor = scene.add.graphics();
  const point = (x: number, y: number, size: number, e: Entry) => {
    cursor.clear().lineStyle(4, 0xfff3d6).strokeRoundedRect(x - 2, y - 2, size + 4, size + 4, 13);
    show(e);
  };
  if (tab === 2) families(scene, parent, ctx, entries, new Map([...groups[0], ...groups[1]].map((e) => [e.id, e])), width, point);
  else {
    const { size, columns } = tileSize(entries.length);
    const step = size + TILE_GAP;
    const rows = Math.ceil(entries.length / columns);
    const left = width / 2 - (columns * step - TILE_GAP) / 2;
    const top = GRID.top + (GRID.height - (rows * step - TILE_GAP)) / 2;
    entries.forEach((e, i) => tile(scene, parent, e, left + (i % columns) * step, top + Math.floor(i / columns) * step, size, point));
  }
  parent.add(cursor);
}

/** One item: its picture on a wooden tile, lit if it's owned. */
function tile(scene: Phaser.Scene, parent: Phaser.GameObjects.Container, e: Entry, x: number, y: number, size: number, onPoint: (x: number, y: number, size: number, e: Entry) => void): void {
  const board = new BoardImage(scene, x, y, size, size, e.owned && !e.bagged ? "buttonLit" : e.known ? "tile" : "slot", e.known ? e.color : undefined);
  const image = icon(scene, e.id, x + size / 2, y + size / 2, size * 0.78);
  if (!e.known) hide(image);
  else if (e.bagged) image.setAlpha(0.6);
  parent.add([board.image, image]);
  if (!e.known) parent.add(scene.add.text(x + size / 2, y + size / 2, e.locked && size > 60 ? "Locked" : "?", textStyle(e.locked && size > 60 ? Math.round(size / 6) : Math.round(size / 2.6), "#a1887f", { fontStyle: "bold" })).setOrigin(0.5));
  if (e.known && e.grade) parent.add(gradeBadge(scene, e.grade, x + 3, y + 3 + size * 0.13, size * 0.26));
  if (e.owned > 1) parent.add(scene.add.text(x + size - (size > 60 ? 8 : 4), y + size - (size > 60 ? 6 : 1), `×${e.owned}`, textStyle(size > 60 ? 17 : 13, "#ffe082", { fontStyle: "bold" })).setOrigin(1));
  const zone = scene.add.zone(x, y, size, size).setOrigin(0).setInteractive();
  zone.on("pointerover", () => {
    scene.tweens.add({ targets: image, angle: { from: -6, to: 0 }, duration: 260, ease: "Back.out" });
    onPoint(x, y, size, e);
  });
  parent.add(zone);
}

/** The transformations, each with the pieces that lead to it: what you have is lit. */
function families(scene: Phaser.Scene, parent: Phaser.GameObjects.Container, ctx: ItemsContext, entries: Entry[], items: ReadonlyMap<string, Entry>, width: number, onPoint: (x: number, y: number, size: number, e: Entry) => void): void {
  const [w, h, gap] = [392, 211, 12];
  entries.forEach((e, i) => {
    const x = width / 2 - 600 + (i % 3) * (w + gap);
    const y = GRID.top + Math.floor(i / 3) * (h + gap);
    const t = ctx.transformations.find((other) => other.id === e.id)!;
    const members = t.members.flatMap((id) => items.get(id) ?? []);
    const have = members.filter((m) => m.owned && !m.bagged).length;
    parent.add(new BoardImage(scene, x, y, w, h, e.owned ? "cardLit" : "card", e.owned ? undefined : 0x8d6e53).image);
    parent.add(medal(scene, e.id, x + 58, y + 60, 38, e.color));
    parent.add(scene.add.text(x + 108, y + 18, e.name, textStyle(24, e.owned ? "#ffe082" : "#fff3d6", { fontStyle: "bold" })));
    const progress = e.owned ? "Active!" : `${have} of ${t.needs}`;
    parent.add(scene.add.text(x + w - 22, y + 33, progress, textStyle(17, e.owned ? "#a5d6a7" : have > 0 ? "#ffd54f" : "#a1887f", { fontStyle: "bold" })).setOrigin(1, 0.5));
    const about = scene.add.text(x + 108, y + 50, t.description, textStyle(16, "#f3e5c0", { wordWrap: { width: w - 128 } }));
    for (let size = 16; about.height > 70 && size > 11; ) about.setFontSize(--size);
    parent.add(about);
    const size = Math.min(48, (w - 40 + 6) / members.length - 6);
    const left = x + w / 2 - (members.length * (size + 6) - 6) / 2;
    members.forEach((m, k) => tile(scene, parent, m, left + k * (size + 6), y + 134 + (48 - size) / 2, size, onPoint));
  });
}

const UNKNOWN = 0x6d5a4c;

/** Not found yet: only its outline shows. */
function hide(image: Phaser.GameObjects.Image): void {
  image.setTintFill(0x0e0704).setAlpha(0.75);
}

const STRONGEST_FIRST: readonly Grade[] = ["SS", "S", "A", "B"];

export const byGrade = (a: { grade: Grade }, b: { grade: Grade }): number => STRONGEST_FIRST.indexOf(a.grade) - STRONGEST_FIRST.indexOf(b.grade);

function enhancementEntries(ctx: ItemsContext): Entry[] {
  const order = (u: Upgrade) => (u.hook_form ? 0 : u.kind === "active" ? 2 : 1);
  return [...ctx.upgrades]
    .sort((a, b) => byGrade(a, b) || order(a) - order(b))
    .map((u) => {
      const owned = ctx.run?.upgrades[u.id] ?? 0;
      return {
        id: u.id,
        name: u.name,
        kind: u.hook_form ? "Hook form" : u.kind === "active" ? "Active" : "Passive",
        grade: u.grade,
        description: u.description,
        note: matchNote(u, ctx.bosses),
        color: kindColor(u),
        owned,
        known: owned > 0 || ctx.profile.discovered.includes(u.id),
        locked: "",
      };
    });
}

function trinketEntries(ctx: ItemsContext): Entry[] {
  return [...ctx.trinkets]
    .sort(byGrade)
    .map((t) => {
      const owned = ctx.run?.trinkets.includes(t.id) ? 1 : 0;
      const by = t.unlocked_by ? ctx.achievements.find((a) => a.id === t.unlocked_by) : undefined;
      const locked = by && !(by.id in ctx.profile.achievements) ? `Unlock the achievement “${by.name}” (${by.description}) to add it to golden chests.` : "";
      const boss = t.dropped_by && !owned && !ctx.profile.discovered.includes(t.id) ? "Somebody down there is wearing it. Beat them, and it's yours." : "";
      return {
        id: t.id,
        name: t.name,
        kind: "Trinket",
        grade: t.grade,
        description: t.description,
        note: matchNote(t, ctx.bosses),
        color: gradeColor(t),
        owned,
        bagged: owned > 0 && !ctx.run?.equipped.includes(t.id),
        known: !locked && (owned > 0 || ctx.profile.discovered.includes(t.id)),
        locked: locked || boss,
      };
    });
}

function transformationEntries(ctx: ItemsContext): Entry[] {
  return ctx.transformations
    .filter((t) => t.status === "live")
    .map((t) => ({
      id: t.id,
      name: t.name,
      kind: "Transformation",
      description: t.description,
      color: TRANSFORMATION_COLOR,
      owned: ctx.run?.transformations.includes(t.id) ? 1 : 0,
      known: true, // always shown, so players can plan for them
      locked: "",
    }));
}
