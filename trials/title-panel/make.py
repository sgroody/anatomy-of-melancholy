# /// script
# requires-python = ">=3.12"
# dependencies = ["pillow", "numpy", "scipy", "fonttools", "brotli"]
# ///
# ruff: noqa: E501
"""The front page with the engraving's middle panel treated as any other: pointing at it puts the panel's words where
the stanzas stand, instead of magnifying it. Seven ways of setting those words, to compare (mock-ups, 2026-12-29).

    uv run --no-project trials/title-panel/make.py [path to the repository that holds the built site and the fonts]

It writes one self-contained page, site/title-panel.html, from the built front page. Nothing in the edition changes.
Owner, 2026-12-29: spelling as engraved; a click on the panel does nothing; the imprint panel stays as it is.
The words were read by a model (claude-opus-5-6) from pg003.png and are not yet checked by a person.
"""

import base64
import io
import re
import sys
from pathlib import Path

import numpy as np
from fontTools import subset
from fontTools.ttLib import TTFont
from PIL import Image
from scipy import ndimage as nd

REPO = Path(__file__).resolve().parents[2]
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else REPO
SITE, FONTS = SRC / "site" / "private", SRC / "data" / "source" / "fonts"
OUT = REPO / "site" / "title-panel.html"


def sub(pattern: str, new: str, html: str) -> str:
    html, n = re.subn(pattern, lambda _: new, html, flags=re.S)
    if n != 1:
        raise SystemExit(f"the page has changed: {pattern!r} is there {n} times")
    return html


def uri(raw: bytes, kind: str) -> str:
    return f"data:{kind};base64,{base64.b64encode(raw).decode()}"


# ---------------------------------------------------------------- the engraver's own letters, lifted from the plate
# each engraved line: the height in the image of the middle of its small letters
LINES = {"the": 555, "anatomy": 623, "melancholy": 680, "what": 738, "symptomes": 773, "three": 818, "sections": 855,
         "philos": 902, "histor": 935, "by": 979, "democritus": 1029, "with": 1077, "to": 1110, "third": 1145,
         "augmented": 1177, "omne": 1217}
PINS = {(793, 336): "symptomes", (798, 454): "symptomes", (1091, 751): "with", (1093, 350): "with", (1127, 367): "third",
        (912, 618): None, (1188, 612): None, (845, 585): None}
TOP, LEFT, BOTTOM, RIGHT = 535, 302, 1240, 846


def lift(plate: Path) -> dict[str, np.ndarray]:
    """Line -> its ink (0 to 1), on a strip 90 pixels high with the line's middle at 45."""
    grey = np.asarray(Image.open(plate).convert("L")).astype(float)[TOP:BOTTOM, LEFT:RIGHT]
    lab, n = nd.label(grey < 165, structure=np.ones((3, 3)))
    size = nd.sum(np.ones_like(grey), lab, range(1, n + 1))
    dark = nd.minimum(grey, lab, range(1, n + 1))
    mids = nd.center_of_mass(255 - grey, lab, range(1, n + 1))
    names, at = list(LINES), np.array([y - TOP for y in LINES.values()])
    owner = np.full(n + 1, -1)
    edge = {*lab[:, -1], *lab[:, 0]}  # the panel's own border
    big = [i for i in range(1, n + 1) if size[i - 1] >= 30 and dark[i - 1] < 115 and i not in edge]
    far = nd.distance_transform_edt(~np.isin(lab, big))
    for i in range(1, n + 1):
        y, x = mids[i - 1]
        if i in big:
            owner[i] = int(np.abs(at - y).argmin())
        elif i not in edge and size[i - 1] >= 2 and dark[i - 1] < 158 and far[lab == i].min() <= (32 if dark[i - 1] < 100 else 14):
            owner[i] = int(np.abs(at - 4 - y).argmin())  # dots stand above the letters, points just below their middle
        for (py, px), name in PINS.items():  # tails and heads that the engraver's own breaks set adrift
            if owner[i] >= 0 and abs(y + TOP - py) <= 5 and abs(x + LEFT - px) <= 9:
                owner[i] = names.index(name) if name else -1
        if owner[i] >= 0 and "--parts" in sys.argv and i not in big:
            print(names[owner[i]], int(y + TOP), int(x + LEFT), int(size[i - 1]), int(dark[i - 1]))
    ink = np.clip((212 - grey) / 130, 0, 1)
    near = nd.grey_dilation(np.where(lab > 0, owner[lab] + 1, 0), size=(3, 3))  # the soft edge of each stroke
    out = {}
    for k, name in enumerate(names):
        layer = np.pad(np.where(near == k + 1, ink, 0), ((45, 45), (0, 0)))
        strip = layer[at[k]:at[k] + 90]
        cols = np.flatnonzero(strip.max(0) > 0.3)
        out[name] = strip[:, cols[0]:cols[-1] + 1]
    return out


