import type { BlastResult, BossActionResult, CompanionResult, FieldItem, FormState, HaulResult, GrabResult, LevelResult, PracticeRequest, RoofAnswer, RoofState, RunState, UseActiveResult } from "../game/types";
import { renameMentions } from "../i18n/content";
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

  private ask<T>(path: string, init: RequestInit): Promise<T> {
    return requestJson<T>(this.baseUrl, `/game/runs${path}`, init, this.fetchFn).then((answer) => renameMentions(answer));
  }

  /**
   * `achievements`: ids the player has unlocked (they add trinkets to the drop pool).
   * `practice`: play one chosen level instead of a full run.
   */
  createRun(seed?: number, achievements: string[] = [], practice?: PracticeRequest): Promise<RunState> {
    const body: Record<string, unknown> = { achievements };
    if (seed !== undefined) body.seed = seed;
    if (practice) body.practice = practice;
    return this.ask("", post(body));
  }

  getRun(runId: string): Promise<RunState> {
    return this.ask(`/${runId}`, {});
  }

  /** Back after leaving the page: whatever was on the hook is on the field again. */
  resumeRun(runId: string): Promise<RunState> {
    return this.ask(`/${runId}/resume`, post());
  }

  /** The hook grabbed an item: on-grab enhancements fire. `bossAt`: how far a boss snake had slid by then. */
  /** `dynamo`: the full Dynamo let go on this grab. */
  grab(runId: string, itemId: number, bossAt?: number, dynamo = false): Promise<GrabResult> {
    return this.ask(`/${runId}/grab`, post({ item_id: itemId, boss_at: bossAt, dynamo }));
  }

  /** Everything one throw brought back is paid out together. `haulSize`: how many items it had caught (a blast may have taken some). */
  haul(runId: string, itemIds: number[], haulSize = itemIds.length, bossAt?: number, timeLeft?: number): Promise<HaulResult> {
    return this.ask(`/${runId}/haul`, post({ item_ids: itemIds, haul_size: haulSize, boss_at: bossAt, time_left: timeLeft }));
  }

  /** Gold Rain Totem: nuggets fall into the field. */
  goldRain(runId: string): Promise<{ spawned: FieldItem[] }> {
    return this.ask(`/${runId}/gold-rain`, post());
  }

  /** Golden Soil: a nugget grows one size (null: there was no room for it). */
  grow(runId: string, itemId: number): Promise<{ grown: FieldItem | null }> {
    return this.ask(`/${runId}/grow`, post({ item_id: itemId }));
  }

  /** A boss level: the boss's next attack. */
  bossAction(runId: string, bossAt?: number): Promise<BossActionResult> {
    return this.ask(`/${runId}/boss`, post({ boss_at: bossAt }));
  }

  /** A boss snake reached a rock on its path: it swallows it and may grow a stone (in `spawned`). Or a piece fell into the furnace, and more comes along the belt. */
  eat(runId: string, itemId: number, bossAt?: number): Promise<{ destroyed_ids: number[]; spawned: FieldItem[] }> {
    return this.ask(`/${runId}/eat`, post({ item_id: itemId, boss_at: bossAt }));
  }

  /** A boss fossil has only one group of bones left and turns into something else. `fallen`: what fell out of it, where it lies now. */
  change(runId: string, bossAt?: number): Promise<{ form: FormState | null; fallen: FieldItem[] }> {
    return this.ask(`/${runId}/change`, post({ boss_at: bossAt }));
  }

  /** On a furnace boss's belt, this piece rolled up to others like it: three or more burst (and gold pays). */
  burst(runId: string, itemId: number, bossAt?: number): Promise<BlastResult> {
    return this.ask(`/${runId}/burst`, post({ item_id: itemId, boss_at: bossAt }));
  }

  /** Lightning pulled these pieces off a furnace boss's belt (the hook's own catch goes through `grab`). */
  unload(runId: string, itemIds: number[], bossAt?: number): Promise<void> {
    return this.ask(`/${runId}/unload`, post({ item_ids: itemIds, boss_at: bossAt }));
  }

  /** A burglar boss stuffed a nugget into his sack. */
  steal(runId: string, itemId: number, bossAt?: number): Promise<BlastResult> {
    return this.ask(`/${runId}/steal`, post({ item_id: itemId, boss_at: bossAt }));
  }

  /** The hook ran into a burglar boss: loot falls out of his sack (in `spawned`). */
  hitBurglar(runId: string, bossAt?: number): Promise<BlastResult> {
    return this.ask(`/${runId}/hit`, post({ boss_at: bossAt }));
  }

  explode(runId: string, itemId: number, bossAt?: number): Promise<BlastResult> {
    return this.ask(`/${runId}/explode`, post({ item_id: itemId, boss_at: bossAt }));
  }

  /** The clock has run out with the target reached: from now on everything goes into the pot. */
  oneMoreRock(runId: string): Promise<RoofState> {
    return this.ask(`/${runId}/one-more-rock`, post());
  }

  /** An extra throw is on its way home with these: does the roof hold? */
  shakeTheRoof(runId: string, itemIds: number[]): Promise<RoofAnswer> {
    return this.ask(`/${runId}/roof`, post({ item_ids: itemIds }));
  }

  /** The run is won, and that's enough: it ends here. */
  goHome(runId: string): Promise<RunState> {
    return this.ask(`/${runId}/go-home`, post());
  }

  /** The run is won, but there's always one more rock: on to the next level (by way of the market). */
  keepDigging(runId: string): Promise<RunState> {
    return this.ask(`/${runId}/keep-digging`, post());
  }

  finishLevel(runId: string): Promise<LevelResult> {
    return this.ask(`/${runId}/finish-level`, post());
  }

  shatter(runId: string, itemId: number): Promise<{ shards: FieldItem[] }> {
    return this.ask(`/${runId}/shatter`, post({ item_id: itemId }));
  }

  /** The hook went through a rock: Bore Drill shreds it, Phoenix melts it (the nugget is in `spawned`). */
  drill(runId: string, itemId: number, bossAt?: number): Promise<BlastResult> {
    return this.ask(`/${runId}/drill`, post({ item_id: itemId, boss_at: bossAt }));
  }

  /** The mole fetched a nugget, the golem stomped a rock, or the pup ran off with a bone. */
  companion(runId: string, who: CompanionResult["who"], itemId: number, bossAt?: number): Promise<CompanionResult> {
    return this.ask(`/${runId}/companion`, post({ who, item_id: itemId, boss_at: bossAt }));
  }

  useActive(
    runId: string,
    body: { enhancement_id: string; item_ids?: number[]; x?: number; y?: number; arm?: "left" | "right"; boss_at?: number },
  ): Promise<UseActiveResult> {
    return this.ask(`/${runId}/actives`, post(body));
  }

  /** Between levels: the trinkets to use (the rest go in the bag). */
  equipTrinkets(runId: string, trinketIds: string[]): Promise<RunState> {
    return this.ask(`/${runId}/trinkets`, post({ trinket_ids: trinketIds }));
  }

  /** After a boss: buy one of the enhancements on sale. */
  buy(runId: string, upgradeId: string): Promise<RunState> {
    return this.ask(`/${runId}/market`, post({ upgrade_id: upgradeId }));
  }

  /** Done at the market: the next level starts. */
  leaveMarket(runId: string): Promise<RunState> {
    return this.ask(`/${runId}/market/leave`, post());
  }

  chooseUpgrade(runId: string, upgradeId: string): Promise<RunState> {
    return this.ask(`/${runId}/upgrades`, post({ upgrade_id: upgradeId }));
  }
}
