// Reading options, notes and translation behaviour. Progressive enhancement: the text and
// Burton's notes are readable without this script.

const KEY = "burton-settings";
const root = new URL("..", import.meta.url);
const html = document.documentElement;
const body = document.body;
const wide = window.matchMedia("(min-width: 1100px)");
const twoSide = window.matchMedia("(min-width: 1380px)"); // room for a margin on each side (R3)
// the margins are in use: a wide window, and no facing translation taking their room (stage 4)
const isWide = () => wide.matches && !body.classList.contains("facing-on");
const DEFAULTS = { mode: "gloss", theme: "auto", size: "m", spacing: "book", pages: false, order: "default", glosses: false,
  latin: "oxblood", laLight: "#7a2230", laDark: "#e0c27a", // the colour of the Latin (round 5, F2)
  hairline: true,
  // how much the page shows (owner, 2026-12-29): "full" everything in the margins; "quiet" Burton's notes and the
  // translations a reader needs, the rest on a click; "print" the text as printed, with his own notes only
  view: "full",
  // the margin's notes, each source on or off (owner, 2026-11-20); nCites off puts Burton's own citations back in the line;
  // the notes restored from Democritus Minor's edition start off (owner, 2026-11-20)
  nBurton: true, nRestored: false, nGowland: true, nTrans: true, nOwn: true, nCites: true, nKjv: true, v: 3 };
const NOTE_SOURCES = { nBurton: "burton", nRestored: "restored", nGowland: "gowland", nTrans: "trans", nOwn: "own", nCites: "cites",
  nKjv: "kjv" };
// Translation sources, first shown first (SPEC §6.3). Gowland's exist in the private build only, and
// come first there (owner, 2026-11-03); "gowland" is kept as an alias for settings saved before that.
const ORDERS = {
  default: ["gowland", "editor", "djs1927", "machine"],
  gowland: ["gowland", "editor", "djs1927", "machine"],
  human: ["editor", "djs1927", "gowland", "machine"],
  machine: ["machine", "gowland", "editor", "djs1927"],
};

function load() {
  try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; }
}
function save(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); return true; } catch { return false; /* private window */ }
}

// which source a margin note is from, for the switches above (the class names are the build's)
const noteSource = (n) => n.classList.contains("sn-restored") ? "restored" : n.classList.contains("sidenote") ? "burton"
  : n.classList.contains("mn-gw") ? "gowland" : n.classList.contains("mn-tr") ? "trans" : n.classList.contains("mn-own") ? "own" : n.classList.contains("mn-ic") ? "cites"
  : "other";
const saved = load();
const settings = Object.assign({}, DEFAULTS, saved);
// settings saved before 2026-11-20: "Hide in-line citations" now means Burton's own citations in the line, and "Only
// Gowland's notes" is the margin with every other source switched off
if (settings.hideic) settings.nCites = false;
if (settings.onlygw) Object.assign(settings, { nBurton: false, nRestored: false, nTrans: false, nCites: false, nKjv: false });
// settings saved before v2 stored the old default for the restored notes (on); the new default stands once
if ((saved.v || 1) < 2) settings.nRestored = false;
// v3 (2026-12-29): the three views take in "as printed"; Burton's own translations have a switch of their own; and the
// choices the views made redundant are gone, so that none is left on with nothing to turn it off
if ((saved.v || 1) < 3) {
  if (saved.textonly) settings.view = "print";
  if (saved.nTrans === false) settings.nOwn = false;
  if (saved.cites) settings.nCites = false;
}
for (const k of ["hideic", "onlygw", "textonly", "calm", "cleanProse", "cites", "gowland"]) delete settings[k];
if (!["full", "quiet", "print"].includes(settings.view)) settings.view = "full";
settings.v = DEFAULTS.v;

// the page's number in the top left corner: A beside the contents in the running head (the default), B in the window's
// corner as Burton's own heads print it, following the reader down; ?uid=B to compare, ?uid=A back (owner, 2026-11-20)
(() => {
  let v = new URLSearchParams(location.search).get("uid");
  try {
    if (v) localStorage.setItem("burton-uid", v.toUpperCase());
    else v = localStorage.getItem("burton-uid");
  } catch { /* private window: this page only */ }
  v = (v || "A").toUpperCase();
  if (v === "A") delete html.dataset.uid;
  else html.dataset.uid = v;
})();

// round 8, F1: the front matter's contents as A (the default), or B or D to compare on the real pages; ?fm=B or ?fm=D
// is remembered from page to page, ?fm=A goes back (owner, 2026-11-19: "I want to see how A, B and D look")
(() => {
  let fm = new URLSearchParams(location.search).get("fm");
  try {
    if (fm) localStorage.setItem("burton-fm", fm.toUpperCase());
    else fm = localStorage.getItem("burton-fm");
  } catch { /* private window: this page only */ }
  fm = (fm || "A").toUpperCase();
  if (fm === "A") delete html.dataset.fm;
  else html.dataset.fm = fm;
})();

// P3 comparison toggle (?p3=left / ?p3=right)
(() => {
  let p3 = new URLSearchParams(location.search).get("p3");
  try {
    if (p3) localStorage.setItem("burton-p3", p3.toLowerCase());
    else p3 = localStorage.getItem("burton-p3");
  } catch { /* private window */ }
  if (p3 === "left") html.dataset.p3 = "left";
  else delete html.dataset.p3;
})();

let applyDone = false, pendingAnchor = null;
function keepPlace() { // only if the line moved: any scroll by script stops one the reader has under way
  const by = pendingAnchor.el.getBoundingClientRect().top - pendingAnchor.top;
  if (Math.abs(by) >= 1) window.scrollBy(0, by);
  pendingAnchor = null;
}
function topAnchor() {
  if (!article || window.scrollY <= 80) return null;
  for (const el of article.querySelectorAll("p[id], h2[id], blockquote[id], .lg[id]")) {
    if (!isLive(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.bottom > 48) return { el, top: r.top };
  }
  return null;
}

function apply() {
  const snap = applyDone ? topAnchor() : null;
  body.classList.remove("mode-gloss", "mode-interlinear", "mode-english");
  // nothing but the text: the original as printed, whatever the other options say (owner, 2026-11-19)
  const bare = settings.view === "print";
  body.classList.add(`mode-${bare ? "gloss" : settings.mode}`);
  if (settings.theme === "auto") delete html.dataset.theme;
  else html.dataset.theme = settings.theme;
  if (settings.size === "m") delete html.dataset.size;
  else html.dataset.size = settings.size;
  if (!settings.spacing || settings.spacing === "book") delete html.dataset.spacing;
  else html.dataset.spacing = settings.spacing;
  if (settings.latin === "oxblood") delete html.dataset.latin;
  else html.dataset.latin = settings.latin;
  html.style.setProperty("--la-c-light", settings.laLight);
  html.style.setProperty("--la-c-dark", settings.laDark);
  body.classList.toggle("show-pages", !bare && !!settings.pages);
  body.classList.toggle("show-abbr", bare || !settings.nCites); // Burton's abbreviations in place of the expansions
  body.classList.toggle("show-glosses", !bare && !!settings.glosses);
  body.classList.toggle("no-hairline", bare || !settings.hairline);
  for (const [k, cls] of Object.entries(NOTE_SOURCES)) body.classList.toggle(`no-${cls}`, !bare && !settings[k]);
  body.classList.toggle("text-only", bare);
  body.classList.toggle("quiet", settings.view === "quiet");
  html.dataset.view = settings.view;
  viewChanged();
  document.querySelectorAll(".fp.show-orig").forEach((f) => f.classList.remove("show-orig"));
  orderVersions();
  if (snap) {
    window.scrollBy(0, snap.el.getBoundingClientRect().top - snap.top);
    pendingAnchor = snap;
  }
  scheduleLayout();
  updateHairline();
}

// Each passage's translations, reordered to the chosen source order: the box lists them all, and
// the interlinear and English modes show the first. Without this script the build's default order stands.
let appliedOrder = "default";
function orderVersions() {
  // in the quiet view a model's translation never stands before a person's (owner, 2026-12-29)
  const target = settings.view === "quiet" && settings.order === "machine" ? "default" : settings.order || "default";
  if (target === appliedOrder) {
    if (!applyDone) {
      for (const vs of document.querySelectorAll(".ft-vs")) {
        vs.closest(".fp")?.classList.toggle("first-gowland", vs.firstElementChild?.dataset.src === "gowland");
      }
    }
    return;
  }
  appliedOrder = target;
  const order = ORDERS[target] || ORDERS.default;
  const rank = (v) => { const i = order.indexOf(v.dataset.src); return i < 0 ? order.length : i; };
  for (const vs of document.querySelectorAll(".ft-vs")) {
    const items = [...vs.children].sort((a, b) => rank(a) - rank(b));
    items.forEach((v) => vs.appendChild(v));
    vs.closest(".fp")?.classList.toggle("first-gowland", items[0]?.dataset.src === "gowland");
  }
}

// ---------------------------------------------------------------- reading options
function syncInputs() {
  for (const input of document.querySelectorAll(".settings input, .views input")) {
    if (input.type === "radio") input.checked = settings[input.name] === input.value;
    else if (input.type === "color") input.value = settings[input.name];
    else input.checked = !!settings[input.name];
  }
}
for (const input of document.querySelectorAll(".settings input, .views input")) {
  input.addEventListener("change", () => {
    settings[input.name] = input.type === "radio" || input.type === "color" ? input.value : input.checked;
    if (input.type === "color") { settings.latin = "custom"; syncInputs(); } // a colour chosen: one's own colours
    const kept = save(settings);
    apply();
    const status = document.querySelector(".settings .saved");
    if (status) status.textContent = kept ? "Saved." : "Applied to this page only (this browser does not allow saving).";
  });
}
for (const reset of document.querySelectorAll(".settings .reset")) {
  reset.addEventListener("click", () => {
    Object.assign(settings, DEFAULTS);
    save(settings);
    syncInputs();
    apply();
    const st = reset.closest(".settings")?.querySelector(".saved");
    if (st) st.textContent = "Defaults restored.";
  });
}
syncInputs();

// the light/dark switch in the running head (owner, 2026-11-04): flips whatever is showing, and remembers it
const darkNow = () => html.dataset.theme === "dark" ||
  (!html.dataset.theme && window.matchMedia("(prefers-color-scheme: dark)").matches);
document.querySelector(".theme-toggle")?.addEventListener("click", () => {
  settings.theme = darkNow() ? "light" : "dark";
  save(settings);
  syncInputs();
  apply();
});
// beside it, how much the page shows: three views, each drawn as a small page (owner, 2026-12-29). Choosing one changes
// the page behind at once, and the choices stay open to compare.
const views = document.getElementById("views"), viewBtn = document.querySelector(".view-toggle");
function viewChanged() {
  if (!viewBtn) return;
  const on = views?.querySelector(`input[value="${settings.view}"]`);
  const name = on?.closest("label").querySelector(".vw-n").textContent || "";
  viewBtn.setAttribute("aria-label", `View: ${name}. Change how much the page shows`);
  viewBtn.title = `View: ${name}`;
}
function setViews(open, focusButton) {
  views.hidden = !open;
  viewBtn.setAttribute("aria-expanded", String(open));
  if (open) views.querySelector("input:checked")?.focus({ preventScroll: true });
  else if (focusButton) viewBtn.focus();
}
if (views && viewBtn) {
  viewBtn.addEventListener("click", () => {
    if (panel && !panel.hidden) setPanel(false, false);
    setViews(views.hidden, false);
  });
  views.querySelector(".settings-close").addEventListener("click", () => setViews(false, true));
  document.addEventListener("click", (ev) => {
    if (!views.hidden && !views.contains(ev.target) && !viewBtn.contains(ev.target) && !ev.target.closest(".open-views")) setViews(false, false);
  });
  views.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" || ev.key === "Enter") { ev.preventDefault(); ev.stopPropagation(); setViews(false, true); }
  });
}
for (const b of document.querySelectorAll(".open-views")) {
  b.addEventListener("click", () => {
    if (panel) setPanel(false, false);
    if (views && viewBtn) setViews(true, false);
  });
}

// the search box opens in the running head; Enter goes to the results (owner, 2026-11-18)
const hsearch = document.querySelector(".hsearch");
document.querySelector(".search-link:not([aria-current])")?.addEventListener("click", (ev) => {
  if (!hsearch) return;
  ev.preventDefault();
  const open = hsearch.classList.toggle("open");
  if (open) hsearch.querySelector("input").focus();
});
hsearch?.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape") { hsearch.classList.remove("open"); document.querySelector(".search-link")?.focus(); }
});

const panel = document.getElementById("settings");
const toggle = document.querySelector(".settings-toggle");
function setPanel(open, focusToggle) {
  panel.hidden = !open;
  toggle.setAttribute("aria-expanded", String(open));
  // focus the language reading mode radios first (also relied upon by V10k ArrowDown), or the tab left open last
  if (open) {
    const shown = panel.querySelector(".opt-panel:not([hidden])") || panel;
    (shown.querySelector('input[name="mode"]:checked') || shown.querySelector("input"))?.focus({ preventScroll: true });
  }
  else if (focusToggle) toggle.focus();
}
if (panel && toggle) {
  // three tabs, one shown at a time; the arrows, Home and End move between them (owner, 2026-12-29)
  const tabs = [...panel.querySelectorAll('[role="tab"]')];
  const pick = (tab) => {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute("aria-selected", String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
    }
  };
  if (tabs.length) pick(tabs[0]);
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => pick(t));
    t.addEventListener("keydown", (ev) => {
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[ev.key];
      if (to === undefined) return;
      ev.preventDefault();
      const next = tabs[(to + tabs.length) % tabs.length];
      pick(next);
      next.focus();
    });
  });
  toggle.addEventListener("click", () => setPanel(panel.hidden, false));
  // a way out (owner, 2026-11-20): the × at the panel's corner, Escape, or a click anywhere outside it
  panel.querySelector(".settings-close")?.addEventListener("click", () => setPanel(false, true));
  document.addEventListener("click", (ev) => {
    if (!panel.hidden && !panel.contains(ev.target) && !toggle.contains(ev.target)) setPanel(false, false);
  });
  panel.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") { ev.stopPropagation(); setPanel(false, true); }
  });
  // the wheel over the open options scrolls the options, never the page behind them (owner, 2026-11-20); the CSS's
  // overscroll-behavior stops the page at the panel's ends, this stops it where the panel has nothing to scroll
  panel.addEventListener("wheel", (ev) => {
    if (panel.scrollHeight <= panel.clientHeight + 1) ev.preventDefault();
  }, { passive: false });
}

// The search, options and light/dark signs follow the reader down the page once the running head has scrolled away
// (owner, 2026-11-19: "a small floating settings widget [that follows] you down the page in the upper right")
const siteHead = document.querySelector("header.site");
if (siteHead && "IntersectionObserver" in window) {
  new IntersectionObserver(([e]) => body.classList.toggle("bar-float", !e.isIntersecting && e.boundingClientRect.top < 0))
    .observe(siteHead);
  // on a phone they would cover the text: they come back when the page is scrolled up (owner, 2026-12-28)
  let lastY = window.scrollY;
  window.addEventListener("scroll", () => {
    const y = window.scrollY;
    if (Math.abs(y - lastY) < 8) return;
    body.classList.toggle("bar-up", y < lastY);
    lastY = y;
  }, { passive: true });
}

// ---------------------------------------------------------------- contents panel
const tocPanel = document.querySelector(".toc-panel");
if (tocPanel) {
  tocPanel.addEventListener("toggle", () => {
    if (tocPanel.open) tocPanel.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "center" });
  });
  tocPanel.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && tocPanel.open) {
      ev.stopPropagation();
      tocPanel.open = false;
      tocPanel.querySelector("summary").focus();
    }
  });
}

