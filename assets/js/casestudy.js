/* Case studies (paper Supplementary case studies 1-3), rebuilt as a click-through: each round is a row of steps (sound or
   wrong), each new principle appears large with its full text and then flies into the memory column, and a step that a
   principle changed carries that principle's number, [n], as in the memory column. It autoplays slowly while in view
   until the reader clicks Back, Next or a tab. Data: assets/data/case_studies_v<N>.json (scripts/build_case_studies.py).
     CaseStudy.mount(root, data)   root holds .cs-tabs, svg.cs-svg, .cs-cap and .cs-ctl */
(function (global) {
  const C = { ink: "#141413", soft: "#5e5d59", faint: "#a9a69d", line: "#e3e0d6", card: "#fffdf9", task: "#fbf6e6", ok: "#005B67",
    bad: "#c0392b", mem: "#eef4f4", teal2: "#5b9aa2", plum: "#830051" };
  const FONT = "DiMESans, Arial, sans-serif";
  const clamp = (x) => Math.max(0, Math.min(1, x)), eo = (x) => 1 - Math.pow(1 - clamp(x), 3), lerp = (a, b, k) => a + (b - a) * k;
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  function wrap(text, width, fs) { const maxc = Math.max(8, Math.floor(width / (fs * 0.55))), out = []; let line = "";
    for (const w of String(text).split(" ")) { if ((line + " " + w).trim().length > maxc) { out.push(line.trim()); line = w; } else line += " " + w; }
    if (line.trim()) out.push(line.trim()); return out; }
  const lines = (arr, x, y, fs, lh, attrs) => arr.map((l, i) => `<text x="${x}" y="${y + i * fs * lh}" ${attrs}>${esc(l)}</text>`).join("");

  // ---------- preprocessing: rows, principles, and what each step shows ----------
  function prepare(cs) {
    const rows = cs.figure.blocks.filter(b => b.kind === "row"), task = cs.figure.blocks.find(b => b.kind === "task");
    // a principle may be listed again in a later block ("the same principle, given again"): keep its first, full entry
    const prin = {}; cs.figure.blocks.filter(b => b.kind === "principles").forEach(b => b.principles.forEach(p => { if (!prin[p.ref]) prin[p.ref] = p; }));
    const cellRow = {}; rows.forEach((r, i) => r.nodes.forEach(n => { cellRow[n.cell] = i; cellRow[n.label_cell] = i; }));
    let entered = [], lastRow = 0;
    const steps = cs.steps.map((st, i) => {
      let row = (st.cells || []).map(c => cellRow[c]).find(x => x !== undefined);
      if (row === undefined) row = lastRow;          // principle steps: shown over the rows reached so far
      lastRow = row;
      if (st.kind === "principle" && st.principle_ref !== undefined && !entered.includes(st.principle_ref)) entered = entered.concat([st.principle_ref]);
      const nodes = new Set(); rows.forEach(r => r.nodes.forEach(n => { if ((st.cells || []).includes(n.label_cell) || (st.cells || []).includes(n.cell)) nodes.add(n.cell); }));
      return { ...st, row, nodes, memory: entered.slice(), last: i === cs.steps.length - 1 };
    });
    return { rows, task, prin, steps };
  }

  // ---------- one frame ----------
  function layout(tall, P) {
    const W = tall ? 400 : 1000;
    const taskQ = wrap(P.task.question, tall ? 360 : 940, tall ? 15 : 16);
    const taskH = 58 + taskQ.length * (tall ? 21 : 22) + (tall ? 22 : 0);
    const rowH = tall ? 98 : 96, rows0 = taskH + 30;
    const memX = tall ? 0 : 730, memY = tall ? rows0 + P.rows.length * rowH + 20 : rows0, memW = tall ? 400 : 270, cardH = 56;
    const nMem = Object.keys(P.prin).length, bigMax = Math.max(...Object.values(P.prin).map(p => bigBox(p, tall).h));
    // phone: the large card pops up over the rows, so no space is reserved for it; desktop: it sits in the next row's slot
    const H = tall ? Math.max(memY + 30 + nMem * (cardH + 8) + 16, rows0 + bigMax + 16)
                   : Math.max(rows0 + (P.rows.length - 1) * rowH + bigMax, rows0 + P.rows.length * rowH, memY + 30 + nMem * (cardH + 8)) + 20;
    return { W, H, taskQ, taskH, rowH, rows0, memX, memY, memW, cardH, lineX0: tall ? 24 : 110, lineX1: tall ? 376 : 690 };
  }
  function bigBox(p, tall) {                       // the large principle card: width, wrapped lines, height
    const bw = tall ? 400 : 700, fs = tall ? 16 : 19, body = wrap(p.text, bw - 48, fs), origin = wrap(p.origin, bw - 48, 13);
    return { bw, fs, body, origin, h: 78 + origin.length * 18 + body.length * fs * 1.42 + 14 };
  }
  function nodeXY(L, P, ri, j, tall) {
    const r = P.rows[ri], n = r.nodes.length, x0 = L.lineX0 + (tall ? 0 : 20), x1 = L.lineX1 - 10;
    return [n > 1 ? x0 + j * (x1 - x0) / (n - 1) : (x0 + x1) / 2, L.rows0 + ri * L.rowH + (tall ? 56 : 34)];
  }
  function memXY(L, slot) { return [L.memX, L.memY + 30 + slot * (L.cardH + 8)]; }

  function render(svg, cs, P, si, k, prevSi, tall) {
    const L = layout(tall, P), st = P.steps[si], prev = prevSi !== null ? P.steps[prevSi] : null;
    let s = `<rect width="${L.W}" height="${L.H}" fill="#faf9f5"/>`;
    // task
    s += `<rect x="0" y="0" width="${L.W}" height="${L.taskH}" rx="14" fill="${C.task}" stroke="#eadfbf"/>
      <text x="18" y="26" font-family="${FONT}" font-size="11.5" font-weight="700" letter-spacing="1.4" fill="#8a7a46">TASK · ${esc(cs.benchmark)}</text>`;
    s += lines(L.taskQ, 18, 50, tall ? 15 : 16, 1.36, `font-family="${FONT}" font-size="${tall ? 15 : 16}" fill="${C.ink}"`);
    s += `<text x="18" y="${L.taskH - (tall ? 34 : 12)}" font-family="${FONT}" font-size="12.5" fill="${C.soft}">Data: ${esc(P.task.data)}</text>`;
    if (st.last) s += `<text x="${tall ? 18 : L.W - 18}" y="${L.taskH - 12}" text-anchor="${tall ? "start" : "end"}" font-family="${FONT}" font-size="13" font-weight="700" fill="${C.ok}" opacity="${eo(k * 2)}">reference answer: ${esc(P.task.reference_answer)}</text>`;
    // rows reached so far
    P.rows.forEach((r, ri) => {
      if (ri > st.row) return;
      const y = L.rows0 + ri * L.rowH, cur = ri === st.row, op = cur ? 1 : 0.55, appear = ri === st.row && prev && prev.row < ri ? eo(k * 1.6) : 1;
      s += `<g opacity="${op * appear}">`;
      s += tall ? `<text x="0" y="${y + 16}" font-family="${FONT}" font-size="13.5" font-weight="700" fill="${C.ink}">${esc(r.label)}${r.sublabel ? ` <tspan font-weight="400" fill="${C.soft}">· ${esc(r.sublabel)}</tspan>` : ""}</text>`
                : `<text x="0" y="${y + 38}" font-family="${FONT}" font-size="14" font-weight="700" fill="${C.ink}">${esc(r.label)}</text>${r.sublabel ? `<text x="0" y="${y + 56}" font-family="${FONT}" font-size="12" fill="${C.soft}">${esc(r.sublabel)}</text>` : ""}`;
      const [ax] = nodeXY(L, P, ri, 0, tall), [bx, by] = nodeXY(L, P, ri, r.nodes.length - 1, tall);
      s += `<line x1="${ax}" x2="${bx}" y1="${by}" y2="${by}" stroke="${C.line}" stroke-width="3"/>`;
      r.nodes.forEach((n, j) => {
        const [x, yy] = nodeXY(L, P, ri, j, tall), on = cur && st.nodes.has(n.cell), col = n.color === "red" ? C.bad : C.ok;
        s += `<circle cx="${x}" cy="${yy}" r="${on ? 11 : 8}" fill="${col}" stroke="#fff" stroke-width="2"/>`;
        if (on) s += `<circle cx="${x}" cy="${yy}" r="16" fill="none" stroke="${C.ink}" stroke-width="1.6" opacity="${eo(k * 2)}"/>`;
        if ((n.arrows_in || []).some(r => st.memory.includes(r))) {   // the principle(s) behind this step, once in memory; filled when used now
          const lab = "[" + n.arrows_in.join(",") + "]", hot = cur && n.arrows_in.some(r => (st.uses || []).includes(r) || (st.kind === "reuse" && st.principle_ref === r));
          const tw = 8 + lab.length * 6.6;
          s += hot ? `<rect x="${x - tw / 2}" y="${yy - 36}" width="${tw}" height="17" rx="8.5" fill="${C.ok}"/>` : "";
          s += `<text x="${x}" y="${yy - 23}" text-anchor="middle" font-family="${FONT}" font-size="11.5" font-weight="700" fill="${hot ? "#fff" : C.ok}">${lab}</text>`;
        }
        if (/^Answer/i.test(n.text)) s += `<text x="${x + 10}" y="${yy + 34}" text-anchor="end" font-family="${FONT}" font-size="12.5" font-weight="700" fill="${col}">${esc(n.text.replace(/^Answer:\s*/i, "").replace(/\s*\(.*$/, ""))}</text>`;
      });
      s += `</g>`;
    });
    // memory column
    s += `<text x="${L.memX}" y="${L.memY + 16}" font-family="${FONT}" font-size="12" font-weight="700" letter-spacing="1.4" fill="${C.ok}">MEMORY</text>`;
    const flyIn = prev && prev.kind === "principle" && prev.principle_ref !== undefined && si === prevSi + 1 ? prev.principle_ref : null;
    const showBig = st.kind === "principle" && st.principle_ref !== undefined;
    st.memory.forEach((ref, slot) => {
      if (st.kind === "principle" && ref === st.principle_ref) return;           // still shown large
      const p = P.prin[ref], [x, y] = memXY(L, slot), used = (st.uses || []).includes(ref) || (st.kind === "reuse" && st.principle_ref === ref);
      const a = flyIn === ref ? eo(clamp((k - 0.45) / 0.3)) : 1;
      s += `<g opacity="${a}"><rect x="${x}" y="${y}" width="${L.memW}" height="${L.cardH}" rx="10" fill="${C.mem}" stroke="${used ? C.ok : "#cfe0e1"}" stroke-width="${used ? 2 : 1}"/>
        <text x="${x + 12}" y="${y + 22}" font-family="${FONT}" font-size="12.5" font-weight="700" fill="${C.ok}">[${ref}]</text>`;
      s += lines(wrap(p.name, L.memW - 56, 12.5).slice(0, 2), x + 40, y + 22, 12.5, 1.3, `font-family="${FONT}" font-size="12.5" font-weight="600" fill="${C.ink}"`) + `</g>`;
    });
    // a new principle, large; then flying into its memory slot
    const big = (ref, f) => {                          // f: 0 = large, 1 = in its memory slot
      const p = P.prin[ref], B = bigBox(p, tall), slot = st.memory.indexOf(ref), [mx, my] = memXY(L, slot);
      const slotRow = (st.kind === "principle" ? st.row : prev.row) + 1;
      const bx = 0, by = tall ? L.rows0 + 4 : L.rows0 + Math.min(slotRow, P.rows.length - 1) * L.rowH - 4;
      const x = lerp(bx, mx, f), y = lerp(by, my, f), w = lerp(B.bw, L.memW, f), h = lerp(B.h, L.cardH, f), op = 1 - clamp((f - 0.7) / 0.3);
      let g = `<g><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="16" fill="#fff" stroke="${C.ok}" stroke-width="2" opacity="${op}" filter="url(#csShadow)"/>`;
      if (f < 0.15) g += `<g opacity="${1 - f / 0.15}"><text x="${x + 24}" y="${y + 30}" font-family="${FONT}" font-size="12" font-weight="700" letter-spacing="1.4" fill="${C.ok}">NEW PRINCIPLE [${ref}]</text>
          <text x="${x + 24}" y="${y + 56}" font-family="${FONT}" font-size="${tall ? 16 : 18}" font-weight="700" fill="${C.ink}">${esc(p.name)}</text>
          ${lines(B.origin, x + 24, y + 78, 13, 1.38, `font-family="${FONT}" font-size="13" font-style="italic" fill="${C.soft}"`)}
          ${lines(B.body, x + 24, y + 86 + B.origin.length * 18, B.fs, 1.42, `font-family="${FONT}" font-size="${B.fs}" fill="${C.ink}"`)}</g>`;
      return g + `</g>`;
    };
    s += `<defs><filter id="csShadow" x="-10%" y="-10%" width="120%" height="140%"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-opacity="0.14"/></filter></defs>`;
    if (showBig) s += `<g opacity="${eo(k * 2.2)}" transform="translate(0,${(1 - eo(k * 2)) * 14})">${big(st.principle_ref, 0)}</g>`;
    if (flyIn !== null && k < 0.75) s += big(flyIn, eo(k / 0.75));
    svg.setAttribute("viewBox", `0 0 ${L.W} ${L.H}`);
    svg.innerHTML = s;
  }

  // ---------- controls ----------
  function mount(root, data) {
    const svg = root.querySelector(".cs-svg"), cap = root.querySelector(".cs-cap"), ctl = root.querySelector(".cs-ctl"), tabs = root.querySelector(".cs-tabs");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches, tall = () => innerWidth < 760;
    const cases = data.cases.map(cs => ({ cs, P: prepare(cs) }));
    let ci = 0, si = 0, prev = null, k = 1, raf = null;
    tabs.innerHTML = cases.map((c, i) => `<button class="${i ? "" : "on"}" data-i="${i}">${i + 1}. ${esc(c.cs.title)}</button>`).join("");
    ctl.innerHTML = `<button class="graph-btn cs-auto" aria-label="Pause autoplay">❚❚ Autoplay</button><span class="cs-prog"><i></i></span>
      <button class="btn cs-prev" aria-label="Previous step">◀ Back</button><span class="cs-count"></span><button class="btn primary cs-next" aria-label="Next step">Next ▶</button>`;
    // autoplay: one step at a time at reading pace while the section is in view; any click on Back, Next or a tab stops it
    let auto = !reduced, inView = false, el = 0, lastT = 0, araf = null;
    const autoBtn = ctl.querySelector(".cs-auto"), prog = ctl.querySelector(".cs-prog i");
    const words = (x) => String(x || "").split(/\s+/).filter(Boolean).length;
    const dwell = () => { const { P } = cases[ci], st = P.steps[si], p = st.kind === "principle" && P.prin[st.principle_ref];
      return Math.max(1.5, Math.min(3.5, (3.5 + 0.22 * words(st.text) + 0.9 * st.nodes.size + (p ? 0.14 * words(p.text) : 0)) / 4)); };
    const syncAuto = () => { autoBtn.textContent = auto ? "❚❚ Autoplay" : "▶ Autoplay"; autoBtn.setAttribute("aria-label", auto ? "Pause autoplay" : "Start autoplay");
      prog.parentNode.style.visibility = auto ? "visible" : "hidden"; };
    const tickAuto = (now) => {
      araf = null; if (!auto || !inView) return;
      el += lastT ? (now - lastT) / 1000 : 0; lastT = now; prog.style.width = Math.min(100, el / dwell() * 100) + "%";
      if (el >= dwell()) { el = 0; const n = cases[ci].P.steps.length; if (si < n - 1) go(si + 1); else setCase((ci + 1) % cases.length); }
      araf = requestAnimationFrame(tickAuto);
    };
    const runAuto = () => { if (auto && inView && !araf) { lastT = 0; araf = requestAnimationFrame(tickAuto); } };
    const stopAuto = () => { auto = false; if (araf) cancelAnimationFrame(araf); araf = null; syncAuto(); };
    autoBtn.addEventListener("click", () => { if (auto) stopAuto(); else { auto = true; el = 0; syncAuto(); runAuto(); } });
    new IntersectionObserver((es) => es.forEach(e => { inView = e.isIntersecting; if (inView) runAuto(); }), { threshold: 0.3 }).observe(svg);
    const caption = () => {
      const { cs, P } = cases[ci], st = P.steps[si], nodes = [];
      P.rows.forEach(r => r.nodes.forEach(n => { if (st.nodes.has(n.cell)) nodes.push(n); }));
      cap.innerHTML = `<div class="cs-meta">Step ${si + 1} of ${P.steps.length}${st.round ? ` · round ${esc(st.round)}` : ""}</div><h3>${esc(st.title)}</h3><p>${esc(st.text)}</p>` +
        (nodes.length && st.kind !== "principle" ? `<ul class="cs-nodes">${nodes.map(n => `<li><i class="dot" style="background:${n.color === "red" ? C.bad : C.ok}"></i>${esc(n.text)}</li>`).join("")}</ul>` : "") +
        (st.last ? `<p class="cs-out">${esc(cs.outcome)}</p>` : "");
      ctl.querySelector(".cs-count").textContent = `${si + 1} / ${P.steps.length}`;
      ctl.querySelector(".cs-prev").disabled = si === 0; ctl.querySelector(".cs-next").textContent = st.last ? (ci < cases.length - 1 ? "Next case ▶" : "Start again ↺") : "Next ▶";
    };
    const paint = () => render(svg, cases[ci].cs, cases[ci].P, si, k, prev, tall());
    const go = (nsi) => {
      prev = nsi === si + 1 ? si : null; si = nsi; k = reduced ? 1 : 0; el = 0; caption();
      if (raf) cancelAnimationFrame(raf); const t0 = performance.now();
      const tick = (now) => { k = Math.min(1, (now - t0) / 900); paint(); if (k < 1) raf = requestAnimationFrame(tick); };
      reduced ? paint() : (raf = requestAnimationFrame(tick));
    };
    const setCase = (i) => { el = 0; ci = i; tabs.querySelectorAll("button").forEach((b, j) => b.classList.toggle("on", j === i)); prev = null; si = 0; k = 1; caption(); paint(); };
    ctl.querySelector(".cs-next").addEventListener("click", () => { stopAuto(); const n = cases[ci].P.steps.length; if (si < n - 1) go(si + 1); else setCase((ci + 1) % cases.length); });
    ctl.querySelector(".cs-prev").addEventListener("click", () => { stopAuto(); if (si > 0) go(si - 1); });
    tabs.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { stopAuto(); setCase(+b.dataset.i); } });
    root.addEventListener("keydown", (e) => { if (e.key === "ArrowRight") ctl.querySelector(".cs-next").click(); if (e.key === "ArrowLeft") ctl.querySelector(".cs-prev").click(); });
    addEventListener("resize", paint);
    setCase(0); syncAuto();
    return { setCase, go, stop: stopAuto, state: () => ({ ci, si, auto }) };
  }
  global.CaseStudy = { mount, prepare, render };
})(window);
