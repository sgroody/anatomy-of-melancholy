# ruff: noqa: E501
"""Four ways to point a newcomer to the front matter while "Enter" still opens the preface (a trial, 2026-12-29).

    python trials/front-matter/make.py        after `burton build --profile private`

It copies the built front page and the built preface, puts one idea into each copy, and lists them at /try.html on the
local reader. Nothing in the edition itself changes, and a new build clears the copies away.
"""

import re
from pathlib import Path

SITE = Path(__file__).resolve().parents[2] / "site" / "private"
# in the order they are printed: address, name, how the little page is drawn
ENG = '<path d="M7 7h34v46H7zM18 7v46M30 7v46M7 18h34M7 42h34"/>'
VERSE = '<path d="M12 15h22M15 20h22M12 27h20M15 32h23M12 39h22M15 44h20"/>'
INSCR = '<path d="M16 14h16M12 21h24M18 28h12M14 35h20M20 42h8"/>'
STANZA = '<path d="M14 12h20M14 16h17M14 20h20M14 24h15M14 33h20M14 37h17M14 41h20M14 45h15"/>'
PROSE = '<path d="M14 11h20M9 18h30M9 22.5h30M9 27h30M9 31.5h30M9 36h30M9 40.5h30M9 45h30M9 49.5h19"/>'
NOTE = '<path d="M14 15h20M9 24h30M9 28.5h30M9 33h30M9 37.5h18"/>'
LEAVES = [("argument", "The engraving explained", ENG), ("dedication", "Dedication", INSCR),
          ("ad-librum", "To his book", VERSE), ("abstract", "The Abstract, a poem", STANZA),
          ("djr", "The preface", PROSE), ("lectori", "A warning to the reader", NOTE),
          ("heraclite", "To Heraclitus", VERSE)]


def link(key: str, up: str = "") -> str:
    name = next(n for k, n, _ in LEAVES if k == key)
    return f'<a href="{up}{key}/">{name}</a>'


def put(html: str, css: str, old: str, new: str) -> str:
    if html.count(old) != 1:
        raise SystemExit(f"the page has changed: {old[:60]!r} is there {html.count(old)} times")
    return html.replace(old, new).replace("</head>", f"<style>{css}</style>\n</head>", 1)


home = (SITE / "index.html").read_text(encoding="utf-8")
enter = re.search(r'<p class="front-enter">.*?</p>', home, re.S).group(0)
djr = (SITE / "djr" / "index.html").read_text(encoding="utf-8")
strip = re.search(r'<nav class="front-nav".*?</nav>', djr, re.S).group(0)

# 1. One quiet second way in, beside the button
one = put(home, """
.t-first { align-self: center; font-style: italic; color: var(--muted); text-decoration-color: var(--rule); }
.t-first:hover { color: var(--accent); }""", enter,
          enter.replace("</p>", '<a class="t-first" href="argument/">or start from the first leaf</a></p>'))

# 2. The opening of the book laid out in a row, the preface where you begin
row = "".join(f'<li{" class=t-here" if k == "djr" else ""}><a href="{k}/"><svg viewBox="0 0 48 60" aria-hidden="true">'
              f'<path class="t-pg" d="M1 1h46v58H1z"/>{art}</svg><span>{n}</span></a></li>' for k, n, art in LEAVES)
NAV = f'<nav aria-label="The opening leaves"><ol class="t-row">{row}</ol></nav>'
two = put(home, """
.t-two { display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 0 1.6rem; align-items: start; }
.t-two > nav { order: 2; margin-top: 1.7em; }
.t-row { list-style: none; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 1rem 0.5rem; margin: 0; padding: 0; }
.t-row a { display: block; color: var(--muted); text-decoration: none; text-align: center; font-size: 0.74em; line-height: 1.2; }
.t-row svg { display: block; width: 3rem; margin: 0 auto 0.35rem; fill: none; stroke: currentColor; stroke-width: 1.1; }
.t-row .t-pg { fill: var(--pop-bg); stroke: var(--rule); }
.t-row a:hover { color: var(--accent); } .t-here a { color: var(--accent); } .t-here .t-pg { stroke: var(--accent); stroke-width: 2; }
@media (max-width: 1099px) { .t-two { grid-template-columns: minmax(0, 1fr); } .t-two > nav { order: 0; max-width: 30em; } }""",
          '<div class="front-stanza"', f'<div class="t-two">{NAV}<div class="front-stanza"')