// ---------------------------------------------------------------- Burton's sidenotes
// Wide screens: notes sit in the right margin beside their marker. A layout pass pushes each
// note below the previous one; when a note would drift more than LIMIT below its marker, it
// and the rest of its paragraph's notes collapse into a "more notes" stack at that paragraph.
// Narrow screens (and stacked notes): the marker opens the note as a popover beside it.
const article = document.querySelector("article.unit");
// A long page comes in parts (parts.py; owner, 2026-12-29): the whole text is in the page, but the browser lays out only
// the parts near the window. A part opens some way before the reader reaches it and shuts again far behind them, keeping
// its height, so the notes of the stretch being read are placed at once however long the chapter.
const parts = article ? [...article.querySelectorAll(":scope > .part")] : [];
const isLive = (el) => !parts.length || !el.closest(".part[hidden]");
let allParts = false; // printing: every part at once
function openPart(part, on) {
  if (on === !part.hasAttribute("hidden")) return;
  if (on) part.removeAttribute("hidden");
  else {
    part.style.setProperty("--h", `${Math.round(part.getBoundingClientRect().height)}px`);
    part.setAttribute("hidden", "until-found");
  }
}
function tendParts(soon) {
  if (!parts.length) return false;
  const h = window.innerHeight, sel = getSelection();
  const held = (p) => p.contains(document.activeElement) || (sel?.rangeCount && !sel.isCollapsed && sel.containsNode(p, true));
  const boxes = parts.map((p) => [p, p.getBoundingClientRect(), p.hasAttribute("hidden")]);
  const open = boxes.filter(([, r, shut]) => shut && (allParts || (r.bottom > -1.5 * h && r.top < 2.5 * h)));
  const far = allParts ? [] : boxes.filter(([p, r, shut]) => !shut && (r.bottom < -6 * h || r.top > 8 * h) && !held(p));
  if (!open.length && !far.length) return false;
  if (!soon && !open.some(([, r]) => r.bottom > 0 && r.top < h)) return true; // not in sight yet: when the browser is idle
  // the End key goes to the foot of the page as it was guessed: keep to the foot as its real height comes
  const root = document.documentElement, foot = window.scrollY > h && window.scrollY + h >= root.scrollHeight - 2;
  const snap = !foot && topAnchor();
  open.forEach(([p]) => openPart(p, true));
  far.forEach(([p]) => openPart(p, false));
  if (snap) pendingAnchor = snap;
  layoutNotes();
  if (foot) window.scrollTo({ top: root.scrollHeight, behavior: "instant" });
  return false;
}
if (parts.length) {
  let frame = 0, idle = 0;
  const look = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      if (!tendParts(false) || idle) return;
      const later = () => { idle = 0; tendParts(true); };
      idle = window.requestIdleCallback ? requestIdleCallback(later, { timeout: 200 }) : setTimeout(later, 60);
    });
  };
  window.addEventListener("scroll", look, { passive: true });
  window.addEventListener("resize", look);
  window.addEventListener("load", look);
  // the browser opens a part itself for a link into it, or for words found in it with Ctrl+F
  const seen = new MutationObserver(() => { scheduleLayout(); look(); });
  parts.forEach((p) => seen.observe(p, { attributes: true, attributeFilter: ["hidden"] }));
  // Home and End go straight there: a glide would be stopped by the parts it passes
  document.addEventListener("keydown", (ev) => {
    if ((ev.key !== "Home" && ev.key !== "End") || ev.defaultPrevented || ev.shiftKey || ev.altKey || ev.metaKey
      || ev.target.closest?.("input, select, textarea, [contenteditable], [role=tablist], .settings, .toc-panel[open], .side-peek")) return;
    ev.preventDefault();
    const end = ev.key === "End";
    openPart(end ? parts.at(-1) : parts[0], true);
    layoutNotes();
    window.scrollTo({ top: end ? document.documentElement.scrollHeight : 0, behavior: "instant" });
  });
  window.addEventListener("beforeprint", () => { allParts = true; tendParts(true); });
  window.addEventListener("afterprint", () => { allParts = false; });
}
const hairlineBar = document.querySelector(".chapter-hairline > i");
function updateHairline() {
  if (!hairlineBar || !article) return;
  const max = document.documentElement.scrollHeight - window.innerHeight;
  if (max < window.innerHeight * 0.4) { hairlineBar.style.width = "0"; return; }
  const pct = Math.max(0, Math.min(100, Math.round((window.scrollY / max) * 1000) / 10));
  hairlineBar.style.width = `${pct}%`;
}
if (hairlineBar && article) {
  window.addEventListener("scroll", updateHairline, { passive: true });
  window.addEventListener("resize", updateHairline, { passive: true });
}
// Burton's markers (a.nref) and the anchors of the edition's margin items (span.mref: translations of the text,
// Gowland's notes), in reading order; each is laid out beside its anchor by the same pass.
const markers = [...document.querySelectorAll("a.nref, span.mref")];
const canPopover = typeof HTMLElement.prototype.showPopover === "function";
const opened = new WeakSet(); // notes the reader opened to read whole
const FOLD_LINES = 4, FOLD_SHORT = 2, FOLD_ONE = 1; // how many lines a shortened note keeps
let openNote = null;

function noteOf(marker) {
  return marker.classList.contains("mref") ? document.getElementById(marker.dataset.for)
    : document.getElementById(marker.getAttribute("href").slice(1));
}
const markerPairs = markers.map((m) => [m, noteOf(m)]).filter(([, n]) => n);
const markerByNote = new Map(markerPairs.map(([m, n]) => [n, m]));
function blockOf(marker) { return marker.closest("p, li, .lg, blockquote, h1") || article; }

function asPopover(note, on) {
  if (!canPopover) return;
  if (on && !note.hasAttribute("popover")) note.setAttribute("popover", "auto");
  if (!on && note.hasAttribute("popover")) {
    if (note.matches(":popover-open")) note.hidePopover();
    note.removeAttribute("popover");
  }
}

function placePopover(note, marker) {
  const r = marker.getBoundingClientRect();
  const w = Math.min(352, window.innerWidth - 32);
  note.style.setProperty("--pop-w", `${w}px`);
  note.style.setProperty("--pop-x", `${Math.max(16, Math.min(r.left - 24, window.innerWidth - w - 16))}px`);
  const h = note.getBoundingClientRect().height;
  const below = r.bottom + 6 + h < window.innerHeight || r.top < h + 12;
  note.style.setProperty("--pop-y", `${below ? r.bottom + 6 : r.top - h - 6}px`);
}

function closeNote(focusMarker) {
  if (!openNote) return;
  const { note, marker } = openNote;
  openNote = null;
  if (canPopover && note.matches(":popover-open")) note.hidePopover();
  note.classList.remove("open");
  marker.setAttribute("aria-expanded", "false");
  if (focusMarker) marker.focus();
}

function openAsPopover(note, marker) {
  closeNote(false);
  openNote = { note, marker };
  marker.setAttribute("aria-expanded", "true");
  if (canPopover) {
    asPopover(note, true);
    note.showPopover();
    checkFolds(note);
    placePopover(note, marker);
  } else {
    note.classList.add("open"); // inline expansion fallback
    checkFolds(note);
  }
}

// Bible verses (KJV, stage 6) are folded after three lines; "more" shows only where the fold hides something.
// Without this script they are shown whole.
function checkFolds(scope) {
  const checks = [];
  for (const k of scope.querySelectorAll(".kjv.fold:not(.open)")) {
    if (!isLive(k)) continue;
    const t = k.querySelector(".kjv-t");
    const btn = k.querySelector(".kjv-more");
    if (btn) checks.push([btn, k.classList.contains("whole") || !(t && t.scrollHeight > t.clientHeight + 1)]);
  }
  for (const [btn, hide] of checks) {
    if (btn.hidden !== hide) btn.hidden = hide;
  }
}
for (const k of document.querySelectorAll(".kjv")) {
  k.classList.add("fold");
  const more = k.querySelector(".kjv-more");
  more?.addEventListener("click", (ev) => {
    ev.stopPropagation();
    const open = k.classList.toggle("open");
    more.textContent = open ? "less" : "more";
    more.setAttribute("aria-expanded", String(open));
    scheduleLayout();
  });
}

for (const marker of markers.filter((m) => m.matches("a.nref"))) {
  const note = noteOf(marker);
  if (!note) continue;
  marker.setAttribute("aria-controls", note.id);
  marker.setAttribute("aria-expanded", "false");
  note.addEventListener("toggle", (ev) => {
    if (ev.newState === "closed" && openNote && openNote.note === note) {
      openNote = null;
      marker.setAttribute("aria-expanded", "false");
    }
  });
  marker.addEventListener("click", (ev) => {
    ev.preventDefault();
    if (openNote && openNote.note === note) { closeNote(false); return; }
    if (isWide() && !note.classList.contains("sn-stacked")) {
      note.classList.add("flash");
      setTimeout(() => note.classList.remove("flash"), 1200);
    } else {
      openAsPopover(note, marker);
    }
  });
}

// F3: inline citation markers (§) interactive by tap and keyboard
for (const ic of document.querySelectorAll(".ic-m[data-for]")) {
  const note = document.getElementById(ic.dataset.for);
  if (!note) continue;
  const activate = (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    if (openNote && openNote.note === note) { closeNote(false); return; }
    if (isWide() && !note.classList.contains("sn-stacked")) {
      note.classList.add("flash");
      setTimeout(() => note.classList.remove("flash"), 1200);
      pin(note);
    } else {
      openAsPopover(note, ic);
    }
  };
  ic.addEventListener("click", activate);
  ic.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" || ev.key === " ") activate(ev);
  });
}

document.addEventListener("keydown", (ev) => {
  if (ev.key !== "Escape") return;
  if (openNote) closeNote(true);
  document.querySelectorAll(".fp.pinned").forEach((f) => f.classList.remove("pinned"));
});

function anchorTop(m, artTop) {
  if (m.getClientRects().length) return Math.max(0, m.getBoundingClientRect().top - artTop);
  let cur = m;
  while (cur && cur !== article && !cur.getClientRects().length) {
    cur = cur.previousElementSibling || cur.parentElement;
  }
  const ref = cur && cur !== article && cur.getClientRects().length ? cur : blockOf(m);
  return Math.max(0, ref.getBoundingClientRect().top - artTop);
}

// What the layout opened because the margin had room (roomFor), undone before the page is measured again
function clearRoom(notes) {
  for (const n of notes) {
    n.style.removeProperty("--fold-h");
    for (const k of n.querySelectorAll(".kjv.whole")) k.classList.remove("whole");
  }
}

// The notes between facing columns (stage 9) likewise: a long one is whole where nothing stands in the way below it
function fitFacing() {
  const longs = [...article.querySelectorAll(".ftr-long")].filter(isLive);
  if (!longs.length) return;
  longs.forEach((n) => n.classList.remove("fits"));
  for (const n of longs) {
    const col = n.closest(".ftr-n"), grid = n.closest(".fp-facing");
    const c = col?.getBoundingClientRect();
    if (!c?.height || !grid || n.classList.contains("open")) continue;
    const below = [...grid.querySelectorAll(".ftr-n, [data-r]")].filter((e) => !col.contains(e))
      .map((e) => e.getBoundingClientRect())
      .filter((r) => r.height && r.top >= c.bottom - 1 && r.left < c.right - 1 && r.right > c.left + 1).map((r) => r.top);
    const room = Math.min(grid.getBoundingClientRect().bottom, ...below) - c.bottom;
    n.classList.toggle("fits", n.scrollHeight - n.clientHeight <= room);
  }
}

function layoutNotes() {
  if (!article) return;
  fitFacing();
  article.querySelectorAll(".sn-more").forEach((b) => b.remove());
  const here = markerPairs.filter(([m]) => isLive(m));
  const notes = here.map(([, n]) => n);
  body.classList.toggle("mn-on", isWide());
  if (!isWide()) {
    article.classList.remove("sn-laid");
    article.style.minHeight = "";
    clearRoom(notes);
    notes.forEach((n) => { n.classList.remove("sn-stacked", "mn-fold"); n.style.top = ""; asPopover(n, true); });
    scheduleSpanWarmup(() => updateNarrowCues());
    if (pendingAnchor) {
      keepPlace();
    }
    if (!hashFocused && location.hash) { hashFocused = true; focusHashTarget(false); }
    return;
  }
  closeNote(false);
  article.classList.add("sn-laid");
  // The browser lays the page out a fixed number of times, not once per note (M8: the longest page took 1.4 s):
  // (1) every note into the margin, unshortened; (2) read every marker's place and every note's height, which do not
  // depend on each other, since laid-out notes are out of the flow; (3) place them, in arithmetic only.
  // With translations in the line (stage 7), their margin cards are not shown and take no room.
  const inLine = body.classList.contains("mode-english");
  // and what the reader chose not to see takes no room either (owner, 2026-11-18)
  // as printed, Burton's own notes and nothing else (owner, 2026-11-20)
  const shown = (n) => body.classList.contains("text-only") ? noteSource(n) === "burton" :
    !body.classList.contains(`no-${noteSource(n)}`) &&
    !(n.classList.contains("mn-gl") && !body.classList.contains("show-glosses")) &&
    !(body.classList.contains("quiet") && n.classList.contains("mn-q"));
  const all = here.filter(([, n]) => shown(n) && !(inLine && n.classList.contains("mn-tr")));
  for (const [, note] of all) {
    note.classList.remove("sn-stacked", "mn-fold", "mn-fold2", "mn-fold3", "mn-l");
    asPopover(note, false);
    note.style.top = "";
  }
  clearRoom(notes);
  checkFolds(article);
  const rem = parseFloat(getComputedStyle(article).fontSize);
  const GAP = 0.4 * rem;
  const art = article.getBoundingClientRect();
  // Burton's markers and the margin anchors are interleaved by where they stand on the page, Burton's first on a tie
  const tops = new Map(all.map(([m]) => [m, anchorTop(m, art.top)]));
  const pairs = all.map((p, i) => [p, i]).sort(([[a], i], [[b], j]) => (tops.get(a) - tops.get(b)) ||
    (a.matches("a.nref") ? 0 : 1) - (b.matches("a.nref") ? 0 : 1) || i - j).map(([p]) => p);
  // Two margins on wide windows (owner, 2026-11-03, R3). Burton's own notes are always on the right, so his letters
  // run down one margin; what the edition adds stands on the left, and crosses over only when the left would push it
  // SWITCH below its line and the right is free sooner (owner, 2026-12-28). Each side keeps its own floor.
  // a page set facing Gowland keeps one margin: his notes stand between the columns (stage 9)
  // and so does a front-matter page whose contents stand in the left margin (round 8, F1 D)
  const two = twoSide.matches && !article.querySelector(".fp-wide, .ded-wrap") &&
    !(html.dataset.fm === "D" && document.querySelector(".front-nav"));
  body.classList.toggle("two-side", two);
  const SWITCH = 3 * rem;
  const LIMIT = (two ? 20 : 14) * rem; // a note further than this below its marker makes the notes around it shorten
  const anchors = pairs.map(([m]) => tops.get(m));
  const full = pairs.map(([, n]) => n.getBoundingClientRect().height);
  // what each folded Bible verse still hides
  const verses = pairs.map(([, n]) => [...n.querySelectorAll(".kjv.fold:not(.open)")].map((k) => {
    const t = k.querySelector(".kjv-t");
    return [k, t ? t.scrollHeight - t.clientHeight : 0];
  }).filter(([, hidden]) => hidden > 1));
  // and what each such note would gain with its verses whole: often nothing, as "more" goes and gives up its own line
  const openVerses = (on) => verses.forEach((vs) => vs.forEach(([k]) => {
    k.classList.toggle("whole", on);
    const more = k.querySelector(".kjv-more");
    if (more) more.hidden = on;
  }));
  openVerses(true);
  const gain = pairs.map(([, n], i) => (verses[i].length ? Math.max(0, n.getBoundingClientRect().height - full[i]) : 0));
  openVerses(false);
  // Nothing is held back (owner, 2026-11-04): where notes would drift too far below their words, the long ones in that
  // stretch are shortened to FOLD_LINES lines, with "more" to read them whole (which pushes the rest down).
  // A second, shorter fold (FOLD_SHORT lines) is used only where the first is not enough (one margin, many notes).
  const noteSize = pairs.length ? parseFloat(getComputedStyle(pairs[0][1]).fontSize) : rem;
  const foldHs = [Infinity, ...[FOLD_LINES, FOLD_SHORT, FOLD_ONE].map((n) => n * 1.35 * noteSize)];
  const place = (h, fold) => {
    const floors = { r: -Infinity, l: -Infinity }, ys = [], sides = [];
    pairs.forEach(([, note], i) => {
      const anchor = Math.max(0, anchors[i]);
      let side = "r";
      if (two) {
        const yl = Math.max(anchor, floors.l + GAP), yr = Math.max(anchor, floors.r + GAP);
        side = note.classList.contains("sidenote") || (yl - anchor > SWITCH && yr < yl) ? "r" : "l";
      }
      const y = Math.max(anchor, floors[side] + (fold[i] >= 2 ? GAP / 2 : GAP)); // short notes sit closer
      ys.push(y);
      sides.push(side);
      floors[side] = y + h[i];
    });
    return { ys, sides, floors };
  };
  const h = full.slice(), fold = pairs.map(() => 0); // 0 whole, 1 four lines, 2 two lines, 3 one line
  let p = place(h, fold);
  for (let round = 0; round < 8; round++) {
    let changed = false;
    p.ys.forEach((y, i) => {
      if (y - anchors[i] <= LIMIT) return;
      const run = [i]; // back to where the run of pushed notes began, on this side only: the other margin is not full
      let j = i;
      for (let k = i - 1; k >= 0 && p.ys[j] > anchors[j] + 1; k--) if (p.sides[k] === p.sides[i]) run.unshift(j = k);
      if (anchors[i] - anchors[j] < 1.5 * rem) return; // all on one line of the text: they can only stand in a list
      const level = Math.min(3, 1 + Math.floor(round / 2)); // two rounds of each fold, shortest last
      for (const k of run) {
        if (round < 4 && pairs[k][1].classList.contains("sidenote")) continue; // V6: fold editorial notes before Burton's
        if (fold[k] < level && !opened.has(pairs[k][1]) && full[k] > foldHs[level] * 1.3) {
          fold[k] = level; h[k] = foldHs[level]; changed = true;
        }
      }
    });
    if (!changed && round >= 4) break;
    if (changed) p = place(h, fold);
  }
  // A note is shortened only where, whole, it would push the next one down (owner, 2026-12-28): each takes the free
  // space under it, up to the next note on its side. Whole if it fits, else as many lines as fit; a Bible verse opens
  // if there is room for all of it. No other note moves.
  const line = 1.35 * noteSize, next = { l: Infinity, r: Infinity };
  const whole = [];
  for (let i = pairs.length - 1; i >= 0; i--) {
    if (!full[i]) continue; // nothing shown: no room taken
    let room = next[p.sides[i]] - GAP - (p.ys[i] + h[i]);
    if (fold[i]) {
      const hidden = full[i] - h[i];
      const lines = Math.floor(room / line);
      if (hidden <= room) { fold[i] = 0; h[i] = full[i]; room -= hidden; }
      else if (lines > 0) { h[i] += lines * line; room = 0; }
    }
    if (!fold[i] && verses[i].length && gain[i] <= room) {
      for (const [k] of verses[i]) whole.push(k);
      h[i] += gain[i]; room -= gain[i];
    } else if (!fold[i]) {
      for (const [k, hidden] of verses[i]) {
        if (hidden > room) continue;
        whole.push(k); h[i] += hidden; room -= hidden;
      }
    }
    p.floors[p.sides[i]] = Math.max(p.floors[p.sides[i]], p.ys[i] + h[i]);
    next[p.sides[i]] = p.ys[i];
  }
  for (const k of whole) {
    k.classList.add("whole");
    const more = k.querySelector(".kjv-more");
    if (more) more.hidden = true;
  }
  pairs.forEach(([, note], i) => {
    if (fold[i]) note.style.setProperty("--fold-h", `${h[i]}px`);
    note.classList.toggle("mn-l", p.sides[i] === "l");
    note.classList.toggle("mn-fold", fold[i] > 0);
    note.classList.toggle("mn-fold2", fold[i] === 2);
    note.classList.toggle("mn-fold3", fold[i] === 3);
    if (fold[i] && !note.querySelector(":scope > .fold-more")) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "fold-more";
      b.textContent = "more";
      b.setAttribute("aria-label", "Show the whole note");
      b.addEventListener("click", (ev) => { ev.stopPropagation(); opened.add(note); scheduleLayout(); });
      note.append(b);
    }
    note.style.top = `${p.ys[i]}px`;
  });
  const end = Math.max(p.floors.r, p.floors.l);
  article.style.minHeight = end > 0 ? `${Math.ceil(end)}px` : "";
  updateNarrowCues();
  scheduleSpanWarmup();
  updateHairline();
  scheduleChipHydration();
  if (pendingAnchor) {
    keepPlace();
  }
  if (!hashFocused && location.hash) { hashFocused = true; focusHashTarget(false); }
}

