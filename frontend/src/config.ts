/** The game's name (a working title: change it here, in index.html and the backend app name). */
export const GAME_TITLE = "One More Rock";

/**
 * `npm run dev` (true), or the version for players (false): no Practice, and no talk of backends.
 * The built game is always the version for players; `npm run dev:player` shows it while developing.
 */
export const IS_DEV: boolean = import.meta.env.DEV && import.meta.env.MODE !== "player";

/** Published, the backend serves the game itself, so the API is on the same address. */
export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? (import.meta.env.DEV ? "http://localhost:8001" : "");

/** World size in game units (the canvas scales to fit the window). Must match backend level_engine.py. */
export const GAME_WIDTH = 1872;
export const GAME_HEIGHT = 1053;

/**
 * HUD and menus are laid out in a fixed 1440 x 810 "UI space" scaled up by UI_SCALE, so text and
 * buttons keep their on-screen size however far the world is zoomed out.
 */
export const UI_WIDTH = 1440;
export const UI_HEIGHT = 810;
export const UI_SCALE = GAME_WIDTH / UI_WIDTH;
