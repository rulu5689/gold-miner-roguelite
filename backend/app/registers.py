"""Check and list the two registers.

Run from backend/:  python -m app.registers [--tag game_changer] [--markdown ../docs/enhancements.md]
Exits with an error message if any entry is invalid.
"""

import argparse
import sys
from collections import Counter

from pydantic import ValidationError

from app.services.content import RegisterError, load_achievements, load_bosses, load_enhancements, load_transformations, load_trinkets


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--tag", help="only list enhancements with this tag")
    parser.add_argument("--markdown", metavar="PATH", help="write a readable catalog of both registers to PATH")
    args = parser.parse_args(argv)
    try:
        enhancements = load_enhancements()
        trinkets = load_trinkets()
        transformations = load_transformations()
        achievements = load_achievements()
    except (RegisterError, ValidationError) as exc:
        print(f"Register error:\n{exc}", file=sys.stderr)
        return 1

    if args.markdown:
        with open(args.markdown, "w", encoding="utf-8") as f:
            f.write(catalog(enhancements, trinkets, transformations))
        print(f"Wrote catalog of {len(enhancements)} enhancements and {len(trinkets)} trinkets to {args.markdown}")
        return 0

    def effects(entry) -> str:
        return ", ".join(f"{k}={getattr(entry.effects, k):g}" for k in sorted(entry.effects.used_fields()))

    shown = [e for e in enhancements if args.tag is None or args.tag in e.tags]
    print("Register 1 - enhancements" + (f" tagged {args.tag!r}" if args.tag else ""))
    for kind in ("passive", "active", "charm"):
        print(f"\n  {kind.upper()}")
        for e in (e for e in shown if e.kind == kind):
            detail = effects(e) if kind == "passive" else f"action={e.action} charges={e.charges}{' per run' if e.per_run else ''} {e.params or ''}".strip()
            form = f" [form: {e.hook_form}]" if e.hook_form else ""
            star = " *" if "game_changer" in e.tags else ""
            print(f"    [{e.status:7}] {e.grade or '':2} {e.id:20} {e.name:22} max {e.max_stacks}  {detail}{form}{star}")

    if args.tag:
        print(f"\n{len(shown)} enhancements tagged {args.tag!r}")
        return 0

    tags = Counter(t for e in enhancements for t in e.tags)
    status = Counter(e.status for e in enhancements)
    print(f"\n  {status['live']} live, {status['planned']} planned.  Tags: " + ", ".join(f"{t} {n}" for t, n in tags.most_common()))
    print("  * = game changer")

    print("\nRegister 2 - trinkets")
    for t in trinkets:
        print(f"    [{t.status:7}] {t.grade or '':2} {t.id:15} {t.name:15} {effects(t)}")

    print("\nRegister 3 - transformations")
    for t in transformations:
        print(f"    [{t.status:7}] {t.id:15} {t.name:15} {t.needs} of {len(t.members)}: {', '.join(t.members)}")
    synergies = sum(len(e.synergies) for e in enhancements)
    print("\nRegister 4 - achievements")
    for a in achievements:
        rule = f"{a.stat} {'>=' if a.compare == 'at_least' else '<='} {a.goal:g} per {a.scope}"
        print(f"    [{a.status:7}] {a.id:22} {a.name:24} {a.category:8} {rule}")
    print(f"\nOK: {len(enhancements)} enhancements, {len(trinkets)} trinkets, {len(transformations)} transformations, {synergies} named synergies, {len(achievements)} achievements")
    return 0


THEMES = [
    "trajectory", "payload", "trigger", "familiar", "pact", "charm",
    "hook", "economy", "time", "risk", "field", "crit", "control", "companion", "synergy", "structure",
]


def _cell(text: str) -> str:
    return text.replace("|", "/").replace("\n", " ")


def _row(e) -> str:
    kind = "hook form" if e.hook_form else e.kind
    if e.kind == "active":
        kind += f", {e.charges}/{'run' if e.per_run else 'level'}"
    level = f"L{e.min_level}+" if e.min_level > 1 else ""
    return (f"| {e.name} | {e.grade or ''} | {e.status} | {kind} | {e.max_stacks} | {_cell(e.description)} "
            f"| {level} | {_cell(e.notes)} |")