def compose(strips: dict, rows: list[list[str]], pitch: int, gap: int) -> tuple[bytes, tuple[int, int]]:
    """Rows of strips, centred, as the opacity of a picture; the page gives the colour."""
    width = max(sum(strips[s].shape[1] for s in row) + gap * (len(row) - 1) for row in rows)
    sheet = np.zeros((90 + pitch * (len(rows) - 1), width))
    for r, row in enumerate(rows):
        x = (width - sum(strips[s].shape[1] for s in row) - gap * (len(row) - 1)) // 2
        for s in row:
            h, w = strips[s].shape
            drop = {"the": 9}.get(s, 0)  # THE is smaller: on the same foot as the words after it
            y = r * pitch + drop
            sheet[y:y + h, x:x + w] = np.maximum(sheet[y:y + h, x:x + w], strips[s][:sheet.shape[0] - y])
            x += w + gap
    used = np.flatnonzero(sheet.max(1) > 0.2)
    sheet = sheet[used[0]:used[-1] + 1]
    a = Image.fromarray((sheet * 255).astype("uint8")).resize((width * 2, sheet.shape[0] * 2), Image.LANCZOS)
    im = Image.new("LA", a.size, 0)
    im.putalpha(a)
    buf = io.BytesIO()
    im.save(buf, "PNG", optimize=True)
    return buf.getvalue(), sheet.shape


strips = lift(SITE / "assets" / "images" / "pg003.png")
head_png, head_box = compose(strips, [["the", "anatomy", "melancholy"]], 60, 30)
body_png, body_box = compose(strips, [["what", "symptomes"], ["three", "sections"], ["philos", "histor"],
                                      ["by", "democritus"], ["with", "to"], ["third", "augmented"], ["omne"]],
                             47, 18)

# ---------------------------------------------------------------- the words
S = '<span class="s">subſe<i class="ct">ct</i>ions</span>'
T = {"what": "What it is, With all the Kinds causes,", "symptomes": "symptomes, prognostickes, &amp; seuerall cures of it.",
     "three": "In three Partitions, with their severall", "sections": f'Se<i class="ct">ct</i>ions, members &amp; {S}.',
     "philos": "Philosophically, Medicinally,", "histor": "Historically, opened &amp; cut vp.",
     "with": "With a Satyricall Preface, Conducing", "to": "to the following Discourse.",
     "third": 'The thirde Edition, corre<i class="ct">ct</i>ed and', "augmented": "augmented by the Author.",
     "omne": '<span lang="la">Omne tulit pun<i class="ct">ct</i>um, qui miscuit vtile dulci.</span>'}
NAME = "The Anatomy of Melancholy"


def two(a: str, b: str) -> str:
    return f"{T[a]} {T[b]}"


verse = [T["what"], T["symptomes"], two("three", "sections"), two("philos", "histor"), "By Democritus Junior.",
         two("with", "to"), two("third", "augmented"), T["omne"]]
