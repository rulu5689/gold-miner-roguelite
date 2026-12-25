import type { BlastResult, BossActionResult, CompanionResult, FieldItem, HaulResult, GrabResult, LevelResult, PracticeRequest, RunState, UseActiveResult } from "../game/types";
import { requestJson } from "./client";

const post = (body?: unknown): RequestInit => ({
  method: "POST",
  body: body === undefined ? undefined : JSON.stringify(body),
});

/** Client for the backend run API. All game rules are decided by the backend. */
export class GameApi {
  constructor(
    private readonly baseUrl: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  /**
   * `achievements`: ids the player has unlocked (they add trinkets to the drop pool).
   * `practice`: play one chosen level instead of a full run.
   */
  createRun(seed?: number, achievements: string[] = [], practice?: PracticeRequest): Promise<RunState> {
    const body: Record<string, unknown> = { achievements };
    if (seed !== undefined) body.seed = seed;
    if (practice) body.practice = practice;
    return requestJson(this.baseUrl, "/game/runs", post(body), this.fetchFn);
  }

  getRun(runId: string): Promise<RunState> {
    return requestJson(this.baseUrl, `/game/runs/${runId}`, {}, this.fetchFn);
  }

  /** Back after leaving the page: whatever was on the hook is on the field again. */
  resumeRun(runId: string): Promise<RunState> {
    return requestJson(this.baseUrl, `/game/runs/${runId}/resume`, post(), this.fetchFn);
  }

  /** The hook grabbed an item: on-grab enhancements fire. `bossAt`: how far a boss snake had slid by then. */
  /** `dynamo`: the full Dynamo let go on this grab. */
  grab(runId: string, itemId: number, bossAt?: number, dynamo = false): Promise<GrabResult> {
    return requestJson(this.baseUrl, `/game/runs/${runId}/grab`, post({ item_id: itemId, boss_at: bossAt, dynamo }), this.fetchFn);
  }

  /** Everything one throw brought back is paid out together. `haulSize`: how many items it had caught (a blast may have taken some). */
  haul(runId: string, itemIds: number[], haulSize = itemIds.length, bossAt?: number, timeLeft?: number): Promise<HaulResult> {
    return requestJson(this.baseUrl, `/game/runs/${runId}/haul`, post({ item_ids: itemIds, haul_size: haulSize, boss_at: bossAt, time_left: timeLeft }), this.fetchFn);
  }

  /** Gold Rain Totem: nuggets fall into the field. */
  goldRain(runId: string): Promise<{ spawned: FieldItem[] }> {
    return requestJson(this.baseUrl, `/game/runs/${runId}/gold-rain`, post(), this.fetchFn);
  }

  /** A boss level: the boss's next attack. */
  bossAction(runId: string, bossAt?: number): Promise<BossActionResult> {
    return requestJson(this.baseUrl, `/game/runs/${runId}/boss`, post({ boss_at: bossAt }), this.fetchFn);
  }

  /** A boss snake reached a rock on its path: it swallows it and may grow a stone (in `spawned`). */
  eat(runId: string, itemId: number, bossAt?: number): Promise<{ destroyed_ids: number[]; spawned: FieldItem[] }> {
    return requestJson(this.baseUrl, `/game/runs/${runId}/eat`, post({ item_id: itemId, boss_at: bossAt }), this.fetchFn);
  }

  /** A burglar boss stuffed a nugget into his sack. */
  steal(runId: string, itemId: number, bossAt?: number): Promise<BlastResult> {
    return requestJson(this.baseUrl, `/game/runs/${runId}/steal`, post({ item_id: itemId, boss_at: bossAt }), this.fetchFn);
  }

  /** The hook ran into a burglar boss: loot falls out of his sack (in `spawned`). */
  hitBurglar(runId: string, bossAt?: number): Promise<BlastResult> {
    return requestJson(this.baseUrl, `/game/runs/${runId}/hit`, post({ boss_at: bossAt }), this.fetchFn);
  }

  explode(runId: string, itemId: number, bossAt?: number): Promise<BlastResult> {
    return requestJson(this.baseUrl, `/game/runs/${runId}/explode`, post({ item_id: itemId, boss_at: bossAt }), this.fetchFn);
  }

  finishLevel(runId: string): Promise<LevelResult> {
    return requestJson(this.baseUrl, `/game/runs/${runId}/finish-level`, post(), this.fetchFn);
  }

  shatter(runId: string, itemId: number): Promise<{ shards: FieldItem[] }> {
    return requestJson(this.baseUrl, `/game/runs/${runId}/shatter`, post({ item_id: itemId }), this.fetchFn);
  }

  /** The hook went through a rock: Bore Drill shreds it, Phoenix melts it (the nugget is in `spawned`). */
  drill(runId: string, itemId: number, bossAt?: number): Promise<BlastResult> {
    return requestJson(this.baseUrl, `/game/runs/${runId}/drill`, post({ item_id: itemId, boss_at: bossAt }), this.fetchFn);
  }

  /** The mole fetched a nugget, the golem stomped a rock, or the pup ran off with a bone. */
  companion(runId: string, who: CompanionResult["who"], itemId: number): Promise<CompanionResult> {
    return requestJson(this.baseUrl, `/game/runs/${runId}/companion`, post({ who, item_id: itemId }), this.fetchFn);
  }

  useActive(
    runId: string,
    body: { enhancement_id: string; item_ids?: number[]; x?: number; y?: number; arm?: "left" | "right"; boss_at?: number },
  ): Promise<UseActiveResult> {
    return requestJson(this.baseUrl, `/game/runs/${runId}/actives`, post(body), this.fetchFn);
  }

  /** Between levels: the trinkets to use (the rest go in the bag). */
  equipTrinkets(runId: string, trinketIds: string[]): Promise<RunState> {
    return requestJson(this.baseUrl, `/game/runs/${runId}/trinkets`, post({ trinket_ids: trinketIds }), this.fetchFn);
  }

  /** After a boss: buy one of the enhancements on sale. */
  buy(runId: string, upgradeId: string): Promise<RunState> {
    return requestJson(this.baseUrl, `/game/runs/${runId}/market`, post({ upgrade_id: upgradeId }), this.fetchFn);
  }

  /** Done at the market: the next level starts. */
  leaveMarket(runId: string): Promise<RunState> {
    return requestJson(this.baseUrl, `/game/runs/${runId}/market/leave`, post(), this.fetchFn);
  }

  chooseUpgrade(runId: string, upgradeId: string): Promise<RunState> {
    return requestJson(this.baseUrl, `/game/runs/${runId}/upgrades`, post({ upgrade_id: upgradeId }), this.fetchFn);
  }
}