two = two.replace('<div class="front-foot">', '</div><div class="front-foot">', 1)

# 3. At the preface: what is printed before it, at its head; what is printed after it, at its foot
BEFORE = " <i>·</i> ".join(link(k, "../") for k in ("argument", "dedication", "ad-librum", "abstract"))
AFTER = " <i>·</i> ".join(link(k, "../") for k in ("lectori", "heraclite"))
three = put(djr, """
.t-ba { max-width: 46rem; margin: 0.6rem auto 1.4rem; text-align: center; color: var(--muted); font-size: 0.95em; line-height: 1.6; }
.t-ba b { display: block; font-weight: 400; font-style: italic; } .t-ba i { padding: 0 0.3em; }
.t-ba a { color: inherit; text-decoration-color: var(--rule); white-space: nowrap; } .t-ba a:hover { color: var(--accent); }
.t-after { margin-top: 2.5rem; padding-top: 1rem; border-top: 1px solid var(--rule); }""", strip,
            f'<nav class="t-ba" aria-label="Before the preface"><b>Printed before the preface</b>{BEFORE}</nav>')
end = three.rindex("</article>") + len("</article>")
three = (three[:end] + f'<nav class="t-ba t-after" aria-label="After the preface"><b>Printed after it</b>{AFTER}</nav>'
         + three[end:])

# 4. At the preface: the leaf before it, showing its first lines
LINES = ["When I go musing all alone,", "Thinking of diverse things fore-known,", "When I build Castles in the air,",
         "Void of sorrow and void of fear,"]
abstract = re.sub(r"<[^>]+>|\u00ad", "", (SITE / "abstract" / "index.html").read_text(encoding="utf-8"))
if missing := [ln for ln in LINES if ln not in abstract]:
    raise SystemExit(f"not in the Abstract as printed: {missing}")
OTHERS = " <i>·</i> ".join(link(k, "../") for k in ("argument", "dedication", "ad-librum"))
four = put(djr, """
.t-leaf { width: fit-content; margin: 0.5rem auto 1.6rem; padding-bottom: 1rem; color: var(--muted); border-bottom: 1px solid var(--rule); line-height: 1.45; }
.t-leaf span { display: block; } .t-leaf span:nth-child(even) { padding-left: 1.2em; }
.t-leaf a { color: inherit; text-decoration-color: var(--rule); } .t-leaf a:hover { color: var(--accent); }
.t-leaf p { margin: 0.55rem 0 0; font-size: 0.95em; font-style: italic; text-indent: 0; text-align: left; } .t-leaf p + p { margin: 0; font-style: normal; font-size: 0.85em; } .t-leaf p:first-of-type a { color: var(--accent); }
.t-leaf i { padding: 0 0.2em; }""", strip,
           '<nav class="t-leaf" aria-label="Before the preface">' + "".join(f"<span>{ln}</span>" for ln in LINES)
           + '<p><a href="../abstract/">Read the rest of Burton’s poem on melancholy</a></p>'
           f"<p>Also before the preface: {OTHERS}</p></nav>")

OUT = {"try-1.html": one, "try-2.html": two, "try-3/index.html": three, "try-4/index.html": four}
for name, html in OUT.items():
    f = SITE / name
    f.parent.mkdir(exist_ok=True)
    f.write_text(html, encoding="utf-8")
WHAT = [("try-1.html", "1. Front page: a second, quieter way in"), ("try-2.html", "2. Front page: the opening leaves in a row"),
        ("try-3/", "3. Preface: what comes before it, and after"), ("try-4/", "4. Preface: the poem before it, showing")]
(SITE / "try.html").write_text(
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">'
    '<title>Four ways to the front matter</title><style>body{font:20px/1.6 Georgia,serif;max-width:34rem;margin:3rem auto;'
    'padding:0 1rem}</style><h1>Four ways to the front matter</h1>'
    + "".join(f'<p><a href="{h}">{t}</a></p>' for h, t in WHAT) + "</html>", encoding="utf-8")
print("open try.html on the local reader")