let pending = 0;
function scheduleLayout() {
  if (!article) return;
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(layoutNotes);
}
if (article) {
  wide.addEventListener("change", scheduleLayout);
  twoSide.addEventListener("change", scheduleLayout);
  // a "+ more" opened or closed inside a note changes its height: the notes below move with it
  article.addEventListener("toggle", (ev) => { if (ev.target.closest?.(".mn, .sidenote")) scheduleLayout(); }, true);
  window.addEventListener("resize", scheduleLayout);
  document.fonts?.ready.then(scheduleLayout);
  // a part that opens later can be the first to need a typeface (the Greek), which changes the height of its notes when
  // it comes: place them again
  document.fonts?.addEventListener?.("loadingdone", scheduleLayout);
  window.addEventListener("load", scheduleLayout);
  let lastArtW = article.clientWidth;
  new ResizeObserver(() => {
    if (Math.abs(article.clientWidth - lastArtW) > 0.5) {
      lastArtW = article.clientWidth;
      scheduleLayout();
    }
  }).observe(article);
}

// ---------------------------------------------------------------- what each note is on
// Each margin item covers some of Burton's words (owner, 2026-11-03, T4 B): a note of his, the words from its
// marker to the next stop; a translation, its passage; one of Gowland's notes, the words it is on. Hovering either
// lights both; a click on those words, or on the item, pins them. The words are lit with the CSS Highlight API, so
// the text's markup is never changed.
const SKIP = ".sidenote, .mn, .ft, .ftr, .nref, .mref, .gowland-tr, .gowland-verse, .cx-b, .sr-only, .st-mark, .prov";
const STOP = /[,;:.!?)]/;
const spans = new Map(); // margin item -> Range over its words
const passages = new Map([...document.querySelectorAll(".fp[data-fid]")].map((f) => [f.dataset.fid, f]));
const originalOf = (fid) => passages.get(fid)?.querySelector(":scope > .fo") || null;
// the block before or after, across the edge of a part
function beside(b, next) {
  const s = next ? b.nextElementSibling : b.previousElementSibling;
  if (s && !s.matches(".mn-pool")) return s;
  const p = b.parentElement?.matches(".part") && (next ? b.parentElement.nextElementSibling : b.parentElement.previousElementSibling);
  if (!p || !p.matches(".part")) return s;
  return next ? p.firstElementChild : [...p.children].findLast((x) => !x.matches(".mn-pool"));
}

// One of Gowland's notes whose place in the text is known but not its extent (data-len 0): the words it quotes at its
// head, looked for in the block it stands in and the blocks beside it, nearest first.
function lemmaRange(marker, block) {
  const tidy = (s) => s.replace(/\u00ad/g, "").replace(/[’‘]/g, "'").replace(/\s+/g, " ").toLowerCase();
  const lemma = tidy(noteOf(marker)?.querySelector(".mn-lem")?.textContent || "").trim();
  if (!lemma) return null;
  const parts = lemma.split("…").map((s) => s.trim().replace(/[,;:.]+$/, "")).filter(Boolean);
  if (!parts.length) return null;
  for (const b of [block, beside(block, false), beside(block, true)]) {
    if (!b) continue;
    const walker = document.createTreeWalker(b, NodeFilter.SHOW_TEXT,
      { acceptNode: (n) => n.parentElement.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    let text = "";
    const at = []; // each character of `text` -> its node and offset
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      for (let i = 0; i < n.length; i++) {
        const c = tidy(n.data[i]);
        if (!c || (c === " " && text.endsWith(" "))) continue;
        text += c;
        at.push([n, i]);
      }
    }
    let here = at.findIndex(([n]) => marker.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING);
    if (here < 0) here = at.length;
    let best = null;
    for (let s = text.indexOf(parts[0]); s >= 0; s = text.indexOf(parts[0], s + 1)) {
      let e = s + parts[0].length;
      for (const q of parts.slice(1)) { const j = e < 0 ? -1 : text.indexOf(q, e); e = j < 0 ? -1 : j + q.length; }
      if (e < 0 || /[a-z]/.test(text[s - 1] || "") || /[a-z]/.test(text[e] || "")) continue; // whole words only
      const far = Math.abs(s - here);
      if (!best || far < best[2]) best = [s, e, far];
    }
    if (!best) continue;
    const r = document.createRange();
    r.setStart(...at[best[0]]);
    r.setEnd(at[best[1] - 1][0], at[best[1] - 1][1] + 1);
    return r;
  }
  return null;
}

function textAfter(start, block, accept) {
  // walk the visible text after `start` inside `block`; accept(text node, offset) returns an end offset or -1
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT,
    { acceptNode: (n) => n.parentElement.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
  walker.currentNode = start;
  let first = null, last = null;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!start.compareDocumentPosition || !(start.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
    first ||= n;
    const end = accept(n);
    if (end >= 0) { last = [n, end]; break; }
    last = [n, n.length];
  }
  if (!first || !last) return null;
  const r = document.createRange();
  r.setStart(first, 0);
  r.setEnd(last[0], last[1]);
  return r;
}

function spanOf(marker) {
  const block = blockOf(marker);
  if (marker.dataset.fo) {
    const fo = originalOf(marker.dataset.fo);
    if (!fo) return null;
    const r = document.createRange();
    r.selectNodeContents(fo);
    return r;
  }
  if (marker.dataset.note) { // Gowland on words of Burton's sidenote (stage 11): those words, inside the note
    const note = document.getElementById(marker.dataset.note), words = marker.dataset.words;
    const walker = note && document.createTreeWalker(note, NodeFilter.SHOW_TEXT);
    for (let n = walker?.nextNode(); n; n = walker.nextNode()) {
      const i = n.data.indexOf(words);
      if (i >= 0) { const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + words.length); return r; }
    }
    return null;
  }
  if (marker.dataset.back === "clause") { // an in-line Bible reference: the clause before it, back to a stop
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT,
      { acceptNode: (n) => n.parentElement.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    const nodes = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (marker.compareDocumentPosition(n) & Node.DOCUMENT_POSITION_PRECEDING) nodes.push(n);
    }
    let end = null, start = null;
    for (let k = nodes.length - 1; k >= 0 && !start; k--) {
      const s = nodes[k].data;
      for (let i = s.length - 1; i >= 0; i--) {
        if (!end) { if (/[\s,;:]/.test(s[i])) continue; end = [nodes[k], i + 1]; }
        if (/[.;:!?]/.test(s[i])) { start = [nodes[k], i + 1]; break; }
      }
      if (!start && k === 0) start = [nodes[0], 0];
    }
    if (!end || !start) return null;
    const r = document.createRange();
    r.setStart(...start);
    r.setEnd(...end);
    return r;
  }
  if (marker.classList.contains("mref")) {
    let left = Number(marker.dataset.len || 0);
    if (!left) return lemmaRange(marker, block);
    return textAfter(marker, block, (n) => { if (n.length >= left) return left; left -= n.length; return -1; });
  }
  let lead = true; // skip the space after the marker, then stop before the next punctuation
  return textAfter(marker, block, (n) => {
    const s = n.data;
    for (let i = 0; i < s.length; i++) {
      if (lead && /\s/.test(s[i])) continue;
      lead = false;
      if (STOP.test(s[i])) return i;
    }
    return -1;
  });
}

const canHighlight = typeof Highlight === "function" && CSS.highlights;
let hashFocused = false, flashTimer = 0;
function pulseArrival(el) {
  document.querySelectorAll(".arrival-flash").forEach((x) => x.classList.remove("arrival-flash"));
  el.classList.add("arrival-flash");
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => el.classList.remove("arrival-flash"), 2000);
}
function focusHashTarget(smooth) {
  if (!location.hash || !article) return;
  let id;
  try { id = decodeURIComponent(location.hash.slice(1)); } catch { return; }
  const target = id && document.getElementById(id);
  if (!target || !article.contains(target)) return;
  const shut = target.closest(".part[hidden]");
  if (shut) { openPart(shut, true); layoutNotes(); }
  // glide to a place near by; go straight to one further off, past parts that would open on the way
  const near = !shut && Math.abs(target.getBoundingClientRect().top) < window.innerHeight * 3;
  const beh = smooth && near && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "auto";
  if (target.matches(".sidenote, .mn")) {
    if (target.classList.contains("mn-fold") && !opened.has(target)) { opened.add(target); layoutNotes(); }
    const marker = document.querySelector(`a.nref[href="#${CSS.escape(id)}"], .mref[data-for="${CSS.escape(id)}"], .ic-m[data-for="${CSS.escape(id)}"]`);
    if (isWide() && !target.classList.contains("sn-stacked")) {
      target.scrollIntoView({ block: "center", behavior: beh });
      pulseArrival(target);
      light(target);
    } else if (marker) {
      marker.scrollIntoView({ block: "center", behavior: beh });
      openAsPopover(target, marker);
    } else {
      target.scrollIntoView({ block: "center", behavior: beh });
      pulseArrival(target);
    }
    return;
  }
  // a paragraph taller than the window is shown from its first line, not from its middle (2026-12-29)
  const tall = target.getBoundingClientRect().height > window.innerHeight * 0.8;
  target.scrollIntoView({ block: tall ? "start" : "center", behavior: beh });
  pulseArrival(target);
}
window.addEventListener("hashchange", () => focusHashTarget(true));
function updateNarrowCues() {
  if (!canHighlight || typeof spans === "undefined") return;
  drawMarks();
  if (body.classList.contains("quiet") || isWide() || body.classList.contains("no-gowland") || body.classList.contains("text-only")) {
    CSS.highlights.delete("gw-cues");
    return;
  }
  const ranges = [];
  for (const [item, r] of spans) if (item.classList.contains("mn-gw") && r) ranges.push(r);
  CSS.highlights.set("gw-cues", new Highlight(...ranges));
}
const spansDone = new WeakSet();
function getSpan(item) {
  if (!item) return null;
  if (!spansDone.has(item)) {
    spansDone.add(item);
    const m = markerByNote.get(item);
    if (m) {
      try { const r = spanOf(m); if (r && !r.collapsed) spans.set(item, r); } catch { /* a block the walker cannot read */ }
    }
  }
  return spans.get(item) || null;
}
let warmupIdx = 0, warmupScheduled = false;
function scheduleSpanWarmup(onDone) {
  if (warmupIdx >= markerPairs.length) { onDone?.(); return; }
  if (warmupScheduled && !onDone) return;
  warmupScheduled = true;
  const run = (deadline) => {
    const start = performance.now();
    while (warmupIdx < markerPairs.length && ((deadline && deadline.timeRemaining() > 3) || (!deadline && performance.now() - start < 10))) {
      const [, item] = markerPairs[warmupIdx++];
      getSpan(item);
    }
    if (warmupIdx < markerPairs.length) {
      if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 250 });
      else setTimeout(() => run(null), 16);
    } else {
      warmupScheduled = false;
      updateNarrowCues();
      onDone?.();
    }
  };
  if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 250 });
  else setTimeout(() => run(null), 16);
}
// A word with several notes (a gloss inside a passage with a broader note) lights all of them (owner, 2026-11-04).
let hot = [], pinned = null, card = null, cardFor = null; // card: the quiet view's, below
function light(items) {
  if (card && !items) return; // the words stay lit while their card is open
  items = [items].flat().filter(Boolean);
  if (body.classList.contains("quiet")) items = items.filter((n) => !n.classList.contains("by-model"));
  article.classList.toggle("q-can", body.classList.contains("quiet") && items.some((n) => n.classList.contains("mn-q")));
  if (items.length === hot.length && items.every((x, i) => x === hot[i])) return;
  hot.forEach((x) => x.classList.remove("hot"));
  hot = items;
  hot.forEach((x) => x.classList.add("hot"));
  if (!canHighlight) return;
  const ranges = [...hot, pinned].filter(Boolean).flatMap((i) => [getSpan(i), ...englishOf(i)]).filter(Boolean);
  CSS.highlights.set("note-words", new Highlight(...ranges));
}
// Where Burton Englishes a passage himself, its card is on his English as well as on the Latin (owner, 2026-12-28)
function englishOf(item) {
  if (!item.classList.contains("mn-own")) return [];
  return (burtonByFid.get(item.id.replace(/^mt-/, "")) || []).filter((s) => !s.closest(".sidenote, .mn")).map((s) => {
    const r = document.createRange();
    r.selectNodeContents(s);
    return r;
  });
}
function pin(item) {
  pinned?.classList.remove("pinned");
  pinned = pinned === item ? null : item;
  pinned?.classList.add("pinned");
  hot = [];
  light(item);
}

