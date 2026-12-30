"""Tests for UX & elucidation site upgrades (F1-F5, E1-E5, V2-V6)."""

import json
import re

from burton import paths
from burton.layers import djs, names_sweep, sweep_audit
from burton.site import glossary_page, gowland_notes, labyrinth, render, synopsis
from burton.site.book import Book, text_units


def test_glossary_page_collect_covers_all_sections():
    data = glossary_page.collect({"horace": {"id": "horace"}})
    assert len(data["medical"]) >= 15
    assert len(data["apothecary"]) >= 7
    assert any(part["sym"] for row in data["apothecary"] for part in row["forms_parts"])
    assert len(data["locators"]) >= 9
    assert len(data["formulae"]) >= 4
    hor = next(a for a in data["authorities"] if a["name"] == "Horace")
    assert hor["author_id"] == "horace"


def test_labyrinth_doorways_and_sortes_pool():
    book = Book("public", text_units())
    words = {u: 1200 for u in book.units}
    html_ = labyrinth.florilegium_list_html("", book.pages, words)
    assert 'href="2.2.3.1/"' in html_
    assert "~5 min" in html_
    pool = labyrinth.sortes_pool(book, words)
    keys = {entry["key"] for entry in pool}
    assert "3.2.3.1" in keys
    assert "table" not in keys
    assert "ad-librum-gowland" not in keys


def test_extract_signposts_strips_soft_hyphens_and_preserves_greek():
    sample = (
        '<span class="sidenote" id="u1-n1"><span class="sn-body">'
        '<span class="sn-n">a</span> <span class="sn-k" data-kind="note">note</span> '
        'Concerning <span class="fp" data-fid="u1-f1" data-lang="grc">'
        '<span class="fo" lang="grc">με\u00adλαγχολία</span>'
        '<span class="ft" role="note"><span class="sr-only">Translation from Greek: </span>'
        '<span class="ft-text">melancholy</span></span></span> and ancient writers.</span></span>'
        '<span class="sidenote sn-restored" id="u1-r1"><span class="sn-body">'
        '<span class="sn-n">b</span> <span class="sn-k" data-kind="note">note</span> '
        'Restored note must not appear as signpost.</span></span>'
        '<span class="sidenote" id="u1-n2"><span class="sn-body">'
        '<span class="sn-n">c</span> <span class="sn-k" data-kind="cites">cites</span> '
        'Galen cap. 3.'
        '</span></span>'
    )
    signs = synopsis.extract_signposts(sample)
    assert len(signs) == 1
    assert signs[0]["id"] == "u1-n1"
    assert "\u00ad" not in signs[0]["html"]
    assert "Translation from" not in signs[0]["html"]
    assert '<span lang="grc">μελαγχολία</span>' in signs[0]["html"]


def test_self_translation_literal_peek_is_v2h_and_v8_safe():
    from lxml import etree

    unit = "1.1.1.1"
    div = etree.parse(str(paths.TEXT / f"{unit}.xml")).getroot().find(".//{http://www.tei-c.org/ns/1.0}div")
    layer = json.loads((paths.LAYERS / "translations" / f"{unit}.json").read_text(encoding="utf-8"))
    djs_layer = json.loads((paths.LAYERS / "djs" / f"{unit}.json").read_text(encoding="utf-8"))
    cites = json.loads((paths.LAYERS / "citations" / f"{unit}.json").read_text(encoding="utf-8"))
    ic = json.loads((paths.LAYERS / "citations-inline" / f"{unit}.json").read_text(encoding="utf-8"))

    body_pub, _ = render.render_unit(
        div, unit, "public", layer, djs=djs_layer, cites=cites, inline_cites=ic,
    )
    # V2h invariant: ft-djs1927 and ft-gowland counts match layer expectations (literal uses ft-lit / mn-lit)
    expected_djs = sum(1 for k, r in djs_layer.items() if djs.shown(r, layer.get(k)))
    assert body_pub.count("ft-djs1927") == expected_djs
    assert 'data-resp="gowland"' not in body_pub
    assert "ft-lit" in body_pub or "mn-lit" in body_pub
    # Inline citation markers are button-role keyboard focusable
    for m in re.finditer(r'<span class="ic-m"[^>]*>', body_pub):
        assert 'tabindex="0"' in m.group(0)
        assert 'role="button"' in m.group(0)


