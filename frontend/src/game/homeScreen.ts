/**
 * The game on an iPhone's or iPad's home screen: it opens like an app there, without the browser's bars, but with
 * storage of its own, so progress has to be brought along. The guide (ui/homeGuide.ts) saves it under a code and
 * puts that in the address the app opens with; an app that comes without one asks for it, once.
 */
import { t, type Phrase } from "../i18n";
import type { Profile } from "./profile";
import { tidyCode } from "./saveCode";
import type { SavedRun } from "./savedRun";

/** What the player is reading this in, on iPhones and iPads: where "Add to Home Screen" is depends on it. */
export type IosBrowser =
  /** Safari 26 and later: Share is behind the ••• button. */
  | "safari"
  /** Safari before that: a Share button of its own. */
  | "old-safari"
  | "chrome"
  /** Firefox, Edge and so on. */
  | "other"
  /** A page inside another app (a chat, a social network): it can't add anything to the home screen. */
  | "in-app";

/** Null when it isn't an iPhone or iPad. */
export function iosBrowser(userAgent: string, touchPoints: number): IosBrowser | null {
  // iPads say they're Macs, but no Mac has a touch screen
  if (!/iPhone|iPad|iPod/.test(userAgent) && !(userAgent.includes("Macintosh") && touchPoints > 1)) return null;
  if (userAgent.includes("CriOS/")) return "chrome";
  if (/(FxiOS|EdgiOS|OPiOS|OPT|DuckDuckGo|Ddg)\//.test(userAgent)) return "other";
  if (!userAgent.includes("Safari/") || /FBAN|FBAV|Instagram|MicroMessenger|GSA\/|\bLine\//.test(userAgent)) return "in-app";
  // The system's version stopped counting at 18.6 in there, Safari's own goes on
  return Number(/Version\/(\d+)/.exec(userAgent)?.[1] ?? 0) >= 26 ? "safari" : "old-safari";
}

/** iPads have their buttons at the top. */
export const isPad = (userAgent: string): boolean => /iPad|Macintosh/.test(userAgent);

/** What there is to bring along, in words ("4 achievements and your run on level 7"); null if nothing. */
export function luggage(profile: Profile, run: SavedRun | null): string | null {
  const count = (n: number, one: Phrase, more: Phrase) => (n ? [t(n === 1 ? one : more, { n })] : []);
  const parts = [
    ...count(Object.keys(profile.achievements).length, "{n} achievement", "{n} achievements"),
    ...count(profile.discovered.length, "{n} found item", "{n} found items"),
    ...(run ? [t("your run on level {n}", { n: run.level })] : []),
  ];
  if (parts.length === 0) return Object.keys(profile.lifetime).length ? t("what you've done so far") : null;
  return parts.length === 1 ? parts[0] : t("{list} and {last}", { list: parts.slice(0, -1).join(t(", ")), last: parts[parts.length - 1] });
}

/** In the address the app opens with, instead of a code: there was nothing to bring, so don't ask. */
export const NOTHING = "new";

/** What to do when the game opens: fetch the progress it was sent with, ask for a code, or neither. */
export type Arrival = { bring: string } | "ask" | null;

export function arrival(search: string, app: boolean, here: { settled: boolean; code: string | null; progress: boolean }): Arrival {
  if (!app || here.settled || here.code) return null;
  const sent = new URLSearchParams(search).get("save") ?? "";
  const code = tidyCode(sent);
  if (code) return { bring: code };
  return here.progress || sent === NOTHING ? null : "ask";
}