// Narrow screens (owner, 2026-12-28): a tap on a word opens one panel at the foot of the screen with everything that is
// on it, the original first. The notes in it are copies without their ids; the page's own stay where they are.
let sheet = null;
const LANG_EN = { la: "Latin", grc: "Greek", it: "Italian", fr: "French", es: "Spanish", de: "German", nl: "Dutch",
  he: "Hebrew", ar: "Arabic", enm: "Middle English" };
function sheetOriginal(fid) {
  const fo = originalOf(fid);
  if (!fo) return null;
  const c = fo.cloneNode(true);
  c.querySelectorAll("a.nref, .mref, .ic-m, .sidenote, .mn, .ft, .para-cite").forEach((x) => x.remove());
  const lines = c.querySelectorAll(".l");
  const p = document.createElement("p");
  p.className = "sh-o";
  p.lang = fo.lang;
  p.textContent = (lines.length ? [...lines].map((l) => l.textContent.trim()).join("\n") : c.textContent)
    .replace(/\u00ad/g, "").trim();
  return p;
}
function sheetItem(item) {
  const c = item.cloneNode(true);
  for (const x of [c, ...c.querySelectorAll("[id]")]) x.removeAttribute("id");
  c.removeAttribute("popover");
  c.classList.remove("hot", "pinned", "flash");
  if (!item.matches(".mn-tr, .mn-own")) return [c];
  c.querySelector(".mn-k")?.remove();
  const src = c.querySelector(".mn-v > .mn-src"), by = src?.querySelector(".src-m")?.getAttribute("aria-label");
  const from = document.createElement("span");
  from.className = "sh-s";
  from.textContent = `from ${LANG_EN[item.dataset.lang] || "another language"}`;
  if (item.classList.contains("mn-own")) from.append(", by Burton himself");
  else if (by) from.append(`, ${by}`);
  else if (src) from.append(" ", ...src.childNodes); // a machine's ◇ keeps its own words
  src?.remove();
  const more = c.querySelector(".mn-more");
  if (more) {
    c.insertBefore(from, more);
    if (more.querySelector(".mn-alt[data-src]")) more.querySelector("summary").textContent = "other translations";
  } else c.append(from);
  return [sheetOriginal(item.id.replace(/^mt-/, "")), c].filter(Boolean);
}
function openSheet(items, y) {
  const inLine = !body.classList.contains("mode-gloss"); // the translation already stands in the text
  items = items.filter((n) => (!inLine || !n.classList.contains("mn-tr")) &&
    !(n.classList.contains("mn-gl") && !body.classList.contains("show-glosses")));
  if (!items.length) return;
  closeNote(false);
  if (!sheet) {
    sheet = document.createElement("div");
    sheet.className = "note-sheet";
    sheet.popover = "auto";
    sheet.tabIndex = -1;
    sheet.setAttribute("role", "region");
    sheet.setAttribute("aria-label", "Notes on these words");
    sheet.addEventListener("toggle", (ev) => {
      if (ev.newState !== "closed") return;
      body.classList.remove("sheet-open");
      light([]);
    });
    document.body.append(sheet);
  }
  // the translation first, then the narrowest note
  const order = [...items].sort((a, b) => b.matches(".mn-tr, .mn-own") - a.matches(".mn-tr, .mn-own"));
  sheet.replaceChildren(...order.flatMap(sheetItem));
  sheet.showPopover();
  sheet.scrollTop = 0;
  sheet.focus({ preventScroll: true });
  body.classList.add("sheet-open");
  light(items);
  const under = y + 48 - sheet.getBoundingClientRect().top; // the words tapped stay in sight
  if (under > 0) window.scrollBy({ top: under, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

if (article) {
  for (const [, item] of markerPairs) {
    item.addEventListener("mouseenter", () => light(item));
    item.addEventListener("mouseleave", () => light(pinned));
    item.addEventListener("click", (ev) => {
      if (ev.target.closest("a, summary, .prov, button")) return;
      // a shortened note opens whole where it is clicked, not only at its "more" (owner, 2026-11-21); not a translation
      // with its own ▾ for the other versions
      if (item.classList.contains("mn-fold") && !item.querySelector(".mn-more")) { opened.add(item); scheduleLayout(); }
      pin(item);
    });
  }
  const at = (ev) => {
    const pos = document.caretPositionFromPoint?.(ev.clientX, ev.clientY);
    const node = pos ? pos.offsetNode : document.caretRangeFromPoint?.(ev.clientX, ev.clientY)?.startContainer;
    const off = pos ? pos.offset : document.caretRangeFromPoint?.(ev.clientX, ev.clientY)?.startOffset;
    if (!node) return [];
    const blk = (node.nodeType === 1 ? node : node.parentElement)?.closest?.("p, li, .lg, blockquote, h1");
    if (blk) {
      for (const m of blk.querySelectorAll("a.nref, span.mref")) getSpan(noteOf(m));
    }
    const found = [];
    for (const [item, r] of spans) {
      try { if (r.isPointInRange(node, off)) found.push([r.toString().length, item]); } catch { /* another tree */ }
    }
    // on Burton's own English of a passage, the passage's card too
    for (let s = ev.target.closest?.(".burton-tr[data-for]"); s; s = s.parentElement.closest(".burton-tr[data-for]")) {
      const card = document.getElementById(`mt-${s.dataset.for}`);
      if (card && !found.some(([, item]) => item === card)) found.push([s.textContent.length, card]);
    }
    return found.sort((a, b) => a[0] - b[0]).map(([, item]) => item); // the narrowest first
  };
  let frame = 0;
  article.addEventListener("mousemove", (ev) => {
    if (ev.target.closest(".sidenote, .mn, .sn-more")) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => { const items = at(ev); light(items.length ? items : pinned); });
  });
  article.addEventListener("mouseleave", () => light(pinned));
  // keyboard: focusing a passage lights its card (and the card reads out through aria-describedby on narrow screens)
  article.addEventListener("focusin", (ev) => {
    const fid = ev.target.closest?.(".fp")?.dataset.fid;
    const card = fid && document.getElementById(`mt-${fid}`);
    if (card) light(card);
  });
  article.addEventListener("focusout", () => light(pinned));
  article.addEventListener("click", (ev) => {
    if (ev.target.closest("a, button, .sidenote, .mn, summary") || getSelection().toString()) return;
    const item = at(ev)[0];
    if (!item) return;
    if (isWide() && !item.classList.contains("sn-stacked")) pin(item);
    else if (canPopover) openSheet(at(ev), ev.clientY); // narrow screens: one panel with all that is on those words
  });
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && pinned) pin(pinned); });
}

// ---------------------------------------------------------------- translations
const burtonByFid = new Map();
for (const s of document.querySelectorAll(".burton-tr[data-for]")) {
  const k = s.dataset.for;
  let arr = burtonByFid.get(k);
  if (!arr) { arr = []; burtonByFid.set(k, arr); }
  arr.push(s);
}
for (const fp of document.querySelectorAll(".fp")) {
  const fid = fp.dataset.fid;
  fp.classList.toggle("has-card", !!document.getElementById(`mt-${fid}`)); // its note says all its hover box does
  const mine = burtonByFid.get(fid) || [];
  const link = (on) => {
    fp.classList.toggle("linked", on);
    mine.forEach((s) => s.classList.toggle("linked", on));
  };
  fp.addEventListener("mouseenter", () => link(true));
  fp.addEventListener("mouseleave", () => link(false));
  // a note of Burton's quoting the Latin he also renders in the text: pointing at the note lights his English, and
  // pointing at his English lights the note (owner, 2026-11-18)
  const holder = fp.closest(".sidenote");
  if (holder && mine.length) {
    holder.addEventListener("mouseenter", () => link(true));
    holder.addEventListener("mouseleave", () => link(false));
    mine.forEach((s) => {
      s.addEventListener("mouseenter", () => holder.classList.add("hot"));
      s.addEventListener("mouseleave", () => holder.classList.remove("hot"));
    });
  }
  fp.addEventListener("focusin", () => link(true));
  fp.addEventListener("focusout", () => link(false));
  mine.forEach((s) => {
    s.addEventListener("mouseenter", () => link(true));
    s.addEventListener("mouseleave", () => link(false));
  });
  // touch: tap pins the gloss; in English mode tap reveals the original
  fp.addEventListener("click", (ev) => {
    if (ev.target.closest("a")) return;
    if (body.classList.contains("mode-english")) fp.classList.toggle("show-orig");
    else if (body.classList.contains("mode-gloss") && (!body.classList.contains("mn-on") || fp.closest(".sidenote"))) {
      fp.classList.toggle("pinned");
    }
  });
  const ft = fp.querySelector(":scope > .ft");
  if (ft) {
    ft.tabIndex = -1;
    fp.addEventListener("keydown", (ev) => {
      if ((ev.key === "Enter" || ev.key === " ") && body.classList.contains("mode-english")) {
        ev.preventDefault();
        fp.classList.toggle("show-orig");
      }
    });
  }
}

// A long note between facing columns (stage 9) is shortened; "more" opens it, "less" shuts it.
document.addEventListener("click", (ev) => {
  const b = ev.target.closest?.(".ftr-more");
  if (b) {
    const open = b.closest(".ftr-note").classList.toggle("open");
    b.textContent = open ? "less" : "more";
    return;
  }
  const lit = ev.target.closest?.(".ft-lit-btn");
  if (lit) {
    ev.stopPropagation();
    const bodyEl = lit.parentElement?.querySelector(".ft-lit-v");
    if (bodyEl) {
      const open = bodyEl.hidden;
      bodyEl.hidden = !open;
      lit.setAttribute("aria-expanded", String(open));
    }
  }
});

// A long passage set facing its translation (stage 7, T12 B): pointing at a line lights it and its translation.
for (const fp of document.querySelectorAll(".fp-facing")) {
  const lines = [...fp.querySelectorAll("[data-r]")];
  const lit = (r) => lines.forEach((x) => x.classList.toggle("hot", r != null && x.dataset.r === r));
  fp.addEventListener("mouseover", (ev) => lit(ev.target.closest("[data-r]")?.dataset.r));
  fp.addEventListener("mouseleave", () => lit(null));
}

