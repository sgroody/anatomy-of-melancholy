"""The three views and the long pages laid out in parts (owner, 2026-12-29)."""

import re

from burton import paths
from burton.site import parts
from burton.site.book import Book, text_units
from burton.site.build import LEAVES, PARTS, SECTIONS, contents_html

SITE = paths.ROOT / "burton" / "site"


def page(n_paras: int, words: int) -> str:
    """An article like a chapter's: each paragraph with one marker, its margin items in the pool at the end."""
    ps = "".join(f'<p id="u-p{i}">{"word " * words}<a class="nref" href="#n{i}">{i}</a></p>\n' for i in range(n_paras))
    notes = "".join(f'<aside class="sidenote" id="n{i}">note {i}</aside>' for i in range(n_paras))
    return f'<article class="unit" id="u">{ps}{notes}</article>'


def text(html: str) -> str:
    return re.sub(r"<[^>]*>", "", html)


def test_a_short_page_is_left_as_it_was():
    body = page(10, 100)
    assert parts.split(body) == (body, 0)


def test_a_long_page_is_cut_at_paragraphs_and_loses_nothing():
    body = page(100, 100)
    out, n = parts.split(body)
    assert n >= 3
    assert out.count('class="part"') == n
    assert out.count('hidden="until-found"') == n - 1  # the first is open from the start
    assert sorted(re.findall(r'id="([^"]+)"', out)) == sorted(re.findall(r'id="([^"]+)"', body))
    words = [w for w in text(out).split() if w.startswith("word")]
    assert len(words) == 100 * 100
    for piece in re.split(r'(?=<div class="part")', out)[1:]:
        assert re.match(r'<div class="part"[^>]*>\s*<p ', piece)


def test_the_views_are_named_in_one_place():
    views = (SITE / "templates" / "views.html").read_text(encoding="utf-8")
    keys = re.findall(r'\("(\w+)", "([^"]+)"', views)
    assert [k for k, _ in keys] == ["full", "quiet", "print"]
    js = (SITE / "static" / "edition.js").read_text(encoding="utf-8")
    assert 'view: "full"' in js  # the annotated page stays the default
    for tpl in ("base", "tools", "options", "settings", "about", "home"):
        src = (SITE / "templates" / f"{tpl}.html").read_text(encoding="utf-8")
        for _, name in keys[1:2]:
            assert f">{name}<" not in src, f"{tpl}.html writes out a view's name"


def test_contents_lists_every_chapter_once_and_keeps_the_old_addresses():
    book = Book("public", text_units())
    html = contents_html(book, "../")
    for u in book.pages.values():
        if u.key in LEAVES or re.fullmatch(r"\d(\.\d+){3}", u.key):
            assert html.count(f'href="../{u.href}"') == 1, u.key
    for part in book.partitions:
        assert part.key in PARTS
        for sec in part.children:
            assert sec.key in SECTIONS
            assert f'<details class="ct-sec" id="toc-{sec.key}">' in html
            assert all(f'id="toc-{m.key}"' in html for m in sec.children)
    assert 'id="toc-front"' in html and 'id="toc-back"' in html


def test_the_quiet_view_shows_nothing_a_model_wrote():
    """Every ◇ in a chapter stands in something the quiet view leaves out, or on a translation (owner, 2026-12-29)."""
    js = (SITE / "static" / "edition.js").read_text(encoding="utf-8")
    left_out = re.search(r'sign\.closest\("([^"]+)"\)\?\.classList\.add\("by-model"\)', js).group(1).split(", ")
    css = (SITE / "static" / "edition.css").read_text(encoding="utf-8")
    assert ".quiet .by-model:not(.cx) { display: none !important; }" in css
    for kind in (".mn-gl", ".mn-ic", ".mn-note", ".mn-alt", ".mn-lit", ".sn-tr", ".cx"):
        assert kind in left_out


def test_about_names_each_kind_of_note_in_its_colour():
    about = (SITE / "templates" / "about.html").read_text(encoding="utf-8")
    for name, var in (("Gloss", "--k-gloss"), ("Explanation", "--k-expl"), ("Source", "--k-cite"),
                      ("Reference", "--k-cite"), ("Bible verse", "--k-bible"), ("Translation", "--la")):
        assert re.search(rf'kind\("\w+", "{name}", "{var}"\)', about), name
