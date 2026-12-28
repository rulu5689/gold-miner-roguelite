import type Phaser from "phaser";
import { BoardImage } from "../art/plates";
import { matchNote } from "../game/against";
import { comboNote, nameInRun } from "../game/combos";
import type { Profile } from "../game/profile";
import type { Achievement, BossInfo, Grade, RunState, Transformation, Trinket, Upgrade } from "../game/types";
import { t } from "../i18n";
import { gradeBadge, gradeColor, icon, kindColor, medal, TRANSFORMATION_COLOR } from "./icon";
import { tabs } from "./menu";
import { panel, textStyle, titleStyle } from "./style";
import { forTouch, TOUCH } from "./touch";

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
  /** What it is, in the player's language. */
  kind: string;
  /** An enhancement that works at the press of a button. */
  active?: boolean;
  /** How strong it is (a transformation has no grade). */
  grade?: Grade;
  description: string;
  /** What it does to one boss in particular, or together with another item ("" for most). */
  note?: string;
  color: number;
  owned: number;
  /** Owned, but in the bag: a trinket that has no effect right now. */
  bagged?: boolean;
  known: boolean;
  /** Why it can't be found yet (achievement-locked trinkets). */
  locked: string;
}

/** The room for tiles, and the board under them that says what the chosen one does (more of it on a phone: larger words). */
const GRID = forTouch({ top: 192, height: 396, width: 1240 }, { top: 192, height: 434, width: 1200 });
const BOARD = forTouch({ y: 602, h: 196, w: 1240, title: 28, words: 27 }, { y: 648, h: 128, w: 1200, title: 23, words: 18 });
const TILE_MAX = forTouch(124, 112);
const TILE_GAP = 9;

/** The largest tiles that all fit, and how many go in a row. */
export function tileSize(count: number, { width, height }: { width: number; height: number } = GRID, gap = TILE_GAP, max = TILE_MAX): { size: number; columns: number } {
  for (let size = max; size > 24; size--) {
    const columns = Math.floor((width + gap) / (size + gap));
    if (Math.ceil(count / columns) * (size + gap) - gap <= height) return { size, columns: Math.min(columns, Math.max(1, count)) };
  }
  return { size: 24, columns: Math.floor((width + gap) / (24 + gap)) };
}

interface Page {
  label: string;
  entries: Entry[];
  /** The line under the title. */
  about: string;
}

/** What you own in this run, what's in use first. */
export function yours<T extends Pick<Entry, "owned" | "bagged">>(groups: readonly T[][]): T[] {
  const all = groups.flat().filter((e) => e.owned > 0);
  return [...all.filter((e) => !e.bagged), ...all.filter((e) => e.bagged)];
}

/**
 * The Items screen: every live enhancement, trinket and transformation, and what you've found so far.
 * During a run it opens on what you own. `start`: the item to begin with.
 */