def test_gowland_pointer_segment_matching_never_falls_back_to_unrelated_seg0():
    ens = gowland_notes.endnotes()
    segs_91 = gowland_notes.segments(ens["pre6_en_91"])
    # chh3_en_130 ("Indian gymnosophist") must match seg 2 ("Ethiopian Gymnosophists"), NOT seg 0 ("Seven Sages")
    assert gowland_notes.match_pointer_segments("Indian gymnosophist", segs_91) == [2]
    # Multi-lemma pointer matches all corresponding segments
    segs_240 = gowland_notes.segments(ens["pre6_en_240"])
    assert gowland_notes.match_pointer_segments("Parks, and Forests", segs_240) == [0, 1]
    # Unmatched multi-segment target returns [] instead of blindly guessing segment 0
    assert gowland_notes.match_pointer_segments("totally unrelated lemma", segs_91) == []


def test_3254_markers_outside_hidden_model_cites_hidden_and_obscure_names_underlined():
    from lxml import etree
    from lxml import html as lhtml

    from burton.site import names

    unit = "3.2.5.4"
    div = etree.parse(str(paths.TEXT / f"{unit}.xml")).getroot().find(".//{http://www.tei-c.org/ns/1.0}div")
    layer = json.loads((paths.LAYERS / "translations" / f"{unit}.json").read_text(encoding="utf-8"))
    cites = json.loads((paths.LAYERS / "citations" / f"{unit}.json").read_text(encoding="utf-8"))
    ic = json.loads((paths.LAYERS / "citations-inline" / f"{unit}.json").read_text(encoding="utf-8"))
    withheld = {i.split(":", 1)[1] for i in sweep_audit.withheld("cites")}
    icm_path = paths.LAYERS / "citations-inline-model" / f"{unit}.json"
    icm = {k: v for k, v in json.loads(icm_path.read_text(encoding="utf-8")).items() if k not in withheld}
    name_rx, name_ids, author_info = names.index()
    obscure_rx, obscure_info = names_sweep.reader_index()
    gw_entries = gowland_notes.entries(unit, {})
    body, _ = render.render_unit(
        div, unit, "private", layer, cites=cites, inline_cites=ic, inline_cites_model=icm,
        gowland_entries=gw_entries, names=name_rx, name_ids=name_ids, author_info=author_info,
        name_extra=(obscure_rx.get(unit), obscure_info),
    )
    tree = lhtml.fromstring(body)
    # 1. chh3_en_130 displays Gymnosophists, never Seven Sages
    gym_card = tree.xpath('//*[@id="gw-chh3_en_130-0"]')[0].text_content()
    assert "gymnosophist" in gym_card.lower()
    assert "Seven Sages" not in gym_card
    # 2. No Gowland mref sits inside a hidden gowland-tr or cx-b span
    bad = tree.xpath(
        '//*[contains(@class, "gowland-tr") or contains(@class, "cx-b")]//span[contains(@class, "mref")]'
    )
    assert bad == []
    # 3. Model inline citations keep author name visible and tuck locators into .cx-b
    p1 = tree.xpath('//p[@id="3.2.5.4-p1"]')[0]
    p1_html = lhtml.tostring(p1, encoding="unicode")
    assert "Baptista Codronchus" in p1_html
    cxb_joined = "".join(el.text_content() for el in p1.xpath('.//span[contains(@class, "cx-b")]'))
    assert "lib. 3 cap. 6 de morb. ven., Malleus malef. cap. 6" in cxb_joined
    assert "cent. 3. 30" in cxb_joined
    assert "pag. 87" in cxb_joined
    # 4. Obscure names identified elsewhere in the book are underlined here too
    underlined = {el.text_content() for el in tree.xpath('//a[contains(@class, "nm-x")]')}
    for expected in ("Baptista Codronchus", "Mizaldus", "Baptista Porta", "Lobelius", "Matthiolus"):
        assert expected in underlined


