/** The ending: what it tells about the run, and which levels count as played on after it. */
import type { Profile } from "./profile";
import type { TallyData } from "./savedRun";
import type { LevelPlan, RunState } from "./types";

export interface RunFigures {
  money: number;
  biggestHaul: number;
  throws: number;
  treasure: number;
}

/** The run in numbers. */
export function figures(run: Pick<RunState, "money">, tally: TallyData): RunFigures {
  const of = (stat: string) => Math.round(tally.values[stat] ?? 0);
  return { money: run.money, biggestHaul: of("haul_value"), throws: of("throws"), treasure: of("treasure_collected") };
}

/** Everything the run was played with, to show: transformations first, then trinkets, then enhancements. */
export const build = (run: Pick<RunState, "transformations" | "trinkets" | "upgrades">): string[] => [...run.transformations, ...run.trinkets, ...Object.keys(run.upgrades)];

/** Rows of at most `most`, as even as possible. */
export function rows<T>(items: readonly T[], most: number): T[][] {
  const count = Math.ceil(items.length / most);
  const each = Math.ceil(items.length / Math.max(1, count));
  return Array.from({ length: count }, (_, i) => items.slice(i * each, (i + 1) * each));
}

/** The last boss only falls in a run that is won by it. */
export const runsWon = (profile: Pick<Profile, "lifetime">): number => profile.lifetime.gus_beaten ?? 0;

/** Passing `level` in a run that had been won already: how many levels after the ending that makes. */
export const levelsAfterWin = (level: number, plan: Pick<LevelPlan, "ending_after"> | undefined): number => Math.max(0, level - (plan?.ending_after ?? Infinity));

/** A won run to look at the ending with, without playing 25 levels (Practice). */
export function sampleEnding(upgrades: readonly { id: string }[], trinkets: readonly { id: string }[], transformations: readonly { id: string }[], plan: Pick<LevelPlan, "ending_after"> | undefined): RunState & { preview: TallyData } {
  const some = <T>(all: readonly T[], n: number) => all.filter((_, i) => i % Math.max(1, Math.floor(all.length / n)) === 0).slice(0, n);
  const ids = (all: readonly { id: string }[], n: number) => some(all, n).map(({ id }) => id);
  return {
    run_id: "",
    level: (plan?.ending_after ?? 25) + 1,
    money: 148250,
    status: "won",
    won: true,
    transformations: ids(transformations, 1),
    trinkets: ids(trinkets, 7),
    upgrades: Object.fromEntries(ids(upgrades, 20).map((id) => [id, 1])),
    preview: { values: { haul_value: 4800, throws: 412, treasure_collected: 96 }, sets: {} },
  } as unknown as RunState & { preview: TallyData };
}