export function itemsView(
  scene: Phaser.Scene,
  parent: Phaser.GameObjects.Container,
  ctx: ItemsContext,
  tab: number,
  onTab: (i: number) => void,
  width: number,
  start?: string,
): void {
  const [enhancements, trinkets, transformations] = [enhancementEntries(ctx), trinketEntries(ctx), transformationEntries(ctx)];
  const found = (entries: Entry[]) => entries.filter((e) => e.known).length;
  const page = (label: string, entries: Entry[], bright = t("bright = owned this run")): Page => ({
    label: `${label} ${found(entries)}/${entries.length}`,
    entries,
    about: `${t("Found {n} / {all}", { n: found(entries), all: entries.length })}${ctx.run ? `   ·   ${bright}` : ""}`,
  });
  const pages = [page(t("Enhancements"), enhancements), page(t("Trinkets"), trinkets, t("bright = in use, dim = in your bag")), page(t("Transformations"), transformations)];
  if (ctx.run) {
    const own = yours([transformations, enhancements.filter((e) => e.active), trinkets, enhancements.filter((e) => !e.active)]);
    pages.unshift({ label: t("Yours {n}", { n: own.length }), entries: own, about: t(own.length ? "What you have in this run" : "Nothing yet: finish a level to pick your first upgrade") });
  }
  const { entries, about } = pages[tab];
  const familyPage = entries === transformations;
  parent.add(scene.add.text(width / 2, forTouch(46, 50), t("Items"), titleStyle(54)).setOrigin(0.5));
  parent.add(scene.add.text(width / 2, forTouch(94, 100), about, textStyle(forTouch(22, 20), "#f3e5c0")).setOrigin(0.5));
  tabs(scene, parent, width / 2, forTouch(120, 130), pages.map((p) => p.label), tab, onTab);

  // What the item under the mouse (or the one that was tapped) does, at the bottom
  const { y: dy, h: boardH, w: boardW } = BOARD;
  const dx = width / 2 - boardW / 2;
  parent.add(panel(scene, dx, dy, boardW, boardH));
  const picture = scene.add.container(dx + 70, dy + boardH / 2);
  const hint = familyPage
    ? t(forTouch("Own {n} pieces of a family and you transform: tap one to see what it does", "Own {n} pieces of a family and you transform"), { n: ctx.transformations[0]?.needs ?? 3 })
    : t(forTouch("Tap an item to see what it does", "Point at an item to see what it does"));
  const title = scene.add.text(dx + 132, dy + 16, entries.length ? hint : "", textStyle(BOARD.title, "#ffe082", { fontStyle: "bold" }));
  const body = scene.add.text(dx + 132, dy + 16 + title.height + 2, "", textStyle(BOARD.words, "#f3e5c0", { wordWrap: { width: boardW - 160 } }));
  parent.add([picture, title, body]);
  const show = (e: Entry) => {
    picture.removeAll(true);
    const frame = medal(scene, e.id, 0, 0, 46, e.known ? e.color : UNKNOWN);
    if (!e.known) hide(frame.list[1] as Phaser.GameObjects.Image);
    picture.add(frame);
    let [name, text] = ["???", e.locked ? t("Locked. {how}", { how: e.locked }) : t("Not found yet. Own it in a run to add it to your collection.")];
    if (e.known) {
      const have = e.bagged ? t("in your bag") : e.owned > 1 ? t("owned ×{n}", { n: e.owned }) : e.owned ? t("owned") : "";
      name = [e.name, e.grade ? t("Grade {grade}", { grade: e.grade }) : "", e.kind, have].filter(Boolean).join("   ·   ");
      const about = e.bagged ? t("{description}. No effect while it's in your bag: swap it in on the upgrade screen after a level.", { description: e.description }) : e.description;
      text = `${about}${e.note ? `\n${e.note}` : ""}`;
    }
    title.setText(name).setScale(1);
    title.setScale(Math.min(1, (boardW - 160) / title.width));
    body.setText(text);
    let size = BOARD.words;
    while (body.setFontSize(size).height > dy + boardH - 8 - body.y && size > 12) size--;
  };

  const cursor = scene.add.graphics();
  const point: OnPoint = (x, y, w, h, e) => {
    cursor.clear().lineStyle(4, 0xfff3d6).strokeRoundedRect(x - 2, y - 2, w + 4, h + 4, 13);
    show(e);
  };
  if (familyPage) families(scene, parent, ctx, entries, new Map([...enhancements, ...trinkets].map((e) => [e.id, e])), width, point);
  else {
    const { size, columns } = tileSize(entries.length);
    const step = size + TILE_GAP;
    const rows = Math.ceil(entries.length / columns);
    const left = width / 2 - (columns * step - TILE_GAP) / 2;
    const top = GRID.top + (GRID.height - (rows * step - TILE_GAP)) / 2;
    const place = (i: number) => [left + (i % columns) * step, top + Math.floor(i / columns) * step] as const;
    entries.forEach((e, i) => tile(scene, parent, e, ...place(i), size, point));
    // Yours: straight to what the first one does (or the one that was asked about)
    const first = entries.findIndex((e) => e.id === start);
    if (first >= 0 || (ctx.run && tab === 0 && entries.length > 0)) point(...place(Math.max(0, first)), size, size, entries[Math.max(0, first)]);
  }
  parent.add(cursor);
}

type OnPoint = (x: number, y: number, w: number, h: number, e: Entry) => void;