poem = f'<p class="fs-st-h">{NAME}</p><p class="fs-st-l">{"<br>".join(verse)}</p>'


def rows(*items: tuple[str, str]) -> str:
    return "".join(f'<p class="{c}">{t}</p>' for c, t in items)


ordered = rows(("cap", NAME), ("it", two("what", "symptomes")), ("ro", two("three", "sections")),
               ("it", two("philos", "histor")), ("by", "By <b>Democritus Junior.</b>"), ("it", two("with", "to")),
               ("it", two("third", "augmented")), ("it mo", T["omne"]))
leaves = ('<div class="leaf">' + rows(("the", "The"), ("cap c1", "Anatomy of"), ("cap c2", "Melancholy."), ("it", T["what"]),
                                      ("it", T["symptomes"]), ("ro", T["three"]), ("ro", T["sections"]))
          + '</div><div class="leaf">'
          + rows(("it", T["philos"]), ("it", T["histor"]), ("by1", "By."), ("dj", "Democritus Junior."), ("it", T["with"]),
                 ("it", T["to"]), ("it", T["third"]), ("it", T["augmented"]), ("it mo", T["omne"])) + "</div>")
column = rows(("cap", f"{NAME}."), ("it", T["what"]), ("it", T["symptomes"]), ("ro", T["three"]), ("ro", T["sections"]),
              ("it", T["philos"]), ("it", T["histor"]), ("dj", "<span>By</span> Democritus Junior."), ("it", T["with"]),
              ("it", T["to"]), ("it", T["third"]), ("it", T["augmented"]), ("it mo", T["omne"]))
joined = rows(("cap", f"{NAME}."), ("it", T["what"]), ("it", T["symptomes"]), ("ro", two("three", "sections")),
              ("it", two("philos", "histor")), ("dj", "<span>By</span> Democritus Junior."), ("it", T["with"]),
              ("it", T["to"]), ("it", T["third"]), ("it", T["augmented"]), ("it mo", T["omne"]))
plain = re.sub(r"<[^>]+>", "", " ".join(verse))
plate = f'<div role="img" aria-label="{NAME}. {plain}"><div class="pl pl-h"></div><div class="pl pl-b"></div></div>'

VARIANTS = [("A", "as a poem", poem), ("B", "the engraver’s order", ordered), ("C", "the engraver’s flourishes", poem),
            ("D", "line for line, on two leaves", leaves), ("E", "the engraver’s own letters", plate),
            ("F", "line for line, in one column", column),
            ("G", "one column, two pairs of lines joined", joined)]

# ---------------------------------------------------------------- the typeface with the flourishes the site leaves out
faces = ""
text = re.sub(r"<[^>]+>|&amp;", "&", " ".join(v for _, _, v in VARIANTS)) + NAME.upper()
for style, name in (("normal", "Roman"), ("italic", "Italic")):
    font = TTFont(FONTS / f"EBGaramond-{name}.ttf")
    o = subset.Options()
    o.layout_features = ["kern", "liga", "calt", "ccmp", "swsh", "dlig", "hlig", "ss01", "ss02", "ss03", "ss04", "ss05", "ss06", "ss07", "init", "fina"]
    o.flavor = "woff2"
    s = subset.Subsetter(o)
    s.populate(text=text)
    s.subset(font)
    font.flavor = "woff2"
    buf = io.BytesIO()
    font.save(buf)
    faces += (f'@font-face{{font-family:"Garamond Flourished";font-style:{style};font-weight:400 800;'
              f'src:url("{uri(buf.getvalue(), "font/woff2")}") format("woff2");}}\n')

