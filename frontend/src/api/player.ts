import type { Profile } from "../game/profile";
import type { SavedRun } from "../game/savedRun";
import { requestJson } from "./client";

export interface PlayerSave {
  profile: Omit<Profile, "settings">;
  run: SavedRun | null;
}

/** Client for save codes (backend app/api/player.py). */
export class PlayerApi {
  constructor(
    private readonly baseUrl: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  /** Can this server keep saves? (Not without a database.) Never throws. */
  async available(): Promise<boolean> {
    try {
      return (await requestJson<{ available: boolean }>(this.baseUrl, "/player/saves", {}, this.fetchFn)).available;
    } catch {
      return false;
    }
  }

  async create(save: PlayerSave): Promise<string> {
    return (await requestJson<{ code: string }>(this.baseUrl, "/player/saves", { method: "POST", body: JSON.stringify(save) }, this.fetchFn)).code;
  }

  load(code: string): Promise<PlayerSave> {
    return requestJson(this.baseUrl, `/player/saves/${encodeURIComponent(code)}`, {}, this.fetchFn);
  }

  async update(code: string, save: PlayerSave): Promise<void> {
    await requestJson(this.baseUrl, `/player/saves/${encodeURIComponent(code)}`, { method: "PUT", body: JSON.stringify(save) }, this.fetchFn);
  }
}
