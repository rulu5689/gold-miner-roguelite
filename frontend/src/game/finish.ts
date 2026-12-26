/** Ending a level before the clock does. */
import type { RunState } from "./types";

export const FINISH_KEY = "F";

/** Once the target is reached, the rest of the level is a choice. (Beating a boss ends its level by itself.) */
export const canFinish = (run: Pick<RunState, "status" | "boss" | "money" | "target">): boolean => run.status === "playing" && !run.boss && run.money >= run.target;