// ---------------------------------------------------------------- the synopses as Burton's sheets (2026-11-19)
// Without script every brace is open. Here: fit each sheet to its width branch by branch (R7), turn tall heads as the
// printer did, fold the braces the page marks to start folded, and open or fold a brace on rest or on a click. The
// rest works like a name's window: the brace fills with rubric, then opens one brace deep; rested on, it fills again
// and the branch is fixed in place; rested on still, its inner braces open one at a time. A branch opened by resting
// but not fixed folds a moment after the pointer leaves it. A Partition on the front page opens onto its sheets only.
const synSheets = [...document.querySelectorAll(".syn-sheet")];
if (synSheets.length) {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const T_OPEN = 600;  // AB-7 B: single-brace dwell (600ms opens 1 level only, no deep cascade)
  const kidsOf = (li) => li.querySelector(":scope > .syn-nb > .syn-kw > .syn-kids");
  const setShut = (li, shut) => {
    li.classList.toggle("syn-shut", shut);
    li.querySelector(":scope > .syn-nb > .syn-kw > .syn-brace")?.setAttribute("aria-expanded", String(!shut));
  };

  // the visible height of every branch (a folded one counts as one level), for the rules without script
  const relevel = (sheet) => {
    const h = new Map();
    for (const li of [...sheet.querySelectorAll(".syn-n")].reverse()) {  // children before parents
      const kids = kidsOf(li);
      if (!kids) { h.set(li, 0); continue; }
      if (li.classList.contains("syn-shut")) { h.set(li, 1); continue; }
      let m = 0;
      for (const c of kids.children) m = Math.max(m, h.get(c) ?? 0);
      h.set(li, 1 + m);
    }
    for (const [li, v] of h) li.dataset.h = v;
  };
  // R7, measured: a branch keeps its head beside its members while its width holds its head (at most 7em, as heads
  // wrap narrow), its brace and what its members need at least; a leaf needs 11em. A head that can be turned takes
  // one line's width. So the deepest branches give way first, as on the printed sheets.
  const ctx = document.createElement("canvas").getContext("2d");
  const fit = (sheet) => {
    sheet.classList.add("syn-fitted");
    const cs = getComputedStyle(sheet), fs = parseFloat(cs.fontSize);
    ctx.font = `${fs}px ${cs.fontFamily}`;
    const lis = [...sheet.querySelectorAll(".syn-n")];
    const need = new Map(), best = new Map(), upright = new Map();
    for (const li of [...lis].reverse()) {
      const kids = kidsOf(li);
      if (!kids) { need.set(li, 11 * fs); best.set(li, 11 * fs); continue; }
      const one = ctx.measureText(li.querySelector(":scope > .syn-nb > .syn-hd").textContent.trim()).width;
      let hw = li.classList.contains("syn-part") ? 14.6 * fs : Math.min(one, 7 * fs) + 0.3 * fs;
      if (li.classList.contains("syn-shut")) { need.set(li, hw + 7.4 * fs); best.set(li, need.get(li)); continue; }
      let m = 0;
      for (const c of kids.children) m = Math.max(m, best.get(c) ?? 0);
      upright.set(li, hw + 0.82 * fs + m);
      const lines = kids.children.length + kids.querySelectorAll(".syn-leaf").length;
      if (!li.matches(".syn-root, .syn-part") && one + 0.6 * fs < lines * 1.26 * fs * 0.6) hw = 1.6 * fs;
      need.set(li, hw + 0.82 * fs + m);
      best.set(li, Math.min(need.get(li), Math.max(11 * fs, m + 0.9 * fs)));
    }
    for (const li of lis) { delete li.dataset.fit; delete li.dataset.turn; }
    for (const li of lis) {  // parents first, so each width read already reflects the parents' choice
      if (!kidsOf(li) || li.offsetParent === null || li.classList.contains("syn-shut")) continue;
      const w = li.getBoundingClientRect().width;
      li.dataset.fit = w < need.get(li) ? "stack" : "side";
      // a head is turned only where the branch has no room for it upright, as the printer turned only to save width
      if (w >= need.get(li) && w < upright.get(li)) li.dataset.turn = "1";
    }
  };
  // R7b: a head that wraps to three lines or more, beside a brace taller than its one-line length, is turned
  const meter = Object.assign(document.createElement("span"), { style: "position:absolute;visibility:hidden;white-space:nowrap;left:-9999px" });
  document.body.append(meter);
  const turn = (sheet) => {
    const hds = [...sheet.querySelectorAll(".syn-n:not(.syn-leaf):not(.syn-shut):not(.syn-root):not(.syn-part) > .syn-nb > .syn-hd")];
    hds.forEach((hd) => hd.classList.remove("syn-rot"));
    const pick = [];
    for (const hd of hds) {
      const nb = hd.parentElement;
      if (nb.closest(".syn-shut") || !nb.parentElement.dataset.turn || getComputedStyle(nb).flexDirection !== "row") continue;
      const cs = getComputedStyle(hd), lh = parseFloat(cs.lineHeight) || 20;
      if (hd.getBoundingClientRect().height < lh * 2.5) continue;
      // the `font` shorthand reads empty under the edition's numeral settings, so its parts are copied
      for (const k of ["fontFamily", "fontSize", "fontStyle", "fontWeight", "letterSpacing"]) meter.style[k] = cs[k];
      meter.innerHTML = hd.innerHTML;
      if (meter.getBoundingClientRect().width + lh * 0.5 < nb.querySelector(":scope > .syn-kw").getBoundingClientRect().height) pick.push(hd);
    }
    pick.forEach((hd) => hd.classList.add("syn-rot"));
  };
  const refresh = (sheet) => { relevel(sheet); fit(sheet); turn(sheet); };
  // after a branch opens or folds: the columns at once, the turned heads once the heights have settled
  const settle = (sheet) => {
    relevel(sheet); fit(sheet);
    clearTimeout(sheet._st);
    sheet._st = setTimeout(() => turn(sheet), reduce.matches ? 0 : 1450);
  };

  // ---- opening and folding
  // Resting fills the brace (and underlines its head) with rubric, as a name's window fills its bar; each time the
  // fill completes, the branch opens one more full layer: first the branch itself, then every brace at its next
  // depth together, and so on while the pointer stays (owner, 2026-11-20: "multiple underlines are good! Each time
  // they finish they should open up another full bracket layer"). What resting opens stays open; a click folds it.
  // The heads of the Partitions and of each sheet's first layer are places to rest too, as they do not move when
  // their branch opens (the brace does).
  let rest = null;  // the trigger rested on: {li, timers, x, y}
  const fill = (li, ms) => {
    li.style.setProperty("--syn-fill", `${reduce.matches ? 0 : ms}ms`);
    li.classList.remove("syn-filling"); void li.offsetWidth; li.classList.add("syn-filling");
  };
  const unfill = (li) => li.classList.remove("syn-filling");
  const later = (fn, ms) => { const t = setTimeout(fn, reduce.matches ? 0 : ms); rest?.timers.push(t); return t; };
  const fix = (li) => li.classList.add("syn-fixed");
  // open one brace deep: the branch's own inner braces folded
  const open = (li) => {
    for (const n of li.querySelectorAll(".syn-n")) if (kidsOf(n)) setShut(n, true);
    setShut(li, false);
    fix(li);
    settle(li.closest(".syn-sheet"));
  };
  const fold = (li) => {
    for (const p of [li, ...li.querySelectorAll(".syn-n")]) p.classList.remove("syn-fixed", "syn-filling");
    setShut(li, true);
    settle(li.closest(".syn-sheet"));
  };
  // the next full layer inside an open branch: every folded brace at the shallowest depth whose way to it is open
  const nextLayer = (li) => {
    const depth = (n) => { let d = 0; for (let p = n.parentElement.closest(".syn-n"); p && p !== li; p = p.parentElement.closest(".syn-n")) d++; return d; };
    const c = [...li.querySelectorAll(".syn-n.syn-shut")].filter((n) => { const a = n.parentElement.closest(".syn-n.syn-shut"); return !a || !li.contains(a); });
    if (!c.length) return [];
    const d = Math.min(...c.map(depth));
    return c.filter((n) => depth(n) === d);
  };
  // open everything in a branch at once (the ⁜ sign of a Partition), or fold it back to its first layer
  const openAll = (li) => {
    for (const n of [li, ...li.querySelectorAll(".syn-n")]) if (kidsOf(n)) { setShut(n, false); fix(n); }
    settle(li.closest(".syn-sheet"));
  };
  const allOpen = (li) => !li.querySelector(".syn-n.syn-shut") && !li.classList.contains("syn-shut");
  const stopRest = () => {
    if (!rest) return;
    rest.timers.forEach(clearTimeout);
    for (const n of [rest.li, ...rest.li.querySelectorAll(".syn-filling")]) unfill(n);
    rest = null;
  };
  // AB-7 B: single-level dwell — resting on a folded brace for 600ms opens one layer cleanly and stops (no cascade).
  const step = (li) => {
    if (!li.classList.contains("syn-shut")) return;
    fill(li, T_OPEN);
    later(() => {
      unfill(li);
      if (li.classList.contains("syn-shut")) open(li);
    }, T_OPEN);
  };
  const startRest = (li, x, y) => {
    stopRest();
    if (!li.classList.contains("syn-shut")) return;
    rest = { li, timers: [], x, y };
    step(li);
  };
  const HEADS = ".syn-sheet .syn-part > .syn-nb > .syn-hd, .syn-sheet .syn-root:not(.syn-leaf) > .syn-nb > .syn-hd";
  const triggerOf = (el) => {
    if (el?.closest?.("a, .syn-all, .syn-note")) return null;  // a link or a sign in a head keeps its own work
    return el?.closest?.(`.syn-sheet .syn-brace, ${HEADS}`) || null;
  };

  // Only the reader's own movement counts: an opening branch moves the page under a still pointer (a head narrows to
  // Burton's measure and its brace slides away), and the browser then reports leaving and entering things the pointer
  // never moved over; those are ignored, so a rest lasts until the pointer itself moves off the brace.
  let lastX = -1, lastY = -1, movedAt = 0;
  const moving = () => performance.now() - movedAt < 160;
  document.addEventListener("pointermove", (ev) => {
    if (ev.pointerType === "touch") return;
    if (Math.hypot(ev.clientX - lastX, ev.clientY - lastY) > 1.5) movedAt = performance.now();
    lastX = ev.clientX; lastY = ev.clientY;
    if (!rest || Math.hypot(ev.clientX - rest.x, ev.clientY - rest.y) < 6) return;
    const tr = triggerOf(ev.target);
    if (tr && tr.closest(".syn-n") === rest.li) { rest.x = ev.clientX; rest.y = ev.clientY; } else stopRest();
  });
  document.addEventListener("pointerover", (ev) => {
    if (ev.pointerType === "touch" || (rest && !moving())) return;
    const tr = triggerOf(ev.target);
    if (!tr) return;
    const li = tr.closest(".syn-n");
    if (rest?.li !== li) startRest(li, ev.clientX, ev.clientY);
  });
  document.addEventListener("pointerout", (ev) => {
    if (ev.pointerType === "touch") return;
    if (!ev.relatedTarget) stopRest();  // out of the window
  });
  // keep the clicked brace where it was on screen while the sheet changes around it
  const anchored = (el, fn) => { const y = el.getBoundingClientRect().top; fn(); window.scrollBy(0, el.getBoundingClientRect().top - y); };
  document.addEventListener("click", (ev) => {
    const all = ev.target.closest(".syn-sheet .syn-all");
    if (all) {
      const li = all.closest(".syn-n");
      stopRest();
      if (allOpen(li)) anchored(all, () => { fold(li); });
      else openAll(li);
      all.setAttribute("aria-pressed", String(allOpen(li)));
      return;
    }
    const tr = triggerOf(ev.target);
    if (tr) {
      const li = tr.closest(".syn-n");
      stopRest();
      if (li.classList.contains("syn-shut")) open(li);  // one brace deep
      else anchored(tr, () => fold(li));
      li.querySelector(":scope > .syn-nb .syn-all")?.setAttribute("aria-pressed", "false");
      return;
    }
    const see = ev.target.closest(".syn-sheet a.syn-see");
    if (see) { ev.preventDefault(); history.pushState(null, "", see.getAttribute("href")); reveal(true); }
  });

  // a node reached by a link (a sign such as ♈, or a unit's "where this stands" link): open the way to it, fixed
  const reveal = (smooth) => {
    const target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
    const sheet = target?.closest?.(".syn-sheet");
    if (!sheet || !target.classList.contains("syn-n")) return;
    for (let n = target; n; n = n.parentElement.closest(".syn-n")) if (n.classList.contains("syn-shut")) { setShut(n, false); fix(n); }
    settle(sheet);
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "center", behavior: smooth && !reduce.matches ? "smooth" : "auto" });
  };
  window.addEventListener("hashchange", () => reveal(true));
  window.addEventListener("popstate", () => reveal(true));

  document.querySelectorAll(".syn-sheet .syn-all").forEach((b) => { b.hidden = false; });
  // fold what the page marks to start folded, without motion, then fit each sheet and keep it fitted
  for (const sheet of synSheets) {
    sheet.classList.add("syn-still");
    for (const li of sheet.querySelectorAll('[data-fold="shut"]')) setShut(li, true);
    refresh(sheet);
    requestAnimationFrame(() => requestAnimationFrame(() => sheet.classList.remove("syn-still")));
    let t = 0;
    new ResizeObserver(() => { clearTimeout(t); t = setTimeout(() => refresh(sheet), 120); }).observe(sheet);
  }
  document.fonts?.ready.then(() => synSheets.forEach(refresh));
  reveal(false);

  // the synopsis pages: open all, or fold each sheet to its first brace
  const tools = document.querySelector(".syn-tools");
  if (tools) {
    tools.hidden = false;
    tools.addEventListener("click", (ev) => {
      const b = ev.target.closest("button[data-syn]");
      if (!b) return;
      for (const sheet of synSheets) {
        for (const li of sheet.querySelectorAll(".syn-n")) {
          if (!kidsOf(li)) continue;
          li.classList.remove("syn-fixed");
          setShut(li, b.dataset.syn === "close" && !li.classList.contains("syn-root") && li.parentElement.closest(".syn-n")?.classList.contains("syn-root"));
        }
        settle(sheet);
      }
    });
  }
}

// ---------------------------------------------------------------- windows on names and cross-references (stage 5)
// Hovering a cited author's name or a cross-reference opens a window: the author's entry, or the opening of the
// passage referred to. Held still on the link, a bar fills along the window's foot; once full, the window stays
// while the pointer moves into it (CK3-style), and names inside it open windows of their own. A click follows the
// link. Esc closes them all.
const authorsData = Object.assign({}, ...[...document.querySelectorAll("script.authors-data")].map((s) => {
  try { return JSON.parse(s.textContent); } catch { return {}; }
}));
// obscure names the names sweep identified (stage 14): {form: {who, probable, label}}
const namesData = Object.assign({}, ...[...document.querySelectorAll("script.names-data")].map((s) => {
  try { return JSON.parse(s.textContent); } catch { return {}; }
}));
// Gowland embedded cross-note refs ("see above, n. 350 (DJR)"): {key: {cite, items, href, where}}
const gwRefsData = Object.assign({}, ...[...document.querySelectorAll("script.gw-refs-data")].map((s) => {
  try { return JSON.parse(s.textContent); } catch { return {}; }
}));
const previews = new Map(); // href -> Promise of {title, text}
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function preview(href) {
  if (!previews.has(href)) {
    previews.set(href, fetch(href).then((r) => r.text()).then((t) => {
      const d = new DOMParser().parseFromString(t, "text/html");
      const art = d.querySelector("article.unit");
      art?.querySelectorAll(".sidenote, .nref, .mn-pool, .mref, .ft, .ftr, .gowland-tr, .cx-b, .ic-m, .sr-only, .ini, script")
        .forEach((x) => x.remove());
      const p = art && [...art.querySelectorAll("p")].find((x) => !x.matches("[class*=head]") && x.textContent.trim());
      const text = (p?.textContent || "").replace(/­/g, "").replace(/\s+/g, " ").trim();
      return { title: d.querySelector("h1")?.textContent.trim() || "", text: text.length > 420 ? text.slice(0, 420) + "…" : text };
    }).catch(() => null));
  }
  return previews.get(href);
}
async function windowFor(trig) {
  const box = document.createDocumentFragment();
  if (trig.classList.contains("nm-x")) {
    const n = namesData[trig.dataset.name];
    if (!n) return null;
    box.append(el("p", "pw-h", trig.textContent.replace(/­/g, "")));
    const p = el("p", "pw-t", (n.probable ? "Probably " + n.who : n.who) + " ");
    const pv = el("span", "prov");
    pv.title = n.label;
    pv.setAttribute("aria-label", n.label);
    pv.setAttribute("role", "img");
    pv.tabIndex = 0;
    p.append(pv);
    box.append(p);
    return box;
  }
  if (trig.classList.contains("nm")) {
    const a = authorsData[trig.dataset.author];
    if (!a) return null;
    box.append(el("p", "pw-h", a.name + (a.dates ? `, ${a.dates}` : "")));
    // from the margin, a written-out citation: the work cited there (owner, 2026-11-20: "noting their associated text")
    const cited = trig.classList.contains("cx-a") ? trig.textContent.replace(/­/g, "").trim() : "";
    if (cited && cited !== a.name && !a.name.includes(cited)) box.append(el("p", "pw-c", `Cited here: ${cited}`));
    if (a.about) {
      const p = el("p", "pw-t", a.about + " ");
      if (a.by) {
        const pv = el("span", "prov");
        const full = `Entry drafted by ${a.by}${a.checked ? ", checked by the owner" : ", not yet checked"}`;
        pv.title = full;
        pv.setAttribute("aria-label", full);
        pv.setAttribute("role", "img");
        p.append(pv);
      }
      box.append(p);
    }
    const links = el("p", "pw-l");
    const entry = el("a", null, "All citations");
    entry.href = trig.href;
    links.append(entry);
    if (article) {
      const pk = el("button", "pw-peek", "Side peek");
      pk.type = "button";
      pk.dataset.href = trig.href;
      links.append(" · ", pk);
    }
    if (a.qid) {
      const w = el("a", null, "Wikipedia");
      w.href = `https://www.wikidata.org/wiki/Special:GoToLinkedPage/enwiki/${encodeURIComponent(a.qid)}`;
      w.rel = "noopener";
      w.target = "_blank";
      links.append(" · ", w);
    }
    box.append(links);
    return box;
  }
  if (trig.classList.contains("gw-ref")) {
    const d = gwRefsData[trig.dataset.gwRef];
    if (!d) return null;
    box.append(el("p", "pw-h", `Gowland’s note: ${d.cite}`));
    const multi = d.items.length > 1;
    for (const it of d.items) {
      const p = el("p", "pw-t");
      if (multi) {
        p.append(el("b", null, `n. ${it.n}`), " · ");
      }
      if (it.lemma) {
        p.append(el("i", null, it.lemma), " — ");
      }
      p.append(it.text + " ");
      const ms = el("span", "mn-src");
      const sm = el("span", "src-m src-g", "g");
      sm.title = "Gowland 2021";
      ms.append(sm);
      p.append(ms);
      box.append(p);
    }
    if (d.href) {
      const links = el("p", "pw-l");
      const open = el("a", "pw-open", `Open in ${d.where || "context"} →`);
      open.href = d.href;
      links.append(open);
      const dest = new URL(d.href, location.href);
      if (article && dest.pathname !== location.pathname) {
        const pk = el("button", "pw-peek", "Side peek");
        pk.type = "button";
        pk.dataset.href = d.href;
        links.append(" · ", pk);
      }
      box.append(links);
    }
    return box;
  }
  const pv = await preview(trig.href);
  if (!pv) return null;
  box.append(el("p", "pw-h", pv.title), el("p", "pw-t", pv.text));
  const open = el("a", "pw-open", "Open this passage →");
  open.href = trig.href;
  box.append(el("p", "pw-l"));
  box.lastChild.append(open);
  if (article) {
    const pk = el("button", "pw-peek", "Side peek");
    pk.type = "button";
    pk.dataset.href = trig.href;
    box.lastChild.append(" · ", pk);
  }
  return box;
}
const pops = []; // the open windows, outermost first: {el, trig, locked, lt, ct}
function closeFrom(i) {
  while (pops.length > i) { const p = pops.pop(); clearTimeout(p.lt); clearTimeout(p.ct); p.el.remove(); }
}
function levelOf(node) {
  const w = node.closest?.(".pw");
  return w ? pops.findIndex((p) => p.el === w) + 1 : 0;
}
async function openWindow(trig, lock = false) {
  if (body.classList.contains("quiet") && trig.matches("a.nm") && article?.contains(trig)) { // on a click, in the one card
    if (lock) showCard({ items: noteIn(trig) ? [] : itemsOver(trig), name: trig, rect: trig.getBoundingClientRect(), from: trig });
    return;
  }
  const lvl = levelOf(trig);
  if (pops[lvl]?.trig === trig) {
    clearTimeout(pops[lvl].ct);
    if (lock) {
      pops[lvl].locked = true;
      pops[lvl].el?.classList.add("locked");
    }
    return;
  }
  closeFrom(lvl);
  const p = { trig, locked: lock };
  pops.push(p);
  const content = await windowFor(trig);
  if (!content || pops[lvl] !== p) { if (pops[lvl] === p) closeFrom(lvl); return; }
  const w = el("div", "pw");
  w.setAttribute("role", "dialog");
  if (p.locked) w.classList.add("locked");
  w.append(content, el("span", "pw-bar"));
  document.body.append(w);
  p.el = w;
  const r = trig.getBoundingClientRect();
  const left = Math.max(16, Math.min(r.left, innerWidth - w.offsetWidth - 16));
  const below = r.bottom + 8 + w.offsetHeight < innerHeight || r.top < w.offsetHeight + 16;
  w.style.left = `${left + scrollX}px`;
  w.style.top = `${(below ? r.bottom + 6 : r.top - w.offsetHeight - 6) + scrollY}px`;
  if (!p.locked) p.lt = setTimeout(() => { p.locked = true; w.classList.add("locked"); }, 650);
  w.addEventListener("mouseenter", () => { clearTimeout(p.ct); pops.slice(0, lvl).forEach((q) => clearTimeout(q.ct)); });
  w.addEventListener("mouseleave", (ev) => {
    if (ev.relatedTarget && pops.slice(lvl + 1).some((q) => q.el?.contains(ev.relatedTarget))) return;
    p.ct = setTimeout(() => closeFrom(lvl), 300);
  });
}
const POP = "a.nm, a.xref, button.gw-ref";
const touchOrNarrow = () => !wide.matches || matchMedia("(hover: none), (pointer: coarse)").matches;
let hoverTimer = 0, pointerMovedAt = 0;
document.addEventListener("pointermove", () => { pointerMovedAt = performance.now(); }, { passive: true });
document.addEventListener("mouseover", (ev) => {
  const t = ev.target.closest?.(POP);
  if (!t || !wide.matches || performance.now() - pointerMovedAt > 250) return;
  if (peekPane && !peekPane.hidden && !t.closest(".side-peek")) return;
  clearTimeout(hoverTimer);
  hoverTimer = setTimeout(() => openWindow(t), 120);
});
document.addEventListener("mouseout", (ev) => {
  const t = ev.target.closest?.(POP);
  if (!t) return;
  clearTimeout(hoverTimer);
  const lvl = levelOf(t), p = pops[lvl];
  if (!p || p.trig !== t) return;
  if (!p.locked) { closeFrom(lvl); return; }
  if (ev.relatedTarget && p.el?.contains(ev.relatedTarget)) return;
  p.ct = setTimeout(() => closeFrom(lvl), 350);
});
document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && pops.length) {
    const trig = pops[0]?.trig;
    closeFrom(0);
    trig?.focus();
  }
});
// F4: two-tap preview parity for author and xref links on touch/narrow screens
document.addEventListener("click", (ev) => {
  const a = ev.target.closest?.("a.nm:not(.nm-x), a.xref");
  if (!a) {
    if (pops.length && !ev.target.closest(".pw, button.gw-ref, a.nm-x")) closeFrom(0);
    return;
  }
  if (!touchOrNarrow() || body.classList.contains("text-only")) return;
  if (pops[levelOf(a)]?.trig === a) return; // second tap follows the link
  ev.preventDefault();
  openWindow(a, true);
});
// an identified name with no page of its own, or an embedded Gowland cross-note ref: click/Enter/Space locks/toggles popup
function openName(ev) {
  const t = ev.target.closest?.("a.nm-x, button.gw-ref");
  if (!t || (ev.type === "keydown" && ev.key !== "Enter" && ev.key !== " ")) return;
  ev.preventDefault();
  ev.stopPropagation();
  clearTimeout(hoverTimer);
  pointerMovedAt = 0;
  const lvl = levelOf(t);
  if (pops[lvl]?.trig === t && pops[lvl]?.locked) closeFrom(lvl);
  else openWindow(t, true);
}
document.addEventListener("click", openName);
document.addEventListener("keydown", openName);

