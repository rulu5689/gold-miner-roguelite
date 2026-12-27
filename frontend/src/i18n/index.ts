/**
 * The game in other languages.
 *
 * The code has its words in English and shows them through `t("...")`, which looks them up in the player's language.
 * What the backend calls things (items, bosses, themes) is translated where its answers come in (content.ts).
 * A new text needs its line in zhHant/words.ts and ja/words.ts: it won't compile without. A new item needs
 * one in both content.ts files: a test says which are missing.
 */
import { browserStore, type KeyValueStore } from "../game/profile";
import { ja } from "./ja/words";
import { zhHant } from "./zhHant/words";

export type Language = "en" | "zh-Hant" | "ja";

/** Each by its own name, so whoever needs it can read it. */
export const LANGUAGES: readonly { id: Language; name: string }[] = [
  { id: "en", name: "English" },
  { id: "zh-Hant", name: "繁體中文" },
  { id: "ja", name: "日本語" },
];

/** Everything t() can say. After a "#" comes a note for whoever translates it, which isn't shown. */
export type Phrase = keyof typeof zhHant;
export type Words = Record<Phrase, string>;

export const WORDS: Record<Exclude<Language, "en">, Words> = { "zh-Hant": zhHant, ja };

/** Of this device, not of the profile: a save code may go to somebody's other computer, set to another language. */
const KEY = "gold-miner-roguelite:language";

const isLanguage = (id: unknown): id is Language => LANGUAGES.some((l) => l.id === id);

/** The first of the browser's languages that the game knows. (Chinese is always the traditional kind: there's no other here.) */
export function match(wanted: readonly string[]): Language {
  for (const tag of wanted) {
    const id = tag.toLowerCase().split("-")[0];
    if (id === "zh") return "zh-Hant";
    if (isLanguage(id)) return id;
  }
  return "en";
}

/** The player's choice; until there is one, whatever the browser is set to. */
export function loadLanguage(store: KeyValueStore | null, browser: readonly string[]): Language {
  try {
    const chosen = store?.getItem(KEY);
    if (isLanguage(chosen)) return chosen;
  } catch {
    // blocked: go by the browser
  }
  return match(browser);
}

/** The language everything is in, from the first line of code on: changing it takes a new start (`chooseLanguage`). */
export const language: Language = loadLanguage(browserStore(), typeof navigator === "undefined" ? [] : (navigator.languages ?? [navigator.language]));

/** Chinese and Japanese: no spaces between words, and letters as wide as they're high. */
export const isDense = language !== "en";

/** Remember the language and start the page again in it. (A run goes on from the title screen.) */
export function chooseLanguage(id: Language): void {
  try {
    browserStore()?.setItem(KEY, id);
  } catch {
    return; // it would come back in the old one
  }
  location.reload();
}

/** `text` in another language, with its {gaps} filled in. */
export function translate(to: Language, text: Phrase, values: Readonly<Record<string, string | number>> = {}): string {
  const words = to === "en" ? text.replace(/#.*$/, "") : WORDS[to][text];
  return words.replace(/\{(\w+)\}/g, (gap, name: string) => String(values[name] ?? gap));
}

/** `text` in the player's language: `t("Level {n}", { n: 3 })`. */
export const t = (text: Phrase, values?: Readonly<Record<string, string | number>>): string => translate(language, text, values);
