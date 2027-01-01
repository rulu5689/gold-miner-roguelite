import type { Visit } from "../game/visitLog";
import { requestJson } from "./client";

/** Client for the anonymous play statistics (backend app/api/play.py). */
export class PlayApi {
  constructor(
    private readonly baseUrl: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  /** `keepalive`: it still goes out when the page is being closed. */
  async record(visit: Visit): Promise<void> {
    await requestJson(this.baseUrl, "/play/visit", { method: "PUT", body: JSON.stringify(visit), keepalive: true }, this.fetchFn);
  }

  /** Delete everything kept about this player. */
  async forget(player: string): Promise<void> {
    await requestJson(this.baseUrl, "/play/forget", { method: "POST", body: JSON.stringify({ player }) }, this.fetchFn);
  }
}
