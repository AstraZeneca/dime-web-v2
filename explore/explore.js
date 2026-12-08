/* Explorer tab 2: the paper's BioMysteryBench memory on the same live-graph engine as the BixBench run,
   with subject and kind filters, held-back toggle, reviewed-text highlight and a details panel. */
(async function () {
  const $ = (id) => document.getElementById(id);
  const V = await fetch("../assets/data/current.json").then(r => r.json());
  const data = await fetch("../assets/data/" + V.bmb_graph).then(r => r.json());
  const SUBJ = data.subjects, nText = data.principles.filter(p => p.t).length;
  $("ex-ntext").textContent = nText;
  const fmt = (n) => Math.round(n).toLocaleString("en-GB");
  const ui = { subj: new Set([0, 1, 2, 3]), kind: new Set(["m", "t"]), held: true, text: false };
  let g = null, lastR = null;

  const filter = () => (ui.subj.size === 4 && ui.kind.size === 2 && ui.held) ? null
    : (n) => ui.subj.has(SUBJ.indexOf(n.subject)) && ui.kind.has(n.pkind) && (ui.held || !n.held);
  const ranges = (xs) => { const out = []; let a = null, b = null;
    for (const x of xs) { if (a === null) { a = b = x; } else if (x === b + 1) b = x; else { out.push(a === b ? a : a + "–" + b); a = b = x; } }
    if (a !== null) out.push(a === b ? a : a + "–" + b); return out.join(", "); };
  const heldRounds = (idx) => data.iters.filter(it => (it.H || []).includes(idx)).map(it => it.i);
  const showDetail = (n) => {
    if (!n) { $("ex-detail").innerHTML = `<p class="small">Click a principle to see it here.</p>`; return; }
    const hr = heldRounds(n.idx);
    $("ex-detail").innerHTML = `<div class="ex-kind ${n.pkind}">${n.pkind === "m" ? "Method" : "Check"} · ${n.subject}</div>
      ${n.text ? `<blockquote>“${n.text}”</blockquote>` : `<p class="small ex-notext">Text not shown here: only a reviewed set of ${nText} principles is shown in full.</p>`}
      <ul class="ex-facts"><li>Written in round ${n.created}, from an attempt at problem ${data.problems[data.principles[n.idx].home].id}.</li>
        <li>Picked ${Math.round(n.usage)} time${Math.round(n.usage) === 1 ? "" : "s"} so far; trust ${n.trust.toFixed(2)}.</li>
        <li>${hr.length ? `Held back in round${hr.length > 1 ? "s" : ""} ${ranges(hr)}.` : "Never held back."}</li></ul>
      ${n.text ? `<p class="fine">Written by the model from its own attempts, without the answer. May be wrong.</p>` : ""}`;
  };
  const onFrame = (r) => {
    $("ex-rv").textContent = r.iteration;
    $("ex-stats").innerHTML = `<b>${(r.accuracy * 100).toFixed(1)}%</b> correct · <b>${fmt(r.principles)}</b> principles · <b>${r.held}</b> held back`;
    if (!$("ex-scrub").matches(":active")) $("ex-scrub").value = Math.round(r.progress * 1000);
    if (r.iterIndex !== lastR) { lastR = r.iterIndex; if (g && g.selected()) showDetail(g.selected()); }
  };
  const sync = () => { const on = g && g.isPlaying(); $("ex-play").textContent = on ? "❚❚" : "▶"; $("ex-play").setAttribute("aria-label", on ? "Pause" : "Play"); };
  const start = () => {
    if (g) return;
    g = DiMEGraph({ canvas: $("ex-graph"), data, interactive: true, onFrame, secondsPerIter: 2.2, labelCount: innerWidth < 700 ? 2 : 6,
      fillFraction: 0.9, fitQuantile: 0.004, maxAnisotropy: 1.25, showBackdrop: false, onPick: showDetail });
    $("ex-play").addEventListener("click", () => { g.toggle(); sync(); });
    $("ex-scrub").addEventListener("input", () => { g.seek($("ex-scrub").value / 1000); sync(); });
    sync();
  };
  const refilter = () => { if (g) g.setFilter(filter()); };
  document.querySelectorAll("#panel-bmb [data-s]").forEach(el => el.addEventListener("change", () => { el.checked ? ui.subj.add(+el.dataset.s) : ui.subj.delete(+el.dataset.s); refilter(); }));
  document.querySelectorAll("#panel-bmb [data-k]").forEach(el => el.addEventListener("change", () => { el.checked ? ui.kind.add(el.dataset.k) : ui.kind.delete(el.dataset.k); refilter(); }));
  $("ex-held").addEventListener("change", (e) => { ui.held = e.target.checked; refilter(); });
  $("ex-text").addEventListener("change", (e) => { ui.text = e.target.checked; if (g) g.setHighlight(ui.text ? (n) => !!n.text : null); });

  // the tab switch (explore_bix.js) calls this; ?r=<round> and #bmb open a given state for links and screenshots
  window.EXBMB = {
    onShow(on) { if (on) { start(); g.resize(); const q = new URLSearchParams(location.search);
        if (q.has("r")) g.seekIteration(Math.max(0, Math.min(data.iters.length - 1, +q.get("r") - 1))); else if (!g.prefersReducedMotion()) g.play(); }
      else if (g) g.pause(); sync(); },
    get g() { return g; },
  };
  if (!$("stage-bmb").hidden) window.EXBMB.onShow(true);
})();
