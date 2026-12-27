/**
 * Phones: play sideways, without the browser's bars.
 *
 * Android does both for real (full screen, locked to landscape). iPhones allow neither from a web page, so
 * there the page turns the game itself while the phone is upright, which also works with the phone's rotation
 * lock on. The bars only go away for good when the game is opened from the home screen (see homeGuide.ts).
 */
import type Phaser from "phaser";
import { browserStore, isRecord, type KeyValueStore } from "../game/profile";
import { t } from "../i18n";
import { homeGuide, nameManifest, thisIos } from "./homeGuide";
import { TOUCH } from "./touch";

/** How this device likes to play. Not part of the profile: a save code shouldn't bring it to a computer. */
export interface ScreenChoice {
  /** Turned sideways, however the phone is held. */
  sideways: boolean;
  /** Without the browser's bars, where that's possible. */
  full: boolean;
}

const KEY = "gold-miner-roguelite:screen";

/** The remembered choice. The first time: sideways if it was opened from the home screen, else as it's held. */
export function loadScreenChoice(store: KeyValueStore | null, fromHomeScreen: boolean): ScreenChoice {
  let saved: unknown = null;
  try {
    saved = JSON.parse(store?.getItem(KEY) ?? "null");
  } catch {
    // broken or blocked: start afresh
  }
  const flag = (key: keyof ScreenChoice, fallback: boolean) => (isRecord(saved) && typeof saved[key] === "boolean" ? (saved[key] as boolean) : fallback);
  return { sideways: flag("sideways", fromHomeScreen), full: flag("full", false) };
}

export function saveScreenChoice(store: KeyValueStore | null, choice: ScreenChoice): void {
  try {
    store?.setItem(KEY, JSON.stringify(choice));
  } catch {
    // it just won't be remembered
  }
}

/** Turn the game only while the window is upright: once the phone is really sideways, it's fine as it is. */
export const needsTurn = (choice: ScreenChoice, width: number, height: number): boolean => choice.sideways && height > width;

/**
 * The game is turned a quarter clockwise and `box` is where it is on the page. Where a touch at (x, y) would be on
 * the page if the same box held the game upright: what Phaser expects.
 */
export function unturn(x: number, y: number, box: { left: number; top: number; width: number; height: number }): { x: number; y: number } {
  const right = box.left + box.width;
  return { x: box.left + ((y - box.top) * box.width) / box.height, y: box.top + ((right - x) * box.height) / box.width };
}

/** Safari still has its own names for these. */
interface OldSafari {
  webkitRequestFullscreen?: () => Promise<void> | void;
  webkitExitFullscreen?: () => Promise<void> | void;
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
}

const page = () => document.documentElement as HTMLElement & OldSafari;
const doc = () => document as Document & OldSafari;

/** Opened from the home screen, like an app: there are no bars to hide. */
export const isApp = (): boolean =>
  (navigator as Navigator & { standalone?: boolean }).standalone === true || (window.matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches && !isFull());

/** This browser lets a page fill the screen (iPhones don't). */
export const canFill = (): boolean => Boolean(document.fullscreenEnabled || (doc().webkitFullscreenEnabled && page().webkitRequestFullscreen));

export const isFull = (): boolean => Boolean(document.fullscreenElement ?? doc().webkitFullscreenElement);

let choice: ScreenChoice = { sideways: false, full: false };
let turned = false;
/** On its way to full screen: don't turn the game on every step there. */
let filling = false;
let game: Phaser.Game | null = null;
/** A phone that hasn't turned by then isn't going to, ms. */
const TURN_MS = 1500;

export const screenChoice = (): Readonly<ScreenChoice> => choice;

function choose(change: Partial<ScreenChoice>): void {
  choice = { ...choice, ...change };
  saveScreenChoice(browserStore(), choice);
  fit();
}

/** Give the game's box the right size and turn it if need be. */
function fit(): void {
  if (filling || document.activeElement instanceof HTMLInputElement) return; // the keyboard takes half the window: that's not a turn
  const { clientWidth: width, clientHeight: height } = document.body;
  const stage = document.getElementById("stage")!;
  turned = TOUCH && needsTurn(choice, width, height);
  page().classList.toggle("turned", turned);
  stage.style.width = turned ? `${height}px` : "";
  stage.style.height = turned ? `${width}px` : "";
  if (game?.scale.getParentBounds()) game.scale.refresh();
}