STYLE = faces + f"""
.front .fs-panel[data-st="title"] {{ cursor: default; }}
.tp {{ --fl: "Garamond Flourished", var(--font-text); max-width: 100%; }} .tp[hidden] {{ display: none; }}
.tp p {{ margin: 0; text-indent: 0; }} .tp .ct {{ font-style: inherit; }} .tp .s {{ font-family: var(--fl); }}
/* B: the engraver's order: one axis, capitals for the title, upright letters for the plan of the book, a larger author */
.tp-B {{ width: 34.5em; text-align: center; line-height: 1.42; white-space: nowrap; }}
.tp-B .cap {{ text-transform: uppercase; letter-spacing: 0.13em; color: var(--accent); font-size: 1.2em; line-height: 1.5; }}
.tp-B .it {{ font-style: italic; }}
.tp-B .by {{ font-style: italic; line-height: 1.6; }} .tp-B .by b {{ font-weight: 400; font-size: 1.32em; letter-spacing: 0.03em; line-height: 1; }}
.tp-B .mo, .tp-D .mo {{ margin-top: 0.25em; }}
/* C: the poem's setting, in the engraver's hand: swash capitals, joined ct */
.tp-C .fs-st-l {{ font-family: var(--fl); font-feature-settings: "swsh"; }}
.tp-C .ct, .tp-D .ct {{ font-feature-settings: "swsh", "dlig"; }}
/* D: every line broken where the plate breaks it, laid on two leaves so that it stands no taller than a poem */
.tp-D {{ display: grid; grid-template-columns: auto auto; justify-content: start; width: max-content; font-family: var(--fl); font-size: 0.88em; line-height: 1.36; text-align: center; white-space: nowrap; }}
.tp-D .leaf {{ padding: 0 1.6em 0 0; }} .tp-D .leaf + .leaf {{ padding: 0 0 0 1.6em; border-left: 1px solid var(--rule); }}
.tp-D .it, .tp-D .dj, .tp-D .by1 {{ font-style: italic; font-feature-settings: "swsh"; }}
.tp-D :is(.the, .cap) {{ text-transform: uppercase; color: var(--accent); line-height: 1.12; letter-spacing: 0.07em; }}
.tp-D .the {{ font-size: 1.15em; }} .tp-D .c1 {{ font-size: 1.95em; }} .tp-D .c2 {{ font-size: 1.8em; margin-bottom: 0.22em; }}
.tp-D .dj {{ font-size: 1.42em; line-height: 1.12; letter-spacing: 0.02em; }} .tp-D .by1 {{ line-height: 1.15; }}
/* F: D's lines in a single column, the title on one line, set close to stand no taller than a poem; G: two pairs of
   lines joined, which leaves room for D's size of type */
:is(.tp-F, .tp-G) {{ width: max-content; font-family: var(--fl); text-align: center; white-space: nowrap; }}
.tp-F {{ font-size: 0.84em; line-height: 1.105; }} .tp-G {{ font-size: 0.88em; line-height: 1.24; }}
:is(.tp-F, .tp-G) :is(.it, .dj) {{ font-style: italic; font-feature-settings: "swsh"; }}
:is(.tp-F, .tp-G) .ct {{ font-feature-settings: "swsh", "dlig"; }}
:is(.tp-F, .tp-G) .cap {{ text-transform: uppercase; color: var(--accent); font-size: 1.25em; line-height: 1.3; letter-spacing: 0.1em; }}
:is(.tp-F, .tp-G) .dj {{ font-size: 1.3em; line-height: 1.15; letter-spacing: 0.02em; }} :is(.tp-F, .tp-G) .dj span {{ font-size: 0.77em; }}
:is(.tp-F, .tp-G) .mo {{ margin-top: 0.15em; }}
/* E: Le Blon's lettering, lifted from the plate and coloured by the page */
.tp-E {{ width: 34.5em; }}
.pl {{ -webkit-mask: var(--m) center / 100% 100% no-repeat; mask: var(--m) center / 100% 100% no-repeat; background: var(--ink); }}
.pl-h {{ --m: url("{uri(head_png, "image/png")}"); aspect-ratio: {head_box[1]} / {head_box[0]}; background: var(--accent); width: 84%; margin: 0 auto; }}
.pl-b {{ --m: url("{uri(body_png, "image/png")}"); aspect-ratio: {body_box[1]} / {body_box[0]}; margin-top: 0.35em; }}
/* the mock-up's switch */
.mock {{ position: fixed; top: 0.5rem; right: 0.8rem; z-index: 90; font-size: 0.85rem; color: var(--muted); }}
.mock button {{ font: inherit; color: inherit; background: none; border: 1px solid transparent; border-radius: 3px; padding: 0 0.45rem; cursor: pointer; }}
.mock button[aria-pressed="true"] {{ color: var(--accent); border-color: currentColor; }}
"""

