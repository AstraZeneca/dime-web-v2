/* "The problem" animation, after the paper's Fig. 1a: three investigations, each a concrete analysis (annotate cells on a
   UMAP, find a signal in spatial domains, nominate drug targets), none with an answer key; one plausible mistake turns
   red; a thread of steps carries it into the next analyses; the answer that exposes it arrives years later.
   ProblemViz.draw(svg, t, layout) is a pure function of time (layout "wide" 1000x380 or "tall" 400x1050). */
(function (global) {
  const C = { ink: "#141413", soft: "#5e5d59", faint: "#a9a69d", line: "#e3e0d6", card: "#fffdf9", grey: "#cfccc3", teal: "#005B67",
    red: "#c0392b", bg: "#f2f0e8" };
  const PAL = ["#82323D", "#36638A", "#28772D", "#686B2C", "#5b9aa2"];
  const FONT = "DiMESans, Arial, sans-serif";
  const clamp = (x) => Math.max(0, Math.min(1, x)), ramp = (t, a, b) => clamp((t - a) / (b - a)), eo = (x) => 1 - Math.pow(1 - clamp(x), 3);
  const eio = (x) => (x = clamp(x), x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const TOTAL = 6.8;
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  // unit-box data, generated once: 5 UMAP clusters, a round tissue in 6 domains, 5 targets
  const UMAP = (() => { seed = 11; const cs = [[0.22, 0.3], [0.7, 0.24], [0.5, 0.62], [0.2, 0.75], [0.8, 0.7]], out = [];
    cs.forEach(([x, y], c) => { for (let i = 0; i < 34; i++) out.push([Math.min(0.97, Math.max(0.03, x + gauss() * 0.07)), Math.min(0.96, Math.max(0.04, y + gauss() * 0.06)), c]); }); return out; })();
  const TISSUE = (() => { const out = []; for (let gy = -1; gy <= 1.0001; gy += 0.105) for (let gx = -1; gx <= 1.0001; gx += 0.105) {
      const x = gx + (Math.round(gy / 0.105) % 2 ? 0.05 : 0), r = Math.hypot(x, gy), a = Math.atan2(gy, x);
      if (r > 0.95 + 0.05 * Math.sin(a * 3)) continue;
      const d = r < 0.35 ? 0 : 1 + Math.floor(((a + Math.PI) / (2 * Math.PI)) * 5) % 5; out.push([x, gy, d]); } return out; })();
  const TARGETS = [1.0, 0.78, 0.62, 0.44, 0.3];
  const CARDS = [["Investigation 1", "Annotate cells"], ["Investigation 2", "Find a disease signal"], ["Investigation 3", "Nominate drug targets"]];

  function umap(b, k, err) {           // b = [x, y, w, h]; k = reveal 0..1; err = 0..1, the mislabelled cluster turns red
    let s = "";
    UMAP.forEach(([x, y, c], i) => {
      const on = clamp(k * 1.6 - (i % 34) / 34 * 0.6); if (on <= 0) return;
      const col = c === 2 && err > 0 ? C.red : PAL[c];
      s += `<circle cx="${b[0] + x * b[2]}" cy="${b[1] + y * b[3]}" r="${2.6 * on}" fill="${col}" opacity="${0.85 * on}"/>`;
    });
    const lab = [["T cell?", 0.22, 0.12], ["epithelial?", 0.7, 0.06], ["fibroblast?", 0.5, 0.45], ["", 0, 0], ["myeloid?", 0.8, 0.52]];
    lab.forEach(([t, x, y], c) => { if (!t) return; const op = ramp(k, 0.75, 1);
      s += `<text x="${b[0] + x * b[2]}" y="${b[1] + y * b[3]}" text-anchor="middle" font-family="${FONT}" font-size="11.5" font-weight="600" fill="${c === 2 && err > 0 ? C.red : C.soft}" opacity="${op}">${t}</text>`; });
    return s;
  }
  function tissue(b, k, err) {
    let s = ""; const cx = b[0] + b[2] / 2, cy = b[1] + b[3] / 2, R = Math.min(b[2], b[3]) * 0.46;
    TISSUE.forEach(([x, y, d]) => {
      const on = clamp(k * 1.5 - (Math.hypot(x, y)) * 0.5); if (on <= 0) return;
      const hot = d === 3, col = hot && err > 0 ? C.red : hot ? "#c7a76b" : ["#9bbcc0", "#b8c9a3", "#c9b4c8", "#a8b8d0", "#d6c4a0", "#b9b0a3"][d];
      s += `<circle cx="${cx + x * R}" cy="${cy + y * R}" r="${R * 0.045 * on}" fill="${col}" opacity="${hot ? 1 : 0.8}"/>`;
    });
    s += `<text x="${b[0] + b[2] - 2}" y="${b[1] + 12}" text-anchor="end" font-family="${FONT}" font-size="11.5" font-weight="600" fill="${err > 0 ? C.red : C.soft}" opacity="${ramp(k, 0.8, 1)}">signal here?</text>`;
    return s;
  }
  function targets(b, k, err) {
    let s = ""; const L = b[0] + 64, W = b[2] - 72, row = b[3] / 5.3;
    TARGETS.forEach((v, i) => {
      const y = b[1] + 8 + i * row, w = W * v * eo(ramp(k, i * 0.12, 0.5 + i * 0.12));
      s += `<text x="${L - 8}" y="${y + row * 0.31 + 4}" text-anchor="end" font-family="${FONT}" font-size="11.5" fill="${C.soft}">target ${i + 1}</text>
        <rect x="${L}" y="${y}" width="${w}" height="${row * 0.62}" rx="4" fill="${i === 1 && err > 0 ? C.red : C.teal}" opacity="${1 - i * 0.13}"/>`;
    });
    return s;
  }
  const PLOTS = [umap, tissue, targets];

  function draw(svg, t, layout) {
    const wide = layout !== "tall";
    const W = wide ? 1000 : 400, H = wide ? 380 : 1050;
    const cardW = wide ? 228 : 400, cardH = wide ? 300 : 252, gap = wide ? 22 : 18;
    const cardXY = (i) => (wide ? [i * (cardW + gap), 0] : [0, i * (cardH + gap)]);
    const errT = [3.3, 4.0, 4.7], NS = 5, BAD = 2;              // five steps per investigation; step 3 of the first is the plausible mistake
    const TH = 78;                                               // the step thread, just under each card's title
    let s = "";
    const stepXY = (i, j) => { const [x, y] = cardXY(i); return [x + 26 + j * (cardW - 52) / (NS - 1), y + TH]; };
    // red spreads in order: the mistake, the rest of its thread, the link to the next investigation, that one's steps
    const carried = (i, j) => (i === 0 ? (j > BAD ? ramp(t, errT[0] + 0.15 * (j - BAD), errT[0] + 0.15 * (j - BAD) + 0.15) : 0) : ramp(t, errT[i] - 0.1 + 0.1 * j, errT[i] + 0.05 + 0.1 * j));
    CARDS.forEach(([sub, title], i) => {
      const [x, y] = cardXY(i), a0 = 0.15 + i * 0.75, op = eo(ramp(t, a0, a0 + 0.4)), k = ramp(t, a0 + 0.2, a0 + 1.4), err = ramp(t, errT[i], errT[i] + 0.3);
      s += `<g opacity="${op}" transform="translate(0,${(1 - op) * 12})">
        <rect x="${x}" y="${y}" width="${cardW}" height="${cardH}" rx="16" fill="${C.card}" stroke="${err > 0 ? C.red : C.line}" stroke-width="${err > 0 ? 1.6 : 1}"/>
        <text x="${x + 16}" y="${y + 24}" font-family="${FONT}" font-size="11" font-weight="600" letter-spacing="1.2" fill="${C.faint}">${sub.toUpperCase()}</text>
        <text x="${x + 16}" y="${y + 46}" font-family="${FONT}" font-size="16.5" font-weight="700" fill="${C.ink}">${title}</text>`;
      const q = eo(ramp(t, a0 + 1.0, a0 + 1.35));
      s += `<g opacity="${q}" transform="translate(${x + cardW - 22},${y + 21}) scale(${0.6 + 0.4 * q})"><circle r="11" fill="#fff" stroke="${C.red}" stroke-width="1.8"/>
        <text y="5" text-anchor="middle" font-family="${FONT}" font-size="15" font-weight="700" fill="${C.red}">?</text></g>`;
      // the steps of the analysis: grey dots joined by a thread; red once a mistake is in them
      for (let j = 0; j < NS; j++) {
        const on = ramp(t, a0 + 0.25 + j * 0.12, a0 + 0.4 + j * 0.12), [sx, sy] = stepXY(i, j), red = carried(i, j);
        if (j < NS - 1 && on > 0) { const [nx] = stepXY(i, j + 1), redL = i === 0 ? carried(0, j + 1) : carried(i, j);
          s += `<line x1="${sx}" x2="${sx + (nx - sx) * on}" y1="${sy}" y2="${sy}" stroke="${redL > 0.5 ? C.red : C.grey}" stroke-width="2.4"/>`; }
        const bad = i === 0 && j === BAD ? ramp(t, errT[0], errT[0] + 0.3) : 0;
        s += `<circle cx="${sx}" cy="${sy}" r="${(bad > 0 ? 7.5 : 6) * on}" fill="${bad > 0 ? C.red : red > 0.5 ? "#fff" : C.grey}" stroke="${bad > 0 || red > 0.5 ? C.red : C.grey}" stroke-width="2"/>`;
        if (bad > 0) s += `<text x="${sx}" y="${sy + 24}" text-anchor="middle" font-family="${FONT}" font-size="11" font-weight="600" fill="${C.red}" opacity="${bad}">looks plausible</text>`;
      }
      const box = [x + 16, y + (wide ? 112 : 116), cardW - 32, cardH - (wide ? 128 : 132)];
      s += `<rect x="${box[0] - 6}" y="${box[1] - 6}" width="${box[2] + 12}" height="${box[3] + 12}" rx="10" fill="#faf9f5"/>`;
      s += PLOTS[i](box, k, err) + `</g>`;
      if (i < 2) {                                   // the thread runs on into the next investigation, red once it carries the mistake
        const on = ramp(t, a0 + 0.7, a0 + 1.0), red = ramp(t, errT[i + 1] - 0.25, errT[i + 1] - 0.15), col = red > 0.5 ? C.red : C.faint;
        if (wide) { const [ax, ay] = stepXY(i, NS - 1), [bx] = stepXY(i + 1, 0);
          s += `<path d="M${ax + 8},${ay} H${bx - 10} m-6,-5 l6,5 l-6,5" fill="none" stroke="${col}" stroke-width="2.2" opacity="${on}"/>`; }
        else s += `<path d="M${W / 2},${y + cardH + 3} v${gap - 6} m-5,-5 l5,5 l5,-5" fill="none" stroke="${col}" stroke-width="2.2" opacity="${on}"/>`;
      }
    });
    // the delayed answer: a timeline from today to years later, where the mistake is finally found
    const vx = wide ? 3 * (cardW + gap) : 0, vy = wide ? 0 : 3 * (cardH + gap), vw = wide ? W - vx : 400, vh = wide ? cardH : 180, v = eo(ramp(t, 2.6, 3.1));
    s += `<g opacity="${v}"><rect x="${vx}" y="${vy}" width="${vw}" height="${vh}" rx="16" fill="${C.bg}" stroke="#c9c5bb" stroke-dasharray="6 5"/>
      <text x="${vx + 16}" y="${vy + 24}" font-family="${FONT}" font-size="11" font-weight="600" letter-spacing="1.2" fill="${C.faint}">THE CHECK</text>
      <text x="${vx + 16}" y="${vy + 46}" font-family="${FONT}" font-size="16.5" font-weight="700" fill="${C.ink}">Delayed answer</text>`;
    const stops = [["today", "the analysis"], ["months", "lab tests"], ["years", "clinical trials"]];
    const go = eio(ramp(t, 3.1, 5.0)), found = eo(ramp(t, 5.1, 5.45));
    const tl = wide ? { x0: vx + 34, y0: vy + 84, len: 140, dir: "v" } : { x0: vx + 30, y0: vy + 86, len: 300, dir: "h" };
    const at = (f) => (tl.dir === "v" ? [tl.x0, tl.y0 + f * tl.len] : [tl.x0 + f * tl.len, tl.y0]);
    const [e0x, e0y] = at(0), [e1x, e1y] = at(1), [gx, gy] = at(go);
    s += `<line x1="${e0x}" y1="${e0y}" x2="${e1x}" y2="${e1y}" stroke="#c9c5bb" stroke-width="2.4" stroke-dasharray="5 5"/>
      <line x1="${e0x}" y1="${e0y}" x2="${gx}" y2="${gy}" stroke="${C.soft}" stroke-width="2.4"/>`;
    stops.forEach(([when, what], j) => {
      const [px, py] = at(j / 2), reached = go >= j / 2 - 1e-6;
      s += `<circle cx="${px}" cy="${py}" r="6" fill="${reached ? C.soft : "#fff"}" stroke="${C.soft}" stroke-width="2"/>`;
      s += tl.dir === "v"
        ? `<text x="${px + 16}" y="${py - 1}" font-family="${FONT}" font-size="13.5" font-weight="700" fill="${C.ink}">${when}</text><text x="${px + 16}" y="${py + 15}" font-family="${FONT}" font-size="12.5" fill="${C.soft}">${what}</text>`
        : `<text x="${px}" y="${py + 24}" text-anchor="${j === 0 ? "start" : j === 2 ? "end" : "middle"}" font-family="${FONT}" font-size="13" font-weight="700" fill="${C.ink}">${when}</text><text x="${px}" y="${py + 40}" text-anchor="${j === 0 ? "start" : j === 2 ? "end" : "middle"}" font-family="${FONT}" font-size="12" fill="${C.soft}">${what}</text>`;
    });
    // at the end of the line, years later: the answer arrives, and shows the early step was wrong
    const [fx, fy] = tl.dir === "v" ? [tl.x0, tl.y0 + tl.len + 46] : [tl.x0 + tl.len + 34, tl.y0];
    s += `<g opacity="${found}" transform="translate(${fx},${fy}) scale(${0.6 + 0.4 * found})"><circle r="15" fill="${C.red}"/>
      <path d="M-6,-6 L6,6 M6,-6 L-6,6" stroke="#fff" stroke-width="3" stroke-linecap="round"/></g>`;
    if (tl.dir === "v") s += `<text x="${fx + 26}" y="${fy - 2}" font-family="${FONT}" font-size="13.5" font-weight="700" fill="${C.red}" opacity="${found}">the answer: wrong</text>
      <text x="${fx + 26}" y="${fy + 15}" font-family="${FONT}" font-size="12.5" fill="${C.soft}" opacity="${found}">found years later</text>`;
    else s += `<text x="${vx + 16}" y="${vy + vh - 16}" font-family="${FONT}" font-size="13" font-weight="700" fill="${C.red}" opacity="${found}">The answer: wrong, <tspan font-weight="400">found years later</tspan></text>`;
    s += `</g>`;
    // the message
    const m = ramp(t, 5.5, 6.0), my = H - 14;
    s += `<g opacity="${m}"><circle cx="7" cy="${my - 5}" r="6" fill="${C.red}"/>
      <text x="21" y="${my}" font-family="${FONT}" font-size="${wide ? 15.5 : 13.5}" fill="${C.red}">${wide ? "A plausible mistake carries into the next analyses, and the answer that exposes it comes years later." : "A plausible mistake carries forward, unchecked."}</text></g>`;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    svg.innerHTML = s;
  }
  function playOnce(svg, layoutFn) {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    draw(svg, 0, layoutFn());
    new IntersectionObserver((es, ob) => es.forEach(e => {
      if (!e.isIntersecting) return; ob.disconnect();
      if (reduced) return draw(svg, TOTAL, layoutFn());
      const t0 = performance.now(); const st = (now) => { const t = (now - t0) / 1000; draw(svg, Math.min(t, TOTAL), layoutFn()); if (t < TOTAL) requestAnimationFrame(st); };
      requestAnimationFrame(st);
    }), { threshold: 0.35 }).observe(svg);
    addEventListener("resize", () => draw(svg, TOTAL, layoutFn()));
  }
  global.ProblemViz = { draw, playOnce, TOTAL };
})(window);
