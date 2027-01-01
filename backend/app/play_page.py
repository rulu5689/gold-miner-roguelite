"""The play statistics as a page to look at (/play/report). Everything on it is a number, a date or one of our own words."""

from datetime import UTC, datetime

from app.services.play_report import LevelSummary, PlayerSummary, PlayReport

PERIODS = {7: "7 days", 30: "30 days", 365: "All"}
#: Rows in the list of players.
MOST_PLAYERS = 200
LANGUAGES = {"en": "English", "zh-Hant": "Chinese", "ja": "Japanese"}

STYLE = """
:root { color-scheme: light; --page: #f6f5f3; --surface: #fff; --ink: #191919; --soft: #666; --line: #e4e2de; --bar: #257de0; }
@media (prefers-color-scheme: dark) { :root { color-scheme: dark; --page: #111; --surface: #191919; --ink: #efefef; --soft: #9c9c9c; --line: #333; --bar: #338ced; } }
* { box-sizing: border-box; }
body { margin: 0; background: var(--page); color: var(--ink); font: 15px/1.5 system-ui, sans-serif; }
main { max-width: 1080px; margin: 0 auto; padding: 32px 20px 64px; }
h1 { font-size: 26px; margin: 0; } h2 { font-size: 18px; margin: 0 0 4px; }
p { margin: 0; color: var(--soft); max-width: 75ch; }
header { display: flex; flex-wrap: wrap; gap: 12px 24px; align-items: end; justify-content: space-between; margin-bottom: 20px; }
nav a { display: inline-block; padding: 5px 12px; border-radius: 6px; color: var(--ink); text-decoration: none; }
nav a[aria-current] { background: var(--surface); box-shadow: inset 0 0 0 1px var(--line); font-weight: 600; }
section { background: var(--surface); border: 1px solid var(--line); border-radius: 10px; padding: 20px; margin-top: 16px; }
.tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 20px; }
.tiles span { display: block; color: var(--soft); } .tiles b { display: block; font-size: 28px; line-height: 1.3; }
.scroll { overflow-x: auto; margin-top: 14px; }
table { border-collapse: collapse; width: 100%; }
th { text-align: left; font-weight: 500; color: var(--soft); white-space: nowrap; }
th, td { padding: 6px 14px 6px 0; border-bottom: 1px solid var(--line); vertical-align: middle; }
tbody tr:hover { background: color-mix(in srgb, var(--bar) 8%, transparent); }
.n { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.wide { width: 45%; min-width: 180px; }
.bar { display: flex; align-items: center; gap: 8px; font-variant-numeric: tabular-nums; }
.bar i { height: 16px; min-width: 2px; background: var(--bar); border-radius: 0 4px 4px 0; }
code { font: 13px ui-monospace, monospace; color: var(--soft); }
"""


def duration(seconds: float) -> str:
    minutes = round(seconds / 60)
    if seconds < 60:
        return f"{round(seconds)} s"
    return f"{minutes} min" if minutes < 60 else f"{minutes // 60} h {minutes % 60} min"


def ago(then: float, now: float) -> str:
    hours = max(0, now - then) / 3600
    if hours < 1:
        return "in the last hour"
    if hours < 24:
        return f"{int(hours)} h ago"
    return "yesterday" if hours < 48 else f"{int(hours // 24)} days ago"


def share(part: int, whole: int) -> str:
    return f"{round(100 * part / whole)}%" if whole else "–"


def _last_thing(p: PlayerSummary) -> str:
    if p.last is None:
        return "–"
    if p.last.result == "passed":
        return f"Passed level {p.last.level}"
    if p.last.result == "lost":
        close = f" with {p.last.reached}% of the target" if p.last.reached is not None else ""
        return f"Lost level {p.last.level}{close}"
    return f"Left in the middle of level {p.last.level}"


def _signs(p: PlayerSummary) -> str:
    """What speaks for it that they like the game."""
    signs = [
        f"came back on {p.days - 1} more day{'s' if p.days > 2 else ''}" if p.came_back else "",
        f"tried again after {p.went_again} of {p.losses} losses" if p.went_again else "",
        f"risked one more rock {p.risked} of {p.asked} times" if p.risked else "",
    ]
    return ", ".join(s for s in signs if s).capitalize() or "–"


