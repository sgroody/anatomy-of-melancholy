"""Make the quiet "Read" trial page (2026-12-29): one chapter, in one file that opens with a double-click.

    uv run python trials/quiet-read/make.py [output file]

It takes the built private page of 3.2.3.1 (site/private, from `burton build --all --profile private`), the edition's
current script and styles, and read.js, read.css and strip.js from this folder, and puts them in a single HTML file with
its fonts and pictures. Nothing in burton/ or site/ is changed. Links to other pages go to the live site.

The output holds Gowland's text, so it stays on this computer: it is written outside the repository by default.
"""

from __future__ import annotations

import base64
import mimetypes
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
SITE = REPO / "site" / "private"
STATIC = REPO / "burton" / "site" / "static"
UNIT = "3.2.3.1"
LIVE = "https://melancholy.ink/"
OUT = Path.home() / "Projects" / "Melancholy Read Trial" / "Love-Melancholy, Read trial.html"


def data_uri(path: Path) -> str:
    kind = "font/woff2" if path.suffix == ".woff2" else mimetypes.guess_type(path.name)[0]
    return f"data:{kind};base64,{base64.b64encode(path.read_bytes()).decode()}"


def swap(text: str, old: str, new: str, times: int = 1) -> str:
    """Replace exactly `times` places, or stop: the edition's file has changed since this was written."""
    if text.count(old) != times:
        raise SystemExit(f"expected {times} of {old!r}, found {text.count(old)}")
    return text.replace(old, new)


def script() -> str:
    js = (STATIC / "edition.js").read_text("utf-8")
    js = swap(js, 'const root = new URL("..", import.meta.url);', f'const root = new URL("{LIVE}");')
    # the side panel shows pages from the live site
    js = swap(js, "dest.origin !== location.origin", "dest.origin !== root.origin", 2)
    terms = data_uri(SITE / "assets" / "glossary-terms.json")
    js = swap(js, 'new URL("assets/glossary-terms.json", root)', f'"{terms}"')
    js = swap(js, 'if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {', "if (false) {")
    js = "\n".join([js, (HERE / "read.js").read_text("utf-8"), (HERE / "strip.js").read_text("utf-8")])
    return js.replace("</script", "<\\/script")


def styles() -> str:
    assets = SITE / "assets"
    fonts = re.sub(r'url\("(fonts/[^"]+)"\)', lambda m: f'url("{data_uri(assets / m[1])}")',
                   (assets / "fonts.css").read_text("utf-8"))
    return "\n".join([fonts, (STATIC / "edition.css").read_text("utf-8"), (HERE / "read.css").read_text("utf-8")])


def page() -> str:
    h = (SITE / UNIT / "index.html").read_text("utf-8")
    h = re.sub(r'<link rel="(?:stylesheet|manifest)"[^>]*>\s*', "", h)
    h = re.sub(r"<script[^>]*goatcounter[^>]*>\s*</script>\s*", "", h)  # a trial is not a visit
    h, n = re.subn(r'<script type="module" src="\.\./assets/edition\.js"></script>\s*', "", h)
    if n != 1:
        raise SystemExit("the page no longer loads edition.js as it did")
    h = re.sub(r'((?:src|href)=")\.\./(assets/[^"]+)"', lambda m: f'{m[1]}{data_uri(SITE / m[2])}"', h)
    h = h.replace(f'"../{UNIT}/#', '"#')
    h = re.sub(r'(href=\\?")\.\./', rf"\g<1>{LIVE}", h)
    h = re.sub(r'(action=")\.\./', rf"\g<1>{LIVE}", h)
    h = re.sub(r'("href": ?")\.\./', rf"\g<1>{LIVE}", h)
    h = re.sub(r"<title>[^<]*</title>", "<title>Read trial: Symptoms of Love-Melancholy</title>", h, count=1)
    h = h.replace("</head>", f"<style>\n{styles()}\n</style>\n</head>", 1)
    head, _, tail = h.rpartition("</body>")
    return f'{head}<script type="module">\n{script()}\n</script>\n</body>{tail}'


def main() -> None:
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else OUT
    out.parent.mkdir(parents=True, exist_ok=True)
    h = page()
    out.write_text(h, "utf-8", newline="\n")
    left = sorted(set(re.findall(r'(?:src|href|action)="(\.\.?/[^"]*)"', h)))
    print(f"{out}\n{len(h.encode()) / 1e6:.1f} MB; local paths left: {left[:5]}")


if __name__ == "__main__":
    main()
