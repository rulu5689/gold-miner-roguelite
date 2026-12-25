"""Export levels and builds for the balance simulator (frontend/scripts/balance.ts).

Run from backend/:  python -m app.balance_export OUT.json [--seeds 6] [--levels 2-6] [--ready]

Each build is a set of owned upgrades / trinkets. For each one this computes, with the real
upgrade engine, the hook modifiers and run effects the frontend would get. Levels come from the
real level generator. The simulator then plays them with the real hook code.
"""

import argparse
import json

from app.engine.difficulty_engine import LEVEL_DURATION_SECONDS
from app.engine.game_engine import HIGH_VALUE, new_field
from app.engine.typical import typical_upgrades
from app.engine.upgrade_engine import hook_modifiers, total_effects
from app.engine.game_content import GameContent
from app.services.content import game_content, load_enhancements


def builds(content) -> list[dict]:
    out: list[dict] = [{"name": "Plain hook", "group": "baseline", "upgrades": {}, "trinkets": []}]
    for u in content.upgrades:
        if u.kind != "passive" and u.id != "thunderbolt":
            continue  # actives need their own bot logic; the others are not simulated yet
        group = "hook form" if u.hook_form else ("planned (ready)" if u.status == "planned" else "passive")
        out.append({"name": u.name, "group": group, "upgrades": {u.id: 1}, "trinkets": []})
        if u.max_stacks > 1:
            out.append({"name": f"{u.name} x{u.max_stacks}", "group": "passive (max)", "upgrades": {u.id: u.max_stacks}, "trinkets": []})
    for t in content.trinkets:
        out.append({"name": t.name, "group": f"trinket ({t.rarity})", "upgrades": {}, "trinkets": [t.id]})
    return out


def describe(build: dict, content) -> dict:
    effects = total_effects(build["upgrades"], content.upgrades_by_id, build["trinkets"], content.trinkets_by_id)
    no_crit = effects.no_crit > 0
    return {
        **build,
        "hook": hook_modifiers(effects).model_dump(),
        "run": {
            "crit_chance": 0.0 if no_crit else min(1.0, effects.crit_chance),
            "crit_mult": effects.crit_mult,
            "value_mult": effects.value_mult,
            "gem_value": effects.gem_value,
            "loot_eaten": min(0.9, effects.loot_eaten),
            "swallow_chance": effects.swallow_chance,
            "rock_value_per_weight": effects.rock_value_per_weight,
            "echo_chance": effects.echo_chance,
            **{name: getattr(effects, name) for name in ("static_charges", "gem_lightning", "dynamo", "opening_bolts", "conduct", "storm_cloud")},
            "thunderbolts": build["upgrades"].get("thunderbolt", 0) * (content.upgrades_by_id["thunderbolt"].charges or 0),
            "time_limit": LEVEL_DURATION_SECONDS + round(effects.time_bonus),
        },
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("out")
    parser.add_argument("--seeds", type=int, default=6)
    parser.add_argument("--levels", default="2-6", help="inclusive range, e.g. 2-6")
    parser.add_argument("--ready", action="store_true", help="also include planned enhancements tagged 'ready'")
    parser.add_argument("--difficulty-only", action="store_true", help="only the plain hook and the typical run (fast)")
    args = parser.parse_args()
    first, last = (int(x) for x in args.levels.split("-"))

    content = game_content()
    if args.ready:
        ready = [e for e in load_enhancements() if e.status == "planned" and "ready" in e.tags]
        content = GameContent(content.minerals, [*content.upgrades, *ready], content.trinkets, content.transformations, content.levels, content.design)
    levels = [
        {
            "seed": seed,
            "level": level,
            "quota": content.levels.quota(level),
            "items": [i.model_dump() for i in items],
        }
        for seed in range(args.seeds)
        for level in range(first, last + 1)
        for items in [new_field(seed, level, content)]
    ]
    typical = describe({"name": "Typical run", "group": "typical", "upgrades": {}, "trinkets": []}, content)
    typical["per_level"] = {
        str(level): describe({"name": "", "group": "", "upgrades": typical_upgrades(level), "trinkets": []}, content)
        for level in range(first, last + 1)
    }
    data = {
        "minerals": [m.model_dump() for m in content.minerals],
        "high_value": HIGH_VALUE,
        "builds": [describe(b, content) for b in builds(content)[: 1 if args.difficulty_only else None]] + [typical],
        "levels": levels,
    }
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(data, f)
    print(f"Wrote {len(data['builds'])} builds x {len(levels)} levels to {args.out}")


if __name__ == "__main__":
    main()
