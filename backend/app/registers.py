"""Check and list the two registers.

Run from backend/:  python -m app.registers
Exits with an error message if any entry is invalid.
"""

import sys

from pydantic import ValidationError

from app.services.content import RegisterError, load_enhancements, load_trinkets


def main() -> int:
    try:
        enhancements = load_enhancements()
        trinkets = load_trinkets()
    except (RegisterError, ValidationError) as exc:
        print(f"Register error:\n{exc}", file=sys.stderr)
        return 1

    def effects(entry) -> str:
        return ", ".join(f"{k}={getattr(entry.effects, k):g}" for k in sorted(entry.effects.used_fields()))

    print("Register 1 - enhancements")
    for kind in ("passive", "active"):
        print(f"\n  {kind.upper()}")
        for e in (e for e in enhancements if e.kind == kind):
            detail = effects(e) if kind == "passive" else f"action={e.action} charges={e.charges} {e.params or ''}".strip()
            form = f" [form: {e.hook_form}]" if e.hook_form else ""
            print(f"    [{e.status:7}] {e.id:15} {e.name:15} max {e.max_stacks}  {detail}{form}")

    print("\nRegister 2 - trinkets")
    for t in trinkets:
        print(f"    [{t.status:7}] {t.id:15} {t.name:15} {t.rarity:9} {effects(t)}")

    print(f"\nOK: {len(enhancements)} enhancements, {len(trinkets)} trinkets")
    return 0


if __name__ == "__main__":
    sys.exit(main())