// ---------------------------------------------------------------- the quiet view (owner, 2026-12-29)
// Beside the text only Burton's own notes, and a translation where he gives no English or only part of it. The other
// notes are one faint mark on their words, always the same, and a click brings everything about those words in one card.
//   Every name keeps its card, but only its first mention on the page is marked. A passage Burton translates himself in
//   full is not marked: the page already says what it means.
//   Nothing a model wrote is shown here (owner, 2026-12-29: "in read mode there shouldn't be any machine generated
//   notes"): its notes, glosses, references, identifications and second translations are left out, found by the ◇ each
//   one carries. One thing stays, behind a click and with its ◇: a translation where no person has made one.
const noteIn = (n) => n.closest(".sidenote, .mn");
const byModel = (n) => n.classList.contains("by-model");
for (const sign of article?.querySelectorAll(".prov") || []) {
  sign.closest(".mn-gl, .mn-ic, .mn-note, .mn-alt, .mn-lit, .ft-lit, .sn-tr, .cx, .kjv, .ft-note")?.classList.add("by-model");
}
// a model's word on where a passage comes from has no ◇ of its own: it stands under the translation that has
article?.querySelectorAll(".mn-alt:not([data-src]), .ft-machine > :is(.ft-src, .ft-note)").forEach((n) => n.classList.add("by-model"));
article?.querySelectorAll(".mn-more").forEach((d) => {
  if (![...d.querySelectorAll(".mn-alt")].some((n) => !byModel(n))) d.classList.add("by-model");
});
// Latin in Burton's own notes that only a model has translated: its English waits behind the Latin
article?.querySelectorAll(".sn-tr.by-model[data-src=machine]").forEach((t) => {
  t.closest(".sidenote").querySelectorAll(".fo[lang]").forEach((f) => f.classList.add("q-la"));
});
for (const [, n] of markerPairs) {
  if (!n.classList.contains("mn")) continue;
  const fp = n.classList.contains("mn-tr") ? passages.get(n.id.replace(/^mt-/, "")) : null;
  const machine = n.querySelector(":scope > .mn-v")?.dataset.src === "machine";
  if (fp && !machine && !fp.matches(".st-full, .st-paraphrase")) fp.classList.add("fp-in");
  else n.classList.add("mn-q");
}
const inQuiet = () => body.classList.contains("quiet");
const quietItems = markerPairs.map(([, n]) => n).filter((n) => n.classList.contains("mn-q") && !byModel(n));
const switchedOn = (n) => !body.classList.contains(`no-${noteSource(n)}`);
const wanted = (n) => switchedOn(n) && !byModel(n) && (n.classList.contains("mn-q") || !isWide()); // the margin is not said twice
const firstNames = (() => {
  const seen = new Set(), out = [];
  for (const a of article?.querySelectorAll("a.nm") || []) {
    const k = a.dataset.author ? `a:${a.dataset.author}` : `n:${a.dataset.name}`;
    if (seen.has(k) || noteIn(a) || a.classList.contains("nm-x")) continue; // (nm-x: identified by a model alone)
    seen.add(k);
    out.push(a);
  }
  return out;
})();
// Burton's citations in his own sentence stand in it as he wrote them here, and the card writes them out. Such a note is
// on all of the citation, from its first word to the § the full view puts there.
const citeWords = new Map();
for (const sign of article?.querySelectorAll(".ic-m[data-for]") || []) {
  const item = document.getElementById(sign.dataset.for), from = item && markerByNote.get(item);
  if (!from) continue;
  const r = document.createRange();
  r.setStartAfter(from);
  r.setEndBefore(sign);
  if (r.collapsed || !r.toString().trim()) { // nothing of it but what the full view takes out of the line
    const block = blockOf(sign), signs = [...block.querySelectorAll(".ic-m[data-for]")], before = signs[signs.indexOf(sign) - 1];
    const first = [...block.querySelectorAll(".cx-b")].find((c) => !c.closest(".cx") &&
      (!before || before.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING));
    if (!first || !(first.compareDocumentPosition(sign) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
    r.setStartBefore(first);
  }
  citeWords.set(item, r);
}
const wordsOf = (n) => citeWords.get(n) || getSpan(n);
// a stretch of Burton's words, without the notes that stand inside it in the page's code
function onlyText(range, skip) {
  const top = range.commonAncestorContainer;
  if (top.nodeType === 3) return [range];
  const w = document.createTreeWalker(top, NodeFilter.SHOW_TEXT, { acceptNode: (n) => !range.intersectsNode(n) || !n.data.trim() ||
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
const drawnWords = new Map(); // note -> its words, as marked
function marked(n) {
  if (!drawnWords.has(n)) {
    const r = wordsOf(n);
    drawnWords.set(n, r ? onlyText(r, citeWords.has(n) ? SKIP.replace(", .cx-b", "") : SKIP) : []);
  }
  return drawnWords.get(n);
}
let marksFor = "";
function drawMarks() {
  if (!canHighlight || !article) return;
  if (!inQuiet()) {
    if (marksFor) { CSS.highlights.delete("quiet-marks"); marksFor = ""; stopsForKeys(false); }
    return;
  }
  if (warmupIdx < markerPairs.length) return; // drawn when every note's words are found
  const now = `${isWide()} ${body.className.replace(/\b(bar-\S+|sheet-open)\b/g, "")}`;
  if (now === marksFor) return;
  marksFor = now;
  const ranges = firstNames.map((a) => { const r = document.createRange(); r.selectNodeContents(a); return r; });
  for (const n of quietItems) {
    if (switchedOn(n) && !n.classList.contains("mn-own")) ranges.push(...marked(n));
  }
  if (!isWide()) for (const [, n] of markerPairs) if (n.matches(".mn-tr:not(.mn-q)") && switchedOn(n)) ranges.push(...marked(n));
  CSS.highlights.set("quiet-marks", new Highlight(...ranges));
  stopsForKeys(true);
}
// The marked words can be reached with Tab too: a name or a foreign passage already can, and the other notes' anchors
// become buttons while the page is quiet.
function stopsForKeys(on) {
  for (const a of article.querySelectorAll("a.nm-x")) { // a name only a model identified has nothing to open here
    if (on && !itemsOver(a).length) { a.tabIndex = -1; a.removeAttribute("role"); }
    else { a.tabIndex = 0; a.setAttribute("role", "button"); }
  }
  for (const n of quietItems) {
    const m = markerByNote.get(n);
    // (a note that begins inside a name comes up with the name: Enter there shows every note on its words)
    if (m.dataset.fo || !m.matches(".mref") || m.parentElement.closest("a, button")) continue;
    if (on && switchedOn(n) && marked(n).length) {
      m.tabIndex = 0;
      m.setAttribute("role", "button");
      m.removeAttribute("aria-hidden");
      const words = marked(n).map((r) => r.toString()).join("").replace(/\u00ad/g, "").trim();
      m.setAttribute("aria-label", `Note on “${words.length > 60 ? `${words.slice(0, 60)}…` : words}”`);
    } else if (m.hasAttribute("role")) {
      ["tabindex", "role", "aria-label"].forEach((k) => m.removeAttribute(k));
      m.setAttribute("aria-hidden", "true");
    }
  }
}

function closeCard(refocus) {
  if (!card) return;
  const back = cardFor;
  card.remove();
  card = cardFor = null;
  light(pinned);
  if (refocus) back?.focus?.({ preventScroll: true });
}
async function showCard({ items = [], name = null, extra = [], rect, from = null }) {
  // who someone is: Gowland's identification if there is one. The edition's own entries were drafted by a model, so of
  // them the card keeps the name, the dates and the way to Burton's citations.
  const known = name && items.some((n) => n.dataset.kind === "identity");
  let who = null;
  if (name && !name.classList.contains("nm-x")) {
    const found = await windowFor(name);
    if (found) {
      who = el("div", "q-who");
      who.append(found);
      who.querySelectorAll(known ? ".pw-t, .pw-h" : ".pw-t").forEach((x) => x.remove());
    }
  }
  const notes = items.flatMap((n) => {
    const kids = sheetItem(n);
    return isWide() && kids.length > 1 ? kids.slice(1) : kids; // on a wide window the original is lit in the line above
  });
  const kids = [known ? null : who, ...notes, ...extra, known ? who : null].filter(Boolean);
  if (!kids.length) return;
  closeCard(false);
  closeFrom(0);
  closeNote(false);
  card = el("div", "note-sheet q-card");
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-label", "About these words");
  card.tabIndex = -1;
  const x = el("button", "q-x", "×");
  x.type = "button";
  x.setAttribute("aria-label", "Close");
  x.addEventListener("click", () => closeCard(true));
  card.append(...kids, x);
  document.body.append(card);
  cardFor = from;
  light(items);
  if (isWide()) {
    const w = card.offsetWidth, h = card.offsetHeight;
    const below = rect.bottom + 8 + h < innerHeight || rect.top < h + 16;
    card.style.left = `${Math.max(16, Math.min(rect.left - 14, innerWidth - w - 16)) + scrollX}px`;
    card.style.top = `${(below ? rect.bottom + 7 : rect.top - h - 7) + scrollY}px`;
  } else {
    const under = rect.bottom + 14 - card.getBoundingClientRect().top; // the words tapped stay in sight
    if (under > 0) window.scrollBy({ top: under, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
  card.focus({ preventScroll: true });
}
// everything on the words at a point, the narrowest first, and the line of the words it is on
function wordsAt(ev) {
  const pos = document.caretPositionFromPoint?.(ev.clientX, ev.clientY);
  const old = pos ? null : document.caretRangeFromPoint?.(ev.clientX, ev.clientY);
  const node = pos ? pos.offsetNode : old?.startContainer, off = pos ? pos.offset : old?.startOffset;
  if (!node) return [];
  const line = (rects) => [...rects].find((c) => ev.clientX >= c.left - 2 && ev.clientX <= c.right + 2 &&
    ev.clientY >= c.top - 3 && ev.clientY <= c.bottom + 3);
  const found = [];
  for (const [, item] of markerPairs) {
    const r = wordsOf(item);
    if (!r) continue;
    try { if (!r.isPointInRange(node, off)) continue; } catch { continue; }
    const rect = line(r.getClientRects());
    if (rect) found.push({ item, size: r.toString().length, rect });
  }
  for (let s = ev.target.closest?.(".burton-tr[data-for]"); s; s = s.parentElement.closest(".burton-tr[data-for]")) {
    const item = document.getElementById(`mt-${s.dataset.for}`);
    if (item && !found.some((f) => f.item === item)) {
      found.push({ item, size: s.textContent.length, rect: line(s.getClientRects()) || s.getBoundingClientRect() });
    }
  }
  return found.sort((a, b) => a.size - b.size);
}
function latinCard(latin) { // Latin in one of Burton's notes that only a model has translated
  const lines = [...latin.closest(".sidenote").querySelectorAll(".sn-tr.by-model[data-src=machine]")].map((s) => {
    const c = s.cloneNode(true);
    c.classList.remove("by-model");
    return c;
  });
  showCard({ extra: lines, rect: latin.getBoundingClientRect(), from: latin });
}
function itemsOver(e) { // the notes on any of an element's words
  const r = document.createRange();
  r.selectNodeContents(e);
  return markerPairs.map(([, n]) => n).filter((n) => {
    const w = wanted(n) && wordsOf(n);
    return w && w.compareBoundaryPoints(Range.END_TO_START, r) < 0 && w.compareBoundaryPoints(Range.START_TO_END, r) > 0;
  });
}
if (article) {
  document.addEventListener("click", (ev) => {
    if (!inQuiet() || ev.button || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
    const t = ev.target;
    if (t.closest(".q-card .pw-peek")) { setTimeout(() => closeCard(false)); return; }
    if (t.closest(".q-card, .pw, .side-peek")) return;
    if (!article.contains(t)) { closeCard(false); return; }
    const stop = () => { ev.preventDefault(); ev.stopPropagation(); };
    const name = t.closest("a.nm");
    const verse = isWide() && !name && t.closest(".cx") && t.closest(".sidenote")?.querySelector(".sn-bible");
    if (verse && switchedOnKjv()) { // a Bible verse waits behind its reference in Burton's note
      stop();
      const c = verse.cloneNode(true);
      c.classList.add("q-verse");
      c.querySelectorAll(".kjv-more").forEach((b) => b.remove());
      c.querySelector(".kjv")?.classList.remove("fold");
      const ref = t.closest(".cx").querySelector(".cx-e")?.textContent.replace(/\.$/, "") || "";
      showCard({ extra: [el("p", "pw-h", ref), c], rect: t.getBoundingClientRect() });
      return;
    }
    const latin = !name && t.closest(".fo.q-la");
    if (latin && switchedOnTr()) {
      stop();
      latinCard(latin);
      return;
    }
    if (!name && (noteIn(t) || t.closest("a, button, summary, .prov"))) { closeCard(false); return; }
    if (getSelection().toString()) return;
    const key = ev.detail === 0; // Enter on a name, not a click at a point
    const hits = noteIn(t) || key ? [] : wordsAt(ev);
    const items = name && key && !noteIn(name) ? itemsOver(name) : hits.map((h) => h.item).filter(wanted);
    if (!name && !items.length) { closeCard(false); return; } // a note already in the margin lights, as in the full view
    stop();
    if (name && cardFor === name) { closeCard(false); return; }
    showCard({ items, name, rect: name ? name.getBoundingClientRect() : hits.find((h) => h.item === items[0]).rect, from: name });
  }, true);
  article.addEventListener("keydown", (ev) => {
    if (!inQuiet() || (ev.key !== "Enter" && ev.key !== " ") || !ev.target.matches(".mref[role], .fo")) return;
    const m = ev.target.matches(".mref") ? ev.target : null;
    if (!m && ev.target.matches(".q-la") && switchedOnTr()) { ev.preventDefault(); ev.stopPropagation(); latinCard(ev.target); return; }
    if (!m && noteIn(ev.target)) return;
    const items = m ? [noteOf(m)] : itemsOver(ev.target);
    if (!items.length) return;
    ev.preventDefault();
    ev.stopPropagation();
    const at = m ? wordsOf(items[0]).getClientRects()[0] : ev.target.getClientRects()[0];
    showCard({ items, rect: at, from: ev.target });
  });
  article.addEventListener("focusin", (ev) => { if (ev.target.matches(".mref[role]")) light(noteOf(ev.target)); });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && card && !pops.length) { ev.stopPropagation(); closeCard(true); }
  }, true);
  window.addEventListener("resize", () => closeCard(false));
}
function switchedOnTr() { return !body.classList.contains("no-trans"); }
function switchedOnKjv() { return !body.classList.contains("no-kjv"); }

// ---------------------------------------------------------------- the front page (stage 4)
// Pointing at a panel of the engraving shows its stanza under the way in (owner, 2026-11-03: T14, R4 B); the last one
// pointed at stays when the pointer leaves the engraving, old Democritus's to begin with (owner, 2026-11-21)
const stanzaBox = document.querySelector(".front-stanza");
if (stanzaBox) {
  // the hint beside the first stanza goes once the reader has pointed at a panel, and stays gone (owner, 2026-11-21)
  const hint = stanzaBox.querySelector(".fs-hint, .fs-st-hint");
  const HINT = "burton-hint-seen";
  try { if (hint && localStorage.getItem(HINT)) hint.hidden = true; } catch { /* private window */ }
  let currentSt = stanzaBox.querySelector(".fs-st:not([hidden])")?.dataset.st || "1";
  let tapping = false;
  const show = (st) => {
    currentSt = st;
    stanzaBox.querySelectorAll(".fs-st").forEach((d) => { d.hidden = d.dataset.st !== st; });
    if (hint && !hint.hidden) {
      hint.hidden = true;
      try { localStorage.setItem(HINT, "1"); } catch { /* private window */ }
    }
  };
  for (const a of document.querySelectorAll(".front .fs-panel")) {
    a.addEventListener("pointerdown", () => { tapping = true; setTimeout(() => { tapping = false; }, 400); });
    a.addEventListener("mouseenter", () => { if (!touchOrNarrow()) show(a.dataset.st); });
    a.addEventListener("focus", () => { if (!tapping) show(a.dataset.st); });
    a.addEventListener("click", (ev) => {
      tapping = false;
      if (stanzaBox.offsetHeight && touchOrNarrow() && currentSt !== a.dataset.st) { // on a phone no stanza is shown
        ev.preventDefault();
        show(a.dataset.st);
      }
    });
  }
  // a stanza's margin items and the words they hang on light each other, as in the reader; a tap or click holds the
  // pair lit until the next (owner, 2026-11-21)
  const pair = (el) => {
    const id = el.classList.contains("fs-anc") ? el.dataset.for : el.id;
    return [stanzaBox.querySelector(`.fs-anc[data-for="${CSS.escape(id)}"]`), document.getElementById(id)].filter(Boolean);
  };
  let held = null;
  for (const el of stanzaBox.querySelectorAll(".fs-anc, .fs-mn")) {
    el.addEventListener("mouseenter", () => pair(el).forEach((x) => x.classList.add("hot")));
    el.addEventListener("mouseleave", () => pair(el).forEach((x) => { if (!held?.includes(x)) x.classList.remove("hot"); }));
    el.addEventListener("click", (ev) => {
      if (ev.target.closest("a[href]")) return;  // a link in a note keeps its own work
      const p = pair(el);
      const same = held && held[0] === p[0];
      held?.forEach((x) => x.classList.remove("hot", "pinned"));
      held = same ? null : p;
      held?.forEach((x) => x.classList.add("hot", "pinned"));
    });
  }
}
// AB-3 A: The engraving's title panel wakes gently after a 280ms dwell at 1.72x with radial vignette
const frontMap = document.querySelector(".front .fs-map");
const titleZone = frontMap?.querySelector(".fs-title");
if (frontMap && titleZone) {
  let zoomTimer = 0;
  const dwellMs = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 280;
  titleZone.addEventListener("mouseenter", () => {
    if (touchOrNarrow()) return;
    clearTimeout(zoomTimer);
    zoomTimer = setTimeout(() => frontMap.classList.add("fs-zoomed"), dwellMs);
  });
  titleZone.addEventListener("mouseleave", () => clearTimeout(zoomTimer));
  frontMap.addEventListener("mouseleave", () => {
    clearTimeout(zoomTimer);
    frontMap.classList.remove("fs-zoomed");
  });
  titleZone.addEventListener("click", (ev) => {
    clearTimeout(zoomTimer);
    if (touchOrNarrow()) {
      ev.preventDefault();
      ev.stopPropagation();
      frontMap.classList.toggle("fs-zoomed");
    }
  });
  document.addEventListener("click", (ev) => {
    if (!frontMap.contains(ev.target)) frontMap.classList.remove("fs-zoomed");
  });
}
// ---------------------------------------------------------------- facing translations (stage 4)
// A Latin poem of the front matter with Gowland's translation beside it (private build): his page is fetched and
// set in a second column; Burton's notes then open as pop-ups, the margins being taken.
for (const a of document.querySelectorAll("a[data-facing]")) {
  let col = null;
  const open = async () => {
    if (!col) {
      try {
        const page = new DOMParser().parseFromString(await (await fetch(a.href)).text(), "text/html");
        const art = page.querySelector("article.unit");
        if (!art || !article) return;
        col = document.createElement("aside");
        col.className = "facing-t";
        col.dataset.resp = "gowland";
        col.setAttribute("aria-label", a.textContent);
        art.querySelectorAll("[id]").forEach((e) => e.removeAttribute("id"));
        col.append(...art.childNodes);
        article.after(col);
      } catch { return; }
    }
    col.hidden = false;
    body.classList.add("facing-on");
    a.setAttribute("aria-expanded", "true");
    scheduleLayout();
  };
  const close = () => {
    if (col) col.hidden = true;
    body.classList.remove("facing-on");
    a.setAttribute("aria-expanded", "false");
    scheduleLayout();
  };
  a.setAttribute("aria-expanded", "false");
  a.addEventListener("click", (ev) => {
    ev.preventDefault();
    if (body.classList.contains("facing-on")) close(); else open();
  });
  if (wide.matches) open();
}

apply();
applyDone = true;

// ---------------------------------------------------------------- silk-ribbon place memory (E2)
(() => {
  const RIBBON = "burton-ribbon";
  const loadRibbon = () => { try { return JSON.parse(localStorage.getItem(RIBBON) || "null"); } catch { return null; } };
  const saveRibbon = (data) => { try { localStorage.setItem(RIBBON, JSON.stringify(data)); } catch { /* private */ } };
  const rb = loadRibbon();
  // home.html: returning reader sees Enter + Continue ☞ side by side
  const frontEnter = document.querySelector(".front-enter");
  if (frontEnter && rb?.latest?.unit) {
    const first = frontEnter.querySelector(".enter-first");
    const cont = frontEnter.querySelector(".enter-cont");
    if (first && cont) {
      first.textContent = "From the beginning";
      cont.href = `${rb.latest.unit}/${rb.latest.pid ? `#${rb.latest.pid}` : ""}`;
      cont.title = `Continue reading ${rb.latest.title || rb.latest.unit}`;
      cont.hidden = false;
      frontEnter.classList.add("has-ribbon");
    }
  }
  // Contents drawer & front contents: quiet Silk Ribbon shortcut (icon only, no literal "Silk ribbon:" label)
  if (rb?.latest?.unit) {
    for (const nav of document.querySelectorAll(".toc-panel > nav, .contents-all > nav")) {
      const p = el("p", "toc-ribbon");
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "ic-ribbon");
      svg.setAttribute("viewBox", "0 0 12 16");
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("focusable", "false");
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", "M2 1.2h8v13.3L6 11.2 2 14.5z");
      svg.append(path);
      const sr = el("span", "sr-only", "Saved reading place: ");
      const a = el("a", null, rb.latest.title || rb.latest.unit);
      a.href = new URL(`${rb.latest.unit}/${rb.latest.pid ? `#${rb.latest.pid}` : ""}`, root).href;
      a.title = `Saved reading place: ${rb.latest.title || rb.latest.unit}`;
      p.append(svg, sr, a);
      nav.prepend(p);
    }
  }
  // Unit page: save place as reader scrolls; offer quiet resume banner when returning higher up
  if (article && !body.classList.contains("page-back") && article.id && article.id !== "table") {
    const unitId = article.id;
    const saved = rb?.units?.[unitId];
    if (saved?.pid && !location.hash) {
      const target = document.getElementById(saved.pid);
      if (target && target.getBoundingClientRect().top > window.innerHeight * 0.85) {
        const pnum = (saved.pid.match(/-p(\d+)$/)?.[1] || "");
        const bar = el("p", "unit-resume", "Last read here: ");
        const a = el("a", null, `Continue at ${pnum ? `¶${pnum}` : "your place"} →`);
        a.href = `#${saved.pid}`;
        const x = el("button", "ur-close", "×");
        x.type = "button";
        x.setAttribute("aria-label", "Dismiss");
        x.addEventListener("click", () => bar.remove());
        a.addEventListener("click", () => bar.remove());
        bar.append(a, " ", x);
        article.prepend(bar);
      }
    }
    let saveTimer = 0;
    const record = () => {
      if (window.scrollY <= 180) return;
      const top = [...article.querySelectorAll("p[id]")].find((p) => isLive(p) && p.getBoundingClientRect().bottom > 56);
      if (!top) return;
      const data = loadRibbon() || { units: {} };
      const title = document.querySelector("h1")?.textContent.trim() || unitId;
      const pct = Math.round(100 * window.scrollY / Math.max(document.documentElement.scrollHeight - window.innerHeight, 1));
      const rec = { pid: top.id, pct, ts: Date.now() };
      data.units = data.units || {};
      data.units[unitId] = rec;
      data.latest = { unit: unitId, pid: top.id, title, ts: rec.ts };
      saveRibbon(data);
    };
    window.addEventListener("scroll", () => {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(record, 350);
    }, { passive: true });
  }
})();

// ---------------------------------------------------------------- paragraph pilcrow citation copy (E3)
if (article && article.querySelector("p[id]")) {
  const btn = el("button", "para-cite", "¶");
  btn.type = "button";
  btn.hidden = true;
  btn.setAttribute("aria-label", "Copy citation link to this paragraph");
  btn.title = "Copy citation link";
  article.append(btn);
  let currentPara = null, copiedTimer = 0;
  const moveTo = (p) => {
    if (!p || body.classList.contains("text-only")) return;
    currentPara = p;
    btn.style.top = `${p.offsetTop}px`;
    btn.hidden = false;
  };
  article.addEventListener("mouseover", (ev) => {
    const p = ev.target.closest?.("p[id]");
    if (p && !p.className.includes("head")) moveTo(p);
  });
  article.addEventListener("focusin", (ev) => {
    const p = ev.target.closest?.("p[id]");
    if (p && !p.className.includes("head")) moveTo(p);
  });
  btn.addEventListener("click", async () => {
    if (!currentPara) return;
    const unitTitle = document.querySelector("h1")?.textContent.trim() || article.id;
    const unitLabel = /^\d/.test(article.id) ? `${article.id} ${unitTitle}` : unitTitle;
    const pnum = currentPara.id.match(/-p(\d+)$/)?.[1];
    let pb = "";
    for (const x of article.querySelectorAll(".pb[data-n]")) {
      if (x.compareDocumentPosition(currentPara) & Node.DOCUMENT_POSITION_FOLLOWING) pb = x.dataset.n;
      else break;
    }
    const base = location.href.split("#")[0];
    const cite = `Burton, The Anatomy of Melancholy, ${unitLabel}${pnum ? `, ¶${pnum}` : ""}${pb ? ` [p. ${pb}]` : ""} — ${base}#${currentPara.id}`;
    try { await navigator.clipboard?.writeText(cite); } catch { /* clipboard unavailable */ }
    btn.textContent = "✓";
    btn.classList.add("copied");
    btn.setAttribute("aria-label", "Copied citation");
    clearTimeout(copiedTimer);
    copiedTimer = setTimeout(() => {
      btn.textContent = "¶";
      btn.classList.remove("copied");
      btn.setAttribute("aria-label", "Copy citation link to this paragraph");
    }, 1200);
  });
}

// ---------------------------------------------------------------- live filter, sort, A-Z jump bar (E4)
(() => {
  const tools = document.querySelector(".idx-tools");
  const table = document.querySelector(".author-index");
  if (tools && table) {
    tools.hidden = false;
    const input = tools.querySelector(".idx-filter");
    const count = tools.querySelector(".idx-count");
    const bar = tools.querySelector(".alpha-bar");
    const tbody = table.querySelector("tbody");
    const rows = [...tbody.querySelectorAll("tr")];
    let activeLetter = "";
    const letters = [...new Set(rows.map((r) => r.dataset.letter).filter(Boolean))].sort();
    const applyFilter = () => {
      const q = (input.value || "").trim().toLowerCase();
      let shown = 0;
      for (const r of rows) {
        const hitL = !activeLetter || r.dataset.letter === activeLetter;
        const hitQ = !q || r.dataset.name.includes(q) || r.dataset.forms.includes(q) || r.dataset.field.includes(q);
        const vis = hitL && hitQ;
        r.hidden = !vis;
        if (vis) shown++;
      }
      count.textContent = `${shown} of ${rows.length} authors`;
    };
    const mkBtn = (label, ltr) => {
      const b = el("button", null, label);
      b.type = "button";
      b.setAttribute("aria-pressed", String(ltr === activeLetter));
      b.addEventListener("click", () => {
        activeLetter = activeLetter === ltr ? "" : ltr;
        bar.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b && !!activeLetter)));
        if (!activeLetter) bar.firstChild?.setAttribute("aria-pressed", "true");
        applyFilter();
      });
      return b;
    };
    bar.append(mkBtn("All", ""));
    for (const l of letters) bar.append(mkBtn(l, l));
    input.addEventListener("input", applyFilter);
    for (const btn of table.querySelectorAll(".sort-btn")) {
      btn.addEventListener("click", () => {
        const key = btn.dataset.sort;
        const nextDir = btn.dataset.dir === "asc" ? "desc" : btn.dataset.dir === "desc" ? "asc" : (key === "cites" ? "desc" : "asc");
        table.querySelectorAll(".sort-btn").forEach((b) => delete b.dataset.dir);
        btn.dataset.dir = nextDir;
        rows.sort((a, b) => {
          const cmp = key === "cites"
            ? Number(a.dataset.cites) - Number(b.dataset.cites)
            : a.dataset.name.localeCompare(b.dataset.name);
          return nextDir === "asc" ? cmp : -cmp;
        });
        rows.forEach((r) => tbody.append(r));
      });
    }
    applyFilter();
  } else if (tools && article?.querySelector("h2[id^='table-']")) {
    tools.hidden = false;
    const input = tools.querySelector(".idx-filter");
    const count = tools.querySelector(".idx-count");
    const bar = tools.querySelector(".alpha-bar");
    const headings = [...article.querySelectorAll("h2[id^='table-']")];
    const items = [...article.querySelectorAll("p.tabl")];
    for (const h of headings) {
      const a = el("a", null, h.id.replace("table-", ""));
      a.href = `#${h.id}`;
      bar.append(a);
    }
    const applyTableFilter = () => {
      const q = (input.value || "").trim().toLowerCase();
      let shown = 0;
      for (const p of items) {
        const vis = !q || p.textContent.replace(/­/g, "").toLowerCase().includes(q);
        p.hidden = !vis;
        if (vis) shown++;
      }
      for (let i = 0; i < headings.length; i++) {
        let cur = headings[i].nextElementSibling, any = false;
        while (cur && !cur.matches("h2")) { if (cur.matches("p.tabl") && !cur.hidden) { any = true; break; } cur = cur.nextElementSibling; }
        headings[i].hidden = !any;
      }
      count.textContent = q ? `${shown} matching entries` : `${items.length} entries`;
    };
    input.addEventListener("input", applyTableFilter);
    applyTableFilter();
  }
})();

// ---------------------------------------------------------------- keyboard parity (E5)
document.addEventListener("keydown", (ev) => {
  if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
  if (ev.target.matches("input, textarea, select, [contenteditable]")) return;
  if (ev.key === "/") {
    const hs = document.querySelector(".hsearch");
    if (hs) {
      ev.preventDefault();
      hs.classList.add("open");
      hs.querySelector("input")?.focus();
      return;
    }
    const inp = document.querySelector('.idx-filter, input[type="search"]');
    if (inp) { ev.preventDefault(); inp.focus(); }
  } else if (ev.key === "[" || ev.key === "]") {
    const sel = ev.key === "[" ? 'a.sz-prev, .pager a[rel="prev"]' : 'a.sz-next, .pager a[rel="next"]';
    const link = document.querySelector(sel);
    if (link) { ev.preventDefault(); location.href = link.href; }
  } else if ((ev.key === "p" || (ev.key === "Enter" && ev.shiftKey)) && document.activeElement?.matches("a.nm, a.xref, button.gw-ref")) {
    ev.preventDefault();
    clearTimeout(hoverTimer);
    pointerMovedAt = 0;
    openWindow(document.activeElement, true);
  }
});

// ---------------------------------------------------------------- Sortes Burtonianae (V2)
let sortesCache = null;
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest?.(".sortes-btn");
  if (!b) return;
  try {
    sortesCache ||= await fetch(new URL("assets/sortes.json", root)).then((r) => r.json());
    const pool = sortesCache.length > 1 && article?.id
      ? sortesCache.filter((u) => u.key !== article.id)
      : sortesCache;
    if (!pool.length) return;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    location.href = new URL(pick.href, root).href;
  } catch { /* offline without cache */ }
});

// ---------------------------------------------------------------- the contents page
// Its Sections are folded; a link to a place inside one opens it (the crumbs, old links).
const sections = [...document.querySelectorAll(".contents-page .ct-sec")];
if (sections.length) {
  const reach = () => {
    let e = null;
    try { e = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch { /* not an id */ }
    const d = e?.closest?.(".ct-sec");
    if (d && !d.open) { d.open = true; e.scrollIntoView(); }
  };
  reach();
  window.addEventListener("hashchange", reach);
  const all = document.querySelector(".ct-all");
  const say = () => { all.textContent = sections.every((d) => d.open) ? "Fold every Section" : "Open every Section"; };
  all.hidden = false;
  say();
  all.addEventListener("click", () => { const open = !sections.every((d) => d.open); sections.forEach((d) => { d.open = open; }); });
  sections.forEach((d) => d.addEventListener("toggle", say));
}

// ---------------------------------------------------------------- AB-9 S2: In-page split Side-Peek pane
let peekPane = null, peekStack = [], lastPeekTrigger = null;
const peekHtmlCache = new Map();
function ensurePeekPane() {
  if (peekPane) return peekPane;
  peekPane = document.createElement("aside");
  peekPane.className = "side-peek";
  peekPane.hidden = true;
  peekPane.setAttribute("aria-label", "Side peek");
  const hd = el("div", "sp-pane-hd");
  const back = el("button", "sp-pane-back", "← Back");
  back.type = "button";
  back.hidden = true;
  const title = el("span", "sp-pane-title", "");
  const full = el("a", "sp-pane-full", "Open full page →");
  const close = el("button", "sp-pane-close", "×");
  close.type = "button";
  close.setAttribute("aria-label", "Close side peek");
  const bodyEl = el("div", "sp-pane-body");
  bodyEl.tabIndex = -1;
  hd.append(back, title, full, close);
  peekPane.append(hd, bodyEl);
  document.body.append(peekPane);
  back.addEventListener("click", () => {
    if (peekStack.length > 1) {
      peekStack.pop();
      loadPeekUrl(peekStack[peekStack.length - 1], false);
    }
  });
  close.addEventListener("click", () => closeSidePeek(true));
  bodyEl.addEventListener("click", (ev) => {
    const a = ev.target.closest?.("a[href]");
    if (!a || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey || ev.button !== 0) return;
    if (a.target === "_blank") return;
    const base = peekStack[peekStack.length - 1] || location.href;
    const dest = new URL(a.getAttribute("href"), base);
    if (dest.origin !== location.origin) return;
    ev.preventDefault();
    if (dest.pathname === location.pathname && dest.hash) {
      location.hash = dest.hash;
      return;
    }
    loadPeekUrl(dest.href, true);
  });
  return peekPane;
}
function closeSidePeek(restoreFocus) {
  if (!peekPane || peekPane.hidden) return;
  peekPane.hidden = true;
  peekStack = [];
  if (restoreFocus && lastPeekTrigger?.isConnected) lastPeekTrigger.focus();
  lastPeekTrigger = null;
}
async function loadPeekUrl(url, push = true) {
  const pane = ensurePeekPane();
  const back = pane.querySelector(".sp-pane-back");
  const titleEl = pane.querySelector(".sp-pane-title");
  const fullEl = pane.querySelector(".sp-pane-full");
  const bodyEl = pane.querySelector(".sp-pane-body");
  const parsed = new URL(url, location.href);
  if (push && peekStack[peekStack.length - 1] !== parsed.href) peekStack.push(parsed.href);
  back.hidden = peekStack.length <= 1;
  fullEl.href = parsed.href;
  titleEl.textContent = "Loading…";
  bodyEl.innerHTML = "";
  pane.hidden = false;
  try {
    const pageUrl = parsed.href.split("#")[0];
    if (!peekHtmlCache.has(pageUrl)) {
      peekHtmlCache.set(pageUrl, fetch(pageUrl).then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.text();
      }));
    }
    const rawHtml = await peekHtmlCache.get(pageUrl);
    if (peekStack[peekStack.length - 1] !== parsed.href) return;
    const doc = new DOMParser().parseFromString(rawHtml, "text/html");
    const src = doc.querySelector("article.unit, article.prose");
    if (!src) { location.href = parsed.href; return; }
    const clone = src.cloneNode(true);
    clone.querySelectorAll("script, .part-syn, .mn-pool").forEach((x) => x.remove());
    clone.querySelectorAll(".part[hidden]").forEach((x) => x.removeAttribute("hidden"));
    clone.querySelectorAll("[id]").forEach((e) => {
      e.setAttribute("data-orig-id", e.id);
      e.removeAttribute("id");
    });
    clone.querySelectorAll("a[href]").forEach((a) => {
      const h = a.getAttribute("href");
      if (h && !h.startsWith("#")) a.href = new URL(h, parsed).href;
    });
    const heading = doc.querySelector("h1")?.textContent.trim() || doc.title.split(" · ")[0];
    titleEl.textContent = heading;
    bodyEl.replaceChildren(...clone.childNodes);
    const frag = parsed.hash ? decodeURIComponent(parsed.hash.slice(1)) : "";
    const target = frag && bodyEl.querySelector(`[data-orig-id="${CSS.escape(frag)}"]`);
    if (target) {
      target.scrollIntoView({ block: "center", behavior: "auto" });
      pulseArrival(target);
    } else {
      bodyEl.scrollTop = 0;
    }
  } catch {
    closeSidePeek(false);
    location.href = parsed.href;
  }
}
if (article) {
  document.addEventListener("click", (ev) => {
    if (ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey || ev.button !== 0) return;
    const peekBtn = ev.target.closest?.(".pw-peek");
    if (peekBtn?.dataset.href) {
      ev.preventDefault();
      lastPeekTrigger = peekBtn;
      clearTimeout(hoverTimer);
      pointerMovedAt = 0;
      closeFrom(0);
      loadPeekUrl(peekBtn.dataset.href, true);
      return;
    }
    if (!wide.matches || body.classList.contains("text-only")) return;
    const a = ev.target.closest?.("a.xref, a.nm:not(.nm-x)");
    if (!a || !article.contains(a) || a.closest(".part-syn, .syn-badge, .toc-panel, .unit-resume")) return;
    const dest = new URL(a.href, location.href);
    if (dest.origin !== location.origin || dest.pathname === location.pathname) return;
    ev.preventDefault();
    lastPeekTrigger = a;
    clearTimeout(hoverTimer);
    pointerMovedAt = 0;
    closeFrom(0);
    loadPeekUrl(dest.href, true);
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && peekPane && !peekPane.hidden) {
      ev.stopPropagation();
      closeSidePeek(true);
    }
  });
}

