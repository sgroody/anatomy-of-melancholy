// ================================================================ TRIAL ONLY: the quiet "Read" page (2026-12-29)
// make.py puts this after a copy of the edition's own script, in the same module, so it can use that script's functions.
// The edition's files are not changed. Study is the reader as it stands; Read is the same page with less showing:
//   beside the text   Burton's own notes; a translation where he gives no English, or only part of it
//   in the text       one faint mark, always the same, on words with something to say
//   on a click        everything about those words, in one card beside them
const inWords = (n) => n.closest(".sidenote, .mn");
const fpOf = (n) => document.querySelector(`.fp[data-fid="${CSS.escape(n.id.replace(/^mt-/, ""))}"]`);
const quietSet = new Set(markerPairs.map(([, n]) => n).filter((n) => n.classList.contains("mn") &&
  !(n.classList.contains("mn-tr") && !fpOf(n)?.matches(".st-full, .st-paraphrase"))));
const allPairs = markerPairs.slice();
const loudPairs = allPairs.filter(([, n]) => !quietSet.has(n));
for (const n of quietSet) n.classList.add("rd-quiet");
for (const [, n] of loudPairs) if (n.classList.contains("mn-tr")) fpOf(n)?.classList.add("rd-has");
let reading = false;

// what the reading options switch off is off here too; the extra glosses of old words are not marked unless they are
// switched on, but a click on such a word still answers
const allowed = (n) => !body.classList.contains("text-only") && !body.classList.contains(`no-${noteSource(n)}`);
const extraGloss = (n) => n.classList.contains("mn-gl") && !body.classList.contains("show-glosses");