/** One item: its picture on a wooden tile, lit if it's owned. */
function tile(scene: Phaser.Scene, parent: Phaser.GameObjects.Container, e: Entry, x: number, y: number, size: number, onPoint: OnPoint): void {
  const board = new BoardImage(scene, x, y, size, size, e.owned && !e.bagged ? "buttonLit" : e.known ? "tile" : "slot", e.known ? e.color : undefined);
  const image = icon(scene, e.id, x + size / 2, y + size / 2, size * 0.78);
  if (!e.known) hide(image);
  else if (e.bagged) image.setAlpha(0.6);
  parent.add([board.image, image]);
  if (!e.known) parent.add(scene.add.text(x + size / 2, y + size / 2, e.locked && size > 60 ? t("Locked") : "?", textStyle(e.locked && size > 60 ? Math.round(size / 6) : Math.round(size / 2.6), "#a1887f", { fontStyle: "bold" })).setOrigin(0.5));
  if (e.known && e.grade) parent.add(gradeBadge(scene, e.grade, x + 3, y + 3 + size * 0.13, size * 0.26));
  if (e.owned > 1) parent.add(scene.add.text(x + size - (size > 60 ? 8 : 4), y + size - (size > 60 ? 6 : 1), `×${e.owned}`, textStyle(size > 60 ? 17 : 13, "#ffe082", { fontStyle: "bold" })).setOrigin(1));
  const zone = scene.add.zone(x, y, size, size).setOrigin(0).setInteractive();
  zone.on("pointerover", () => {
    scene.tweens.add({ targets: image, angle: { from: -6, to: 0 }, duration: 260, ease: "Back.out" });
    onPoint(x, y, size, size, e);
  });
  parent.add(zone);
}

/** The transformations, two rows of them, each with the pieces that lead to it: what you have is lit. (On a phone the board below has the words: here they'd be too small.) */
function families(scene: Phaser.Scene, parent: Phaser.GameObjects.Container, ctx: ItemsContext, entries: Entry[], items: ReadonlyMap<string, Entry>, width: number, onPoint: OnPoint): void {
  const gap = 12;
  const columns = Math.ceil(entries.length / 2);
  const w = (GRID.width - (columns - 1) * gap) / columns;
  const h = (GRID.height - gap) / 2;
  entries.forEach((e, i) => {
    const inRow = i < columns ? columns : entries.length - columns;
    const x = width / 2 - (inRow * (w + gap) - gap) / 2 + (i % columns) * (w + gap);
    const y = GRID.top + Math.floor(i / columns) * (h + gap);
    const { members: ids, needs, description } = ctx.transformations.find((other) => other.id === e.id)!;
    const members = ids.flatMap((id) => items.get(id) ?? []);
    const have = members.filter((m) => m.owned && !m.bagged).length;
    parent.add(new BoardImage(scene, x, y, w, h, e.owned ? "cardLit" : "card", e.owned ? undefined : 0x8d6e53).image);
    const zone = scene.add.zone(x, y, w, h).setOrigin(0).setInteractive();
    zone.on("pointerover", () => onPoint(x, y, w, h, { ...e, note: t("Pieces: {list}", { list: members.map((m) => (m.known ? m.name : "???")).join(t(", ")) }) }));
    parent.add(zone);
    const r = forTouch(38, 31);
    const side = 17 + 2 * r + 11;
    parent.add(medal(scene, e.id, x + 17 + r, y + 17 + r, r, e.color));
    const name = scene.add.text(x + side, y + forTouch(40, 34), e.name, textStyle(forTouch(27, 23), e.owned ? "#ffe082" : "#fff3d6", { fontStyle: "bold" })).setOrigin(0, 0.5);
    parent.add(name.setScale(Math.min(1, (w - side - 18) / name.width)));
    const progress = e.owned ? t("Active!") : t("{n} of {all}", { n: have, all: needs });
    parent.add(scene.add.text(x + side, y + forTouch(72, 61), progress, textStyle(forTouch(22, 17), e.owned ? "#a5d6a7" : have > 0 ? "#ffd54f" : "#a1887f", { fontStyle: "bold" })).setOrigin(0, 0.5));
    const size = Math.min(46, (w - 36 + 5) / members.length - 5);
    const tiles = y + h - forTouch(28, 16) - 46 + (46 - size) / 2;
    if (!TOUCH) {
      const about = scene.add.text(x + w / 2, y + 84, description, textStyle(18, "#f3e5c0", { align: "center", wordWrap: { width: w - 36 } })).setOrigin(0.5, 0);
      for (let font = 18; about.height > h - 84 - 16 - 46 - 6 && font > 11; ) about.setFontSize(--font);
      parent.add(about);
    }
    const left = x + w / 2 - (members.length * (size + 5) - 5) / 2;
    members.forEach((m, k) => tile(scene, parent, m, left + k * (size + 5), tiles, size, onPoint));
  });
}