// ---------------------------------------------------------------- AB-9 S3: Nutshell expandable humoral & apothecary term chips
let termsPromise = null, compiledTerms = null;
function ensureTerms() {
  if (termsPromise) return termsPromise;
  termsPromise = fetch(new URL("assets/glossary-terms.json", root))
    .then((r) => (r.ok ? r.json() : []))
    .then((list) => {
      const byKey = new Map();
      const formToKey = new Map();
      const forms = [];
      for (const item of list) {
        const key = item.head.toLowerCase();
        byKey.set(key, item);
        for (const f of item.forms || []) {
          const fl = f.toLowerCase();
          if (!formToKey.has(fl)) {
            formToKey.set(fl, key);
            forms.push(f);
          }
        }
      }
      forms.sort((a, b) => b.length - a.length);
      const escRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const rx = forms.length
        ? new RegExp(`(?<![A-Za-z])(${forms.map(escRx).join("|")})(?![A-Za-z])`, "gi")
        : null;
      compiledTerms = { byKey, formToKey, rx };
      return compiledTerms;
    })
    .catch(() => {
      compiledTerms = { byKey: new Map(), formToKey: new Map(), rx: null };
      return compiledTerms;
    });
  return termsPromise;
}
function hydrateChipsIn(rootEl, skipKeys = new Set()) {
  if (!compiledTerms?.rx) return;
  const { formToKey, rx } = compiledTerms;
  const seenCard = new Set(skipKeys);
  const w = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => n.parentElement?.closest(".term-chip, .term-drawer, .mn-k, .mn-lem, .mn-src, .prov, .sr-only, a, button")
      ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  const nodes = [];
  for (let n = w.nextNode(); n; n = w.nextNode()) nodes.push(n);
  let replaced = false;
  for (const txt of nodes) {
    const val = txt.nodeValue;
    rx.lastIndex = 0;
    let m, last = 0;
    const parts = [];
    while ((m = rx.exec(val))) {
      const matched = m[1];
      const tkey = formToKey.get(matched.toLowerCase());
      if (!tkey || seenCard.has(tkey)) continue;
      seenCard.add(tkey);
      if (m.index > last) parts.push(document.createTextNode(val.slice(last, m.index)));
      const btn = el("button", "term-chip", matched);
      btn.type = "button";
      btn.dataset.term = tkey;
      btn.setAttribute("aria-expanded", "false");
      parts.push(btn);
      last = m.index + matched.length;
    }
    if (parts.length) {
      replaced = true;
      if (last < val.length) parts.push(document.createTextNode(val.slice(last)));
      const frag = document.createDocumentFragment();
      for (const p of parts) frag.append(p);
      txt.parentNode.replaceChild(frag, txt);
    }
  }
  return replaced;
}
let chipsScheduled = false;
function scheduleChipHydration() {
  if (chipsScheduled || !article || body.classList.contains("text-only")) return;
  chipsScheduled = true;
  ensureTerms().then((data) => {
    if (!data?.rx) return;
    const cards = [...article.querySelectorAll(".mn-tr .mn-tx, .mn-note, .mn-gw, .sn-tr .mn-tx")];
    let idx = 0, any = false;
    const work = (deadline) => {
      const t0 = performance.now();
      while (idx < cards.length && ((deadline && deadline.timeRemaining() > 3) || (!deadline && performance.now() - t0 < 8))) {
        const c = cards[idx++];
        if (!c.dataset.chipped) {
          c.dataset.chipped = "1";
          if (hydrateChipsIn(c)) any = true;
        }
      }
      if (idx < cards.length) {
        if (window.requestIdleCallback) requestIdleCallback(work, { timeout: 300 });
        else setTimeout(() => work(null), 16);
      } else if (any && isWide()) {
        scheduleLayout();
      }
    };
    if (window.requestIdleCallback) requestIdleCallback(work, { timeout: 300 });
    else setTimeout(() => work(null), 16);
  });
}
if (!isWide()) scheduleChipHydration();
document.addEventListener("click", async (ev) => {
  const chip = ev.target.closest?.(".term-chip");
  if (!chip) return;
  ev.stopPropagation();
  const data = await ensureTerms();
  const key = (chip.dataset.term || "").toLowerCase();
  const info = data.byKey.get(key);
  if (!info) return;
  const open = chip.getAttribute("aria-expanded") !== "true";
  chip.setAttribute("aria-expanded", String(open));
  const next = chip.nextElementSibling;
  if (open) {
    if (next?.classList.contains("term-drawer")) {
      next.hidden = false;
    } else {
      const drawer = el("span", "term-drawer");
      drawer.lang = "en";
      const b = el("b", null, info.head);
      const ren = info.render && info.render.toLowerCase() !== info.head.toLowerCase() ? ` (${info.render})` : "";
      drawer.append(b, `${ren} — ${info.note}`);
      const used = new Set([key]);
      let cur = chip.parentElement;
      while (cur && cur.classList?.contains("term-drawer")) {
        const prevBtn = cur.previousElementSibling;
        if (prevBtn?.dataset?.term) used.add(prevBtn.dataset.term.toLowerCase());
        cur = cur.parentElement;
      }
      hydrateChipsIn(drawer, used);
      chip.after(drawer);
    }
    const card = chip.closest(".mn, .sidenote");
    if (card?.classList.contains("mn-fold")) { opened.add(card); scheduleLayout(); }
    else if (card) scheduleLayout();
  } else if (next?.classList.contains("term-drawer")) {
    next.hidden = true;
    if (chip.closest(".mn, .sidenote")) scheduleLayout();
  }
});

// ---------------------------------------------------------------- offline (installable app)
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  navigator.serviceWorker.register(new URL("sw.js", root)).catch(() => {});
}
