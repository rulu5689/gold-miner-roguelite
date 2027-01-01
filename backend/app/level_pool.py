"""Build the pre-tested seed pool (levels.json "seed_pool") with the balance simulator.

Three steps, from the repository root:

    cd backend && python -m app.level_pool export ../frontend/pool-input.json --candidates 40
    cd frontend && npx vite-node scripts/balance.ts pool-input.json human --per-level pool-results.json
    cd backend && python -m app.level_pool select ../frontend/pool-results.json --keep 16

To re-tune each level's abundance first (after changing items, set pieces or themes), play random
fields and nudge every level toward its target time, then repeat once or twice:

    cd backend && python -m app.balance_export ../frontend/tune-input.json --levels 1-10 --seeds 16 --difficulty-only
    cd frontend && npx vite-node scripts/balance.ts tune-input.json human --per-level tune-results.json
    cd backend && python -m app.level_pool tune ../frontend/tune-results.json

`export` generates candidate fields for every level in the plan (field seeds from 100000 up, so they
never collide with run seeds). The simulator plays each one with the plain hook and a typical run.
`select` keeps, per level, the fields where the typical run reached the quota closest to the level's
target_seconds, mixing themes so every theme that comes close is represented, and writes them to
levels.json. Runs then pick their fields from the pool.
"""

import argparse
import json
import math
from collections import defaultdict
from pathlib import Path

from app.balance_export import describe
from app.engine.typical import typical_upgrades
from app.engine.game_engine import new_level
from app.engine.level_engine import pick_archetype
from app.services.content import DATA_DIR, game_content

CANDIDATE_SEED_BASE = 100_000
#: Seconds a missed quota counts as (same as the simulator).
MISS_SECONDS = 90
#: Candidates further than this share from the target time are only used if too few are closer.
WINDOW = 0.25


def export(out: str, candidates: int, levels: range) -> None:
    content = game_content()
    entries = []
    for level in levels:
        for k in range(candidates):
            seed = CANDIDATE_SEED_BASE + k
            lay = new_level(seed, level, content, use_pool=False)
            entries.append(
                {
                    "seed": seed,
                    "level": level,
                    "quota": content.levels.quota(level),
                    "archetype": lay.archetype.id if lay.archetype else "",
                    "items": [i.model_dump() for i in lay.items],
                }
            )
    typical = describe({"name": "Typical run", "group": "typical", "upgrades": {}, "trinkets": []}, content)
    typical["per_level"] = {
        str(level): describe({"name": "", "group": "", "upgrades": typical_upgrades(level), "trinkets": []}, content)
        for level in levels
    }
    plain = describe({"name": "Plain hook", "group": "baseline", "upgrades": {}, "trinkets": []}, content)
    data = {"minerals": [m.model_dump() for m in content.minerals], "builds": [plain, typical], "levels": entries}
    Path(out).write_text(json.dumps(data), encoding="utf-8")
    print(f"Wrote {len(entries)} candidate fields ({candidates} per level, levels {levels.start}-{levels.stop - 1}) to {out}")


def select_pool(
    results: list[dict], target_seconds: dict[int, float], theme_of, keep: int
) -> dict[int, list[int]]:
    """Per level: the `keep` candidate seeds whose typical-run time is closest to the target,
    taking themes in turn so each theme with a close candidate gets a share."""
    by_level: dict[int, list[tuple[float, int]]] = defaultdict(list)
    for r in results:
        if r["build"] != "typical" or r["level"] not in target_seconds:
            continue
        seconds = MISS_SECONDS if r["seconds"] is None else r["seconds"]
        by_level[r["level"]].append((abs(seconds - target_seconds[r["level"]]), r["seed"]))

    pool: dict[int, list[int]] = {}
    for level, scored in sorted(by_level.items()):
        scored.sort()
        window = WINDOW * target_seconds[level]
        close = [(d, s) for d, s in scored if d <= window]
        themes: dict[str, list[int]] = defaultdict(list)
        for _, seed in close:
            themes[theme_of(seed, level)].append(seed)
        chosen: list[int] = []
        while len(chosen) < keep and any(themes.values()):
            for theme in sorted(themes, key=lambda t: -len(themes[t])):
                if themes[theme] and len(chosen) < keep:
                    chosen.append(themes[theme].pop(0))
        for _, seed in scored:  # too few close ones: fill with the next best
            if len(chosen) >= keep:
                break
            if seed not in chosen:
                chosen.append(seed)
        pool[level] = sorted(chosen)
    return pool


#: How far one tuning step moves (time to quota is roughly inversely proportional to field richness).
TUNE_DAMPING = 0.9