const UNKNOWN = 0x6d5a4c;

/** Not found yet: only its outline shows. */
function hide(image: Phaser.GameObjects.Image): void {
  image.setTintFill(0x0e0704).setAlpha(0.75);
}

const STRONGEST_FIRST: readonly Grade[] = ["SS", "S", "A", "B"];

export const byGrade = (a: { grade: Grade }, b: { grade: Grade }): number => STRONGEST_FIRST.indexOf(a.grade) - STRONGEST_FIRST.indexOf(b.grade);

/** What an item does to one boss, and together with others: the ones in this run, or without a run the ones found so far. */
function notes(item: Upgrade | Trinket, ctx: ItemsContext): string {
  const has = new Set(ctx.run ? [...Object.keys(ctx.run.upgrades), ...ctx.run.trinkets] : ctx.profile.discovered);
  const nameOf = (id: string) => [...ctx.upgrades, ...ctx.trinkets].find((other) => other.id === id)?.name ?? id;
  return [matchNote(item, ctx.bosses), comboNote(item.id, has, ctx.upgrades, ctx.run ? nameInRun(ctx.run, nameOf) : nameOf, ctx.run !== null)].filter(Boolean).join("\n");
}

function enhancementEntries(ctx: ItemsContext): Entry[] {
  const order = (u: Upgrade) => (u.hook_form ? 0 : u.kind === "active" ? 2 : 1);
  return [...ctx.upgrades]
    .sort((a, b) => byGrade(a, b) || order(a) - order(b))
    .map((u) => {
      const owned = ctx.run?.upgrades[u.id] ?? 0;
      return {
        id: u.id,
        name: u.name,
        kind: t(u.hook_form ? "Hook form" : u.kind === "active" ? "Active" : "Passive"),
        active: u.kind === "active",
        grade: u.grade,
        description: u.description,
        note: notes(u, ctx),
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
    .map((trinket) => {
      const { id, name, grade, description, unlocked_by, dropped_by } = trinket;
      const owned = ctx.run?.trinkets.includes(id) ? 1 : 0;
      const by = unlocked_by ? ctx.achievements.find((a) => a.id === unlocked_by) : undefined;
      const locked = by && !(by.id in ctx.profile.achievements) ? t("Unlock the achievement “{name}” ({description}) to add it to golden chests.", { name: by.name, description: by.description }) : "";
      const boss = dropped_by && !owned && !ctx.profile.discovered.includes(id) ? t("Somebody down there is wearing it. Beat them, and it's yours.") : "";
      return {
        id,
        name,
        kind: t("Trinket"),
        grade,
        description,
        note: notes(trinket, ctx),
        color: gradeColor(trinket),
        owned,
        bagged: owned > 0 && !ctx.run?.equipped.includes(id),
        known: !locked && (owned > 0 || ctx.profile.discovered.includes(id)),
        locked: locked || boss,
      };
    });
}

function transformationEntries(ctx: ItemsContext): Entry[] {
  return ctx.transformations
    .filter(({ status }) => status === "live")
    .map(({ id, name, description }) => ({
      id,
      name,
      kind: t("Transformation"),
      description,
      color: TRANSFORMATION_COLOR,
      owned: ctx.run?.transformations.includes(id) ? 1 : 0,
      known: true, // always shown, so players can plan for them
      locked: "",
    }));
}
