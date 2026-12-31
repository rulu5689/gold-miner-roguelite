import { t } from "../i18n";
import { isOn } from "./fossil";
import { clearing } from "./fossilForms";
import type { BossState, FieldItem, FossilForm, FossilState, PlateLayer } from "./types";

type Piece = Pick<FieldItem, "x" | "y" | "weight" | "behind" | "bone">;

/** Rings: the layer that covers the heart (layers go from the outermost to the innermost). */
export const innerLayer = (boss: BossState): PlateLayer => boss.layers[boss.layers.length - 1];

/** Rings: distance of the outermost plates from the heart. */
export const bossRadius = (boss: BossState): number => boss.layers[0].ring_radius;

export const isPlate = (boss: BossState | null, item: { mineral_id: string; behind?: number | null }): boolean =>
  boss !== null && ((boss.belt !== null && item.behind != null) || boss.layers.some((layer) => layer.plate === item.mineral_id) || (boss.fossil?.bones.some((slot) => slot.bone === item.mineral_id) ?? false));

/**
 * Whether this item still counts as the boss's armour: for a golem a plate of its innermost layer, for a
 * snake any stone still riding on it, for a fossil any bone still on it (one on the hook is already off, as
 * it is for the backend), and for a furnace whatever is on its belt.
 */
export function guardsHeart(boss: BossState, item: Pick<FieldItem, "mineral_id" | "behind" | "bone">): boolean {
  if (boss.burglar) return false; // what guards him is in his sack, not on the field
  if (boss.snake) return isPlate(boss, item) && item.behind != null;
  if (boss.fossil) return isOn(item);
  if (boss.belt) return item.behind != null;
  return item.mineral_id === innerLayer(boss).plate;
}

/**
 * What comes along with a piece pulled off a boss that's caught off guard (a snake held by its tail, a
 * dazed King Rex): the stone next to it, or the closest bone. Null when nothing's left to come along.
 */
export function neighbour<T extends Piece>(piece: T, field: readonly T[], maxWeight: number): T | null {
  const apart = (other: T) => (piece.behind != null ? Math.abs(other.behind! - piece.behind) : Math.hypot(other.x - piece.x, other.y - piece.y));
  const linked = field.filter((other) => other !== piece && other.weight <= maxWeight && (piece.behind != null ? (other.behind ?? 0) > 0 : isOn(piece) && isOn(other)));
  return linked.reduce<T | null>((best, other) => (best === null || apart(other) < apart(best) ? other : best), null);
}

/**
 * Obstacles that Phase Hook passes through (Pinball Claw bounces off the ones that aren't rocks).
 * In a boss fight Phase Hook does catch the boss's plates and TNT: otherwise it could never wear
 * the boss down, and the level couldn't be won.
 */
export function isSolid(category: string, item: Pick<FieldItem, "mineral_id" | "behind">, boss: BossState | null, phase: boolean): boolean {
  if (phase && boss && (category === "explosive" || isPlate(boss, item))) return false;
  return category === "rock" || category === "explosive" || category === "hazard";
}

/** Boss level goal: how many of the plates that count are off, out of how many must go. */
export function stripProgress(boss: BossState, left: number): { stripped: number; toStrip: number } {
  if (boss.burglar) {
    // Against a full sack, so the bar drops when he steals
    const toStrip = boss.burglar.sack_max - boss.expose_at;
    return { stripped: Math.min(toStrip, Math.max(0, boss.burglar.sack_max - left)), toStrip };
  }
  const plates = boss.belt ? boss.belt.pieces : boss.snake ? boss.layers.reduce((sum, layer) => sum + layer.plates, 0) : innerLayer(boss).plates;
  const toStrip = plates - boss.expose_at;
  return { stripped: Math.min(toStrip, Math.max(0, plates - left)), toStrip };
}

/** What the game says about each kind of boss. */
export interface BossWords {
  /** The hook touched the heart too early. */
  armored: string;
  /** The goal in the HUD while there's armour to strip (followed by "1/4"). */
  strip: string;
  /** The heart can be taken: the popup, and the goal in the HUD. */
  exposed: string;
  take: string;
  regrow: string;
}

/** A rock the boss snake swallows when it meets it. */
export const isFood = (boss: BossState | null, item: { mineral_id: string }): boolean => boss?.snake?.eats.includes(item.mineral_id) ?? false;

const GOLEM_WORDS: BossWords = {
  armored: t("Armored! Strip the inner plates"),
  strip: t("Strip the inner plates"),
  exposed: t("Heart exposed! Grab it!"),
  take: t("Heart exposed: grab it!"),
  regrow: t("Plates regrow!"),
};

const SNAKE_WORDS: BossWords = {
  armored: t("Armored! Break its body first"),
  strip: t("Break stones off the snake"),
  exposed: t("It's stunned! Grab its head!"),
  take: t("It's stunned: grab its head!"),
  regrow: t("Gulp! It grows"),
};

const BURGLAR_WORDS: BossWords = {
  armored: t("Oof!"),
  strip: t("Empty his sack"),
  exposed: t("Sack's empty! Hook him!"),
  take: t("His sack is empty: hook him!"),
  regrow: t("Stolen!"),
};

const FOSSIL_WORDS: BossWords = {
  armored: t("Won't budge! Bones first"),
  strip: t("Clear two"),
  exposed: t("Take his skull!"),
  take: t("Take his skull!"),
  regrow: t("Click! Back on"),
};

const FURNACE_WORDS: BossWords = {
  armored: t("Too hot! Starve his fire first"),
  strip: t("Starve his fire"),
  exposed: t("His fire is out! Grab the core!"),
  take: t("His fire is out: grab the core!"),
  regrow: t("Munch! More is coming"),
};

/** King Rex has turned into something else, and now a hook can take his skull. */
const FORM_WORDS: Record<FossilForm["kind"], Pick<BossWords, "exposed" | "take">> = {
  frog: { exposed: t("He's a frog now! Take his skull!"), take: t("Take his skull while he sits!") },
  dragon: { exposed: t("He's a dragon now! Take his skull!"), take: t("Take his skull, or his amber!") },
  crab: { exposed: t("He's a king crab now! Take his skull!"), take: t("Mind the claw, take his skull!") },
};

export const formWords = (kind: FossilForm["kind"]): Pick<BossWords, "exposed" | "take"> => FORM_WORDS[kind];

/** King Rex: how many bones each of the groups still has. All but one of them have to go. */
export function boneGoal(fossil: FossilState, items: readonly Pick<FieldItem, "bone">[]): { text: string; share: number } {
  const { left, share } = clearing(fossil, items);
  const of = (kind: FossilForm["kind"]) => left.find(({ form }) => form.kind === kind)?.bones || "✓";
  return { text: `${FOSSIL_WORDS.strip}:  ${t("legs {legs} · tail {tail} · ribs {ribs}", { legs: of("frog"), tail: of("dragon"), ribs: of("crab") })}`, share };
}

export const bossWords = (boss: BossState): BossWords =>
  boss.belt ? FURNACE_WORDS : boss.fossil ? FOSSIL_WORDS : boss.burglar ? BURGLAR_WORDS : boss.snake ? SNAKE_WORDS : GOLEM_WORDS;

/** The goal in the HUD while there's armour to strip. */
export function stripGoal(boss: BossState, left: number): string {
  if (boss.burglar) return t("{goal}: {n} left", { goal: bossWords(boss).strip, n: left });
  const { stripped, toStrip } = stripProgress(boss, left);
  return `${bossWords(boss).strip}  ${stripped}/${toStrip}`;
}