# ---------------------------------------------------------------- the page
html = (SITE / "index.html").read_text(encoding="utf-8")
assets = SITE / "assets"
zone = re.search(r'<span class="fs-title" aria-hidden="true" style="([^"]*)"></span>', html)
if not zone:
    raise SystemExit("the page has changed: no title panel")
# a panel like its neighbours, but not a link: the script shows its words and has nothing to magnify
html = html.replace(zone.group(0), f'<span class="fs-panel" data-st="title" style="{zone.group(1)}"></span>')
sets = "".join(f'<div class="tp tp-{k}"{"" if k == "A" else " hidden"}>{v}</div>' for k, _, v in VARIANTS)
html = sub(r'(?=</div>\s*<div class="front-foot">)',
           f'<div class="fs-st" data-st="title" hidden><div class="fs-st-main">{sets}</div></div>', html)

# one file that opens by itself: style, script, type and engraving inside it; no visit counter
fonts = re.sub(r'url\("(fonts/[^"]+)"\)', lambda m: f'url("{uri((assets / m.group(1)).read_bytes(), "font/woff2")}")',
               (assets / "fonts.css").read_text(encoding="utf-8"))
css = fonts + (assets / "edition.css").read_text(encoding="utf-8") + STYLE
js = (assets / "edition.js").read_text(encoding="utf-8").replace("</script", "<\\/script")
html = sub(r"<script data-goatcounter.*?</script>", "", html)
html = sub(r'<link rel="manifest"[^>]*>', "", html)
html = sub(r'<link rel="icon"[^>]*>', "", html)
html = sub(r'<link rel="stylesheet" href="assets/fonts.css">', "", html)
html = sub(r'<link rel="stylesheet" href="assets/edition.css">', f"<style>{css}</style>", html)
html = sub(r'<script type="module" src="assets/edition.js"></script>', f'<script type="module">{js}</script>', html)
html = sub(r'src="assets/images/pg003.png"',
           f'src="{uri((assets / "images" / "pg003.png").read_bytes(), "image/png")}"', html)

buttons = "".join(f'<button type="button" data-v="{k}" title="{n}" aria-pressed="{"true" if k == "A" else "false"}">{k}</button>'
                  for k, n, _ in VARIANTS)
html = html.replace("</body>", f"""
<div class="mock" role="group" aria-label="Mock-up: the setting of the middle panel"><i>{VARIANTS[0][1]}</i> {buttons}</div>
<script>
// links stay put: there is no book behind this page
document.addEventListener("click", (ev) => {{ if (ev.target.closest("a[href]")) ev.preventDefault(); }});
for (const b of document.querySelectorAll(".mock button")) b.addEventListener("click", () => {{
  document.querySelectorAll(".mock button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
  document.querySelector(".mock i").textContent = b.title;
  document.querySelectorAll(".tp").forEach((d) => {{ d.hidden = !d.classList.contains("tp-" + b.dataset.v); }});
  document.querySelector('.fs-panel[data-st="title"]').dispatchEvent(new MouseEvent("mouseenter"));
}});
</script>
</body>""")
OUT.parent.mkdir(exist_ok=True)
OUT.write_text(html, encoding="utf-8")
print(OUT, f"{OUT.stat().st_size / 1e6:.1f} MB; lettering {len(head_png) + len(body_png)} bytes, {head_box}, {body_box}")
