// ================================================================ TRIAL ONLY: the strip that runs the two readings
// Read / Study, a clock, two tallies and a page of results. Everything stays in this browser. It says nothing about
// the design of either page, and goes when the trial does.
(() => {
  const KEY2 = "burton-read-trial";
  const blank = () => ({ mode: "read", ms: { read: 0, study: 0 }, cards: { read: 0, study: 0 }, notes: [] });
  let st;
  try { st = Object.assign(blank(), JSON.parse(localStorage.getItem(KEY2) || "{}")); } catch { st = blank(); }
  const save = () => { try { localStorage.setItem(KEY2, JSON.stringify(st)); } catch { /* private window: this visit only */ } };
  const btn = (cls, text, fn) => { const b = el("button", cls, text); b.type = "button"; b.addEventListener("click", fn); return b; };
  const clock = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;
  const NAMES = { read: "Read", study: "Study" }, TEN = 600000;
  let on = 0; // when the clock was started, 0 while stopped

  const strip = el("div", "tr-strip");
  strip.setAttribute("role", "group");
  strip.setAttribute("aria-label", "Reading trial");
  const modes = el("span", "tr-mode"), tally = el("span", "tr-tally");
  const mb = Object.fromEntries(["read", "study"].map((m) => [m, btn("", NAMES[m], () => setMode(m))]));
  modes.append(mb.read, mb.study);
  const time = btn("tr-time", "", () => (on ? stop() : start()));
  const word = (kind, long, short) => {
    const b = btn("", "", () => mark(kind, b));
    b.append(el("span", "tr-w", short), el("span", "tr-long", long), " ", el("span", "tr-n", "0"));
    return b;
  };
  const want = word("wanted", " something", "Wanted"), skip = word("ignored", " something", "Ignored");
  want.title = "You wanted to know something and it wasn’t there";
  skip.title = "Something was there and you passed over it, or wished it away";
  tally.append(want, skip);
  const resBtn = btn("", "Results", () => { res.hidden = !res.hidden; if (!res.hidden) results(); resBtn.setAttribute("aria-expanded", String(!res.hidden)); });
  resBtn.setAttribute("aria-expanded", "false");
  strip.append(modes, time, tally, resBtn);
  const res = el("div", "tr-res");
  res.hidden = true;
  document.body.append(res, strip);
  body.classList.add("has-tr");

  const spent = (m) => st.ms[m] + (on && st.mode === m ? Date.now() - on : 0);
  const count = (m, kind) => st.notes.filter((n) => n.mode === m && n.kind === kind).length;
  function bank() { if (on) { st.ms[st.mode] += Date.now() - on; on = Date.now(); } save(); }
  function start() { on = Date.now(); draw(); }
  function stop() { bank(); on = 0; draw(); }
  function draw() {
    const ms = spent(st.mode);
    time.textContent = `${on ? "❚❚" : "▶"} ${clock(ms)}${ms >= TEN ? " ✓" : ""}`;
    time.dataset.on = on ? "1" : "0";
    const say = on ? "Pause the clock" : "Start the clock";
    time.title = ms >= TEN ? `Ten minutes of ${NAMES[st.mode]} done. ${say}` : say;
    time.setAttribute("aria-label", `${say}, ${clock(ms)} of ${NAMES[st.mode]} so far`);
    for (const m of ["read", "study"]) mb[m].setAttribute("aria-pressed", String(m === st.mode));
    want.querySelector(".tr-n").textContent = count(st.mode, "wanted");
    skip.querySelector(".tr-n").textContent = count(st.mode, "ignored");
  }
  function setMode(m) {
    bank();
    st.mode = m;
    save();
    setReading(m === "read");
    draw();
    if (!res.hidden) results();
  }
  // where on the page: the words selected, else the paragraph across the middle of the window
  function here() {
    const sel = getSelection().toString().replace(/\u00ad/g, "").replace(/\s+/g, " ").trim().slice(0, 90);
    const at = getSelection().rangeCount && sel ? getSelection().anchorNode?.parentElement?.closest("p[id], .lg[id], blockquote[id]") : null;
    const mid = innerHeight / 2;
    const p = at || [...article.querySelectorAll("p[id]")].filter((x) => !inWords(x)).findLast((x) => x.getBoundingClientRect().top <= mid) || article.querySelector("p[id]");
    return { id: p.id, words: sel, lit: hot.length && !sel ? (getSpan(hot[0])?.toString() || "").replace(/\u00ad/g, "").trim().slice(0, 90) : "" };
  }
  function mark(kind, b) {
    const h = here();
    st.notes.push({ kind, mode: st.mode, id: h.id, words: h.words || h.lit, at: spent(st.mode) });
    save();
    draw();
    b.classList.add("tr-hit");
    setTimeout(() => b.classList.remove("tr-hit"), 350);
    getSelection().removeAllRanges(); // so the next press is not filed under the same words
    if (!res.hidden) results();
  }
  const place = (id) => `¶${id.match(/-p(\d+)$/)?.[1] || id}`;
  const rate = (m, n) => (spent(m) >= 30000 ? (n * TEN / spent(m)).toFixed(1) : "–");
  function results() {
    bank();
    res.replaceChildren();
    const t = el("table"), hd = el("tr");
    hd.append(el("th"), el("th", null, "Read"), el("th", null, "Study"));
    const th = el("thead"), tb = el("tbody");
    th.append(hd);
    const row = (label, f) => { const r = el("tr"); r.append(el("th", null, label), el("td", null, f("read")), el("td", null, f("study"))); tb.append(r); };
    row("Time read", (m) => clock(spent(m)));
    row("Wanted something that wasn’t there", (m) => String(count(m, "wanted")));
    row("Ignored something that was", (m) => String(count(m, "ignored")));
    row("Wanted, per ten minutes", (m) => rate(m, count(m, "wanted")));
    row("Ignored, per ten minutes", (m) => rate(m, count(m, "ignored")));
    row("Cards opened", (m) => (m === "read" ? String(st.cards.read) : "–"));
    t.append(th, tb);
    res.append(t);
    if (st.notes.length) {
      const ul = el("ul");
      for (const n of st.notes) {
        const li = el("li"), a = el("a", null, place(n.id));
        a.href = `#${n.id}`;
        li.append(el("small", null, `${NAMES[n.mode]} ${clock(n.at)} · `), `${n.kind === "wanted" ? "wanted" : "ignored"} at `, a);
        if (n.words) li.append(`: “${n.words}”`);
        ul.append(li);
      }
      res.append(ul);
    } else res.append(el("p", null, "Nothing noted yet. Select words before you press a button and they are saved with it."));
    const act = el("p", "tr-act");
    const copy = btn("", "Copy results", async () => {
      const ok = await navigator.clipboard?.writeText(asText()).then(() => true, () => false);
      copy.textContent = ok ? "Copied" : "Could not copy";
      setTimeout(() => { copy.textContent = "Copy results"; }, 1500);
    });
    let sure = 0;
    const clear = btn("", "Start again", () => {
      if (!sure) { clear.textContent = "Clear everything?"; sure = setTimeout(() => { sure = 0; clear.textContent = "Start again"; }, 3000); return; }
      clearTimeout(sure);
      on = 0;
      st = Object.assign(blank(), { mode: st.mode });
      save(); draw(); results();
    });
    act.append(copy, clear);
    res.append(act);
  }
  function asText() {
    const line = (m) => `${NAMES[m]}: ${clock(spent(m))} read, wanted ${count(m, "wanted")}, ignored ${count(m, "ignored")}${m === "read" ? `, cards opened ${st.cards.read}` : ""}`;
    return ["Read / Study trial, 3.2.3.1", line("read"), line("study"), "",
      ...st.notes.map((n) => `${NAMES[n.mode]} ${clock(n.at)} ${n.kind} at ${place(n.id)}${n.words ? `: “${n.words}”` : ""}`)].join("\n");
  }
  document.addEventListener("rd-card", () => { st.cards.read += 1; save(); });
  document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && !res.hidden) resBtn.click(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden && on) stop(); }); // another tab is not reading
  window.addEventListener("pagehide", bank);
  // pressing a button must not lose the words selected
  strip.addEventListener("mousedown", (ev) => { if (ev.target.closest("button")) ev.preventDefault(); });
  setInterval(() => { if (on) draw(); }, 1000);
  setReading(st.mode === "read");
  draw();
})();
