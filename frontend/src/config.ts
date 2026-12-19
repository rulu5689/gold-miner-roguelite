export const API_BASE_URL: string =
  import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8001";

/** World size in game units (the canvas scales to fit the window). Must match backend level_engine.py. */
export const GAME_WIDTH = 1440;
export const GAME_HEIGHT = 810;
