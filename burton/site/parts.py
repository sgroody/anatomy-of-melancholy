"""A long page in parts (owner, 2026-12-29: "keep it all like it's seemingly on one page but don't actually load the
bottom n pages-worth of content until you've scrolled closer").

The preface is one chapter of 43,700 words with some 1,400 margin items, and a browser lays all of it out before it can
place the first note. So a page over `LONG` words is wrapped in parts of about `TARGET` words, each beginning at one of
Burton's own new paragraphs and holding its own margin items. Every part but the first is `hidden="until-found"`: the
whole text is in the page (for searching it, for reading it offline and without script), and the browser leaves it alone
until edition.js opens it, just before the reader gets there. Nothing on the page says so, and no text or id changes.

Only tags are added and margin items moved: the text between the tags is not touched.
"""

from __future__ import annotations

import re
from html.parser import HTMLParser

LONG = 6000  # words: shorter pages are laid out at once
TARGET = 2500  # words in a part, about five screens on a desktop
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}
# not part of the running text, so not counted when a part's height is guessed
ASIDE = {"sidenote", "ft", "ftr", "cx-b", "gowland-tr", "gowland-verse", "sr-only", "mn"}
POOL = '<div class="mn-pool">'


class _Blocks(HTMLParser):
    """The children of the element the text starts with: where each begins, what it is, and its words."""

    def __init__(self, text: str):
        super().__init__(convert_charrefs=False)
        self.depth, self.blocks, self.aside = 0, [], None
        self.lines = [0]
        for m in re.finditer("\n", text):
            self.lines.append(m.end())
        self.feed(text)
        self.close()

    def _at(self) -> int:
        line, col = self.getpos()
        return self.lines[line - 1] + col

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        cls = set((a.get("class") or "").split())
        if self.depth == 1:
            self.blocks.append({"at": self._at(), "tag": tag, "cls": cls, "id": a.get("id"), "words": 0})
        if tag in VOID:
            return
        self.depth += 1
        if self.aside is None and (cls & ASIDE or tag == "script"):
            self.aside = self.depth

    def handle_startendtag(self, tag, attrs):
        if self.depth == 1:
            self.blocks.append({"at": self._at(), "tag": tag, "cls": set(), "id": None, "words": 0})

    def handle_endtag(self, tag):
        if tag in VOID:
            return
        if self.aside == self.depth:
            self.aside = None
        self.depth -= 1
        if self.depth == 0:
            self.end = self._at()

    def handle_data(self, data):
        if self.aside is None and self.blocks:
            self.blocks[-1]["words"] += len(data.split())


def _starts_paragraph(b: dict) -> bool:
    """One of Burton's new paragraphs, not a line that runs on after a quotation, nor a heading."""
    return b["tag"] == "p" and "no_indent" not in b["cls"] and not any("head" in c for c in b["cls"])


def split(body: str) -> tuple[str, int]:
    """The page's article with its parts marked, and how many there are (0: left as it was)."""
    start = body.find('<article class="unit"')
    if start < 0:
        return body, 0
    text = body[start:]
    p = _Blocks(text)
    tail = next((i for i, b in enumerate(p.blocks) if b["tag"] == "script" or "mn-pool" in b["cls"]), len(p.blocks))
    blocks = p.blocks[:tail]
    total = sum(b["words"] for b in blocks)
    if total < LONG:
        return body, 0
    cuts, words, left = [0], 0, total
    for i, b in enumerate(blocks):
        if words >= TARGET and left >= TARGET / 2 and _starts_paragraph(b):
            cuts.append(i)
            words = 0
        words += b["words"]
        left -= b["words"]
    if len(cuts) < 2:
        return body, 0
    first = blocks[0]["at"]
    after = p.blocks[tail]["at"] if tail < len(p.blocks) else p.end
    bounds = [(blocks[i]["at"], blocks[cuts[n + 1]]["at"] if n + 1 < len(cuts) else after,
               sum(b["words"] for b in blocks[i:cuts[n + 1] if n + 1 < len(cuts) else None]))
              for n, i in enumerate(cuts)]

    # each margin item goes with the part its words are in
    rest = text[after:p.end]
    pools: list[list[str]] = [[] for _ in cuts]
    at = rest.find(POOL)
    if at >= 0:
        close = rest.rfind("</div>")
        pool = rest[at:close + len("</div>")]
        items = _Blocks(pool)
        ends = [b["at"] for b in items.blocks[1:]] + [items.end]
        where = {m.group(1): m.start() for m in reversed(list(re.finditer(r'data-for="([^"]+)"', text[:after])))}
        n = 0
        for b, e in zip(items.blocks, ends, strict=True):
            pos = where.get(b["id"])
            if pos is not None:
                n = next(k for k, (s, f, _) in enumerate(bounds) if s <= pos < f)
            pools[n].append(pool[b["at"]:e])
        rest = rest[:at] + rest[close + len("</div>"):]

    out = [text[:first]]
    for n, (s, e, w) in enumerate(bounds):
        off = f' hidden="until-found" style="--w:{w}"' if n else ""
        items = f'{POOL}{"".join(pools[n])}</div>\n' if pools[n] else ""
        out.append(f'<div class="part"{off}>\n{text[s:e]}{items}</div>\n')
    out += [rest, text[p.end:]]
    return body[:start] + "".join(out), len(cuts)
