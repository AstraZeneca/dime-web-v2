/* Charts that redraw the paper's result panels from assets/data/paper_figs_v<N>.json (scripts/build_paper_fig_data.py).
   Styled after the paper's matplotlib figures: left and bottom axes, light grid, grey baselines, DiME teal.
   fig1c(svg, d, p) takes p (0-1, how far the curves have climbed), so the site and the video can animate it the same way. */
(function (global) {
  const NS = "http://www.w3.org/2000/svg";
  const C = { dime: "#005B67", dime2: "#5b9aa2", base: "#8e8e93", grid: "#e6e3dc", axis: "#3d3d3a", text: "#3d3d3a", soft: "#6b6a66", plum: "#830051", neg: "#b5433c" };
  const FONT = '"DiMESans", "Helvetica Neue", Arial, sans-serif';

  function el(parent, tag, attrs, text) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs || {}) e.setAttribute(k, attrs[k]);
    if (text !== undefined) e.textContent = text;
    parent.appendChild(e); return e;
  }
  function frame(svg, W, H) { svg.innerHTML = ""; svg.setAttribute("viewBox", `0 0 ${W} ${H}`); svg.setAttribute("font-family", FONT); svg.setAttribute("fill", C.text); }
  const lin = (d0, d1, r0, r1) => (v) => r0 + (v - d0) / (d1 - d0) * (r1 - r0);
  // Python-style rounding (ties to even), so labels match the paper's matplotlib figures exactly
  // (a tie is exact only when v * 2^(n+1) is an odd integer; otherwise toFixed already rounds the exact value)
  function fix(v, n) {
    const t = v * Math.pow(2, n + 1);
    if (Number.isInteger(t) && Math.abs(t) % 2 === 1) { const m = Math.pow(10, n), f = Math.floor(v * m); return ((f % 2 === 0 ? f : f + 1) / m).toFixed(n); }
    return v.toFixed(n);
  }

  // Fig. 1c: adopted accuracy over 24 rounds, step curves, Vals.ai baselines dashed
  function fig1c(svg, d, p, o) {
    o = Object.assign({ W: 1000, H: 420, fs: 13, bestEntry: null }, o || {});
    const W = o.W, H = o.H, fs = o.fs; frame(svg, W, H);
    const L = 4.9 * fs, R = W - 9.2 * fs, T = 1.7 * fs, B = H - 4 * fs;
    const x = lin(0, 24, L, R), y = lin(65, 90, B, T);
    for (let v = 65; v <= 90; v += 5) {
      el(svg, "line", { x1: L, x2: R, y1: y(v), y2: y(v), stroke: C.grid });
      el(svg, "text", { x: L - 10, y: y(v) + fs / 3, "text-anchor": "end", "font-size": fs }, v + "%");
    }
    for (let r = 0; r <= 24; r += 2) {
      el(svg, "line", { x1: x(r), x2: x(r), y1: T, y2: B, stroke: C.grid, "stroke-opacity": 0.6 });
      el(svg, "text", { x: x(r), y: B + fs + 8, "text-anchor": "middle", "font-size": fs }, r);
    }
    el(svg, "line", { x1: L, x2: L, y1: T, y2: B, stroke: C.axis }); el(svg, "line", { x1: L, x2: R, y1: B, y2: B, stroke: C.axis });
    el(svg, "text", { x: (L + R) / 2, y: H - 8, "text-anchor": "middle", "font-size": fs + 1 }, "Improvement rounds");
    el(svg, "text", { transform: `translate(16,${(T + B) / 2}) rotate(-90)`, "text-anchor": "middle", "font-size": fs + 1 }, "Accuracy (90 questions)");
    for (const b of d.baselines) {
      el(svg, "line", { x1: L, x2: R, y1: y(b.pct), y2: y(b.pct), stroke: "#777", "stroke-dasharray": "6 4", "stroke-width": 1.4 });
      el(svg, "text", { x: R, y: y(b.pct) - 7, "text-anchor": "end", "font-size": fs - 1, fill: C.soft }, `${b.name} on the leaderboard (${b.pct.toFixed(2)}% ± ${b.pm})`);
    }
    if (o.bestEntry) {
      el(svg, "line", { x1: L, x2: R, y1: y(o.bestEntry.pct), y2: y(o.bestEntry.pct), stroke: C.plum, "stroke-dasharray": "2 4", "stroke-width": 1.6 });
      el(svg, "text", { x: R, y: y(o.bestEntry.pct) + fs + 4, "text-anchor": "end", "font-size": fs - 1, fill: C.plum }, `best leaderboard entry: ${o.bestEntry.name}, ${o.bestEntry.pct}%`);
    }
    const cols = [C.dime, C.dime2], upto = 24 * Math.max(0, Math.min(1, p));
    d.series.forEach((s, si) => {
      let path = `M${x(0)},${y(s.pct[0])}`, lastR = 0;
      for (let r = 1; r <= 24; r++) {
        if (r - 1 > upto) break;
        const xr = x(Math.min(r, upto));
        path += ` H${xr}`;
        if (r <= upto) { path += ` V${y(s.pct[r])}`; lastR = r; }
      }
      el(svg, "path", { d: path, fill: "none", stroke: cols[si], "stroke-width": 2.6 * fs / 13, "stroke-linejoin": "round" });
      for (let r = 0; r <= lastR; r++) el(svg, "circle", { cx: x(r), cy: y(s.pct[r]), r: 3.2 * fs / 13, fill: cols[si] });
      if (upto >= 24) el(svg, "text", { x: x(24) + 10, y: y(s.pct[24]) + fs / 3, "font-size": fs + 2, "font-weight": 700, fill: cols[si] }, fix(s.pct[24], 1) + "%");
    });
    const lg = el(svg, "g", { transform: `translate(${L + 14},${T + 10})` });
    const u = fs / 13;
    el(lg, "rect", { x: -8 * u, y: -8 * u, width: 250 * u, height: 50 * u, fill: "#fff", "fill-opacity": 0.9, stroke: C.grid, rx: 4 });
    d.series.forEach((s, i) => {
      el(lg, "line", { x1: 0, x2: 22 * u, y1: (6 + i * 20) * u, y2: (6 + i * 20) * u, stroke: cols[i], "stroke-width": 2.6 });
      el(lg, "circle", { cx: 11 * u, cy: (6 + i * 20) * u, r: 3.2 * u, fill: cols[i] });
      el(lg, "text", { x: 30 * u, y: (10 + i * 20) * u, "font-size": fs - 1 }, s.name);
    });
  }

  // Fig. 2a: one bar chart per benchmark, four methods, 95% CI whiskers; mode "acc" or "cost"
  const YMIN = { AzBioBench: 15, "LAB-Bench 2 SeqQA2": 45, "BixBench-50": 20, S2D: 40, "USPTO-50k": 20, HLE: 5 };
  function fig2a(svg, b, mode, k) {
    k = k === undefined ? 1 : k;
    const W = innerWidth < 760 ? 196 : 230, H = 250; frame(svg, W, H);   // narrower on phones, so the text reads larger
    const acc = mode !== "cost", L = 44, R = W - 8, T = 30, B = H - 58;
    const vals = b.arms.map(a => acc ? [a.acc, a.acc_lo, a.acc_hi] : [a.cost, a.cost_lo, a.cost_hi]);
    const top = Math.max(...vals.map(v => v[2])) * 1.08;
    const y0 = acc ? (YMIN[b.name] || 0) : 0, y = lin(y0, top, B, T);
    const ticks = d3.ticks(y0, top, 4);
    for (const t of ticks) {
      el(svg, "line", { x1: L, x2: R, y1: y(t), y2: y(t), stroke: C.grid });
      el(svg, "text", { x: L - 6, y: y(t) + 4, "text-anchor": "end", "font-size": 11 }, t);
    }
    el(svg, "line", { x1: L, x2: L, y1: T - 4, y2: B, stroke: C.axis }); el(svg, "line", { x1: L, x2: R, y1: B, y2: B, stroke: C.axis });
    if (y0 > 0) el(svg, "path", { d: `M${L - 5},${B - 9} l10,-4 M${L - 5},${B - 4} l10,-4`, stroke: C.axis, "stroke-width": 1.2 });   // axis break
    el(svg, "text", { x: 0, y: 14, "font-size": 13, "font-weight": 700 }, `${b.name} (${b.protocol})`);
    const bw = (R - L) / 4 * 0.66;
    b.arms.forEach((a, i) => {
      const cx = L + (R - L) / 4 * (i + 0.5), [v, lo, hi] = vals[i], dime = a.arm === "dime";
      const vv = y0 + (v - y0) * k;
      el(svg, "rect", { x: cx - bw / 2, y: y(vv), width: bw, height: Math.max(0, B - y(vv)), fill: dime ? C.dime : C.base });
      if (k >= 1) {
        el(svg, "line", { x1: cx, x2: cx, y1: y(Math.max(lo, y0)), y2: y(hi), stroke: "#222", "stroke-width": 1.1 });
        el(svg, "line", { x1: cx - 5, x2: cx + 5, y1: y(hi), y2: y(hi), stroke: "#222", "stroke-width": 1.1 });
        if (lo >= y0) el(svg, "line", { x1: cx - 5, x2: cx + 5, y1: y(lo), y2: y(lo), stroke: "#222", "stroke-width": 1.1 });
        el(svg, "text", { x: cx, y: y(hi) - 5, "text-anchor": "middle", "font-size": 11, "font-weight": dime ? 700 : 400, fill: dime ? C.dime : C.text },
          acc ? fix(v, 1) : (v < 0.1 ? fix(v, 3) : v < 10 ? fix(v, 2) : fix(v, 1)));
      }
      el(svg, "text", { transform: `translate(${cx + 4},${B + 12}) rotate(-35)`, "text-anchor": "end", "font-size": 11 }, a.label);
    });
    el(svg, "text", { transform: `translate(11,${(T + B) / 2}) rotate(-90)`, "text-anchor": "middle", "font-size": 11, fill: C.soft },
      acc ? b.y_label_acc : "Cost per correct (" + b.cost_unit + ")");
  }

  // Fig. 2b: one step plot per harness-model, rounds 1-9 on 17 hard problems
  function fig2b(svg, s, k) {
    k = k === undefined ? 1 : k;
    const W = 300, H = 170; frame(svg, W, H);
    const L = 44, R = W - 54, T = 28, B = H - 30, a = s.acc_pct;
    const lo = Math.floor(Math.min(...a) * 0.9 / 5) * 5, hi = Math.ceil(Math.max(...a) * 1.08 / 5) * 5;
    const x = lin(1, 9, L, R), y = lin(lo, hi, B, T);
    for (const t of d3.ticks(lo, hi, 3)) {
      el(svg, "line", { x1: L, x2: R, y1: y(t), y2: y(t), stroke: C.grid });
      el(svg, "text", { x: L - 6, y: y(t) + 4, "text-anchor": "end", "font-size": 11 }, t + "%");
    }
    for (let r = 1; r <= 9; r++) el(svg, "text", { x: x(r), y: B + 15, "text-anchor": "middle", "font-size": 10.5, fill: C.soft }, r);
    el(svg, "line", { x1: L, x2: L, y1: T, y2: B, stroke: C.axis }); el(svg, "line", { x1: L, x2: R, y1: B, y2: B, stroke: C.axis });
    el(svg, "text", { x: 0, y: 14, "font-size": 12.5, "font-weight": 700 }, s.title);
    const upto = 1 + 8 * k;
    let path = `M${x(1)},${y(a[0])}`, last = 1;
    for (let r = 2; r <= 9; r++) { if (r - 1 > upto) break; path += ` H${x(Math.min(r, upto))}`; if (r <= upto) { path += ` V${y(a[r - 1])}`; last = r; } }
    el(svg, "path", { d: path, fill: "none", stroke: C.dime, "stroke-width": 2.2 });
    for (let r = 1; r <= last; r++) el(svg, "circle", { cx: x(r), cy: y(a[r - 1]), r: 2.6, fill: C.dime });
    if (k >= 1) {
      el(svg, "text", { x: x(9) + 7, y: y(a[8]) + 4, "font-size": 12, "font-weight": 700, fill: C.dime }, fix(a[8], 1) + "%");
    }
  }

  // Fig. 2c/2d: transfer heatmap, change vs no memory in points, diagonal outlined
  function heat(svg, m, labels, o) {
    o = Object.assign({ cell: 58, rowTitle: "", colTitle: "", fmt: (v) => (Math.round(v) === 0 ? "0" : (v > 0 ? "+" : "") + Math.round(v)) }, o || {});
    const n = labels.length, cs = o.cell, L = 70, T = 52, W = L + n * cs + 16, H = T + n * cs + 30; frame(svg, W, H);
    const col = (v) => {
      const t = Math.max(-1, Math.min(1, v / 30));
      if (t >= 0) return d3.interpolateRgb("#f4f1ea", C.dime)(Math.pow(t, 0.85));
      return d3.interpolateRgb("#f4f1ea", C.neg)(Math.pow(-t, 0.85));
    };
    el(svg, "text", { x: L + n * cs / 2, y: 14, "text-anchor": "middle", "font-size": 12.5, fill: C.soft }, o.colTitle);
    labels.forEach((lb, j) => el(svg, "text", { x: L + j * cs + cs / 2, y: T - 10, "text-anchor": "middle", "font-size": 12.5, "font-weight": 700 }, lb));
    labels.forEach((lb, i) => el(svg, "text", { x: L - 10, y: T + i * cs + cs / 2 + 4, "text-anchor": "end", "font-size": 12.5, "font-weight": 700 }, lb));
    el(svg, "text", { transform: `translate(14,${T + n * cs / 2}) rotate(-90)`, "text-anchor": "middle", "font-size": 12.5, fill: C.soft }, o.rowTitle);
    m.forEach((row, i) => row.forEach((v, j) => {
      el(svg, "rect", { x: L + j * cs, y: T + i * cs, width: cs - 2, height: cs - 2, fill: col(v), stroke: i === j ? "#141413" : "none", "stroke-width": i === j ? 2 : 0 });
      el(svg, "text", { x: L + j * cs + cs / 2 - 1, y: T + i * cs + cs / 2 + 4, "text-anchor": "middle", "font-size": 13, "font-weight": 700, fill: Math.abs(v) > 16 ? "#fff" : "#1f1f1d" }, o.fmt(v));
    }));
  }

  // Fig. 3e-g: DiME with and without curation over 30 rounds (accuracy, cost per round, memory size on a log axis)
  function fig3(svg, cur, which, k) {
    k = k === undefined ? 1 : k;
    const wide = innerWidth >= 760, W = wide ? 480 : 330, H = wide ? 320 : 250; frame(svg, W, H);   // wider frame on desktop: text at the size of the other charts
    const L = 54, R = W - 38, T = 30, B = H - 40, n = cur.dime.length;
    const spec = {
      acc: { title: "Accuracy over rounds", a: cur.dime, b: cur.nocur, lo: 50, hi: 70, log: false, ticks: [50, 60, 70], tf: (v) => v + "%", yl: "Accuracy" },
      cost: { title: "Cost per round", a: cur.tok_dime, b: cur.tok_nocur, lo: 0, hi: 0.25, log: false, ticks: [0, 0.05, 0.1, 0.15, 0.2, 0.25], tf: (v) => v, yl: "Cost (10⁹ tokens)" },
      mem: { title: "Memory size over rounds", a: cur.mem_dime, b: cur.mem_nocur, lo: 0.01, hi: 300, log: true, ticks: [0.01, 0.1, 1, 10, 100], tf: (v) => v, yl: "Storage (10⁶ tokens, log)" },
    }[which];
    const x = lin(1, n, L, R);
    const y = spec.log ? ((v) => B - (Math.log10(v) - Math.log10(spec.lo)) / (Math.log10(spec.hi) - Math.log10(spec.lo)) * (B - T)) : lin(spec.lo, spec.hi, B, T);
    for (const t of spec.ticks) { el(svg, "line", { x1: L, x2: R, y1: y(t), y2: y(t), stroke: C.grid }); el(svg, "text", { x: L - 6, y: y(t) + 4, "text-anchor": "end", "font-size": 11 }, spec.tf(t)); }
    for (const r of [1, 10, 20, 30]) { el(svg, "line", { x1: x(r), x2: x(r), y1: T, y2: B, stroke: C.grid, "stroke-opacity": 0.7 }); el(svg, "text", { x: x(r), y: B + 15, "text-anchor": "middle", "font-size": 11 }, r); }
    el(svg, "line", { x1: L, x2: L, y1: T, y2: B, stroke: C.axis }); el(svg, "line", { x1: L, x2: R, y1: B, y2: B, stroke: C.axis });
    el(svg, "text", { x: 0, y: 14, "font-size": 13, "font-weight": 700 }, spec.title);
    el(svg, "text", { x: (L + R) / 2, y: H - 6, "text-anchor": "middle", "font-size": 11.5 }, "Improvement rounds");
    el(svg, "text", { transform: `translate(12,${(T + B) / 2}) rotate(-90)`, "text-anchor": "middle", "font-size": 11, fill: C.soft }, spec.yl);
    if (which === "acc") el(svg, "line", { x1: L, x2: R, y1: y(cur.floor), y2: y(cur.floor), stroke: C.base, "stroke-dasharray": "2 3", "stroke-width": 1.6 });
    const upto = 1 + (n - 1) * k;
    const draw = (vals, col, dash) => {
      let d = "", last = 0;
      vals.forEach((v, i) => { if (i + 1 <= upto) { d += (i ? " L" : "M") + x(i + 1) + "," + y(v); last = i; } });
      el(svg, "path", { d, fill: "none", stroke: col, "stroke-width": 2, "stroke-dasharray": dash || "none" });
      for (let i = 0; i <= last; i++) el(svg, "circle", { cx: x(i + 1), cy: y(vals[i]), r: 2.4, fill: col });
      return last;
    };
    const nocur = "#D9822B";
    draw(spec.b, nocur, "6 3 2 3"); const la = draw(spec.a, C.dime);
    if (which === "mem" && k >= 1) {
      el(svg, "text", { x: x(n), y: y(spec.b[n - 1]) - 9, "text-anchor": "end", "font-size": 11.5, "font-weight": 700, fill: nocur }, fix(spec.b[n - 1], 2));
      el(svg, "text", { x: x(n), y: y(spec.a[n - 1]) - 9, "text-anchor": "end", "font-size": 11.5, "font-weight": 700, fill: C.dime }, fix(spec.a[n - 1], 2));
    }
    if (which === "acc") {
      const lg = el(svg, "g", { transform: `translate(${L + 10},${T + 10})` });
      [["DiME", C.dime, "none"], ["DiME without curation", nocur, "6 3 2 3"], ["No memory", C.base, "2 3"]].forEach(([t, c, da], i) => {
        el(lg, "line", { x1: 0, x2: 20, y1: i * 15, y2: i * 15, stroke: c, "stroke-width": 2, "stroke-dasharray": da });
        el(lg, "text", { x: 26, y: i * 15 + 4, "font-size": 10.5 }, t);
      });
    }
  }

  // memory size after 30 rounds, DiME against the same learner without curation (simple bars for the site)
  function memBars(svg, cur, k) {
    k = k === undefined ? 1 : k;
    const W = 380, H = innerWidth >= 760 ? Math.round(W * 1.5 * 320 / 480) : 300; frame(svg, W, H);   // desktop: same height as fig3
    const a = cur.mem_dime[cur.mem_dime.length - 1], b = cur.mem_nocur[cur.mem_nocur.length - 1];
    const B0 = H - 62, T0 = 50, y = (v) => B0 - v / b * (B0 - T0);
    el(svg, "text", { x: 0, y: 14, "font-size": 13, "font-weight": 700 }, "Memory size after 30 rounds");
    [[a, C.dime, "DiME", W * 0.3 - 36], [b, "#D9822B", "without curation", W * 0.7 - 36]].forEach(([v, c, lab, x]) => {
      const vv = v * eoK(k);
      el(svg, "rect", { x, y: y(vv), width: 72, height: Math.max(2, B0 - y(vv)), rx: 5, fill: c });
      el(svg, "text", { x: x + 36, y: y(vv) - 8, "text-anchor": "middle", "font-size": 12.5, "font-weight": 700, fill: C.text }, fix(v, 2) + " M tokens");
      el(svg, "text", { x: x + 36, y: B0 + 18, "text-anchor": "middle", "font-size": 12 }, lab);
    });
    el(svg, "line", { x1: 30, x2: W - 10, y1: B0, y2: B0, stroke: C.axis });
    el(svg, "text", { x: W / 2, y: H - 10, "text-anchor": "middle", "font-size": 15, "font-weight": 700, fill: C.dime }, Math.round(b / a) + "× smaller with DiME");
  }
  const eoK = (x) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);

  global.PaperFigs = { fig1c, fig2a, fig2b, fig3, heat, memBars, C, fix };
})(window);
