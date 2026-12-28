/** What the backend calls things, in the player's language. Its answers come in English; every item, boss and theme in them has an id. */
import { language, t, type Language, type Phrase } from ".";
import { ja } from "./ja/content";
import { zhHant } from "./zhHant/content";

/** Name, description and, for some, a third line: a hint about one boss, or an achievement's reward. A synergy is found by its English name. */
export type ItemWords = readonly [name: string, description: string, extra?: string];
type Kind = "enhancements" | "trinkets" | "transformations" | "achievements" | "bosses" | "themes" | "synergies";
export type Content = Record<Kind, Readonly<Record<string, ItemWords>>>;

export const CONTENT: Record<Exclude<Language, "en">, Content> = { "zh-Hant": zhHant, ja };

/** Where answers mention a thing, and what kind of thing it is. */
const MENTIONS: Readonly<Record<string, Kind>> = {
  upgrade_choices: "enhancements",
  upgrade: "enhancements",
  trinket: "trinkets",
  shrine_trinket: "trinkets",
  boss: "bosses",
};

type Json = Record<string, unknown>;
const isObject = (x: unknown): x is Json => typeof x === "object" && x !== null && !Array.isArray(x);

function rename(thing: unknown, kind: Kind, content: Content): void {
  const words = isObject(thing) && typeof thing.id === "string" ? content[kind][thing.id] : undefined;
  if (!words || !isObject(thing)) return;
  const [name, description, extra] = words;
  thing.name = name;
  if ("description" in thing) thing.description = description;
  if ("blurb" in thing) thing.blurb = description;
  if (extra && isObject(thing.against)) thing.against = { ...thing.against, effect: extra };
  if (extra && thing.reward) thing.reward = extra;
  if (Array.isArray(thing.synergies)) thing.synergies = thing.synergies.map((s) => (s.name in content.synergies ? { ...s, name: content.synergies[s.name][0], effect: content.synergies[s.name][1] } : s));
}

/** A list of one kind of thing (GET /config/...), renamed in place. */
export function renameAll<T>(things: T[], kind: Kind, to: Language = language): T[] {
  if (to !== "en") things.forEach((thing) => rename(thing, kind, CONTENT[to]));
  return things;
}

/** Any answer about a run: whatever it mentions, at any depth, renamed in place. */
export function renameMentions<T>(answer: T, to: Language = language): T {
  if (to === "en") return answer;
  const content = CONTENT[to];
  const visit = (x: unknown): void => {
    if (Array.isArray(x)) return x.forEach(visit);
    if (!isObject(x)) return;
    for (const [key, value] of Object.entries(x)) {
      if (key in MENTIONS) for (const thing of Array.isArray(value) ? value : [value]) rename(thing, MENTIONS[key], content);
      visit(value);
    }
    // (on a boss level the boss is the theme)
    const theme = typeof x.archetype === "string" ? (content.themes[x.archetype] ?? content.bosses[x.archetype]) : undefined;
    if (theme) [x.archetype_name, x.archetype_blurb] = theme;
  };
  visit(answer);
  return answer;
}

const isOneOf = <T extends string>(all: readonly T[], x: string): x is T => (all as readonly string[]).includes(x);

const REASONS = ["Bounty", "Golden egg", "Mimic Pup", "Mixed Bag", "Scrap Baron"] as const satisfies readonly Phrase[];

/** What a bonus was for ("Bounty + Mixed Bag"). */
export const bonusReason = (reasons: string): string =>
  reasons
    .split(" + ")
    .map((reason) => (isOneOf(REASONS, reason) ? t(reason) : reason))
    .join(" + ");

const KINDS = ["gold", "gem", "rock", "chest", "pot", "creature"] as const satisfies readonly Phrase[];

/** The kinds of things in a Mixed Bag. */
export const kindOfThing = (kind: string): string => (isOneOf(KINDS, kind) ? t(kind) : kind);