// ---------------------------------------------------------------- the one faint mark
// Every name keeps its card, but only its first mention in the chapter is marked. A passage Burton translates himself
// in full is not marked: the page already says what it means.
const firstNames = (() => {
  const seen = new Set(), out = [];
  for (const a of article.querySelectorAll("a.nm")) {
    if (inWords(a)) continue;
    const k = a.dataset.author ? `a:${a.dataset.author}` : `n:${a.dataset.name}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(a);
  }
  return out;
})();
const markedItems = () => [...quietSet].filter((n) => allowed(n) && !extraGloss(n) && !n.classList.contains("mn-own"));
// a stretch of Burton's words, without the notes that stand inside it in the page's code
function onlyText(range, skip = SKIP) {
  const root0 = range.commonAncestorContainer;
  if (root0.nodeType === 3) return [range];
  const w = document.createTreeWalker(root0, NodeFilter.SHOW_TEXT, { acceptNode: (n) => !range.intersectsNode(n) || !n.data.trim() ||
    n.parentElement.closest(skip) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
  const out = [];
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const r = document.createRange();
    r.setStart(n, n === range.startContainer ? range.startOffset : 0);
    r.setEnd(n, n === range.endContainer ? range.endOffset : n.length);
    if (!r.collapsed) out.push(r);
  }
  return out;
}
// Burton's citations in his own sentence stand in it as he wrote them, and the card writes them out. Such a note is on all
// of the citation, from its first word to the § that Study puts there.
const citeWords = new Map();
for (const sign of article.querySelectorAll(".ic-m[data-for]")) {
  const item = document.getElementById(sign.dataset.for), from = item && markerByNote.get(item);
  if (!from) continue;
  const r = document.createRange();
  r.setStartAfter(from);
  r.setEndBefore(sign);
  if (r.collapsed || !r.toString().trim()) { // nothing of it but what Study takes out of the line
    const signs = [...blockOf(sign).querySelectorAll(".ic-m[data-for]")], before = signs[signs.indexOf(sign) - 1];
    const first = [...blockOf(sign).querySelectorAll(".cx-b")].find((c) => !c.closest(".cx") &&
      (!before || before.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING));
    if (!first || !(first.compareDocumentPosition(sign) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
    r.setStartBefore(first);
  }
  citeWords.set(item, r);
}
const wordsOf = (n) => citeWords.get(n) || spans.get(n);
const markCache = new Map(); // note -> its words, as drawn
const drawn = (n) => {
  if (!markCache.has(n)) markCache.set(n, wordsOf(n) ? onlyText(wordsOf(n), citeWords.has(n) ? SKIP.replace(", .cx-b", "") : SKIP) : []);
  return markCache.get(n);
};
let marksAt = 0;
function drawMarks() {
  if (!canHighlight || !html.dataset.rdReady) return;
  if (!reading || body.classList.contains("text-only")) { CSS.highlights.delete("rd-marks"); return; }
  const ranges = firstNames.map((a) => { const r = document.createRange(); r.selectNodeContents(a); return r; });
  for (const n of markedItems()) ranges.push(...drawn(n));
  if (!isWide()) for (const [, n] of loudPairs) if (n.classList.contains("mn-tr")) ranges.push(...drawn(n));
  CSS.highlights.set("rd-marks", new Highlight(...ranges));
}
function findWords() { // where each note's words are, a little at a time so the page never stalls
  const t0 = performance.now();
  while (marksAt < allPairs.length && performance.now() - t0 < 12) getSpan(allPairs[marksAt++][1]);
  if (marksAt < allPairs.length) setTimeout(findWords, 0);
  else { html.dataset.rdReady = "1"; drawMarks(); }
}
new MutationObserver(drawMarks).observe(body, { attributes: true, attributeFilter: ["class"] });

// ---------------------------------------------------------------- the card
let card = null, cardFor = null;
function closeCard(refocus) {
  if (!card) return;
  card.remove();
  card = null;
  light(pinned);
  if (refocus) cardFor?.focus?.({ preventScroll: true });
  cardFor = null;
}
function readItem(item) {
  const parts = sheetItem(item);
  if (isWide() && parts.length > 1) parts.shift(); // the original is lit in the line above
  return parts;
}
async function showCard({ items = [], name = null, extra = [], rect, from = null }) {
  const parts = [];
  // who someone is, once: Gowland's identification if there is one, else the edition's
  const known = name && items.some((n) => n.dataset.kind === "identity");
  if (name && !(known && name.classList.contains("nm-x"))) {
    const who = await windowFor(name);
    if (who) {
      const box = el("div", "rd-who");
      box.append(who);
      if (known) box.querySelectorAll(".pw-t, .pw-h").forEach((x) => x.remove());
      parts.push([box, known]);
    }
  }
  const notes = items.flatMap(readItem);
  const kids = [...parts.filter(([, last]) => !last).map(([b]) => b), ...notes, ...extra, ...parts.filter(([, last]) => last).map(([b]) => b)];
  if (!kids.length) return false;
  closeCard(false);
  closeFrom(0);
  closeNote(false);
  card = el("div", "note-sheet rd-card");
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-label", "About these words");
  card.tabIndex = -1;
  const x = el("button", "rd-x", "×");
  x.type = "button";
  x.setAttribute("aria-label", "Close");
  x.addEventListener("click", () => closeCard(true));
  card.append(...kids, x);
  document.body.append(card);
  cardFor = from;
  light(items);
  if (isWide()) {
    const w = card.offsetWidth, h = card.offsetHeight;
    const below = rect.bottom + 8 + h < innerHeight - 56 || rect.top < h + 16;
    card.style.left = `${Math.max(16, Math.min(rect.left - 14, innerWidth - w - 16)) + scrollX}px`;
    card.style.top = `${(below ? rect.bottom + 7 : rect.top - h - 7) + scrollY}px`;
  } else {
    const under = rect.bottom + 14 - card.getBoundingClientRect().top; // the words tapped stay in sight
    if (under > 0) window.scrollBy({ top: under, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
  card.focus({ preventScroll: true });
  document.dispatchEvent(new CustomEvent("rd-card"));
  return true;
}
// everything on the words at a point, the narrowest first, and the line of the words it is on
function wordsAt(ev) {
  const pos = document.caretPositionFromPoint?.(ev.clientX, ev.clientY);
  const old = pos ? null : document.caretRangeFromPoint?.(ev.clientX, ev.clientY);
  const node = pos ? pos.offsetNode : old?.startContainer, off = pos ? pos.offset : old?.startOffset;
  if (!node) return [];
  const on = (r) => [...r.getClientRects()].find((c) => ev.clientX >= c.left - 2 && ev.clientX <= c.right + 2 &&
    ev.clientY >= c.top - 3 && ev.clientY <= c.bottom + 3);
  const found = [];
  for (const [, item] of allPairs) {
    const r = wordsOf(item);
    if (!r) continue;
    try { if (!r.isPointInRange(node, off)) continue; } catch { continue; }
    const c = on(r);
    if (c) found.push({ item, size: r.toString().length, rect: c });
  }
  for (let s = ev.target.closest?.(".burton-tr[data-for]"); s; s = s.parentElement.closest(".burton-tr[data-for]")) {
    const item = document.getElementById(`mt-${s.dataset.for}`);
    if (item && !found.some((f) => f.item === item)) {
      found.push({ item, size: s.textContent.length, rect: [...s.getClientRects()].find((c) => ev.clientY >= c.top - 3 && ev.clientY <= c.bottom + 3) || s.getBoundingClientRect() });
    }
  }
  return found.sort((a, b) => a.size - b.size);
}
const wants = (n) => allowed(n) && (quietSet.has(n) || !isWide()); // what is already in the margin is not said twice
document.addEventListener("click", (ev) => {
  if (!reading || body.classList.contains("text-only") || ev.button || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
  const t = ev.target;
  if (t.closest?.(".rd-card .pw-peek")) { setTimeout(() => closeCard(false)); return; }
  if (t.closest?.(".rd-card, .pw, .side-peek")) return;
  if (!article.contains(t)) { closeCard(false); return; }
  const stop = () => { ev.preventDefault(); ev.stopPropagation(); };
  const name = t.closest("a.nm");
  const verse = isWide() && !name && t.closest(".sidenote")?.querySelector(".sn-bible");
  if (verse && t.closest(".cx-e, .cx")) {
    stop();
    const c = verse.cloneNode(true);
    c.classList.add("rd-verse");
    c.querySelectorAll(".kjv-more").forEach((b) => b.remove());
    c.querySelector(".kjv")?.classList.remove("fold");
    showCard({ extra: [el("p", "pw-h", t.closest(".sidenote").querySelector(".cx-e").textContent.replace(/\.$/, "")), c],
      rect: t.getBoundingClientRect(), from: null });
    return;
  }
  if (!name && (inWords(t) || t.closest("a, button, summary, .prov"))) { closeCard(false); return; }
  if (getSelection().toString()) return;
  const inNote = name && inWords(name);
  const hits = inNote || (name && ev.detail === 0) ? [] : wordsAt(ev);
  let items = hits.map((h) => h.item).filter(wants);
  if (name && ev.detail === 0 && !inNote) items = itemsOn(name); // from the keyboard
  if (!name && !items.length) { closeCard(false); return; } // Burton's margin notes light as they do in Study
  stop();
  if (name && cardFor === name) { closeCard(false); return; }
  showCard({ items, name, rect: name ? name.getBoundingClientRect() : hits.find((h) => h.item === items[0]).rect, from: name });
}, true);
function itemsOn(a) {
  const r = document.createRange();
  r.selectNodeContents(a);
  return allPairs.map(([, n]) => n).filter((n) => wants(n) && wordsOf(n) &&
    wordsOf(n).compareBoundaryPoints(Range.END_TO_START, r) < 0 && wordsOf(n).compareBoundaryPoints(Range.START_TO_END, r) > 0);
}
document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && card && !pops.length) { ev.stopPropagation(); closeCard(true); }
}, true);
window.addEventListener("resize", () => closeCard(false));

// ---------------------------------------------------------------- the edition's own functions, while reading
// eslint-disable-next-line no-func-assign
updateNarrowCues = ((base) => () => { if (reading) { CSS.highlights?.delete("gw-cues"); drawMarks(); } else base(); })(updateNarrowCues);
// names open on a click, not when the pointer passes over them
openWindow = ((base) => (trig, lock) => {
  if (!reading || !trig.matches("a.nm") || !article.contains(trig)) return base(trig, lock);
  if (lock) return showCard({ items: inWords(trig) ? [] : itemsOn(trig), name: trig, rect: trig.getBoundingClientRect(), from: trig });
  return undefined;
})(openWindow);
light = ((base) => (items) => {
  if (card && !items) return undefined; // the words stay lit while their card is open
  article.classList.toggle("rd-can", reading && [items].flat().some((n) => n && quietSet.has(n)));
  return base(items);
})(light);

function setReading(on) {
  if (on === reading && html.dataset.rd) return;
  closeCard(false);
  closeFrom(0);
  if (pinned) pin(pinned);
  const snap = html.dataset.rd ? topAnchor() : null; // the line being read stays where it is
  reading = on;
  html.dataset.rd = on ? "read" : "study";
  body.classList.toggle("read", on);
  markerPairs.splice(0, markerPairs.length, ...(on ? loudPairs : allPairs));
  if (snap) {
    window.scrollBy(0, snap.el.getBoundingClientRect().top - snap.top);
    pendingAnchor = snap;
  }
  scheduleLayout();
  updateNarrowCues();
  drawMarks();
}
setTimeout(findWords, 300);

// links to the rest of the edition open the live site in a new tab, so the trial page stays where it is
document.addEventListener("click", (ev) => {
  const a = ev.target.closest?.("a[href]");
  if (a && !a.closest(".sp-pane-body") && a.href.startsWith("http")) { a.target = "_blank"; a.rel = "noopener"; }
}, true);