/** Hold the phone's screen sideways, whichever way it's held (only in full screen, and not on iPhones). */
const lock = async (): Promise<void> => (screen.orientation as ScreenOrientation & { lock?: (to: string) => Promise<void> }).lock?.("landscape");

/** Full screen and locked sideways, as far as the browser goes along. Only works while a finger is being lifted. False if it refused. */
async function fill(): Promise<boolean> {
  if (isFull() || filling) return true;
  if (!canFill()) return false;
  filling = true;
  try {
    await (document.fullscreenEnabled ? page().requestFullscreen({ navigationUI: "hide" }) : page().webkitRequestFullscreen?.());
    if (choice.sideways) await Promise.race([lock(), new Promise((done) => setTimeout(done, TURN_MS))]);
  } catch {
    // not allowed here: the page turns the game itself
  }
  filling = false;
  fit();
  if (!isFull()) await new Promise((done) => setTimeout(done, 300)); // old Safaris don't say when they're done
  return isFull();
}

/** Sideways and as large as this phone allows. */
export function goWide(): void {
  choice = { sideways: true, full: canFill() };
  saveScreenChoice(browserStore(), choice);
  if (!canFill()) fit(); // else once it's full: the phone may turn by itself then
  void fill().then((filled) => {
    if (!filled && !isApp() && !thisIos()) homeGuide(); // iPhones are offered it on the start screen
  });
}

export function setSideways(on: boolean): void {
  if (isFull()) {
    if (on) void lock().catch(() => undefined);
    else screen.orientation?.unlock();
  }
  choose({ sideways: on });
}

/** Hide the browser's bars, or bring them back. */
export function toggleFull(): void {
  if (!canFill()) return homeGuide();
  if (!isFull()) return goWide();
  choose({ full: false });
  void (document.exitFullscreen ? document.exitFullscreen() : doc().webkitExitFullscreen?.());
}

/** Browsers only go full screen when a finger is lifted, and buttons in the game react when it comes down. */
export function onRelease(act: () => void): void {
  window.addEventListener("touchend", act, { once: true, capture: true });
}

/** Before the game starts: set the page up. */
export function prepareScreen(): void {
  choice = loadScreenChoice(browserStore(), isApp());
  if (!thisIos()) nameManifest();
  new ResizeObserver(fit).observe(document.body);
  fit();
  if (!TOUCH) return;
  const button = document.getElementById("turn")!;
  button.textContent = t(canFill() ? "Play sideways, full screen" : "Play sideways");
  // Phaser hears presses anywhere on the page: this one isn't for the game.
  for (const press of ["mousedown", "touchstart"]) button.addEventListener(press, (e) => e.stopPropagation());
  button.onclick = goWide;
  // The next visit: back to full screen at the first touch (not before, browsers insist)
  if (choice.full && canFill() && !isApp()) onRelease(() => void fill());
}

/** Phaser measures its canvas on the page, where a turned one is the wrong way round. */
export function attachGame(to: Phaser.Game): void {
  game = to;
  const { scale, input } = to;
  scale.getParentBounds = () => {
    const { clientWidth: width, clientHeight: height } = scale.parent as HTMLElement;
    const resized = width !== scale.parentSize.width || height !== scale.parentSize.height;
    if (resized) scale.parentSize.setSize(width, height);
    const now = scale.canvas.getBoundingClientRect();
    const { x, y, width: before } = scale.canvasBounds;
    return resized || now.x !== x || now.y !== y || now.width !== before;
  };
  scale.updateCenter = () => {
    const { canvas, parentSize } = scale;
    canvas.style.marginLeft = `${Math.floor((parentSize.width - canvas.offsetWidth) / 2)}px`;
    canvas.style.marginTop = `${Math.floor((parentSize.height - canvas.offsetHeight) / 2)}px`;
  };
  const transform = input!.transformPointer.bind(input);
  input!.transformPointer = (pointer, x, y, moved) => {
    const at = turned ? unturn(x, y, scale.canvasBounds) : { x, y };
    transform(pointer, at.x, at.y, moved);
  };
  scale.getParentBounds();
  scale.refresh();
}