def test_authors_template_puts_provenance_below_table_and_ribbon_uses_svg():
    tpl = (paths.ROOT / "burton" / "site" / "templates" / "authors.html").read_text(encoding="utf-8")
    assert tpl.index('<table class="counts author-index">') < tpl.index('<footer class="authors-meta"')
    assert "Wikidata (CC0)" in tpl
    assert "machine draft" in tpl
    ejs = (paths.ROOT / "burton" / "site" / "static" / "edition.js").read_text(encoding="utf-8")
    assert '"Silk ribbon: "' not in ejs
    assert "ic-ribbon" in ejs


def test_r10_ab_picks_templates_and_glossary_chips():
    from burton.site import build as build_mod
    from burton.site import frontispiece

    # AB-1 A: unified locus pill before Contents in base.html + unit badge in branch_html
    base_tpl = (paths.ROOT / "burton" / "site" / "templates" / "base.html").read_text(encoding="utf-8")
    assert base_tpl.index("{{ place or") < base_tpl.index('class="toc-panel"')
    assert 'class="chapter-hairline"' in base_tpl
    back = synopsis.back_links(["p1"], ["1.1.1.1"])
    unit, (part, nid) = next(iter(back.items()))
    badge = synopsis.branch_html(unit, part, nid, "../", {"1.1.1.1": "Man's Excellency"})
    assert '<span class="sb-uid">1.1.1.1</span>' in badge
    assert 'class="sb-step syn-node"' in badge

    # AB-2 B & front-page title panel (owner, 2026-12-29: choice A, as engraved, no click, no zoom)
    stz = frontispiece.stanzas_html(None, "point at a panel to change")
    assert "fs-st-hint" in stz
    assert "fs-st-side" not in stz
    assert 'data-st="title"' in stz
    assert "symptomes, prognostickes, &amp; seuerall cures of it." in stz
    assert "subſections." in stz
    assert '<span lang="la">Omne tulit punctum, qui miscuit vtile dulci.</span>' in stz
    fig = frontispiece.figure_html("assets/images/pg003.png", "Frontispiece", 1151, 1900, "argument/",
                                   here=False, caption=None, title_panel=True)
    assert '<span class="fs-panel" data-st="title"' in fig
    assert "fs-title" not in fig and "--zs:" not in fig
    ejs = (paths.ROOT / "burton" / "site" / "static" / "edition.js").read_text(encoding="utf-8")
    assert "fs-zoomed" not in ejs and "fs-title" not in ejs

    # The front page is one way in (owner, 2026-12-28); the rest is on the contents page, the praise in About
    tpls = paths.ROOT / "burton" / "site" / "templates"
    home_tpl = (tpls / "home.html").read_text(encoding="utf-8")
    assert "from Samuel Johnson to Jorge Luis Borges" in home_tpl
    assert home_tpl.index('class="front-intro"') < home_tpl.index("front-enter") < home_tpl.index('class="front-foot"')
    for gone in ("Florilegium", "fi-part", "front-syn", "fb-q"):
        assert gone not in home_tpl
    for link in ('href="contents/"', 'href="contents/#synopses"', 'href="contents/#passages"', 'href="about/"',
                 ):
        assert link in home_tpl
    assert "You begin at Burton" not in home_tpl  # owner, 2026-12-29: "I don't think it works"
    contents_tpl = (tpls / "contents.html").read_text(encoding="utf-8")
    # the book itself first (owner, 2026-12-29); the saved-place ribbon looks for .contents-all > nav
    assert contents_tpl.index('id="whole"') < contents_tpl.index('id="passages"') < contents_tpl.index('id="synopses"')
    assert '<div class="contents-all" id="whole"><nav' in contents_tpl
    about_praise = (tpls / "about.html").read_text(encoding="utf-8")
    assert "Nicholas Lezard" in about_praise and "Thomas Fuller" in about_praise
    assert '<a href="{{ root }}authors/">Sources</a>' in base_tpl
    assert '<a href="{{ root }}table/">Index</a>' in base_tpl
    css = (paths.ROOT / "burton" / "site" / "static" / "edition.css").read_text(encoding="utf-8")
    assert "--k-gloss: #1f6657;" in css
    assert "--k-gloss: #7ecab8;" in css
    assert "#a04f00" not in css
    assert "#e2b45c" not in css
    assert "grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr)" in css
    assert ".chapter-hairline { position: fixed;" in css
    book = Book("public", text_units())
    toc = build_mod.toc_html(book, "", None, ids=False)
    assert "Open at a venture" not in toc
    assert "Florilegium" not in toc

    # The options in three tabs (owner, 2026-12-28)
    opt_tpl = (paths.ROOT / "burton" / "site" / "templates" / "options.html").read_text(encoding="utf-8")
    for ctrl in ('name="spacing"', 'name="nOwn"', 'name="hairline"'):
        assert ctrl in opt_tpl
    for gone in ("calm", "cleanProse", "textonly", "cites", "gowland"):  # the views do their work (2026-12-29)
        assert f'name="{gone}"' not in opt_tpl
    assert opt_tpl.count('role="tab"') == 3 and opt_tpl.count('role="tabpanel"') == 3

    # About: no text of Gowland's shown as an example
    about_tpl = (paths.ROOT / "burton" / "site" / "templates" / "about.html").read_text(encoding="utf-8")
    assert 'data-resp="gowland"' not in about_tpl
    assert "calm Tufte" not in about_tpl

    # AB-9 S3: Glossary chips exclude overly generic words and include humoral terms + apothecary signs
    chips = glossary_page.chips_data()
    heads = {c["head"] for c in chips}
    assert "per consensum" in heads
    assert "atra bilis" in heads
    assert "℞" in heads
    # readers never see the notes that instruct the translator
    shown = " ".join(c["note"] for c in chips)
    assert "do not modernise" not in shown and "in the note" not in shown
    assert all("melancholy" not in c["forms"] for c in chips)


