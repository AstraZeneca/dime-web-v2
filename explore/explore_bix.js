/* Explorer tab 1: the live memory graph of DiME run B1239 on BixBench-Verified-50, plus the tab switch. */
(async function () {
  const $ = (id) => document.getElementById(id);
  const V = await fetch("../assets/data/current.json").then(r => r.json());
  const bix = await fetch("../assets/data/" + V.bix50_graph).then(r => r.json());
  const fmt = (n) => Math.round(n).toLocaleString("en-GB");
  let g = null;
  const onFrame = (r) => {
    $("bx-it").textContent = r.iteration;
    $("bx-stats").innerHTML = `<b>${Math.round(r.accuracy * 100)}%</b> correct · <b>${r.principles}</b> principles · <b>${fmt(r.store)}</b> raw context items`;
    if (!$("bx-scrub").matches(":active")) $("bx-scrub").value = Math.round(r.progress * 1000);
  };
  const sync = () => { const on = g && g.isPlaying(); $("bx-play").textContent = on ? "❚❚" : "▶"; $("bx-play").setAttribute("aria-label", on ? "Pause" : "Play"); };
  const start = () => {
    if (g) return;
    g = DiMEGraph({ canvas: $("bx-graph"), data: bix, interactive: true, onFrame, secondsPerIter: 1.8, labelCount: innerWidth < 700 ? 3 : 8, fillFraction: 0.92 });
    $("bx-play").addEventListener("click", () => { g.toggle(); sync(); });
    $("bx-scrub").addEventListener("input", () => { g.seek($("bx-scrub").value / 1000); sync(); });
    $("bx-store").addEventListener("change", (e) => g.setBackdrop(e.target.checked));
    sync();
  };
  // legend: the domains present in this run, then the evidence states
  const counts = {};
  for (const p of bix.principles) { const d = (p.d || []).find(t => DiMEGraph.COLOURS[t]); if (d) counts[d] = (counts[d] || 0) + 1; }
  const doms = Object.keys(counts).sort((a, b) => counts[b] - counts[a]).slice(0, 7);
  $("bx-legend").innerHTML = "<span><b>Principles</b></span>" + doms.map(d => `<span><i class="dot" style="background:${DiMEGraph.COLOURS[d]}"></i>${d.replace(/_/g, " ")}</span>`).join("") +
    `<span><b>Evidence</b></span><span><i class="dot" style="background:${DiMEGraph.EV.active}"></i>kept</span><span><i class="dot" style="background:${DiMEGraph.EV.dormant}"></i>dormant</span>` +
    `<span><i class="dot" style="background:${DiMEGraph.EV.expired}"></i>removed</span><span><i class="dot" style="background:${DiMEGraph.EV.store}"></i>context store</span>`;

  const show = (tab) => {
    const bixOn = tab !== "bmb";
    $("stage-bix").hidden = !bixOn; $("panel-bix").hidden = !bixOn;
    $("stage-bmb").hidden = bixOn; $("panel-bmb").hidden = bixOn;
    document.querySelectorAll(".ex-tabs button").forEach(b => b.classList.toggle("on", (b.dataset.tab === "bmb") !== bixOn));
    if (bixOn) { start(); g.resize(); if (!g.prefersReducedMotion()) g.play(); } else if (g) g.pause();
    if (window.EXBMB) window.EXBMB.onShow(!bixOn);
    sync();
    window.dispatchEvent(new Event("resize"));
    history.replaceState(null, "", bixOn ? location.pathname + location.search : "#bmb");
  };
  document.querySelectorAll(".ex-tabs button").forEach(b => b.addEventListener("click", () => show(b.dataset.tab)));
  show(location.hash === "#bmb" ? "bmb" : "bix");
  window.addEventListener("hashchange", () => show(location.hash === "#bmb" ? "bmb" : "bix"));
  window.EXBIX = { show, get g() { return g; } };
})();
