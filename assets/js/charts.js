/* Small, single-message SVG charts. Numbers come from assets/data/site_numbers_v<N>.json and curation_v<N>.json. */
(function (global) {
  const C = { dime: "#005B67", nocur: "#D9822B", none: "#9a9a94", base2: "#c4c1b8", base3: "#b0ada4", grid: "rgba(20,20,19,0.08)", text: "#5e5d59", ink: "#141413", plum: "#830051" };
  const ease = d3.easeCubicOut;

  function svgSize(svg, w, h) { svg.attr("viewBox", `0 0 ${w} ${h}`).attr("preserveAspectRatio", "xMidYMid meet"); }
  function grow(sel, attr, to, delay = 0, dur = 900) { sel.transition().delay(delay).duration(dur).ease(ease).attr(attr, to); }

  // 1. headline bars against the leaderboard
  function headline(el, N) {
    const s = d3.select(el); s.selectAll("*").remove(); const W = 360, H = 260; svgSize(s, W, H);
    const x = d3.scaleLinear().domain([60, 90]).range([118, W - 20]);
    const rows = [
      { g: "Claude Opus 5.5", y: 34 },
      { lab: "leaderboard", v: N.opus_leaderboard, c: C.none, y: 56 },
      { lab: "with DiME", v: N.opus_dime, c: C.dime, y: 84 },
      { g: "DeepSeek V4.1 Flash", y: 144 },
      { lab: "leaderboard", v: N.deepseek_leaderboard, c: C.none, y: 166 },
      { lab: "with DiME", v: N.deepseek_dime, c: C.dime, y: 194 },
    ];
    [60, 70, 80, 90].forEach(t => { s.append("line").attr("x1", x(t)).attr("x2", x(t)).attr("y1", 20).attr("y2", 214).attr("stroke", C.grid);
      s.append("text").attr("x", x(t)).attr("y", 232).attr("text-anchor", "middle").text(t + "%"); });
    const bx = x(N.best_entry);                      // drawn first, so the bars sit on top of it
    s.append("line").attr("x1", bx).attr("x2", bx).attr("y1", 42).attr("y2", 100).attr("stroke", C.plum).attr("stroke-dasharray", "4 3").attr("stroke-width", 1.6);
    s.append("text").attr("x", bx).attr("y", 113).attr("text-anchor", "end").style("fill", C.plum).style("font-size", "10.5px")
      .text(`best leaderboard entry: ${N.best_entry}% (${N.best_entry_name})`);
    for (const r of rows) {
      if (r.g) { s.append("text").attr("x", 0).attr("y", r.y).attr("class", "v").text(r.g); continue; }
      s.append("text").attr("x", 108).attr("y", r.y + 4).attr("text-anchor", "end").text(r.lab);
      const b = s.append("rect").attr("x", x(60)).attr("y", r.y - 10).attr("height", 20).attr("rx", 5).attr("fill", r.c).attr("width", 0);
      grow(b, "width", x(r.v) - x(60), r.c === C.dime ? 350 : 0);
      s.append("text").attr("x", x(r.v) - 7).attr("y", r.y + 5).attr("text-anchor", "end").style("fill", "#fff").style("font-weight", 700).text(r.v.toFixed(1) + "%");
    }
    s.append("text").attr("x", 0).attr("y", 254).style("font-size", "11px").text("Accuracy on 90 problems; leaderboard values from Vals.ai");
  }

  // 2. six benchmarks: dot plot
  function bench(el, rows) {
    const s = d3.select(el); s.selectAll("*").remove(); const W = 360, H = 270; svgSize(s, W, H);
    const x = d3.scaleLinear().domain([0, 100]).range([128, W - 14]);
    [0, 50, 100].forEach(t => { s.append("line").attr("x1", x(t)).attr("x2", x(t)).attr("y1", 14).attr("y2", 222).attr("stroke", C.grid);
      s.append("text").attr("x", x(t)).attr("y", 238).attr("text-anchor", "middle").text(t + "%"); });
    rows.forEach((r, i) => {
      const y = 30 + i * 34;
      s.append("text").attr("x", 120).attr("y", y + 4).attr("text-anchor", "end").text(r.name);
      const lo = Math.min(r.none, r.ace, r.rb);
      s.append("line").attr("x1", x(lo)).attr("x2", x(lo)).attr("y1", y).attr("y2", y).attr("stroke", C.dime).attr("stroke-opacity", .35).attr("stroke-width", 3)
        .transition().delay(200 + i * 80).duration(800).ease(ease).attr("x2", x(r.dime));
      [["none", C.none], ["ace", C.base2], ["rb", C.base3]].forEach(([k, c]) => s.append("circle").attr("cx", x(r[k])).attr("cy", y).attr("r", 4.5).attr("fill", c));
      const d = s.append("circle").attr("cx", x(lo)).attr("cy", y).attr("r", 6).attr("fill", C.dime);
      d.transition().delay(200 + i * 80).duration(800).ease(ease).attr("cx", x(r.dime));
    });
    const ly = 258;
    [["no memory", C.none], ["ACE", C.base2], ["ReasoningBank", C.base3], ["DiME", C.dime]].forEach(([t, c], i) => {
      const lx = [0, 84, 132, 248][i];
      s.append("circle").attr("cx", lx + 5).attr("cy", ly - 4).attr("r", 4.5).attr("fill", c);
      s.append("text").attr("x", lx + 14).attr("y", ly).style("font-size", "11.5px").text(t);
    });
  }

  // 3. six agents improve + Opus memory carries over
  function agents(el, H6, T) {
    const s = d3.select(el); s.selectAll("*").remove(); const W = 360, H = 300; svgSize(s, W, H);
    const x = d3.scaleLinear().domain([0, 60]).range([176, W - 34]);
    s.append("text").attr("x", 0).attr("y", 12).attr("class", "v").text("Hard problems, round 1 → round 9");
    H6.forEach((r, i) => {
      const y = 34 + i * 22;
      s.append("text").attr("x", 168).attr("y", y + 4).attr("text-anchor", "end").style("font-size", "10.5px").text(r.name);
      s.append("circle").attr("cx", x(r.start)).attr("cy", y).attr("r", 3.5).attr("fill", C.none);
      const l = s.append("line").attr("x1", x(r.start)).attr("x2", x(r.start)).attr("y1", y).attr("y2", y).attr("stroke", C.dime).attr("stroke-width", 2.4);
      l.transition().delay(150 + i * 70).duration(800).ease(ease).attr("x2", x(r.end));
      const t = s.append("text").attr("x", x(r.end) + 6).attr("y", y + 4).attr("class", "vd").style("font-size", "11px").style("opacity", 0)
        .text("+" + (r.end - r.start).toFixed(1));
      t.transition().delay(800 + i * 70).duration(300).style("opacity", 1);
    });
    const y0 = 178;
    s.append("text").attr("x", 0).attr("y", y0).attr("class", "v").text("Opus memory given to the other agents");
    const xb = d3.scaleLinear().domain([0, 32]).range([176, W - 44]);
    T.forEach((r, i) => {
      const y = y0 + 22 + i * 20;
      s.append("text").attr("x", 168).attr("y", y + 4).attr("text-anchor", "end").style("font-size", "10.5px").text(r.name);
      const b = s.append("rect").attr("x", xb(0)).attr("y", y - 7).attr("height", 14).attr("rx", 4).attr("fill", C.dime).attr("fill-opacity", .8).attr("width", 0);
      grow(b, "width", xb(r.gain) - xb(0), 300 + i * 70);
      s.append("text").attr("x", xb(r.gain) + 5).attr("y", y + 4).attr("class", "vd").style("font-size", "11px").text("+" + r.gain + " pts");
    });
  }

  // 4. curation lines over 30 rounds
  function curation(el, cur) {
    const s = d3.select(el); s.selectAll("*").remove(); const W = 620, H = 300; svgSize(s, W, H);
    const x = d3.scaleLinear().domain([1, cur.rounds.length]).range([44, W - 150]);
    const y = d3.scaleLinear().domain([50, 68]).range([H - 34, 14]);
    [50, 55, 60, 65].forEach(t => { s.append("line").attr("x1", 44).attr("x2", W - 150).attr("y1", y(t)).attr("y2", y(t)).attr("stroke", C.grid);
      s.append("text").attr("x", 36).attr("y", y(t) + 4).attr("text-anchor", "end").text(t + "%"); });
    [1, 10, 20, 30].forEach(t => s.append("text").attr("x", x(t)).attr("y", H - 12).attr("text-anchor", "middle").text(t));
    s.append("text").attr("x", (44 + W - 150) / 2).attr("y", H).attr("text-anchor", "middle").style("font-size", "11px").text("round");
    s.append("line").attr("x1", 44).attr("x2", W - 150).attr("y1", y(cur.floor)).attr("y2", y(cur.floor)).attr("stroke", C.none).attr("stroke-dasharray", "2 4").attr("stroke-width", 1.6);
    const line = d3.line().x((d, i) => x(i + 1)).y(d => y(d)).curve(d3.curveMonotoneX);
    const draw = (vals, col, dash, delay) => {
      const p = s.append("path").attr("d", line(vals)).attr("fill", "none").attr("stroke", col).attr("stroke-width", 2.6).attr("stroke-dasharray", dash || null);
      const L = p.node().getTotalLength();
      if (!dash) { p.attr("stroke-dasharray", `${L} ${L}`).attr("stroke-dashoffset", L).transition().delay(delay).duration(1600).ease(d3.easeCubicInOut).attr("stroke-dashoffset", 0); }
      else { p.style("opacity", 0).transition().delay(delay).duration(900).style("opacity", 1); }
      return p;
    };
    draw(cur.nocur, C.nocur, "7 3 2 3", 100);
    draw(cur.dime, C.dime, null, 300);
    const lx = W - 142;
    s.append("text").attr("x", lx).attr("y", y(cur.dime[cur.dime.length - 1]) + 4).attr("class", "vd").text("DiME");
    s.append("text").attr("x", lx).attr("y", y(cur.nocur[cur.nocur.length - 1]) + 14).style("fill", C.nocur).style("font-weight", 700).text("without curation");
    s.append("text").attr("x", lx).attr("y", y(cur.floor) - 6).style("fill", C.none).text("no memory");
  }

  // 5. memory size
  function memsize(el, cur) {
    const s = d3.select(el); s.selectAll("*").remove(); const W = 300, H = 230; svgSize(s, W, H);
    const a = cur.mem_dime[cur.mem_dime.length - 1], b = cur.mem_nocur[cur.mem_nocur.length - 1];
    const y = d3.scaleLinear().domain([0, b]).range([H - 46, 24]);
    const bars = [{ lab: "DiME", v: a, c: C.dime, x: 50 }, { lab: "without curation", v: b, c: C.nocur, x: 170 }];
    for (const r of bars) {
      const rect = s.append("rect").attr("x", r.x).attr("width", 80).attr("y", y(0)).attr("height", 0).attr("rx", 6).attr("fill", r.c);
      rect.transition().duration(1000).ease(ease).attr("y", y(r.v)).attr("height", Math.max(2, y(0) - y(r.v)));
      s.append("text").attr("x", r.x + 40).attr("y", y(r.v) - 8).attr("text-anchor", "middle").attr("class", "v").text(r.v.toFixed(2) + " M tokens");
      s.append("text").attr("x", r.x + 40).attr("y", H - 26).attr("text-anchor", "middle").text(r.lab);
    }
    s.append("text").attr("x", W / 2).attr("y", H - 4).attr("text-anchor", "middle").attr("class", "vd").style("font-size", "14px")
      .text(Math.round(b / a) + "× smaller with DiME");
  }

  // 6. candidate targets: spatial log2FC
  const phone = () => innerWidth < 760;              // phones: a narrower frame (larger text) and a two-line axis caption
  const caption = (s, H, lines, two = false) => (phone() || two ? lines : [lines.join(" ")]).forEach((t, i, a) =>
    s.append("text").attr("x", phone() ? 0 : 70).attr("y", H - 6 - (a.length - 1 - i) * 14).style("font-size", "11px").text(t));
  function targets(el, rows) {
    const s = d3.select(el); s.selectAll("*").remove(); const W = phone() ? 360 : 460, H = phone() ? 234 : 220; svgSize(s, W, H);
    const x = d3.scaleLinear().domain([0, 11]).range([70, W - 150]);
    rows.forEach((r, i) => {
      const y = 22 + i * 36;
      s.append("text").attr("x", 62).attr("y", y + 5).attr("text-anchor", "end").attr("class", "v").style("font-style", "italic").text(r.gene);
      const b = s.append("rect").attr("x", x(0)).attr("y", y - 11).attr("height", 22).attr("rx", 5).attr("fill", C.dime).attr("width", 0);
      grow(b, "width", x(r.spatial) - x(0), i * 90);
      s.append("text").attr("x", x(r.spatial) + 6).attr("y", y + 5).html(`<tspan class="vd">${r.spatial.toFixed(1)}</tspan><tspan dx="7">${r.cell_label || r.cell}</tspan>`);
    });
    caption(s, H, ["change in fistula vs healthy tissue", "(log₂ fold change), spatial data"]);
  }

  // 7. cohort check: biopsy RNA-seq log2FC
  function cohort(el, rows) {
    const s = d3.select(el); s.selectAll("*").remove(); const W = phone() ? 360 : 460, H = phone() ? 234 : 220; svgSize(s, W, H);
    const x = d3.scaleLinear().domain([-0.6, 3]).range([70, W - 70]);
    s.append("line").attr("x1", x(0)).attr("x2", x(0)).attr("y1", 6).attr("y2", 196).attr("stroke", C.grid).attr("stroke-width", 1.5);
    rows.forEach((r, i) => {
      const y = 22 + i * 36;
      s.append("text").attr("x", 62).attr("y", y + 5).attr("text-anchor", "end").attr("class", "v").style("font-style", "italic").text(r.gene);
      const v = r.bulk, col = r.bulk_sig ? C.dime : C.none;
      const b = s.append("rect").attr("y", y - 11).attr("height", 22).attr("rx", 5).attr("fill", col).attr("x", x(0)).attr("width", 0);
      b.transition().delay(i * 90).duration(900).ease(ease).attr("x", x(Math.min(0, v))).attr("width", Math.abs(x(v) - x(0)));
      s.append("text").attr("x", x(Math.max(0, v)) + 6).attr("y", y + 5).attr("class", r.bulk_sig ? "vd" : "")
        .text(r.bulk_sig ? `${v.toFixed(1)} ***` : "not significant");
    });
    caption(s, H, ["penetrating disease (closest to fistula) vs normal-looking", "tissue (log₂ fold change), biopsies"], true);
  }

  global.DiMECharts = { headline, bench, agents, curation, memsize, targets, cohort };
})(window);