def test_gowland_embedded_cross_note_refs_render_clickable_popups_and_no_public_leak():
    from lxml import etree

    unit = "2.2.3.1"
    div = etree.parse(str(paths.TEXT / f"{unit}.xml")).getroot().find(".//{http://www.tei-c.org/ns/1.0}div")
    layer = json.loads((paths.LAYERS / "translations" / f"{unit}.json").read_text(encoding="utf-8"))
    gw_entries = gowland_notes.entries(unit, {})
    body_priv, _ = render.render_unit(div, unit, "private", layer, gowland_entries=gw_entries)
    assert 'class="gw-ref"' in body_priv
    assert 'class="gw-refs-data"' in body_priv
    m = re.search(r'<script type="application/json" class="gw-refs-data"[^>]*>(.*?)</script>', body_priv)
    assert m is not None
    refs_data = json.loads(m.group(1))
    elias = next((v for v in refs_data.values() if "350" in v["cite"] and "DJR" in v["cite"]), None)
    assert elias is not None
    assert len(elias["items"]) == 1
    assert "Elias Artifex" in elias["items"][0]["text"]
    assert elias["href"].startswith("../djr/#")

    body_pub, _ = render.render_unit(div, unit, "public", layer, gowland_entries=None)
    assert "gw-ref" not in body_pub
    assert 'data-resp="gowland"' not in body_pub