def _tile(label: str, value: str, note: str) -> str:
    return f"<div><span>{label}</span><b>{value}</b><span>{note}</span></div>"


def _level(row: LevelSummary, most: int) -> str:
    return (
        f'<tr><td class="n">{row.level}</td><td class="wide"><div class="bar"><i style="width:{85 * row.players / most:.1f}%"></i>{row.players}</div></td>'
        f'<td class="n">{row.passed}</td><td class="n">{row.lost}</td><td class="n">{share(row.passed, row.passed + row.lost)}</td><td class="n">{row.last_here}</td></tr>'
    )


def _player(p: PlayerSummary, now: float) -> str:
    return (
        f"<tr><td><code>{p.id[:6]}</code></td><td>{ago(p.last_seen, now)}</td><td class='n'>{duration(p.seconds)}</td><td class='n'>{p.visits}</td><td class='n'>{p.runs}</td>"
        f"<td class='n'>{p.best_level}</td><td>{_last_thing(p)}</td><td>{_signs(p)}</td><td>{'Phone' if p.device == 'touch' else 'Computer'}, {LANGUAGES[p.language]}</td></tr>"
    )


def page(report: PlayReport, days: int, now: float) -> str:
    n, rock = len(report.players), report.rock
    nav = "".join(f'<a href="?days={d}"{" aria-current=page" if d == days else ""}>{name}</a>' for d, name in PERIODS.items())
    tiles = [
        _tile("Players", f"{n:,}", f"{sum(p.visits for p in report.players):,} visits"),
        _tile("Time played", duration(report.median_seconds), "half of them played longer"),
        _tile("Came back", share(report.came_back, n), f"{report.came_back} played on another day too"),
        _tile("Tried again", share(report.went_again, report.losses), f"right after losing ({report.went_again} of {report.losses})"),
    ]
    if rock.asked:
        tiles.append(_tile("Risked one more rock", share(rock.risked, rock.asked), f"{rock.throws / rock.risked if rock.risked else 0:.1f} throws each, {share(rock.caved, rock.risked)} ended in a cave-in"))
    if n:
        most = max((row.players for row in report.levels), default=1)
        body = (
            f'<section class="tiles">{"".join(tiles)}</section>'
            "<section><h2>How far they get</h2><p>Players who got to each level, and what happened there. A big drop from one level to the next, or a high number on the right, is where people stop.</p>"
            '<div class="scroll"><table><thead><tr><th class="n">Level</th><th>Players who played it</th><th class="n">Passed</th><th class="n">Lost</th><th class="n">Pass rate</th><th class="n">Last game ended here</th></tr></thead>'
            f"<tbody>{''.join(_level(row, most) for row in report.levels)}</tbody></table></div></section>"
            f"<section><h2>Player by player</h2><p>Each one is a browser with a random number. The same person on a phone and a computer counts twice.{f' The {MOST_PLAYERS} seen last.' if n > MOST_PLAYERS else ''}</p>"
            '<div class="scroll"><table><thead><tr><th>Number</th><th>Last seen</th><th class="n">Played</th><th class="n">Visits</th><th class="n">Runs</th><th class="n">Best level</th><th>Last thing that happened</th><th>Signs they like it</th><th>On</th></tr></thead>'
            f"<tbody>{''.join(_player(p, now) for p in report.players[:MOST_PLAYERS])}</tbody></table></div></section>"
        )
    else:
        body = "<section><h2>Nobody yet</h2><p>As soon as someone starts a run, they show up here.</p></section>"
    made = datetime.fromtimestamp(now, UTC).strftime("%-d %B %Y, %H:%M UTC")
    return (
        '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">'
        f"<title>One More Rock: who plays, and how long</title><style>{STYLE}</style></head><body><main>"
        f'<header><div><h1>Who plays, and how long</h1><p>{made}. Practice doesn\'t count.</p></div><nav aria-label="Period">{nav}</nav></header>{body}</main></body></html>'
    )