def tune(results_path: str) -> None:
    plan = json.loads((DATA_DIR / "levels.json").read_text(encoding="utf-8"))
    results = json.loads(Path(results_path).read_text(encoding="utf-8"))
    times = defaultdict(list)
    for r in results:
        if r["build"] == "typical":
            times[r["level"]].append(MISS_SECONDS if r["seconds"] is None else r["seconds"])
    print("Level  typical  target   abundance")
    for spec in plan["levels"]:
        if spec["level"] not in times:
            continue
        avg = sum(times[spec["level"]]) / len(times[spec["level"]])
        new = round(spec["abundance"] * (avg / spec["target_seconds"]) ** TUNE_DAMPING, 2)
        print(f"{spec['level']:>5}  {avg:6.1f}s  {spec['target_seconds']:5g}s   {spec['abundance']:.2f} -> {new:.2f}")
        spec["abundance"] = max(1.5, new)
    plan["seed_pool"] = {}  # the pool was picked for the old fields
    write_plan(plan)
    print("Updated abundance in levels.json (and cleared the seed pool: rebuild it after tuning)")


def write_plan(plan: dict, path: Path = DATA_DIR / "levels.json") -> None:
    """levels.json, one level per line (readable diffs)."""
    rows = []
    for s in plan["levels"]:
        pad = " " * (3 - len(str(s["level"])))
        rows.append(
            f'    {{"level": {s["level"]},{pad}"quota": {s["quota"]}, "abundance": {s["abundance"]:.2f}, "target_seconds": {s["target_seconds"]:g},{pad}"valuables": {json.dumps(s.get("valuables", {}))}}}'
        )
    lines = ["{", f'  "notes": {json.dumps(plan.get("notes", ""))},', '  "levels": [', ",\n".join(rows), "  ],"]
    if plan.get("ending_after"):
        lines.append(f'  "ending_after": {plan["ending_after"]},')
    lines += [f'  "quota_growth": {plan["quota_growth"]},', f'  "field_growth": {plan["field_growth"]},']
    pool = plan.get("seed_pool") or {}
    if pool:
        lines.append(f'  "tolerance": {plan["tolerance"]},')
        lines.append('  "seed_pool": {')
        lines.append(",\n".join(f'    "{level}": {json.dumps(seeds)}' for level, seeds in sorted(pool.items(), key=lambda kv: int(kv[0]))))
        lines.append("  }")
    else:
        lines.append(f'  "tolerance": {plan["tolerance"]}')
    lines.append("}")
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def select(results_path: str, keep: int) -> None:
    content = game_content()
    plan = json.loads((DATA_DIR / "levels.json").read_text(encoding="utf-8"))
    targets = {s["level"]: s["target_seconds"] for s in plan["levels"]}
    results = json.loads(Path(results_path).read_text(encoding="utf-8"))

    def theme_of(seed: int, level: int) -> str:
        a = pick_archetype(seed, level, content.design.archetypes)
        return a.id if a else ""

    pool = select_pool(results, targets, theme_of, keep)
    plan["seed_pool"] = {str(k): v for k, v in pool.items()}
    write_plan(plan)

    # Report: spread of typical-run times, all candidates vs the pool
    times = defaultdict(dict)
    for r in results:
        if r["build"] == "typical":
            times[r["level"]][r["seed"]] = MISS_SECONDS if r["seconds"] is None else r["seconds"]
    print("Level  target   candidates (avg ± sd)   pool (avg ± sd)   themes in pool")
    for level, seeds in pool.items():
        def stats(values):
            avg = sum(values) / len(values)
            return f"{avg:5.1f} ± {math.sqrt(sum((v - avg) ** 2 for v in values) / len(values)):4.1f}"

        mix = defaultdict(int)
        for s in seeds:
            mix[theme_of(s, level)] += 1
        print(f"{level:>5}  {targets[level]:>5}s   {stats(list(times[level].values())):>20}   {stats([times[level][s] for s in seeds]):>15}   "
              + ", ".join(f"{t} {n}" for t, n in sorted(mix.items(), key=lambda kv: -kv[1])))
    print(f"Wrote seed_pool ({keep} per level) to levels.json")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="cmd", required=True)
    e = sub.add_parser("export")
    e.add_argument("out")
    e.add_argument("--candidates", type=int, default=40)
    e.add_argument("--levels", default=None, help="inclusive range, default: every level in the plan")
    t = sub.add_parser("tune")
    t.add_argument("results")
    s = sub.add_parser("select")
    s.add_argument("results")
    s.add_argument("--keep", type=int, default=16)
    args = parser.parse_args()
    if args.cmd == "export":
        n = len(game_content().levels.levels)
        first, last = (int(x) for x in (args.levels or f"1-{n}").split("-"))
        export(args.out, args.candidates, range(first, last + 1))
    elif args.cmd == "tune":
        tune(args.results)
    else:
        select(args.results, args.keep)


if __name__ == "__main__":
    main()
