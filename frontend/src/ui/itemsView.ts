import type Phaser from "phaser";
import type { Profile } from "../game/profile";
import type { Achievement, RunState, Transformation, Trinket, Upgrade } from "../game/types";
import { tabs } from "./menu";
import { panel, RARITY_COLOR, textStyle, titleStyle } from "./style";
import { forTouch } from "./touch";

export interface ItemsContext {
  upgrades: Upgrade[];
  trinkets: Trinket[];
  transformations: Transformation[];
  achievements: readonly Achievement[];
  profile: Profile;
  /** The run in progress (null on the title screen). */
  run: RunState | null;
}

interface Entry {
  id: string;
  name: string;
  kind: string;
  description: string;
  color: number;
  owned: number;
  /** Owned, but in the bag: a trinket that has no effect right now. */
  bagged?: boolean;
  known: boolean;
  /** Why it can't be found yet (achievement-locked trinkets). */
  locked: string;
}

const COLS = 8;
const TILE_W = 150;
const TILE_H = 54;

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
  parent.add(scene.add.text(width / 2, 62, "Items", titleStyle(54)).setOrigin(0.5));
  parent.add(scene.add.text(width / 2, 112, `Found ${known} / ${entries.length}${ctx.run ? (tab === 1 ? "   ·   gold border = in use, brown border = in your bag" : "   ·   gold border = owned this run") : ""}`, textStyle(20, "#f3e5c0")).setOrigin(0.5));
  const labels = ["Enhancements", "Trinkets", "Transformations"].map((l, i) => `${l} ${groups[i].filter((e) => e.known).length}/${groups[i].length}`);
  tabs(scene, parent, width / 2 - 330, 140, labels, tab, onTab);

  // Detail panel at the bottom, filled on hover
  const dy = 640;
  parent.add(panel(scene, width / 2 - 560, dy, 1120, 110, 0.9));
  const title = scene.add.text(width / 2 - 536, dy + 14, forTouch("Tap an item to see what it does", "Hover an item to see what it does"), textStyle(22, "#ffe082", { fontStyle: "bold" }));
  const body = scene.add.text(width / 2 - 536, dy + 48, "", textStyle(forTouch(20, 17), "#f3e5c0", { wordWrap: { width: 1070 } }));
  parent.add([title, body]);
  const show = (e: Entry) => {
    if (!e.known) {
      title.setText("???");
      body.setText(e.locked ? `Locked. ${e.locked}` : "Not found yet. Own it in a run to add it to your collection.");
      return;
    }
    title.setText(`${e.name}   ·   ${e.kind}${e.bagged ? "   ·   in your bag" : e.owned ? `   ·   owned${e.owned > 1 ? ` ×${e.owned}` : ""}` : ""}`);
    body.setText(e.bagged ? `${e.description}. No effect while it's in your bag: swap it in on the upgrade screen after a level.` : e.description);
  };

  const left = width / 2 - (COLS * (TILE_W + 10) - 10) / 2;
  entries.forEach((e, i) => {
    const x = left + (i % COLS) * (TILE_W + 10);
    // 8 columns x 6 rows fit above the detail panel
    const y = 196 + Math.floor(i / COLS) * (TILE_H + 8);
    const g = scene.add.graphics();
    g.fillStyle(e.known ? 0x3b2414 : 0x1c120b, 0.95).fillRoundedRect(x, y, TILE_W, TILE_H, 10);
    g.fillStyle(e.known ? e.color : 0x3e3530, 0.9).fillRoundedRect(x, y, 8, TILE_H, { tl: 10, bl: 10, tr: 0, br: 0 });
    g.lineStyle(e.owned ? 3 : 1.5, e.bagged ? 0xa1887f : e.owned ? 0xffd54f : 0x5d4037).strokeRoundedRect(x, y, TILE_W, TILE_H, 10);
    parent.add(g);
    const name = e.known ? e.name : e.locked ? "Locked" : "???";
    parent.add(scene.add.text(x + 18, y + TILE_H / 2, name, textStyle(14, e.known ? "#fff3d6" : "#8d7f74", { wordWrap: { width: TILE_W - 40 } })).setOrigin(0, 0.5));
    if (e.owned > 1) parent.add(scene.add.text(x + TILE_W - 10, y + TILE_H / 2, `×${e.owned}`, textStyle(15, "#ffd54f", { fontStyle: "bold" })).setOrigin(1, 0.5));
    const zone = scene.add.zone(x, y, TILE_W, TILE_H).setOrigin(0).setInteractive();
    zone.on("pointerover", () => show(e));
    parent.add(zone);
  });
}

function enhancementEntries(ctx: ItemsContext): Entry[] {
  const order = (u: Upgrade) => (u.hook_form ? 2 : u.kind === "active" ? 1 : 0);
  return [...ctx.upgrades]
    .sort((a, b) => order(a) - order(b))
    .map((u) => {
      const owned = ctx.run?.upgrades[u.id] ?? 0;
      return {
        id: u.id,
        name: u.name,
        kind: u.hook_form ? "Hook form" : u.kind === "active" ? "Active" : "Passive",
        description: u.description,
        color: u.hook_form ? 0xffb300 : u.kind === "active" ? 0xff7043 : 0x64b5f6,
        owned,
        known: owned > 0 || ctx.profile.discovered.includes(u.id),
        locked: "",
      };
    });
}

function trinketEntries(ctx: ItemsContext): Entry[] {
  const rank = { common: 0, rare: 1, epic: 2, legendary: 3 };
  return [...ctx.trinkets]
    .sort((a, b) => rank[a.rarity] - rank[b.rarity])
    .map((t) => {
      const owned = ctx.run?.trinkets.includes(t.id) ? 1 : 0;
      const by = t.unlocked_by ? ctx.achievements.find((a) => a.id === t.unlocked_by) : undefined;
      const locked = by && !(by.id in ctx.profile.achievements) ? `Unlock the achievement “${by.name}” (${by.description}) to add it to golden chests.` : "";
      return {
        id: t.id,
        name: t.name,
        kind: `${t.rarity[0].toUpperCase()}${t.rarity.slice(1)} trinket`,
        description: t.description,
        color: RARITY_COLOR[t.rarity],
        owned,
        bagged: owned > 0 && !ctx.run?.equipped.includes(t.id),
        known: !locked && (owned > 0 || ctx.profile.discovered.includes(t.id)),
        locked,
      };
    });
}

function transformationEntries(ctx: ItemsContext): Entry[] {
  const names = new Map<string, string>([...ctx.upgrades, ...ctx.trinkets].map((i) => [i.id, i.name]));
  const owned = new Set([...Object.keys(ctx.run?.upgrades ?? {}), ...(ctx.run?.equipped ?? [])]); // trinkets in the bag don't count
  return ctx.transformations
    .filter((t) => t.status === "live")
    .map((t) => {
      const members = t.members.filter((m) => names.has(m));
      const have = members.filter((m) => owned.has(m));
      const list = members.map((m) => (owned.has(m) ? `${names.get(m)} ✓` : names.get(m))).join(", ");
      return {
        id: t.id,
        name: t.name,
        kind: `Transformation (${have.length}/${t.needs})`,
        description: `${t.description}.  Own any ${t.needs}: ${list}.`,
        color: 0xce93d8,
        owned: ctx.run?.transformations.includes(t.id) ? 1 : 0,
        known: true, // transformations are always shown, so players can plan for them
        locked: "",
      };
    });
}
