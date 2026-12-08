/* DiME site v2 — page wiring. */
(async function () {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const fetchJSON = (u) => fetch(u).then(r => r.json());
  const V = await fetchJSON("assets/data/current.json");     // newest version of each data file (scripts/set_current.py)
  const [mem, N, cur, bix, PF, TUT] = await Promise.all(["memory", "site_numbers", "curation", "bix50_graph", "paper_figs", "tutorials"].map(k => fetchJSON("assets/data/" + V[k])));
  window.DIME = { mem, N, cur, bix, PF, TUT };

  /* ---------- hero: the live memory graph of one BixBench-Verified-50 run ---------- */
  const fmt = (n) => Math.round(n).toLocaleString("en-GB");
  const ro = { acc: document.getElementById("ro-acc"), p: document.getElementById("ro-p"), s: document.getElementById("ro-s") };
  const spark = document.getElementById("ro-spark"), scrub = document.getElementById("hero-scrub"), playBtn = document.getElementById("hero-play");
  const sfs = innerWidth < 700 ? 20 : 12, X0 = innerWidth < 700 ? 64 : 44;   // the band chart shrinks to ~half on phones: larger text there
  const NR = bix.acc.length, sx = (i) => X0 + (i / (NR - 1)) * (584 - X0), sy = (a) => 150 - (a - 0.64) / 0.32 * 132;
  // drawn as steps, like the paper's climb plots: each round's accuracy holds until the next round
  const pts = (arr) => arr.map((a, i) => (i ? `${sx(i).toFixed(1)},${sy(arr[i - 1]).toFixed(1)} ` : "") + `${sx(i).toFixed(1)},${sy(a).toFixed(1)}`).join(" ");
  spark.innerHTML = [0.7, 0.8, 0.9].map(v => `<line x1="${X0}" x2="584" y1="${sy(v)}" y2="${sy(v)}" stroke="rgba(20,20,19,.08)"/><text x="${X0 - 6}" y="${sy(v) + 4}" text-anchor="end" font-size="${sfs}" fill="#8d8b84" font-family="DiMESans">${Math.round(v * 100)}%</text>`).join("") +
    `<polyline points="${pts(bix.acc)}" fill="none" stroke="rgba(0,91,103,.2)" stroke-width="2"/>
    <polyline id="spark-done" fill="none" stroke="#005B67" stroke-width="2.6" stroke-linejoin="round"/><g id="spark-dots" fill="#005B67"></g><circle id="spark-dot" r="5" fill="#005B67"/>
    <text id="spark-r" font-size="${sfs + 0.5}" font-weight="600" fill="#5e5d59" font-family="DiMESans"></text>`;
  const sDone = spark.querySelector("#spark-done"), sDot = spark.querySelector("#spark-dot"), sR = spark.querySelector("#spark-r"), sDots = spark.querySelector("#spark-dots");
  const onFrame = (r) => {
    ro.acc.textContent = Math.round(r.accuracy * 100) + "%"; ro.p.textContent = r.principles; ro.s.textContent = fmt(r.store);
    const k = r.iterIndex; sDone.setAttribute("points", pts(bix.acc.slice(0, k + 1)));
    if (sDots.childElementCount !== k) sDots.innerHTML = bix.acc.slice(0, k).map((a, i) => `<circle cx="${sx(i).toFixed(1)}" cy="${sy(a).toFixed(1)}" r="${sfs > 12 ? 4 : 2.6}"/>`).join("");
    sDot.setAttribute("cx", sx(k)); sDot.setAttribute("cy", sy(bix.acc[k]));
    // the round label goes on the side of the dot away from the next few rounds of the faint future curve
    const ahead = bix.acc.slice(k + 1, k + 5), up = !ahead.length || ahead.reduce((a, b) => a + b, 0) / ahead.length > bix.acc[k];   // at the end: below
    sR.setAttribute("x", Math.min(sx(k) + 10, 660 - 5.2 * sfs)); sR.setAttribute("y", up ? Math.min(sy(bix.acc[k]) + 10 + sfs, 166) : Math.max(sy(bix.acc[k]) - 10, sfs + 2));
    sR.textContent = "round " + r.iteration;
    if (!scrub.matches(":active")) scrub.value = Math.round(r.progress * 1000);
  };
  const hero = DiMEGraph({ canvas: document.getElementById("hero-graph"), data: bix, onFrame, secondsPerIter: 1.6, labelCount: innerWidth < 700 ? 2 : 5,
    textSafeSelectors: [".hero-inner h1", ".hero-inner .lede", ".hero-inner .buttons", ".hero-foot", ".nav"] });
  const syncBtn = () => { const on = hero.isPlaying(); playBtn.textContent = on ? "❚❚ Pause" : "▶ Play"; playBtn.setAttribute("aria-label", on ? "Pause" : "Play"); };
  playBtn.addEventListener("click", () => { hero.toggle(); syncBtn(); });
  scrub.addEventListener("input", () => { hero.seek(scrub.value / 1000); syncBtn(); });
  new IntersectionObserver((es) => es.forEach(e => { if (!e.isIntersecting) hero.pause(); else if (!hero.prefersReducedMotion() && playBtn.dataset.user !== "paused") hero.play(); syncBtn(); }))
    .observe(document.getElementById("top"));
  playBtn.addEventListener("click", () => { playBtn.dataset.user = hero.isPlaying() ? "" : "paused"; });
  syncBtn();

  /* ---------- reveal on scroll ---------- */
  const onReveal = new Map();
  const io = new IntersectionObserver((ents) => ents.forEach(e => {
    if (!e.isIntersecting) return;
    e.target.classList.add("on");
    const f = onReveal.get(e.target); if (f) { f(); onReveal.delete(e.target); }
    io.unobserve(e.target);
  }), { threshold: 0.25 });
  document.querySelectorAll(".reveal").forEach(el => io.observe(el));
  const when = (el, f) => { onReveal.set(el, f); };

  /* ---------- results + curation charts (drawn when revealed) ---------- */
  const panelOf = (id) => document.getElementById(id).closest(".reveal");
  const anim = (ms, f) => { if (reduced) return f(1); const t0 = performance.now(); const st = (t) => { const k = Math.min(1, (t - t0) / ms); f(k); if (k < 1) requestAnimationFrame(st); }; requestAnimationFrame(st); };
  const best = { name: N.headline.best_entry_name, pct: N.headline.best_entry };
  // loop stories: the explainer in "How DiME works" and the climb in "Results"; phone layout (tall, larger text) on narrow screens
  const sOpts = () => ({ layout: innerWidth < 760 ? "phone" : "wide", fig1c: PF.fig1c, mem: mem.meta, memData: mem, best });
  const playerE = LoopStory.player(document.getElementById("story-explain"), LoopStory.explain, sOpts(), { ctl: document.getElementById("se-ctl") });
  const playerR = LoopStory.player(document.getElementById("story-results"), LoopStory.results, sOpts(), { ctl: document.getElementById("sr-ctl") });
  const B = PF.fig2a.benchmarks, f2aSvgs = [];
  B.forEach((b, i) => { const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); svg.classList.add("pf");
    document.getElementById(i < 3 ? "f2a-1" : "f2a-2").appendChild(svg); f2aSvgs.push(svg); PaperFigs.fig2a(svg, b, "acc", 0); });
  let f2aMode = "acc";
  const drawF2a = (k) => B.forEach((b, i) => PaperFigs.fig2a(f2aSvgs[i], b, f2aMode, k));
  when(panelOf("f2a-1"), () => anim(900, drawF2a));
  document.querySelectorAll(".seg button").forEach(btn => btn.addEventListener("click", () => {
    document.querySelectorAll(".seg button").forEach(x => x.classList.toggle("on", x === btn)); f2aMode = btn.dataset.m; anim(600, drawF2a); }));
  const f2bSvgs = PF.fig2b.series.map(sr => { const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); svg.classList.add("pf");
    document.getElementById("f2b").appendChild(svg); PaperFigs.fig2b(svg, sr, 0); return svg; });
  when(panelOf("f2b"), () => anim(1800, (k) => PF.fig2b.series.forEach((sr, i) => PaperFigs.fig2b(f2bSvgs[i], sr, k))));
  PaperFigs.heat(document.getElementById("f2c"), PF.fig2c.delta_pp, PF.fig2c.labels, { rowTitle: "Memory from", colTitle: "Used by" });
  PaperFigs.heat(document.getElementById("f2d"), PF.fig2d.delta_pp, PF.fig2d.labels, { rowTitle: "Memory from split", colTitle: "Used on split",
    fmt: (v) => (Math.abs(v) < 10 ? (v > 0 ? "+" : "") + v.toFixed(1) : (v > 0 ? "+" : "") + Math.round(v)) });
  const f3e = document.getElementById("f3e"), f3m = document.getElementById("f3m");
  PaperFigs.fig3(f3e, cur, "acc", 0); PaperFigs.memBars(f3m, cur, 0);
  when(panelOf("f3e"), () => anim(2200, (k) => { PaperFigs.fig3(f3e, cur, "acc", k); PaperFigs.memBars(f3m, cur, k); }));
  when(panelOf("c-targets"), () => DiMECharts.targets(document.getElementById("c-targets"), N.crohns.targets));
  when(panelOf("c-cohort"), () => DiMECharts.cohort(document.getElementById("c-cohort"), N.crohns.targets));

  /* ---------- tutorial grid: 34 + 68 ---------- */
  const tg = document.getElementById("tut-grid"), tutTip = document.getElementById("tut-tip");
  const USED = new Set(["A10", "A11", "A12", "D22", "D23", "D24", "D25", "D26", "D27", "D28", "D30", "D31", "D32", "D33", "D34", "D35", "D36", "D37", "D38", "D39"]);
  const tuts = TUT.set1.map(x => ({ ...x, set: 1 })).concat(TUT.set2.map(x => ({ ...x, set: 2 })));
  tuts.forEach((x, i) => {
    const c = document.createElement("i"); c.tabIndex = 0;
    if (x.set === 2 && USED.has(x.id)) c.classList.add("mem");
    c.setAttribute("aria-label", `${x.title}: ${x.brief}`);
    const show = () => {
      tutTip.innerHTML = `<div class="tt-h">Tutorial · ${x.modality}</div><b>${x.title}</b><div>${x.brief}</div><div class="tt-s">${x.source}</div>` +
        (c.classList.contains("mem") ? `<div class="tt-m">Its principles entered the Crohn's disease memory.</div>` : "");
      tutTip.hidden = false;
      const g = tg.getBoundingClientRect(), r = c.getBoundingClientRect();
      tutTip.style.left = Math.min(r.left - g.left, g.width - 270) + "px"; tutTip.style.top = (r.bottom - g.top + 8) + "px";
    };
    c.addEventListener("mouseenter", show); c.addEventListener("focus", show); c.addEventListener("click", show);
    c.addEventListener("mouseleave", () => { tutTip.hidden = true; }); c.addEventListener("blur", () => { tutTip.hidden = true; });
    tg.appendChild(c);
  });
  when(tg.closest(".reveal"), () => [...tg.children].forEach((c, i) => setTimeout(() => c.classList.add("on"), reduced ? 0 : 12 * i)));

  /* ---------- case studies: click through the paper's three ---------- */
  fetchJSON("assets/data/" + V.case_studies).then(cs => { window.DIME.cs = CaseStudy.mount(document.getElementById("cs-root"), cs); window.DIME.csData = cs; });

  /* ---------- problem: three investigations, an unchecked error carried forward ---------- */
  ProblemViz.playOnce(document.getElementById("prob"), () => (innerWidth < 760 ? "tall" : "wide"));

  /* ---------- two real principles ---------- */
  const pick = (id) => mem.texts.find(t => t.pid === id);
  document.getElementById("lesson-cards").innerHTML = [["p0037", "m", "Method"], ["p0610", "t", "Check"]].map(([id, k, lab]) => {
    const t = pick(id); if (!t) return "";
    return `<div class="card lesson"><div class="kind ${k}">${lab} · ${t.title}</div><blockquote>“${t.text}”</blockquote>
      <div class="src">Given to ${t.other_problems > 0 ? t.other_problems + " other problems" : "later attempts"} · written without the answer; may be wrong</div></div>`;
  }).join("");

  /* ---------- explore preview: a zoomed-out live memory, BioMysteryBench or BixBench, only while on screen ---------- */
  const EX2 = { bmb: { key: "bmb_graph", href: "explore/#bmb", note: "Claude Opus 5.5 · 90 problems · 24 rounds · coloured by subject" },
                bix: { key: "bix50_graph", href: "explore/", note: "An open Qwen model · 50 questions · 29 rounds · grey: raw context" } };
  let exLive = null, exWhich = "bmb", exOn = false;
  const exCanvas = document.getElementById("explore-live");
  const exShow = async (which) => {
    exWhich = which; const cfg = EX2[which];
    document.getElementById("ex2-note").textContent = cfg.note; document.getElementById("ex2-full").href = cfg.href;
    document.querySelectorAll(".ex2-tabs button").forEach(b => b.classList.toggle("on", b.dataset.b === which));
    const data = await fetchJSON("assets/data/" + V[cfg.key]);          // a fresh copy: the graph engine adds its own fields
    if (exWhich !== which) return;
    if (exLive) exLive.destroy();
    exLive = DiMEGraph(Object.assign({ canvas: exCanvas, data, fillFraction: 0.92 }, which === "bmb"
      ? { secondsPerIter: 1.4, labelCount: 3, fitQuantile: 0.004, maxAnisotropy: 1.3, showBackdrop: false }   // the map, fitted whole
      : { secondsPerIter: 1.2, labelCount: innerWidth < 700 ? 1 : 2 }));                                       // the run, as in the explorer
    if (exOn && !exLive.prefersReducedMotion()) exLive.play();
  };
  document.querySelector(".ex2-tabs").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b && b.dataset.b !== exWhich) exShow(b.dataset.b); });
  document.getElementById("ex2-note").textContent = EX2.bmb.note;
  new IntersectionObserver((es) => es.forEach((e) => {
    exOn = e.isIntersecting;
    if (exOn) { if (!exLive) exShow(exWhich); else if (!exLive.prefersReducedMotion()) exLive.play(); }
    else if (exLive) exLive.pause();
  }), { threshold: 0.2 }).observe(exCanvas);

  /* ---------- authors + cite ---------- */
  const A = [["Chen Jin", "1,†,*", "https://chenjin.netlify.app/"], ["Kexin Xu", "2,*"], ["Hossein A. Rahmani", "4"], ["Mozhgan Saeidi", "1"], ["Colleen McGregor", "2"],
    ["Chloe Hyun-Jung Lee", "2"], ["David Fawkner-Corbett", "2"], ["Chaeeun Lee", "5"], ["Meng Zhou", "1"], ["Liqun Zhao", "2"],
    ["Jamie Albert Park", "1"], ["Yishu Malhotra", "1"], ["Amrutha Saseendran", "1"], ["Emine Yilmaz", "4"], ["Dino Oglic", "1"],
    ["Tom Diethe", "1"], ["Chris Rands", "1"], ["Sergio Arredondo", "1"], ["Greet De Baets", "1"], ["Daniel Muthas", "1"],
    ["Daniel J. B. Marks", "1"], ["Daniel C. Alexander", "4"], ["Mihaela van der Schaar", "6"], ["Agne Antanaviciute", "2"],
    ["Ryutaro Tanno", "3,*"], ["Philip Teare", "1,†"]];
  document.getElementById("authors").innerHTML = A.map(([n, s, url]) => `<b>${url ? `<a href="${url}" target="_blank" rel="noopener">${n}</a>` : n}</b><sup>${s}</sup>`).join(", ") +
    "<br><sup>1</sup>AstraZeneca · <sup>2</sup>University of Oxford · <sup>3</sup>Pathos AI · <sup>4</sup>University College London · " +
    "<sup>5</sup>University of Edinburgh · <sup>6</sup>University of Cambridge · <sup>*</sup>equal contribution · <sup>†</sup>corresponding authors";
  document.getElementById("cite-btn").addEventListener("click", () => { const b = document.getElementById("bibtex"); b.hidden = !b.hidden; });
})();
