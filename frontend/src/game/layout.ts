import { GAME_WIDTH } from "../config";

/** World is 1872 x 1053, the same coordinate system the backend places items in (field starts at y = 280). */
export const GROUND_Y = 195;
export const HOOK_ORIGIN = { x: GAME_WIDTH / 2, y: 169 };
/** The lowest third of the ground starts here (Deep Diver); the backend's DEEP_Y. */
export const DEEP_Y = 779;