def catalog(enhancements, trinkets, transformations=()) -> str:
    """Markdown catalog of both registers (generated; edit the JSON files, not this)."""
    head = "| Name | Grade | Status | Kind | Max | Effect | Offer | Notes |\n|---|---|---|---|---|---|---|---|\n"
    out = [
        "# Enhancement & trinket catalog\n",
        "Generated from `backend/app/data/enhancements.json` and `trinkets.json` by "
        "`python -m app.registers --markdown ../docs/enhancements.md`. Edit the JSON, then regenerate.\n",
        f"{sum(e.status == 'live' for e in enhancements)} live and {sum(e.status == 'planned' for e in enhancements)} planned "
        f"enhancements; {sum('game_changer' in e.tags for e in enhancements)} are game changers. "
        "Grade: how strong a live item is (B, A, S, SS); the stronger, the rarer. Offer: `L3+` = offered from level 3.\n",
        "## Game changers\n",
        "Ideas that change how the game plays, not just its numbers.\n",
        head + "\n".join(_row(e) for e in enhancements if "game_changer" in e.tags) + "\n",
        "## Live in the game\n",
        head + "\n".join(_row(e) for e in enhancements if e.status == "live" and "game_changer" not in e.tags) + "\n",
    ]
    shown = {e.id for e in enhancements if "game_changer" in e.tags or e.status == "live"}
    for theme in THEMES:
        rows = [e for e in enhancements if theme in e.tags and e.id not in shown]
        if rows:
            shown |= {e.id for e in rows}
            out += [f"## Planned: {theme}\n", head + "\n".join(_row(e) for e in rows) + "\n"]
    rest = [e for e in enhancements if e.id not in shown]
    if rest:
        out += ["## Planned: other\n", head + "\n".join(_row(e) for e in rest) + "\n"]
    names = {e.id: e.name for e in enhancements} | {t.id: t.name for t in trinkets}
    if transformations:
        out += [
            "## Transformations\n",
            "Own enough different items of one family and you transform.\n",
            "| Transformation | Family | Needs | Members | Effect | Notes |\n|---|---|---|---|---|---|\n"
            + "\n".join(
                f"| {t.name} | {t.family} | {t.needs} of {len(t.members)} | {', '.join(names.get(m, m) for m in t.members)} "
                f"| {_cell(t.description)} | {_cell(t.notes)} |"
                for t in transformations
            ) + "\n",
        ]
    combos = [(e, s) for e in enhancements for s in e.synergies]
    if combos:
        out += [
            "## Named synergies\n",
            "Specific pairs that do something extra together.\n",
            "| Combo | Items | Status | Effect |\n|---|---|---|---|\n"
            + "\n".join(f"| {s.name} | {e.name} + {names.get(s.partner, s.partner)} | {'live' if s.live else 'idea'} | {_cell(s.effect)} |" for e, s in sorted(combos, key=lambda c: not c[1].live))
            + "\n",
        ]
    matches = [i for i in (*enhancements, *trinkets) if i.against]
    if matches:
        out += [
            "## A match for one boss\n",
            "What these do on that boss's level, on top of their normal effect. No boss needs any of them.\n",
            "| Boss | Item | Against it |\n|---|---|---|\n"
            + "\n".join(f"| {b.name} | {i.name} | {_cell(i.against.effect)} |" for b in load_bosses() for i in matches if i.against.boss == b.id)
            + "\n",
        ]
    out += [
        "## Trinkets\n",
        "| Name | Grade | Status | Effect | Notes |\n|---|---|---|---|---|\n"
        + "\n".join(f"| {t.name} | {t.grade or ''} | {t.status} | {_cell(t.description)} | {_cell(t.notes)} |"
                    for t in trinkets) + "\n",
    ]
    return "\n".join(out)


if __name__ == "__main__":
    sys.exit(main())
