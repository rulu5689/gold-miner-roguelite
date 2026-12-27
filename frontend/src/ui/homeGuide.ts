/**
 * Step by step onto the home screen, for iPhones and iPads (and any browser that won't hide its bars), and the
 * welcome when the game is first opened from there. Plain HTML beside the game rather than in it, so it's
 * the right way up for whoever holds the phone, next to the browser's own buttons that it talks about.
 */
import { browserStore } from "../game/profile";
import { iosBrowser, isPad, NOTHING, type IosBrowser } from "../game/homeScreen";
import { showCode, tidyCode } from "../game/saveCode";
import { isDense, language, t, type Phrase } from "../i18n";
import { markBreaks } from "../i18n/lines";
import { UI_FONT } from "./style";

const FONT = UI_FONT.replace(/"/g, "'");
const SEEN_KEY = "gold-miner-roguelite:home-guide";
const SETTLED_KEY = "gold-miner-roguelite:settled";

const flagged = (key: string): boolean => {
  try {
    return browserStore()?.getItem(key) === "yes";
  } catch {
    return false;
  }
};
const flag = (key: string): void => {
  try {
    browserStore()?.setItem(key, "yes");
  } catch {
    // it'll be offered again
  }
};

/** The home screen version already has its progress, or was told there's none. */
export const isSettled = (): boolean => flagged(SETTLED_KEY);
export const settle = (): void => flag(SETTLED_KEY);

/** The browser this is, on an iPhone or iPad; null elsewhere. */
export const thisIos = (): IosBrowser | null => iosBrowser(navigator.userAgent, navigator.maxTouchPoints);

/**
 * Name the page's manifest (what the game is called on a home screen, and the address it opens there). Safari
 * reads it once, as soon as the page names it. So on iPhones that waits until the guide knows the save code: the
 * server puts it in the address. Without a manifest, the page's own tags still make it open like an app.
 */
export function nameManifest(save?: string): void {
  if (document.querySelector('link[rel="manifest"]')) return;
  const link = document.createElement("link");
  link.rel = "manifest";
  link.href = save ? `/manifest.json?save=${save}` : "/manifest.json";
  document.head.append(link);
}

/** The player's progress, to bring along. */
export interface Baggage {
  /** What there is ("4 achievements"), or null. */
  what: () => string | null;
  /** Save it and get its code. */
  pack: () => Promise<string>;
}
let baggage: Baggage | null = null;
/** Null (as at first): this server has nowhere to keep saves. */
export const bringAlong = (what: Baggage | null): void => void (baggage = what);

const STYLE = `
.guide { position: fixed; inset: 0; z-index: 20; display: flex; align-items: center; justify-content: center; padding: max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left)); box-sizing: border-box; background: rgba(11, 6, 3, .8); font: 17px/1.4 ${FONT}; color: #fff3d6; }
.guide.high { align-items: flex-start; }
.guide .card { width: 100%; max-width: 420px; max-height: 100%; overflow-y: auto; touch-action: pan-y; box-sizing: border-box; padding: 16px 18px 18px; background: #2b1a0e; border: 2px solid #d4a017; border-radius: 16px; text-align: center; box-shadow: 0 10px 40px #000; ${isDense ? "word-break: keep-all; overflow-wrap: anywhere; " : ""}}
.guide h2 { margin: 0 0 8px; font-size: 22px; line-height: 1.2; color: #ffd54f; }
.guide p { margin: 8px 0; }
.guide small { display: block; margin-top: 2px; font-size: 15px; color: #d7ccc8; }
.guide .icon { width: 84px; height: 84px; border-radius: 19px; box-shadow: 0 3px 10px #000a; }
.guide ol { list-style: none; margin: 10px 0 0; padding: 0; display: grid; gap: 10px; text-align: left; }
.guide li { display: flex; gap: 13px; align-items: center; }
.guide li > svg { flex: none; width: 104px; height: 66px; border-radius: 10px; }
.guide .both { white-space: nowrap; }
.guide svg.sign { width: 20px; height: 20px; vertical-align: -4px; }
.guide .buttons { position: sticky; bottom: -18px; display: flex; gap: 10px; margin: 4px -18px -18px; padding: 10px 18px 18px; background: #2b1a0e; }
.guide button { flex: 1; min-height: 50px; padding: 8px 12px; font: bold 17px ${FONT}; color: #fff3d6; background: #3b2414; border: 2px solid #8d6e63; border-radius: 11px; touch-action: manipulation; }
.guide button.main { background: #6d4321; border-color: #ffe082; }
.guide button.inline { flex: none; min-height: 40px; padding: 4px 16px; font-size: 15px; }
.guide .code { font: bold 28px monospace; color: #ffe082; letter-spacing: 1px; user-select: text; -webkit-user-select: text; }
.guide .line { display: flex; gap: 12px; align-items: center; justify-content: center; margin-top: 8px; }
.guide input { flex: 1; min-width: 0; box-sizing: border-box; padding: 9px; font: bold 22px monospace; letter-spacing: 2px; text-align: center; text-transform: uppercase; color: #fff3d6; background: #1c120b; border: 2px solid #8d6e63; border-radius: 9px; user-select: text; -webkit-user-select: text; }
.guide .wrong { color: #ffab91; }
.guide .pointer { position: fixed; bottom: calc(6px + env(safe-area-inset-bottom)); width: 54px; height: 64px; animation: guide-point .7s ease-in-out infinite alternate; }
@keyframes guide-point { from { transform: translateY(-12px); } }
@media (max-height: 540px) { .guide .pointer { display: none; } }
@media (max-width: 340px) { .guide { font-size: 16px; } .guide li > svg { width: 85px; height: 54px; } }
@media (orientation: landscape) and (max-height: 520px) {
  .guide { font-size: 16px; line-height: 1.3; }
  .guide .card { max-width: 780px; padding: 10px 18px 18px; }
  .guide h2 { margin-bottom: 4px; font-size: 20px; }
  .guide p { margin: 5px 0; }
  .guide small { font-size: 14px; }
  .guide .icon { width: 56px; height: 56px; border-radius: 13px; }
  .guide button { min-height: 44px; }
  .guide .buttons { padding: 6px 18px 12px; }
  .guide ol { grid-template-columns: repeat(3, 1fr); gap: 16px; margin-top: 4px; }
  .guide li { flex-direction: column; align-items: center; gap: 5px; text-align: center; }
  .guide li > svg { width: 85px; height: 54px; }
}`;

/** The Share sign as iPhones draw it: a box with an arrow pointing up out of it. */
const SHARE_PATH = '<path d="M12 15V3M8 6.5 12 2.8l4 3.7M7 10H5.5v11h13V10H17" fill="none" stroke="#7cc4ff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>';
const SHARE = `<svg class="sign" viewBox="0 0 24 24" aria-hidden="true">${SHARE_PATH}</svg>`;
const DOTS = "<b>&bull;&bull;&bull;</b>";
/** A step with its signs in it; "Share" stays beside its sign. */
const say = (text: Phrase) => t(text, { share: SHARE, dots: DOTS }).replace(/<svg.*?<\/svg> <b>.*?<\/b>/, '<span class="both">$&</span>');

/** Little pictures of what to look for, 104 x 66, the thing to tap in a gold ring. */
const picture = (inside: string) => `<svg viewBox="0 0 104 66" aria-hidden="true"><rect width="104" height="66" fill="#15110f"/>${inside}</svg>`;
const ring = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="17" fill="#3a3a3e" stroke="#ffca28" stroke-width="3"/>`;
const pill = (x: number, y: number, w: number) => `<rect x="${x}" y="${y - 12}" width="${w}" height="24" rx="12" fill="#3a3a3e"/><rect x="${x + 12}" y="${y - 2.5}" width="${w - 24}" height="5" rx="2.5" fill="#8e8e93"/>`;
const shareAt = (x: number, y: number) => `<g transform="translate(${x - 12} ${y - 12.5})">${SHARE_PATH}</g>`;
const PICTURES = {
  dots: picture(`${pill(8, 33, 54)}${ring(82, 33)}${[75, 82, 89].map((x) => `<circle cx="${x}" cy="33" r="2.4" fill="#fff"/>`).join("")}`),
  share: picture(`${pill(8, 33, 54)}${ring(82, 33)}${shareAt(82, 32)}`),
  shareBelow: picture(`${pill(14, 16, 76)}${ring(52, 46)}${shareAt(52, 45)}<path d="M20 40l-6 6 6 6M84 40l6 6-6 6" fill="none" stroke="#8e8e93" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>`),
  row: picture(
    `<rect x="6" y="5" width="92" height="56" rx="9" fill="#2c2c2e"/><rect x="16" y="12" width="46" height="4" rx="2" fill="#6b6b70"/><rect x="16" y="50" width="38" height="4" rx="2" fill="#6b6b70"/>` +
      `<rect x="3" y="21" width="98" height="24" rx="7" fill="#3a3a3e" stroke="#ffca28" stroke-width="2.5"/><text x="9" y="36.5" font-family="-apple-system,Helvetica,Arial,sans-serif" font-size="8.4" ${isDense ? "" : 'textLength="72" lengthAdjust="spacingAndGlyphs" '}fill="#fff">${t("Add to Home Screen")}</text>` +
      `<rect x="86" y="28" width="10" height="10" rx="2.5" fill="none" stroke="#fff" stroke-width="1.3"/><path d="M91 30.3v5.4M88.3 33h5.4" stroke="#fff" stroke-width="1.3"/>`,
  ),
  add: picture(
    `<rect x="6" y="5" width="92" height="56" rx="9" fill="#2c2c2e"/><rect x="60" y="9" width="35" height="20" rx="10" fill="#0a84ff" stroke="#ffca28" stroke-width="2.5"/><text x="77.5" y="23" text-anchor="middle" font-family="-apple-system,Helvetica,Arial,sans-serif" font-weight="bold" font-size="11" fill="#fff">${t("Add")}</text>` +
      `<image href="/icon-180.png" x="14" y="33" width="22" height="22"/><rect x="42" y="37" width="46" height="4.5" rx="2" fill="#d0d0d4"/><rect x="42" y="47" width="32" height="4" rx="2" fill="#6b6b70"/>`,
  ),
};

interface Step {
  picture: keyof typeof PICTURES;
  say: string;
  more?: string;
}

/** Where to tap, browser by browser. */
function steps(browser: IosBrowser | null, pad: boolean): Step[] {
  const first: Record<Exclude<IosBrowser, "in-app">, Step> = {
    safari: pad ? { picture: "share", say: say("Tap {share} <b>Share</b> at the top right") } : { picture: "dots", say: say("Tap {dots} next to the address, then {share} <b>Share</b>"), more: say("No {dots} there? Tap {share} right away") },
    "old-safari": pad ? { picture: "share", say: say("Tap {share} <b>Share</b> at the top right") } : { picture: "shareBelow", say: say("Tap {share} <b>Share</b> at the bottom of the screen") },
    chrome: { picture: "share", say: say("Tap {share} <b>Share</b> next to the address") },
    other: { picture: "dots", say: say("Open the browser's menu and tap {share} <b>Share</b>") },
  };
  if (!browser || browser === "in-app") return [{ picture: "dots", say: t("Open the browser's menu") }, { picture: "row", say: t("Choose <b>Add to Home Screen</b>") }, { picture: "add", say: t("Tap <b>Add</b>") }];
  return [
    first[browser],
    { picture: "row", say: t("Choose <b>Add to Home Screen</b>"), more: t("Not there? Scroll down, or look under More") },
    { picture: "add", say: t("Tap <b>Add</b> at the top right"), more: browser === "safari" ? t("Leave Open as Web App switched on") : undefined },
  ];
}

/** A card over everything, and the pages shown on it. */
class Card {
  private readonly cover = document.createElement("div");
  private readonly box = document.createElement("div");

  constructor() {
    this.cover.id = "home-guide";
    this.cover.className = "guide";
    this.cover.setAttribute("role", "dialog");
    this.box.className = "card";
    const style = document.createElement("style");
    style.textContent = STYLE;
    this.cover.append(style, this.box);
    // None of this is for the game behind it
    for (const press of ["mousedown", "touchstart", "keydown", "keyup"]) this.cover.addEventListener(press, (e) => e.stopPropagation());
    document.body.append(this.cover);
  }

  /** `high`: at the top, clear of what Safari slides up from the bottom. */
  page(html: string, buttons: [label: string, act: () => void][], high = false): void {
    this.cover.classList.toggle("high", high);
    this.cover.querySelector(".pointer")?.remove();
    this.write(this.box, html);
    if (buttons.length === 0) return;
    const row = document.createElement("div");
    row.className = "buttons";
    buttons.forEach(([label, act], i) => row.append(this.button(label, act, i === buttons.length - 1 ? "main" : "")));
    this.box.append(row);
  }

  write(into: Element, html: string): void {
    into.innerHTML = html;
    if (isDense) markBreaks(into, language);
  }

  button(label: string, act: () => void, look: string): HTMLButtonElement {
    const b = document.createElement("button");
    b.type = "button";
    b.className = look;
    b.textContent = label;
    b.onclick = act;
    return b;
  }

  /** A button that copies `text`, put at the end of the element with this class. */
  copier(into: string, label: string, text: string): void {
    if (!navigator.clipboard) return;
    const b = this.button(label, () => void navigator.clipboard.writeText(text).then(() => (b.textContent = t("Copied")), () => (b.textContent = t("Couldn't copy"))), "inline");
    this.box.querySelector(`.${into}`)!.append(b);
  }

  /** An arrow at the bottom of the screen, at the browser's own button. */
  point(style: string): void {
    this.cover.insertAdjacentHTML("beforeend", `<svg class="pointer" style="${style}" viewBox="0 0 54 64" aria-hidden="true"><path d="M27 60 6 36h12V5h18v31h12z" fill="#ffca28" stroke="#3b2414" stroke-width="4" stroke-linejoin="round"/></svg>`);
  }

  find<T extends Element>(selector: string): T {
    return this.box.querySelector<T>(selector)!;
  }

  close(): void {
    this.cover.remove();
  }
}

const isOpen = (): boolean => document.getElementById("home-guide") !== null;

/** On an iPhone or iPad's start screen: offer the guide, until it's been answered once. */
export function offerHomeGuide(): void {
  if (thisIos() && !flagged(SEEN_KEY)) homeGuide();
}

/** How to play without the browser's bars. */
export function homeGuide(): void {
  if (isOpen()) return;
  const browser = thisIos();
  const card = new Card();
  const leave = () => {
    flag(SEEN_KEY);
    card.close();
  };

  const intro = () => {
    const why = browser
      ? t("Your {device} keeps the browser's bars on every web page. On your home screen, One More Rock opens sideways and fills the whole screen.", { device: isPad(navigator.userAgent) ? "iPad" : "iPhone" })
      : t("This browser always keeps its bars. On your home screen, One More Rock opens sideways and fills the whole screen.");
    card.page(`<img class="icon" src="/icon-180.png" alt=""><h2>${t("Play it like an app")}</h2><p>${why}</p>`, [[t("Not now"), leave], [t("Show me how"), next]]);
  };

  const next = () => {
    flag(SEEN_KEY);
    if (browser === "in-app") return elsewhere();
    const what = browser && baggage?.what(); // other phones' browsers share their storage with the home screen
    if (what) void pack(what);
    else taps(browser && baggage ? NOTHING : undefined);
  };

  /** It has its own storage there: save the progress first. */
  const pack = async (what: string) => {
    card.page(`<h2>${t("First, your progress")}</h2><p>${t("Saving it...")}</p>`, []);
    try {
      const code = await baggage!.pack();
      card.page(
        `<h2>${t("First, your progress")}</h2><p>${t("Saved: {what}. It comes along by itself.", { what })}</p><p><small>${t("If the game ever asks, this is your save code. Keep it to yourself.")}</small></p><div class="line"><span class="code">${showCode(code)}</span></div>`,
        [[t("Next"), () => taps(code)]],
      );
      card.copier("line", t("Copy"), showCode(code));
    } catch {
      card.page(`<h2>${t("First, your progress")}</h2><p>${t("It can't be saved right now. Without that, the game starts afresh on your home screen.")}</p>`, [[t("Go on anyway"), () => taps()], [t("Try again"), () => void pack(what)]]);
    }
  };

  const taps = (save?: string) => {
    nameManifest(save);
    const pad = isPad(navigator.userAgent);
    const list = steps(browser, pad).map((s) => `<li>${PICTURES[s.picture]}<div>${s.say}${s.more ? `<small>${s.more}</small>` : ""}</div></li>`);
    const safari = browser === "safari" || browser === "old-safari";
    const elsewhereToo = browser && !safari;
    const inSafari = save && save !== NOTHING ? t("No such button? Do it in Safari, after entering your save code there (Options).") : t("No such button? Do it in Safari.");
    card.page(
      `<h2>${t(safari ? "Now in Safari" : "Now in your browser")}</h2><ol>${list.join("")}</ol><p>${t("Then open One More Rock from your home screen.")}</p>${elsewhereToo ? `<div class="line"><small>${inSafari}</small></div>` : ""}`,
      [[t("Done"), leave]],
      true,
    );
    if (elsewhereToo) card.copier("line", t("Copy link"), location.origin);
    if (!pad && safari) card.point(browser === "safari" ? "right: 18px" : "left: calc(50% - 27px)");
  };

  /** Only a real browser can put things on the home screen. */
  const elsewhere = () => {
    card.page(
      `<h2>${t("Open it in Safari first")}</h2><p>${t("You're looking at this inside another app, which can't add games to your home screen.")}</p><div class="line"><span>${t("1. Copy the link")}</span></div><p>${t("2. Open <b>Safari</b> and paste it into the address bar")}</p>`,
      [[t("Done"), leave]],
    );
    card.copier("line", t("Copy link"), location.origin);
  };

  intro();
}

/** First time from the home screen, and the progress is here. */
export function welcomeAboard(what: string): void {
  if (isOpen()) return;
  const card = new Card();
  card.page(`<img class="icon" src="/icon-180.png" alt=""><h2>${t("You're all set")}</h2><p>${t("Your progress is here: {what}.", { what })}</p>`, [[t("Let's dig"), () => card.close()]]);
}

/** First time from the home screen, and nothing came along. `load` fetches what's under a code; true if that worked. */
export function askForCode(load: (code: string) => Promise<"loaded" | "unknown" | "failed">, done: () => void): void {
  if (isOpen()) return;
  const card = new Card();
  card.page(
    `<h2>${t("Played before?")}</h2><p>${t("The game keeps separate progress here. Enter your save code to bring yours along.")}</p><form class="line"><input id="save-code" aria-label="${t("Save code")}" maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABCD-1234"></form><p class="note"><small>${t("It's in the browser you played in: Options, then Save code.")}</small></p>`,
    [[t("I'm new here"), () => (settle(), card.close())], [t("Bring it along"), () => void submit()]],
    true,
  );
  const input = card.find<HTMLInputElement>("input");
  const say = (text: string) => card.write(card.find(".note"), `<small class="wrong">${text}</small>`);
  let busy = false;
  const submit = async () => {
    if (busy) return;
    const code = tidyCode(input.value);
    if (!code) return void say(t("A save code has 8 letters and digits."));
    busy = true;
    const how = await load(code);
    busy = false;
    if (how !== "loaded") return void say(t(how === "unknown" ? "There's no save with that code." : "That didn't work. Try again in a moment."));
    settle();
    card.close();
    done();
  };
  const form = card.find<HTMLFormElement>("form");
  form.onsubmit = (e) => {
    e.preventDefault();
    void submit();
  };
  if (!navigator.clipboard?.readText) return;
  // iPhones ask whether that's fine
  form.append(card.button(t("Paste"), () => void navigator.clipboard.readText().then((text) => (input.value = text.trim().slice(0, 12)), () => input.focus()), "inline"));
}
