/* DiME loop stories: short animations in the spirit of a GIF explainer. Every frame is a pure function of time t,
   so the site plays them in a video-style player and video/loop.html captures the same frames for LinkedIn.
     LoopStory.explain(svg, t, opts)   one round of the loop acted out step by step, then the fast rounds (≈42 s)
     LoopStory.results(svg, t, opts)   the loop spinning on BioMysteryBench while the accuracy climbs (≈28 s)
     LoopStory.mount(svg, story, opts) -> draw(t): also paints the live memory map on a canvas over the stage
     LoopStory.player(svg, story, opts, {ctl})   play/pause, scrub, speed and replay controls in ctl
   opts: { layout: "wide" | "tall" | "phone" (tall with larger text, for the site on phones), fig1c: paper_figs.fig1c, mem: memory meta, memData: memory_v1 (for the map), best: {name, pct} } */
(function (global) {
  const C = { bg: "#faf9f5", card: "#ffffff", line: "#e3e0d6", ink: "#141413", soft: "#5e5d59", faint: "#a9a69d", grey: "#cfccc3",
    teal: "#005B67", teal2: "#5b9aa2", tealSoft: "rgba(0,91,103,0.10)", held: "#D9822B", plum: "#830051", red: "#c0392b" };
  const FONT = "DiMESans, 'Helvetica Neue', Arial, sans-serif", MONO = "DiMEMono, Menlo, monospace";
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const ramp = (t, a, b) => clamp((t - a) / (b - a));
  const eo = (x) => 1 - Math.pow(1 - clamp(x), 3);
  const eio = (x) => (x = clamp(x), x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const lerp = (a, b, k) => a + (b - a) * k;
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const f1 = (v) => v.toFixed(1);

  const SHORT = ["Attempt", "Score", "Distil", "Curate", "Reuse"];
  const STEPS = [
    ["Attempt", "The agent works through a problem on real data. Nobody checks the answer."],
    ["Score evidence", "An AI reviewer that never sees the answer scores each step."],
    ["Distil", "Well-supported steps become a short, reusable principle."],
    ["Curate memory", "DiME keeps what holds up, holds back risky rules, forgets the rest, and keeps the answer repeated attempts agree on."],
    ["Reuse", "The next problem gets only the principles relevant to it."],
  ];

  // ---------- pieces ----------
  function robot(x, y, s, op = 1) {        // flat robot head, after the DiME learning-loop sketch
    return `<g transform="translate(${x},${y}) scale(${s})" opacity="${op}">
      <line x1="0" y1="-44" x2="0" y2="-30" stroke="${C.teal2}" stroke-width="4"/><circle cx="0" cy="-48" r="7" fill="${C.teal2}"/>
      <rect x="-50" y="-12" width="12" height="30" rx="5" fill="#b9d3d6"/><rect x="38" y="-12" width="12" height="30" rx="5" fill="#b9d3d6"/>
      <rect x="-40" y="-30" width="80" height="64" rx="16" fill="#eaf1f2" stroke="${C.teal2}" stroke-width="4"/>
      <rect x="-30" y="-20" width="60" height="42" rx="11" fill="${C.teal}"/>
      <circle cx="-13" cy="-3" r="6" fill="#fff"/><circle cx="13" cy="-3" r="6" fill="#fff"/>
      <path d="M-8 10 q8 6 16 0" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/></g>`;
  }
  function loopWidget(cx, cy, r, active, opts = {}) {   // active: 0..4 or -1; opts.labels, opts.short, opts.round
    let s = "";
    const ang = (k) => -Math.PI / 2 + k * 2 * Math.PI / 5, nr = r * 0.24;
    for (let k = 0; k < 5; k++) {
      const a0 = ang(k) + 0.34, a1 = ang(k + 1) - 0.34;
      const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0), x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
      const on = active === k, col = on ? C.teal : C.teal2, op = on ? 1 : 0.55, sw = Math.max(2, r * 0.035);
      s += `<path d="M${x0},${y0} A${r},${r} 0 0 1 ${x1},${y1}" fill="none" stroke="${col}" stroke-opacity="${op}" stroke-width="${sw}"/>`;
      const ta = a1 + Math.PI / 2, hs = Math.max(6, r * 0.08);
      s += `<path d="M${x1 + hs * Math.cos(ta - 2.5)},${y1 + hs * Math.sin(ta - 2.5)} L${x1},${y1} L${x1 + hs * Math.cos(ta + 2.5)},${y1 + hs * Math.sin(ta + 2.5)}" fill="none" stroke="${col}" stroke-opacity="${op}" stroke-width="${sw}" stroke-linecap="round"/>`;
    }
    for (let k = 0; k < 5; k++) {
      const x = cx + r * Math.cos(ang(k)), y = cy + r * Math.sin(ang(k)), on = active === k, rr = nr * (on ? 1.12 : 1);
      s += `<circle cx="${x}" cy="${y}" r="${rr}" fill="${on ? C.teal : "#fff"}" stroke="${C.teal}" stroke-width="${Math.max(2, r * 0.03)}"/>`;
      s += `<text x="${x}" y="${y + nr * 0.36}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${nr * 1.05}" fill="${on ? "#fff" : C.teal}">${k + 1}</text>`;
      if (opts.labels) {
        const lx = cx + (r + nr * 1.5) * Math.cos(ang(k)), ly = cy + (r + nr * 1.5) * Math.sin(ang(k));
        const anchor = Math.abs(Math.cos(ang(k))) < 0.3 ? "middle" : Math.cos(ang(k)) > 0 ? "start" : "end";
        s += `<text x="${lx}" y="${ly + (Math.sin(ang(k)) > 0.5 ? nr * 0.6 : Math.sin(ang(k)) < -0.5 ? -nr * 0.2 : nr * 0.25)}" text-anchor="${anchor}" font-family="${FONT}" font-size="${nr * 0.62}" font-weight="${on ? 700 : 500}" fill="${on ? C.teal : C.soft}">${opts.short ? SHORT[k] : STEPS[k][0]}</text>`;
      }
    }
    s += robot(cx, cy - (opts.round ? r * 0.08 : 0), r / 135);
    if (opts.round) s += `<text x="${cx}" y="${cy + r * 0.46}" text-anchor="middle" font-family="${FONT}" font-weight="600" font-size="${r * (opts.roundK || 0.12)}" fill="${C.soft}">${opts.round}</text>`;
    return s;
  }
  function chart(x, y, w, h, o) {   // o: {lo, hi, series:[{pts, col, upto, endOp}], refs:[{v,label,col,dash,op,below}], title, fs}
    const k = o.fs || 1, L = x + 44 * k, R = x + w - 58 * k, T = y + 36 * k, B = y + h - 38 * k;
    const X = (r) => L + r / 24 * (R - L), Y = (v) => B - (v - o.lo) / (o.hi - o.lo) * (B - T);
    let s = `<text x="${x}" y="${y + 15 * k}" font-family="${FONT}" font-weight="700" font-size="${15 * k}" fill="${C.ink}">${esc(o.title)}</text>`;
    const step = o.hi - o.lo > 12 ? 5 : 2;
    s += `<clipPath id="cc${o.id}"><rect x="${L - 6}" y="${T - 22}" width="${R - L + 72 * k}" height="${B - T + 28}"/></clipPath>`;
    for (let v = Math.ceil(o.lo / step) * step; v <= o.hi + 1e-6; v += step) {
      s += `<line x1="${L}" x2="${R}" y1="${Y(v)}" y2="${Y(v)}" stroke="${C.line}"/>`;
      s += `<text x="${L - 8}" y="${Y(v) + 4 * k}" text-anchor="end" font-family="${FONT}" font-size="${12 * k}" fill="${C.soft}">${v}%</text>`;
    }
    for (const r of [0, 6, 12, 18, 24]) s += `<text x="${X(r)}" y="${B + 18 * k}" text-anchor="middle" font-family="${FONT}" font-size="${12 * k}" fill="${C.soft}">${r}</text>`;
    s += `<text x="${(L + R) / 2}" y="${B + 34 * k}" text-anchor="middle" font-family="${FONT}" font-size="${12 * k}" fill="${C.soft}">round</text>`;
    s += `<line x1="${L}" x2="${L}" y1="${T}" y2="${B}" stroke="#3d3d3a"/><line x1="${L}" x2="${R}" y1="${B}" y2="${B}" stroke="#3d3d3a"/>`;
    s += `<g clip-path="url(#cc${o.id})">`;
    for (const rf of o.refs || []) {
      if (rf.op === 0) continue;
      s += `<g opacity="${rf.op === undefined ? 1 : rf.op}"><line x1="${L}" x2="${R}" y1="${Y(rf.v)}" y2="${Y(rf.v)}" stroke="${rf.col}" stroke-dasharray="${rf.dash || "6 4"}" stroke-width="1.5"/>
        <text x="${R}" y="${Y(rf.v) + (rf.below ? 15 * k : -6 * k)}" text-anchor="end" font-family="${FONT}" font-size="${11.5 * k}" fill="${rf.col}">${esc(rf.label)}</text></g>`;
    }
    for (const sr of o.series) {
      const up = Math.min(24, sr.upto); if (up < 0) continue;
      let d = `M${X(0)},${Y(sr.pts[0])}`, last = 0;
      for (let r = 1; r <= 24; r++) { if (r - 1 > up) break; d += ` H${X(Math.min(r, up))}`; if (r <= up) { d += ` V${Y(sr.pts[r])}`; last = r; } }
      s += `<path d="${d}" fill="none" stroke="${sr.col}" stroke-width="${3 * k}" stroke-linejoin="round"/>`;
      for (let r = 0; r <= last; r++) s += `<circle cx="${X(r)}" cy="${Y(sr.pts[r])}" r="${3.6 * k}" fill="${sr.col}"/>`;
      if (sr.endOp > 0) s += `<text x="${X(24) + 8}" y="${Y(sr.pts[24]) + 5 * k}" font-family="${FONT}" font-weight="700" font-size="${15 * k}" fill="${sr.col}" opacity="${sr.endOp}">${f1(sr.pts[24])}%</text>`;
    }
    s += `</g>`;
    return s;
  }
  const card = (x, y, w, h, extra = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="14" fill="${C.card}" stroke="${C.line}" ${extra}/>`;
  const chip = (x, y, w, h, text, o = {}) => `<g opacity="${o.op === undefined ? 1 : o.op}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${o.fill || "#f2f0e8"}" stroke="${o.stroke || C.line}"/>
    <text x="${x + (o.anchor === "start" ? 18 : w / 2)}" y="${y + h / 2 + 5}" text-anchor="${o.anchor || "middle"}" font-family="${o.mono ? MONO : FONT}" font-size="${o.fs || 15}" font-weight="${o.bold ? 700 : 500}" fill="${o.col || C.ink}">${esc(text)}</text></g>`;
  function wrapText(text, x, y, width, fs, col, lh = 1.35, weight = 400, font = FONT) {
    const words = text.split(" "), cw = fs * 0.56, maxc = Math.floor(width / cw); let line = "", out = "", n = 0;
    for (const w of words) { if ((line + " " + w).trim().length > maxc) { out += `<text x="${x}" y="${y + n * fs * lh}" font-family="${font}" font-size="${fs}" font-weight="${weight}" fill="${col}">${esc(line.trim())}</text>`; n++; line = w; } else line += " " + w; }
    out += `<text x="${x}" y="${y + n * fs * lh}" font-family="${font}" font-size="${fs}" font-weight="${weight}" fill="${col}">${esc(line.trim())}</text>`;
    return out;
  }

  // ---------- the stage: one round acted out (local box 520 x 560) ----------
  const CODE = ["qc = filter_cells(raw)", "x = normalise(qc)", "pcs = pca(x, 30)", "cl = leiden(pcs)", "mk = rank_markers(cl)", "labels = assign(mk)"];
  const SCORE = [0.9, 0.35, 0.8, 0.85, 0.3, 0.75];            // reviewer's score per step: high ≥ 0.7, low < 0.5
  const BOX = [60, 312, 400, 200];                               // the attempt's output panel
  const UMAP = (() => { const pts = [], cs = [[0.18, 0.45, "#82323D"], [0.4, 0.32, "#36638A"], [0.62, 0.6, "#28772D"], [0.3, 0.72, "#686B2C"], [0.8, 0.38, "#5b9aa2"]];
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const [x, y, c] of cs) for (let i = 0; i < 16; i++) pts.push([clamp(x + (rnd() - 0.5) * 0.17, 0.05, 0.95), clamp(y + (rnd() - 0.5) * 0.24, 0.24, 0.94), c]); return pts; })();
  const STUBS = [["method", 1], ["check", 1], ["method", 1], ["check", 0], ["method", 1]];   // earlier memory rows (kind, kept)
  const QUOTE = ["“Call a cell type only when several", "independent markers agree, not one gene.”"];
  const TOP = 120, ROW = 38;                                     // memory rows
  const rowY = (i) => TOP + i * ROW;
  const DOTY = 250, dotX = (i) => 70 + i * 76;
  function stage(u, step, fast) {   // u: time in the current step (s); step 0..4; fast: progress of the fast rounds (or -1)
    let s = "";
    if (fast >= 0) {                                    // fast rounds: the memory map takes the stage (drawn on a canvas)
      const into = eo(clamp(fast * 12));
      s += chip(20, 16, 480, 46, "Every problem, every round", { anchor: "start", op: into });
      s += `<text x="260" y="548" text-anchor="middle" font-family="${FONT}" font-size="14" fill="${C.soft}" opacity="${into}">the memory map: every principle, by subject; orange rings are held back</text>`;
      return s;
    }
    // task chips
    const nextTask = step === 4 ? eo(ramp(u, 0.1, 0.8)) : 0;
    s += chip(20 - 520 * nextTask, 16, 480, 46, "Task: annotate the cells in an unseen tissue", { anchor: "start", op: 1 - nextTask });
    if (step === 4) s += chip(20 + 520 * (1 - nextTask), 16, 480, 46, "Next task: find a disease signal", { anchor: "start", fill: C.tealSoft, stroke: C.teal2 });
    if (step === 0) {                                   // attempt: code steps, each a dot, then an output map with no answer key
      CODE.forEach((c, i) => {
        const a = ramp(u, 0.3 + i * 0.38, 0.6 + i * 0.38), y = 82 + i * 36;
        s += `<g opacity="${a}" transform="translate(${(1 - eo(a)) * 18},0)"><circle cx="36" cy="${y + 14}" r="7.5" fill="${C.grey}"/>
          <rect x="56" y="${y}" width="${230 + (i * 37) % 110}" height="28" rx="7" fill="#f2f0e8"/>
          <text x="68" y="${y + 19}" font-family="${MONO}" font-size="14" fill="${C.soft}">${esc(c)}</text></g>`;
      });
      const m = eo(ramp(u, 2.7, 3.3));
      if (m > 0) {
        const [bx, by, bw, bh] = BOX;
        s += `<g opacity="${m}"><rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="12" fill="#fff" stroke="${C.line}"/>
          <text x="${bx + 16}" y="${by + 26}" font-family="${FONT}" font-size="15" font-weight="600" fill="${C.soft}">output: a map of cell types</text>
          <clipPath id="umapclip"><rect x="${bx + 4}" y="${by + 36}" width="${bw - 8}" height="${bh - 40}"/></clipPath><g clip-path="url(#umapclip)">`;
        for (const [x, y, c] of UMAP) s += `<circle cx="${bx + x * bw}" cy="${by + y * bh + (1 - m) * 8}" r="3.8" fill="${c}" opacity="0.85"/>`;
        s += `</g></g>`;
        const q = eo(ramp(u, 3.3, 3.7));
        s += `<g opacity="${q}"><circle cx="${bx + bw - 26}" cy="${by + 24}" r="${15 * (0.6 + 0.4 * q)}" fill="#fff" stroke="${C.red}" stroke-width="2"/>
          <text x="${bx + bw - 26}" y="${by + 32}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="22" fill="${C.red}">?</text>
          <text x="260" y="${by + bh + 30}" text-anchor="middle" font-family="${FONT}" font-size="14.5" font-weight="600" fill="${C.red}">no answer key to check it against</text></g>`;
      }
    }
    if (step === 1) {                                   // score evidence: code falls away, steps line up, a reviewer scores them
      const k = eo(ramp(u, 0, 0.8)), gone = 1 - ramp(u, 0, 0.5);
      if (gone > 0) s += `<rect x="${BOX[0]}" y="${BOX[1]}" width="${BOX[2]}" height="${BOX[3]}" rx="12" fill="#fff" stroke="${C.line}" opacity="${gone}"/>`;
      CODE.forEach((c, i) => {
        const y0 = 82 + i * 36 + 14, x = lerp(36, dotX(i), k), y = lerp(y0, DOTY, k);
        if (k < 1) s += `<rect x="56" y="${82 + i * 36}" width="${(230 + (i * 37) % 110) * (1 - k)}" height="28" rx="7" fill="#f2f0e8" opacity="${1 - k}"/>`;
        const scan = ramp(u, 1.3 + i * 0.36, 1.55 + i * 0.36), sc = SCORE[i], hi = sc >= 0.7, lo = sc < 0.5;
        const fill = scan > 0 ? (hi ? C.teal : "#fff") : C.grey, stroke = scan > 0 ? (lo ? C.faint : C.teal) : C.grey;
        s += `<circle cx="${x}" cy="${y}" r="${lerp(7.5, 14, k)}" fill="${fill}" stroke="${stroke}" stroke-width="2.4"/>`;
        if (scan > 0) s += `<text x="${x}" y="${y + 40}" text-anchor="middle" font-family="${FONT}" font-size="14.5" fill="${hi ? C.teal : C.soft}" opacity="${scan}">${sc.toFixed(1)}</text>`;
      });
      const rv = eo(ramp(u, 0.5, 1.0));
      s += `<g opacity="${rv}">${chip(108, 124, 304, 48, "AI reviewer · answer hidden", { fs: 15, bold: true })}
        <rect x="128" y="144" width="11" height="9" rx="2" fill="none" stroke="${C.soft}" stroke-width="1.6"/><path d="M130.5 144 v-3 a3 3 0 0 1 6 0 v3" fill="none" stroke="${C.soft}" stroke-width="1.6"/></g>`;
      const sx = lerp(dotX(0) - 30, dotX(5) + 30, ramp(u, 1.2, 3.6));
      if (u > 1.2 && u < 3.7) s += `<line x1="${sx}" x2="${sx}" y1="${DOTY - 44}" y2="${DOTY + 24}" stroke="${C.teal}" stroke-width="2" opacity="0.5"/>`;
      s += `<g opacity="${ramp(u, 3.6, 4.0)}"><circle cx="130" cy="${DOTY + 100}" r="8" fill="${C.teal}"/><text x="146" y="${DOTY + 105}" font-family="${FONT}" font-size="14.5" fill="${C.soft}">well supported</text>
        <circle cx="300" cy="${DOTY + 100}" r="8" fill="#fff" stroke="${C.faint}" stroke-width="2"/><text x="316" y="${DOTY + 105}" font-family="${FONT}" font-size="14.5" fill="${C.soft}">weak</text></g>`;
    }
    if (step === 2) {                                   // distil: weak steps fall away, strong ones merge into a principle
      const drop = eo(ramp(u, 0.1, 1.0)), merge = eio(ramp(u, 0.6, 1.7));
      SCORE.forEach((sc, i) => {
        if (sc < 0.7) { if (drop < 1) s += `<circle cx="${dotX(i)}" cy="${DOTY + drop * 170}" r="14" fill="#fff" stroke="${C.faint}" stroke-width="2.4" opacity="${1 - drop}"/>`; return; }
        s += `<circle cx="${lerp(dotX(i), 260, merge)}" cy="${lerp(DOTY, 190, merge)}" r="${lerp(14, 9, merge)}" fill="${C.teal}" opacity="${1 - ramp(u, 1.7, 2.0)}"/>`;
      });
      const g = eo(ramp(u, 1.6, 2.0));
      s += `<circle cx="260" cy="190" r="${28 * g}" fill="${C.teal}" opacity="${g * (1 - ramp(u, 2.2, 2.6))}"/>`;
      const cd = eo(ramp(u, 2.1, 2.9));
      if (cd > 0) s += `<g opacity="${cd}" transform="translate(0,${(1 - cd) * 20})">${card(40, 236, 440, 140, `stroke="${C.teal2}" stroke-width="1.5"`)}
        <text x="62" y="268" font-family="${FONT}" font-weight="600" font-size="14" letter-spacing="1.4" fill="${C.teal}">PRINCIPLE · CHECK</text>
        <text x="62" y="304" font-family="${FONT}" font-size="20" fill="${C.ink}">${QUOTE[0]}</text>
        <text x="62" y="333" font-family="${FONT}" font-size="20" fill="${C.ink}">${QUOTE[1]}</text></g>`;
      s += `<text x="260" y="430" text-anchor="middle" font-family="${FONT}" font-size="14.5" fill="${C.soft}" opacity="${ramp(u, 2.9, 3.3)}">methods and checks, never the answer itself</text>`;
    }
    if (step >= 3) {                                    // curate: the principle joins the memory; old rows are held back or forgotten
      const mOp = step === 3 ? eo(ramp(u, 1.0, 1.4)) : 1;
      s += `<g opacity="${mOp}">${card(30, 74, 460, 384)}
        <text x="50" y="104" font-family="${MONO}" font-size="14" fill="${C.ink}">memory / principles.json</text>`;
      STUBS.forEach(([kind, keep], j) => {
        const i = j + 1, y = rowY(i);
        let op = 1, stroke = C.line, tag = "";
        if (step === 3 && keep === 0) { op = 1 - 0.85 * eo(ramp(u, 1.7, 2.3)); if (u > 1.8) tag = "forgotten: never used"; }
        if (step > 3 && keep === 0) op = 0.15;
        if ((step === 3 && j === 1 && u > 2.2) || (step === 4 && j === 1)) { stroke = C.held; tag = "held back: risky rule"; }
        s += `<g opacity="${op}"><rect x="50" y="${y}" width="420" height="28" rx="7" fill="#f7f6f1" stroke="${stroke}" stroke-width="${stroke === C.line ? 1 : 2}"/>
          <text x="62" y="${y + 19}" font-family="${FONT}" font-size="13.5" fill="${C.faint}">${kind}</text>
          <rect x="132" y="${y + 11}" width="${110 + (j * 41) % 70}" height="6" rx="3" fill="#dcd9cf"/></g>`;
        if (tag) s += `<text x="460" y="${y + 19}" text-anchor="end" font-family="${FONT}" font-size="14" font-weight="600" fill="${stroke === C.held ? C.held : C.soft}">${tag}</text>`;
      });
      s += `</g>`;
      // the new principle: from the step-2 card into the first row
      const arr = step === 3 ? eio(ramp(u, 0.2, 1.2)) : 1;
      const ny = lerp(236, rowY(0), arr), nx = lerp(40, 50, arr), nw = lerp(440, 420, arr), nh = lerp(140, 28, arr);
      const glow = step === 4 ? eo(ramp(u, 1.0, 1.4)) * (1 - ramp(u, 3.0, 3.6)) : 0;
      if (arr < 0.25) s += `<g opacity="${1 - ramp(arr, 0, 0.2)}"><text x="62" y="${ny + 68}" font-family="${FONT}" font-size="20" fill="${C.ink}">${QUOTE[0]}</text>
        <text x="62" y="${ny + 97}" font-family="${FONT}" font-size="20" fill="${C.ink}">${QUOTE[1]}</text></g>`;
      s += `<rect x="${nx}" y="${ny}" width="${nw}" height="${nh}" rx="7" fill="${arr < 0.5 ? "#fff" : C.tealSoft}" stroke="${C.teal}" stroke-width="${1.5 + glow * 2}" fill-opacity="${arr < 0.5 ? 0 : 1}"/>
        <text x="62" y="${ny + 19}" font-family="${FONT}" font-size="13.5" fill="${C.teal}" opacity="${ramp(arr, 0.92, 1)}">check</text>
        <text x="132" y="${ny + 19}" font-family="${FONT}" font-size="14.5" fill="${C.ink}" opacity="${ramp(arr, 0.92, 1)}">several independent markers per cell type</text>`;
      // answer adoption: the answer repeated attempts agree on is kept
      const ans = step === 3 ? eo(ramp(u, 2.8, 3.4)) : 1;
      s += `<g opacity="${ans * mOp}"><rect x="50" y="${rowY(6) + 12}" width="420" height="34" rx="8" fill="#fff" stroke="${C.teal2}" stroke-dasharray="4 3"/>
        <text x="64" y="${rowY(6) + 34}" font-family="${FONT}" font-size="14.5" font-weight="600" fill="${C.teal}">✓ answer kept: repeated attempts agree on it</text></g>`;
      if (step === 4) {                                // reuse: relevant principles fly to the next task
        const fly = eio(ramp(u, 1.2, 2.4));
        for (const [yy, d] of [[rowY(0), 0], [rowY(3), 0.15]]) {
          const k = clamp((fly - d) / (1 - d));
          if (k > 0 && k < 1) s += `<rect x="${lerp(50, 360, k)}" y="${lerp(yy, 22, k)}" width="${lerp(420, 132, k)}" height="${lerp(28, 34, k)}" rx="${lerp(7, 17, k)}" fill="rgba(0,91,103,0.22)" opacity="${1 - ramp(k, 0.75, 1)}"/>`;
        }
        s += chip(360, 22, 132, 34, "+2 principles", { fill: C.teal, stroke: C.teal, col: "#fff", fs: 14, bold: true, op: eo(ramp(u, 2.0, 2.35)) });
      }
    }
    return s;
  }

  // ---------- story 1: explain ----------
  const EX = { intro: 3.2, step: 4.6, fast: 11, hold: 4.5 };
  EX.fastStart = EX.intro + 5 * EX.step; EX.total = EX.fastStart + EX.fast + EX.hold;
  const LAY = {
    wide: { W: 1200, H: 676, big: [600, 330, 170], small: [150, 140, 84], cap: [34, 300, 250], stage: [300, 34, 490, 608], chart: [815, 150, 375, 300] },
    tall: { W: 1080, H: 1350, big: [540, 600, 260], small: [190, 200, 118], cap: [360, 116, 670], stage: [60, 350, 960, 690], chart: [140, 1066, 840, 268], cf: 34, hf: 25, fs: 1.6 },
    phone: { W: 1080, H: 1880, big: [540, 700, 300], small: [190, 200, 118], cap: [360, 116, 680], stage: [24, 400, 1032, 1000], chart: [90, 1450, 920, 410], cf: 36, hf: 26, fs: 2.25 },
  };
  function stageXform(Lo) {
    const [gx, gy, gw, gh] = Lo.stage, sc = Math.min(gw / 520, gh / 560);
    return { sc, ox: gx + (gw - 520 * sc) / 2, oy: gy + (gh - 560 * sc) / 2 };
  }
  function explain(svg, t, o) {
    const Lo = LAY[o.layout || "wide"], d = o.fig1c, opus = d.series[0].pct, mem = o.mem, tall = Lo.W < 1100;
    t = clamp(t, 0, EX.total - 1e-6);
    let s = `<rect width="${Lo.W}" height="${Lo.H}" fill="${C.bg}"/>`;
    const shrink = eio(ramp(t, 1.8, 3.0));
    const [bx, by, br] = Lo.big, [sx, sy, sr] = Lo.small;
    const cx = lerp(bx, sx, shrink), cy = lerp(by, sy, shrink), r = lerp(br, sr, shrink);
    let step = -1, u = 0, fast = -1;
    if (t >= EX.intro && t < EX.fastStart) { step = Math.floor((t - EX.intro) / EX.step); u = t - EX.intro - step * EX.step; }
    if (t >= EX.fastStart) fast = clamp((t - EX.fastStart) / EX.fast);
    const roundsDone = fast < 0 ? (step === 4 && u > 3.0 ? 1 : 0) : 1 + 23 * eio(fast);
    const fr = fast >= 0 ? Math.min(24, Math.floor(roundsDone) + 1) : 1;
    const spinStep = fast >= 0 && fast < 1 ? Math.floor(((t - EX.fastStart) * 4.5) % 5) : step;
    s += loopWidget(cx, cy, r, fast >= 0 ? (fast < 1 ? spinStep : -1) : step, { labels: tall ? t < 1.7 : (t >= 3.0 || t < 1.7), short: tall || shrink > 0.5, round: t >= EX.intro ? "round " + Math.min(24, fr) : "", roundK: tall ? 0.19 : 0.13 });
    if (t < 2.6) s += `<text x="${Lo.W / 2}" y="${tall ? 110 : 50}" text-anchor="middle" font-family="${FONT}" font-weight="700" font-size="${tall ? 60 : 38}" letter-spacing="-1" fill="${C.ink}" opacity="${1 - ramp(t, 1.7, 2.4)}">How DiME learns</text>`;
    const [kx, ky, kw] = Lo.cap, cf = Lo.cf || 17.5, hf = Lo.hf || 14;
    if (step >= 0) {
      const cOp = Math.min(ramp(u, 0, 0.35), 1 - ramp(u, EX.step - 0.3, EX.step));
      s += `<g opacity="${cOp}"><text x="${kx}" y="${ky}" font-family="${FONT}" font-weight="700" font-size="${hf}" letter-spacing="1.5" fill="${C.plum}">${step + 1} · ${STEPS[step][0].toUpperCase()}</text>
        ${wrapText(STEPS[step][1], kx, ky + (tall ? 46 : 30), kw, cf, C.ink, 1.38, 400, FONT)}</g>`;
    } else if (fast >= 0) {
      const live = mem ? mem.live[fr - 1] + mem.held[fr - 1] : 0;
      const capOut = tall ? 1 - ramp(t, EX.fastStart + EX.fast * 0.96, EX.fastStart + EX.fast + 0.3) : 1;
      s += `<g opacity="${Math.min(ramp(t, EX.fastStart, EX.fastStart + 0.5), capOut)}"><text x="${kx}" y="${ky}" font-family="${FONT}" font-weight="700" font-size="${hf}" letter-spacing="1.5" fill="${C.plum}">ROUND ${fr} OF 24</text>
        ${wrapText("The memory grows and the same model improves.", kx, ky + (tall ? 46 : 30), kw, cf, C.ink, 1.38, 400, FONT)}
        <text x="${kx}" y="${ky + (tall ? 176 : 156)}" font-family="${FONT}" font-weight="700" font-size="${tall ? 50 : 34}" fill="${C.teal}">${live.toLocaleString("en-GB")}</text>
        <text x="${kx}" y="${ky + (tall ? 208 : 178)}" font-family="${FONT}" font-size="${tall ? 24 : 13.5}" fill="${C.soft}">principles in memory</text></g>`;
    }
    // the stage
    const [gx, gy, gw, gh] = Lo.stage, stOp = ramp(t, 2.4, 3.1), X = stageXform(Lo);
    let graph = null;
    if (stOp > 0) {
      s += `<clipPath id="stc${o.layout || "w"}"><rect x="${gx}" y="${gy}" width="${gw}" height="${gh}" rx="14"/></clipPath>
        <g opacity="${stOp}">${card(gx, gy, gw, gh)}<g clip-path="url(#stc${o.layout || "w"})"><g transform="translate(${X.ox},${X.oy}) scale(${X.sc})">${stage(u, Math.max(0, step), fast)}</g></g></g>`;
      if (fast >= 0) {                                  // the memory map, in local stage coordinates (20,76)-(500,530)
        const op = eo(clamp(fast * 10));
        graph = { R: Math.max(1, Math.min(24, roundsDone)), op, rect: [X.ox + 20 * X.sc, X.oy + 76 * X.sc, 480 * X.sc, 450 * X.sc] };
      }
    }
    // the climb
    const [hx, hy, hw, hh] = Lo.chart, chOp = ramp(t, 2.6, 3.3);
    const endOp = ramp(t, EX.fastStart + EX.fast * 0.96, EX.fastStart + EX.fast + 0.5);
    s += `<g opacity="${chOp}">${chart(hx, hy, hw, hh, { id: "e" + (o.layout || "w"), lo: 76, hi: 88, fs: Lo.fs || 1, title: "Claude Opus 5.5 · BioMysteryBench",
      series: [{ pts: opus, col: C.teal, upto: roundsDone, endOp }],
      refs: [{ v: d.baselines[0].pct, label: "leaderboard " + f1(d.baselines[0].pct) + "%", col: "#777", below: true },
             { v: o.best.pct, label: "best entry " + o.best.pct + "%", col: C.plum, dash: "2 4", op: ramp(t, EX.fastStart, EX.fastStart + 0.6), below: true }] })}</g>`;
    if (endOp > 0) {
      const ex = tall ? kx : hx + hw / 2, ey = tall ? ky + 40 : hy + hh + 66, anc = tall ? "start" : "middle";
      s += `<g opacity="${endOp}"><text x="${ex}" y="${ey}" text-anchor="${anc}" font-family="${FONT}" font-weight="700" font-size="${tall ? 64 : 44}" letter-spacing="-1" fill="${C.teal}">${f1(opus[24])}%</text>
        <text x="${ex}" y="${ey + (tall ? 44 : 26)}" text-anchor="${anc}" font-family="${FONT}" font-size="${tall ? 28 : 14}" fill="${C.soft}">above the best leaderboard entry (${o.best.pct}%)</text>
        <text x="${ex}" y="${ey + (tall ? 84 : 46)}" text-anchor="${anc}" font-family="${FONT}" font-size="${tall ? 27 : 13}" fill="${C.soft}">same model, no answers given, no weight updates</text></g>`;
    }
    svg.setAttribute("viewBox", `0 0 ${Lo.W} ${Lo.H}`);
    svg.innerHTML = s;
    return { step, fast, total: EX.total, graph };
  }

  // ---------- story 2: results (Opus first, then zoom out for DeepSeek) ----------
  const RS = { pre: 1.0, run: 10, gap: 2.2, hold: 4.5 };
  RS.total = RS.pre + RS.run + RS.gap + RS.run + RS.hold;
  const LAYR = { wide: { W: 1200, H: 620, loop: [190, 175, 110], mem: [40, 352, 310, 228], chart: [430, 40, 740, 540] },
                 tall: { W: 1080, H: 1350, loop: [540, 250, 160], mem: [140, 470, 800, 340], chart: [70, 880, 940, 440], k: 1.6, fs: 1.6 },
                 phone: { W: 1080, H: 1700, loop: [540, 220, 150], mem: [80, 420, 920, 440], chart: [40, 940, 1000, 740], k: 2.1, fs: 2.25 } };
  function results(svg, t, o) {
    const Lo = LAYR[o.layout || "wide"], d = o.fig1c, op5 = d.series[0].pct, ds = d.series[1].pct, tall = Lo.W < 1100, mem = o.mem;
    t = clamp(t, 0, RS.total - 1e-6);
    const t1 = RS.pre, t2 = t1 + RS.run, t3 = t2 + RS.gap, t4 = t3 + RS.run;
    const r1 = 24 * eio(ramp(t, t1, t2)), r2 = 24 * eio(ramp(t, t3, t4));
    const second = t >= t2 + RS.gap * 0.5;
    const rr = second ? r2 : r1, running = (t > t1 && t < t2) || (t > t3 && t < t4);
    let s = `<rect width="${Lo.W}" height="${Lo.H}" fill="${C.bg}"/>`;
    const [lx, ly, lr] = Lo.loop;
    s += loopWidget(lx, ly, lr, running ? Math.floor((t * 4.5) % 5) : -1, { labels: false, round: "round " + Math.max(0, Math.floor(rr)), roundK: tall ? 0.19 : 0.12 });
    // the memory panel: principles accumulated by the Opus run
    const [mx, my, mw, mh] = Lo.mem, k = Lo.k || 1, cfs = Lo.fs || 1.25;
    s += card(mx, my, mw, mh);
    s += `<text x="${mx + 20 * k}" y="${my + 30 * k}" font-family="${FONT}" font-weight="700" font-size="${14 * k}" fill="${C.ink}">Principles in memory</text>`;
    const fadeA = 1 - ramp(t, t2 + 0.2, t2 + RS.gap * 0.5), fadeB = ramp(t, t2 + RS.gap * 0.5, t3);
    if (mem && fadeA > 0) {
      const ri = Math.max(0, Math.min(23, Math.floor(r1) - 1)), sizes = mem.live.map((v, i) => v + mem.held[i]), n = r1 >= 1 ? sizes[ri] : 0;
      const gx = mx + 20 * k, gy = my + 96 * k, gw = mw - 40 * k, gh = mh - 120 * k, maxS = sizes[23];
      let path = "";
      for (let i = 0; i <= ri && r1 >= 1; i++) path += `${i ? "L" : "M"}${gx + (i / 23) * gw},${gy + gh - sizes[i] / maxS * gh} `;
      s += `<g opacity="${fadeA}"><text x="${mx + 20 * k}" y="${my + 76 * k}" font-family="${FONT}" font-weight="700" font-size="${36 * k}" fill="${C.teal}">${n.toLocaleString("en-GB")}</text>
        <line x1="${gx}" x2="${gx + gw}" y1="${gy + gh}" y2="${gy + gh}" stroke="${C.line}"/>
        ${path ? `<path d="${path}L${gx + (ri / 23) * gw},${gy + gh} L${gx},${gy + gh} Z" fill="${C.tealSoft}"/><path d="${path}" fill="none" stroke="${C.teal}" stroke-width="${2.4 * k}"/>` : ""}
        <text x="${gx + gw}" y="${gy + gh + 18 * k}" text-anchor="end" font-family="${FONT}" font-size="${12 * k}" fill="${C.soft}">Claude Opus 5.5 run, rounds 1–24</text></g>`;
    }
    if (fadeB > 0) s += `<g opacity="${fadeB}">${wrapText("For DeepSeek, Claude Opus 5.5 writes the principles, so the smaller model learns from a stronger model's feedback.", mx + 20 * k, my + 70 * k, mw - 40 * k, 16 * k, C.soft, 1.4, 400, FONT)}</g>`;
    // the chart: zoomed on Opus, then out for DeepSeek
    const z = eio(ramp(t, t2, t2 + RS.gap * 0.8));
    const lo = lerp(77, 65, z), hi = lerp(88, 90, z);
    const [hx, hy, hw, hh] = Lo.chart;
    s += chart(hx, hy, hw, hh, { id: "r" + (o.layout || "w"), lo, hi, fs: cfs, title: "Accuracy over rounds, no answers given",
      series: [{ pts: op5, col: C.teal, upto: r1, endOp: ramp(t, t2 - 0.4, t2) }, { pts: ds, col: C.teal2, upto: second ? r2 : -1, endOp: ramp(t, t4 - 0.4, t4) }],
      refs: [{ v: d.baselines[0].pct, label: "Claude Opus 5.5 on the leaderboard (" + f1(d.baselines[0].pct) + "%)", col: "#777", below: false },
             { v: o.best.pct, label: "best leaderboard entry: " + o.best.name + ", " + o.best.pct + "%", col: C.plum, dash: "2 4", op: ramp(t, t2 - 1.4, t2 - 0.7), below: true },
             { v: d.baselines[1].pct, label: "DeepSeek V4.1 Flash on the leaderboard (" + f1(d.baselines[1].pct) + "%)", col: "#777", op: ramp(t, t2 + 0.6, t2 + 1.2), below: true }] });
    // legend: wide, at the top left of the plot, where both curves stay below it; tall, in one row above the chart.
    // Opus first; DeepSeek joins once the axis has zoomed out
    const lfs = (tall ? 12 : 13) * cfs, sw = 22 * cfs;
    [["DiME + Claude Opus 5.5", C.teal, 1], ["DiME + DeepSeek V4.1 Flash", C.teal2, ramp(t, t2 + RS.gap * 0.8, t2 + RS.gap * 0.8 + 0.4)]].forEach(([lab, col, op], i) => {
      if (op <= 0) return;
      const lx = tall ? hx + i * (sw + 8 * cfs + 22 * 0.56 * lfs + 24 * cfs) : hx + 60 * cfs, yy = tall ? hy - 12 * cfs : hy + 56 * cfs + i * lfs * 1.55;
      s += `<g opacity="${op}"><line x1="${lx}" x2="${lx + sw}" y1="${yy - lfs * 0.34}" y2="${yy - lfs * 0.34}" stroke="${col}" stroke-width="${3 * cfs}"/>
        <text x="${lx + sw + 8 * cfs}" y="${yy}" font-family="${FONT}" font-weight="700" font-size="${lfs}" fill="${col}">${lab}</text></g>`;
    });
    svg.setAttribute("viewBox", `0 0 ${Lo.W} ${Lo.H}`);
    svg.innerHTML = s;
    return { total: RS.total, graph: null };
  }

  // ---------- mount: story SVG plus the memory map on a canvas over the stage ----------
  function mount(svg, story, opts) {
    const host = svg.parentNode;
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    const cv = document.createElement("canvas");
    cv.className = "ls-graph"; cv.setAttribute("aria-hidden", "true");
    cv.style.cssText = "position:absolute;pointer-events:none;opacity:0;left:0;top:0;width:10px;height:10px";
    host.appendChild(cv);
    let mg = null, lastW = 0, lastH = 0;
    return (t) => {
      const r = story(svg, t, opts);
      if (r.graph && opts.memData && global.MemGraph) {
        const vb = svg.viewBox.baseVal, sb = svg.getBoundingClientRect(), hb = host.getBoundingClientRect();
        const k = Math.min(sb.width / vb.width, sb.height / vb.height);
        const ox = sb.left - hb.left + (sb.width - vb.width * k) / 2, oy = sb.top - hb.top + (sb.height - vb.height * k) / 2;
        const [x, y, w, h] = r.graph.rect;
        Object.assign(cv.style, { left: ox + x * k + "px", top: oy + y * k + "px", width: w * k + "px", height: h * k + "px", opacity: r.graph.op });
        if (!mg) mg = new global.MemGraph(cv, opts.memData, { pad: 0.03, links: true, sizeK: 0.8, allColour: true, heldAlpha: 0.55 });
        if (cv.clientWidth !== lastW || cv.clientHeight !== lastH) { lastW = cv.clientWidth; lastH = cv.clientHeight; mg.resize(); }
        mg.draw(r.graph.R);
      } else cv.style.opacity = 0;
      return r;
    };
  }

  // ---------- player for the site: autoplay in view; pause, scrub, speed, replay ----------
  function player(svg, story, opts, ui) {
    const total = (story === explain ? EX : RS).total, reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const draw = mount(svg, story, opts);
    ui.ctl.innerHTML = `<button class="graph-btn ls-play" aria-label="Pause">❚❚</button>
      <input class="ls-scrub" type="range" min="0" max="1000" value="0" aria-label="Position in the animation">
      <span class="ls-time">0:00</span>
      <select class="ls-speed graph-btn" aria-label="Speed"><option value="0.75">0.75×</option><option value="1" selected>1×</option><option value="1.5">1.5×</option></select>
      <button class="graph-btn ls-replay" aria-label="Replay">↺</button>`;
    const btn = ui.ctl.querySelector(".ls-play"), scrub = ui.ctl.querySelector(".ls-scrub"), time = ui.ctl.querySelector(".ls-time"), speed = ui.ctl.querySelector(".ls-speed");
    const mmss = (x) => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, "0")}`;
    let t = reduced ? total - 0.01 : 0, playing = false, last = 0, raf = null, user = "";
    const paint = () => { draw(t); if (!scrub.matches(":active")) scrub.value = Math.round(t / total * 1000); time.textContent = `${mmss(t)} / ${mmss(total)}`; };
    const tick = (now) => { if (!playing) return; const dt = last ? (now - last) / 1000 : 0; last = now; t += dt * +speed.value;
      if (t >= total) { t = total - 0.01; paint(); pause(); return; } paint(); raf = requestAnimationFrame(tick); };
    const sync = () => { btn.textContent = playing ? "❚❚" : "▶"; btn.setAttribute("aria-label", playing ? "Pause" : "Play"); };
    const play = () => { if (playing) return; if (t >= total - 0.02) t = 0; playing = true; last = 0; raf = requestAnimationFrame(tick); sync(); };
    const pause = () => { playing = false; if (raf) cancelAnimationFrame(raf); sync(); };
    btn.addEventListener("click", () => { if (playing) { pause(); user = "paused"; } else { user = ""; play(); } });
    ui.ctl.querySelector(".ls-replay").addEventListener("click", () => { t = 0; user = ""; paint(); play(); });
    scrub.addEventListener("input", () => { t = scrub.value / 1000 * total; paint(); });
    scrub.addEventListener("pointerdown", () => { if (playing) { pause(); scrub.dataset.resume = "1"; } });
    scrub.addEventListener("change", () => { if (scrub.dataset.resume) { delete scrub.dataset.resume; play(); } });
    new IntersectionObserver((es) => es.forEach(e => { if (e.isIntersecting) { if (!user && !reduced && t < total - 0.05) play(); } else pause(); }), { threshold: 0.35 }).observe(svg);
    addEventListener("resize", paint);
    paint(); sync();
    return { play, pause, seek: (x) => { t = x; paint(); }, total };
  }

  global.LoopStory = { explain, results, mount, player, EX, RS, STEPS };
})(window);
