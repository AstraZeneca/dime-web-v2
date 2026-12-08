/* DiME growing knowledge graph (ported from the first DiME site, dime_web/assets/scripts/dime-graph.js).
 *
 * Renders the real B1239 BixBench-Verified-50 run: 287 evidence items abstracted
 * into 124 methodological principles across 29 label-free iterations. Accuracy is the
 * paper's label-free answer adoption applied after the run (scripts/build_bix50_graph.py).
 * The grey store specks are a scaled stand-in for the raw context store (one speck per
 * ~50 items), not individual records.
 *
 * opts.manual = true disables the animation loop; the caller drives frames with
 * stepFrame(progress, dt), which makes video capture deterministic.
 *
 * Two things make this an accretion rather than a slideshow:
 *  - the iteration clock is continuous, so state interpolates between snapshots;
 *  - every node carries an `appear` value that eases toward its target presence,
 *    so principles bloom and pruned evidence dissolves instead of popping.
 *
 * Layout runs d3-force over principles + evidence only (411 nodes). The store
 * backdrop can reach ~1,800 dots, so those are tethered to their parent
 * principle at a fixed polar offset and resolved per frame — no force cost.
 */

(function () {
  "use strict";

  const DOMAIN_COLOURS = {
    bioinformatics: "#005B67",
    computational_biology: "#5b6fa8",
    genomics: "#36638A",
    data_analysis: "#C07A2E",
    statistics: "#1d3557",
    machine_learning: "#6a4c93",
    proteomics: "#2d6a4f",
    transcriptomics: "#82323D",
    phylogenetics: "#686B2C",
    epigenetics: "#8a5a44",
    metagenomics: "#28772D",
  };
  const DEFAULT_COLOUR = "#6c757d";

  const EV_ACTIVE = "#3b7f86";
  const EV_DORMANT = "#a39e93";
  const EV_EXPIRED = "#c9c4ba";
  const EDGE_OP = "#5c8f74";
  const EDGE_PP = "#7d8db4";
  const BACKDROP = "#b3ada2";
  // "map" mode (data.problems present, e.g. BioMysteryBench): principles coloured by subject, as in the paper's Fig. 3a,
  // clustered around their problem's home position; held-back principles drawn as orange rings.
  const SUBJ_COLOURS = ["#82323D", "#36638A", "#28772D", "#686B2C"];
  const HELD = "#D9822B";
  const HOME_SCALE = 380;

  const STATE_ACTIVE = 0;
  const STATE_DORMANT = 1;

  // The 411 real nodes alone read as sparse across a full viewport. The backdrop
  // stands for the wider context pool (up to 171k items) and supplies the visual
  // mass that makes the artifact feel like tissue rather than a scatter plot.
  const BACKDROP_MAX = 3400;

  function domainColour(tags) {
    if (tags) {
      for (const t of tags) if (DOMAIN_COLOURS[t]) return DOMAIN_COLOURS[t];
    }
    return DEFAULT_COLOUR;
  }

  // Deterministic RNG so the artifact is identical on every visit — the layout
  // becomes part of the brand rather than a different picture each reload.
  function mulberry32(seed) {
    let t = seed >>> 0;
    return function () {
      t = (t + 0x6d2b79f5) >>> 0;
      let r = Math.imul(t ^ (t >>> 15), 1 | t);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const lerp = (a, b, t) => a + (b - a) * t;

  function DiMEGraph(options) {
    const opts = Object.assign(
      {
        canvas: null,
        data: null,
        interactive: false, // zoom/pan (explorer only)
        hover: true,
        autoplay: true,
        loop: true,
        secondsPerIter: 2.1,
        fillFraction: 1.05, // >1 lets the halo bleed past the frame edge
        // CSS selectors whose on-screen boxes suppress graph labels. Measured from
        // the live DOM so the exclusion zone tracks reflow instead of drifting out
        // of sync with hand-tuned constants.
        textSafeSelectors: null,
        onFrame: null,
        showBackdrop: true,
      },
      options
    );

    const canvas = opts.canvas;
    const ctx = canvas.getContext("2d");
    const data = opts.data;
    const nIter = data.iters.length;
    const MAP = !!data.problems;
    const homes = MAP ? data.problems.map((q) => ({ x: q.x * HOME_SCALE, y: -q.y * HOME_SCALE })) : null;
    const heldSets = data.iters.map((it) => new Set(it.H || []));
    const perHome = new Map();

    const reduceMotion =
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let transform = { k: 1, x: 0, y: 0 };

    // ── build nodes ───────────────────────────────────────────────────
    const rng = mulberry32(1239);

    // Phyllotaxis seeding makes growth radiate outward from the centre instead of
    // untangling from a random cloud, which reads as accretion from frame one.
    const principles = data.principles.map((p, i) => {
      let r = 15 * Math.sqrt(i), a = i * 2.39996, hx = 0, hy = 0;
      if (MAP) {                                  // phyllotaxis around the problem's home
        const j = perHome.get(p.home) || 0; perHome.set(p.home, j + 1);
        r = 2.6 * Math.sqrt(j); hx = homes[p.home].x; hy = homes[p.home].y;
      }
      return {
        kind: "principle",
        index: i,
        idx: i, // d3-force overwrites .index with the position in the combined node list; idx is the data index
        id: p.id,
        text: p.t,
        domains: p.d,
        created: p.c,
        nQuestions: p.q,
        colour: MAP && p.s !== undefined ? SUBJ_COLOURS[p.s] : domainColour(p.d),
        pkind: p.k,
        subject: MAP && data.subjects ? data.subjects[p.s] : null,
        hx: hx,
        hy: hy,
        held: false,
        x: hx + Math.cos(a) * r,
        y: hy + Math.sin(a) * r,
        trust: 0,
        usage: 0,
        appear: 0,
        target: 0,
        born: -1,
      };
    });

    const parentsOf = new Map();
    for (const [o, p] of data.op) {
      if (!parentsOf.has(o)) parentsOf.set(o, []);
      parentsOf.get(o).push(p);
    }

    const evidence = data.evidence.map((e, i) => {
      const parents = parentsOf.get(i) || [];
      const seed = MAP ? { x: homes[e.home].x, y: homes[e.home].y } : parents.length ? principles[parents[0]] : null;
      return {
        kind: "evidence",
        index: i,
        idx: i,
        qid: e.q,
        ctype: e.k,
        created: e.c,
        parents: parents,
        hx: seed ? seed.x : 0,
        hy: seed ? seed.y : 0,
        x: (seed ? seed.x : 0) + (rng() - 0.5) * (MAP ? 14 : 40),
        y: (seed ? seed.y : 0) + (rng() - 0.5) * 40,
        state: -1,
        appear: 0,
        target: 0,
      };
    });

    const nodes = principles.concat(evidence);

    const opLinks = data.op.map(([o, p]) => ({
      source: evidence[o],
      target: principles[p],
      pi: p,
      kind: "op",
    }));
    const ppLinks = data.pp.map(([s, t]) => ({
      source: principles[s],
      target: principles[t],
      kind: "pp",
    }));

    // Store backdrop: dots weighted toward principles that absorbed more
    // evidence, so hub principles carry visibly larger satellite fans.
    const weights = principles.map((p) => 1);
    for (const [, p] of data.op) weights[p] += 1;
    const total = weights.reduce((a, b) => a + b, 0);
    const cumulative = [];
    let acc = 0;
    for (const w of weights) {
      acc += w / total;
      cumulative.push(acc);
    }
    const backdrop = [];
    for (let i = 0; i < BACKDROP_MAX; i++) {
      const r = rng();
      let pi = cumulative.length - 1;
      for (let j = 0; j < cumulative.length; j++) {
        if (r < cumulative[j]) {
          pi = j;
          break;
        }
      }
      // sqrt-distributed radius gives a halo of roughly even areal density
      // instead of a ring pile-up at the outer edge.
      backdrop.push({
        parent: principles[pi],
        pi: pi,
        angle: rng() * Math.PI * 2,
        dist: 12 + Math.sqrt(rng()) * 74,
        order: i,
        appear: 0,
      });
    }

    const maxStore = Math.max.apply(
      null,
      data.iters.map((it) => it.s || 0)
    );

    // ── simulation ────────────────────────────────────────────────────
    // Tuned for a connected whole rather than isolated islands: principle↔principle
    // links pull harder (shared-question structure becomes visible as filaments)
    // and repulsion is lower, so clusters sit close enough to read as one body.
    const present = (d) => (MAP ? d.target > 0 : true);
    const chargeOf = (d) => (MAP ? (present(d) ? (d.kind === "principle" ? -7 : -4) : -0.05) : d.kind === "principle" ? -105 : -8);
    const collideOf = (d) => (MAP ? (present(d) ? (d.kind === "principle" ? 3.1 : 2.1) : 0.1) : d.kind === "principle" ? 9 : 2.6);
    const charge = d3.forceManyBody().strength(chargeOf);
    if (MAP) charge.distanceMax(70);
    const collide = d3.forceCollide().radius(collideOf).strength(0.65);
    const sim = d3
      .forceSimulation(nodes)
      .force("charge", charge)
      .force(
        "link",
        d3
          .forceLink(opLinks.concat(ppLinks))
          .distance((l) => (l.kind === "op" ? (MAP ? 8 : 15) : 58))
          .strength((l) => (l.kind === "op" ? (MAP ? 0.45 : 0.85) : 0.12))
      )
      .force("x", MAP ? d3.forceX((d) => d.hx).strength((d) => (d.kind === "evidence" ? 0.2 : 0.05)) : d3.forceX(0).strength(0.022))
      .force("y", MAP ? d3.forceY((d) => d.hy).strength((d) => (d.kind === "evidence" ? 0.2 : 0.05)) : d3.forceY(0).strength(0.022))
      .force("collide", collide)
      .alphaDecay(0)
      .alphaTarget(0.035) // never fully cools: the artifact keeps breathing
      .stop();

    // Pre-settle so the first painted frame is already a coherent structure
    // rather than an exploding hairball.
    sim.alpha(1);
    for (let i = 0; i < 260; i++) sim.tick();
    sim.alpha(0.05);

    // Fit the settled layout to the viewport.
    //
    // The force layout settles into a portrait-ish blob, which leaves wide empty
    // margins in a landscape viewport and pushes the structure behind the
    // headline. So the fit is anisotropic: x and y are scaled independently to
    // fill the frame, capped so the distortion stays unnoticeable. Nodes are
    // drawn as circles at a single radius, so only positions stretch.
    const MAX_ANISOTROPY = 1.75;
    let scaleX = 1;
    let scaleY = 1;
    let centre = { x: 0, y: 0 };

    function computeFit() {
      // Fit to a robust percentile span, not min/max. A handful of loosely-bound
      // outliers would otherwise dominate the bounding box, scaling the whole
      // graph down and leaving the dense core small and off-centre. Outliers
      // drifting past the frame edge is the cheaper tradeoff.
      // Sample the backdrop halo too, not just the 411 force-laid nodes — the halo
      // is most of the visible mass, so fitting without it centres the frame on
      // the wrong thing and leaves a lopsided void.
      const xs = [];
      const ys = [];
      for (const n of nodes) {
        xs.push(n.x);
        ys.push(n.y);
      }
      for (const bd of backdrop) {
        xs.push(bd.parent.x + Math.cos(bd.angle) * bd.dist);
        ys.push(bd.parent.y + Math.sin(bd.angle) * bd.dist);
      }
      xs.sort((a, b) => a - b);
      ys.sort((a, b) => a - b);
      const q = (arr, f) => arr[Math.min(arr.length - 1, Math.max(0, Math.floor(arr.length * f)))];
      const fq = opts.fitQuantile === undefined ? 0.09 : opts.fitQuantile;   // the explorer fits (nearly) everything
      const loX = q(xs, fq);
      const hiX = q(xs, 1 - fq);
      const loY = q(ys, fq);
      const hiY = q(ys, 1 - fq);

      const pad = 30;
      const spanX = Math.max(1, hiX - loX + pad);
      const spanY = Math.max(1, hiY - loY + pad);
      // Centre on the median so the visual mass is centred, not the extremes.
      centre.x = q(xs, 0.5);
      centre.y = q(ys, 0.5);

      const fill = opts.fillFraction;
      let sx = (width * fill) / spanX;
      let sy = (height * fill) / spanY;

      // Clamp the stretch toward the smaller axis rather than letting either run away.
      const ratio = sx / sy;
      const maxA = opts.maxAnisotropy || MAX_ANISOTROPY;
      if (ratio > maxA) sx = sy * maxA;
      else if (ratio < 1 / maxA) sy = sx * maxA;

      scaleX = Math.max(0.2, Math.min(sx, 4));
      scaleY = Math.max(0.2, Math.min(sy, 4));
    }

    // ── playback clock ────────────────────────────────────────────────
    const st = {
      progress: reduceMotion ? nIter - 1 : 0,
      playing: opts.autoplay && !reduceMotion,
      hover: null,
      pointer: null,
      lastTime: 0,
      raf: 0,
    };

    function applyIterationState() {
      const p = st.progress;
      const i0 = Math.min(nIter - 1, Math.floor(p));
      const i1 = Math.min(nIter - 1, i0 + 1);
      const f = p - i0;
      const a = data.iters[i0];
      const b = data.iters[i1];

      const heldNow = heldSets[i0];
      for (const n of principles) {
        const sa = a.P[n.idx];
        const sb = b.P[n.idx];
        n.held = heldNow.has(n.idx);
        if (n.held) {
          n.target = 1;
        } else if (sa || sb) {
          const ta = sa ? sa[0] : 0;
          const tb = sb ? sb[0] : 0;
          const ua = sa ? sa[1] : 0;
          const ub = sb ? sb[1] : 0;
          n.trust = lerp(ta, tb, f);
          n.usage = lerp(ua, ub, f);
          n.target = 1;
          if (n.born < 0) n.born = performance.now();
        } else {
          n.target = 0;
        }
      }

      for (const n of evidence) {
        const s = a.O[n.idx];
        if (s === undefined) {
          n.target = 0;
          n.state = -1;
        } else {
          n.state = s;
          n.target = 1;
        }
      }

      if (MAP && st.lastRound !== i0) {          // only principles already written push their neighbours away
        st.lastRound = i0;
        charge.strength(chargeOf);
        collide.radius(collideOf);
        sim.alpha(Math.max(sim.alpha(), 0.12));
      }

      const storeFrac = maxStore > 0 ? lerp(a.s || 0, b.s || 0, f) / maxStore : 1;
      const shown = Math.floor(BACKDROP_MAX * storeFrac);
      for (const bd of backdrop) {
        const parentLive = a.P[bd.pi] !== undefined;
        bd.target = opts.showBackdrop && parentLive && bd.order < shown ? 1 : 0;
      }

      return { i0: i0, f: f, snapA: a, snapB: b };
    }

    function readout(frameState) {
      const { i0, f, snapA, snapB } = frameState;
      let nP = 0, nH = 0;
      for (const n of principles) if (n.target > 0) { nP += 1; if (n.held) nH += 1; }
      let nA = 0,
        nD = 0,
        nE = 0;
      for (const n of evidence) {
        if (n.target === 0) continue;
        if (n.state === STATE_ACTIVE) nA += 1;
        else if (n.state === STATE_DORMANT) nD += 1;
        else nE += 1;
      }
      const curve = data.acc || data.best;
      const bestA = curve[i0];
      const bestB = curve[Math.min(nIter - 1, i0 + 1)];
      return {
        iteration: Math.round(lerp(snapA.i, snapB.i, f)),
        iterIndex: i0,
        nIterations: nIter,
        accuracy: lerp(bestA, bestB, f),
        store: Math.round(lerp(snapA.s || 0, snapB.s || 0, f)),
        principles: nP,
        held: nH,
        active: nA,
        dormant: nD,
        expired: nE,
        progress: st.progress / (nIter - 1),
      };
    }

    // ── rendering ─────────────────────────────────────────────────────
    // Screen mapping is the anisotropic fit (centre + scaleX/scaleY) composed
    // with the d3-zoom transform. d3 computes its translate assuming an identity
    // base, so the zoom MUST be applied outside the fit, not multiplied into it —
    // otherwise the cursor anchor is wrong and the graph flies off screen.
    function projector() {
      const k = transform.k;
      const mx = scaleX * k;
      const my = scaleY * k;
      const ox = (width / 2 - centre.x * scaleX) * k + transform.x;
      const oy = (height / 2 - centre.y * scaleY) * k + transform.y;
      return {
        x: (n) => n.x * mx + ox,
        y: (n) => n.y * my + oy,
        mx: mx,
        my: my,
        ox: ox,
        oy: oy,
        k: k,
      };
    }

    // Boxes of the overlaid copy, in canvas coordinates. Cached because
    // getBoundingClientRect forces layout and this runs every frame.
    let safeCache = null;
    function textSafeRects() {
      if (safeCache) return safeCache;
      const sel = opts.textSafeSelectors;
      if (!sel || !sel.length) {
        safeCache = [];
        return safeCache;
      }
      const base = canvas.getBoundingClientRect();
      const out = [];
      for (const s of sel) {
        for (const el of document.querySelectorAll(s)) {
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height) continue;
          out.push({
            x0: r.left - base.left,
            y0: r.top - base.top,
            x1: r.right - base.left,
            y1: r.bottom - base.top,
          });
        }
      }
      safeCache = out;
      return out;
    }

    function principleRadius(n) {
      return MAP ? 2.1 + Math.sqrt(Math.max(0, n.usage)) * 0.85 : 3.4 + Math.sqrt(Math.max(0, n.usage)) * 1.5;
    }
    const visible = (n) => !opts.filter || opts.filter(n);

    // Zoom magnifies node sizes, but sub-linearly — at 6x a full linear scale
    // would turn every principle into a blob that swallows its own satellites.
    function zoomBoost(zk) {
      return Math.pow(zk, 0.6);
    }

    function draw() {
      const proj = projector();
      const sx = proj.x;
      const sy = proj.y;
      const zk = proj.k;
      const boost = zoomBoost(zk);

      ctx.clearRect(0, 0, width, height);

      // Store backdrop — the wider context pool each principle sits in. Drawn as
      // filaments plus dots: the threads are what make dense regions read as
      // connective tissue instead of noise.
      if (opts.showBackdrop) {
        ctx.strokeStyle = BACKDROP;
        ctx.lineWidth = 0.4;
        ctx.globalAlpha = 0.16;
        ctx.beginPath();
        for (const bd of backdrop) {
          if (bd.appear < 0.25) continue;
          const px = bd.parent.x + Math.cos(bd.angle) * bd.dist;
          const py = bd.parent.y + Math.sin(bd.angle) * bd.dist;
          ctx.moveTo(bd.parent.x * proj.mx + proj.ox, bd.parent.y * proj.my + proj.oy);
          ctx.lineTo(px * proj.mx + proj.ox, py * proj.my + proj.oy);
        }
        ctx.stroke();

        ctx.fillStyle = BACKDROP;
        for (const bd of backdrop) {
          if (bd.appear < 0.02) continue;
          const px = bd.parent.x + Math.cos(bd.angle) * bd.dist;
          const py = bd.parent.y + Math.sin(bd.angle) * bd.dist;
          ctx.globalAlpha = 0.42 * bd.appear * bd.parent.appear;
          ctx.beginPath();
          ctx.arc(px * proj.mx + proj.ox, py * proj.my + proj.oy, 1.05 * boost, 0, 6.283185);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      // principle ↔ principle: shared source question
      ctx.strokeStyle = EDGE_PP;
      ctx.lineWidth = 0.55;
      ctx.beginPath();
      let drew = false;
      for (const l of ppLinks) {
        const a = Math.min(l.source.appear, l.target.appear);
        if (a < 0.35) continue;
        ctx.moveTo(sx(l.source), sy(l.source));
        ctx.lineTo(sx(l.target), sy(l.target));
        drew = true;
      }
      if (drew) {
        ctx.globalAlpha = 0.22;
        ctx.stroke();
      }

      // evidence → principle: the abstraction step
      ctx.strokeStyle = EDGE_OP;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      drew = false;
      for (const l of opLinks) {
        if (l.source.state !== STATE_ACTIVE || !visible(l.target)) continue;
        const a = Math.min(l.source.appear, l.target.appear);
        if (a < 0.35) continue;
        ctx.moveTo(sx(l.source), sy(l.source));
        ctx.lineTo(sx(l.target), sy(l.target));
        drew = true;
      }
      if (drew) {
        ctx.globalAlpha = 0.45;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // evidence items
      for (const n of evidence) {
        if (n.appear < 0.02) continue;
        if (opts.filter && !n.parents.some((pi) => visible(principles[pi]))) continue;
        const r = 2.5 * boost * easeOut(n.appear);
        if (n.state === STATE_ACTIVE) {
          ctx.fillStyle = EV_ACTIVE;
          ctx.globalAlpha = 0.92 * n.appear;
        } else if (n.state === STATE_DORMANT) {
          ctx.fillStyle = EV_DORMANT;
          ctx.globalAlpha = 0.6 * n.appear;
        } else {
          ctx.fillStyle = EV_EXPIRED;
          ctx.globalAlpha = 0.4 * n.appear;
        }
        ctx.beginPath();
        ctx.arc(sx(n), sy(n), r, 0, 6.283185);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // principles, glow ∝ trust
      for (const n of principles) {
        if (n.appear < 0.02 || !visible(n)) continue;
        const px = sx(n);
        const py = sy(n);
        const r = principleRadius(n) * boost * easeOut(n.appear);
        if (n.held) {                              // held back this round: orange ring, no glow
          ctx.globalAlpha = 0.85 * n.appear;
          ctx.fillStyle = "rgba(255,253,249,0.9)";
          ctx.strokeStyle = HELD;
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.arc(px, py, Math.max(2.2, r), 0, 6.283185);
          ctx.fill();
          ctx.stroke();
          ctx.globalAlpha = 1;
          if (n === st.hover || (opts.highlight && opts.highlight(n))) {
            ctx.strokeStyle = "#141413"; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(px, py, Math.max(2.2, r) + 3 * boost, 0, 6.283185); ctx.stroke();
          }
          continue;
        }
        const glow = r + (MAP ? 2 + n.trust * 6 : 4 + n.trust * 11) * boost;
        if (!MAP || n.usage >= 3) {
        const grad = ctx.createRadialGradient(px, py, r * 0.5, px, py, glow);
        grad.addColorStop(0, hexA(n.colour, 0.42 * n.appear * (0.35 + n.trust * 0.65)));
        grad.addColorStop(0.55, hexA(n.colour, 0.12 * n.appear * (0.35 + n.trust * 0.65)));
        grad.addColorStop(1, hexA(n.colour, 0));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, glow, 0, 6.283185);
        ctx.fill();
        }

        ctx.fillStyle = n.colour;
        ctx.globalAlpha = (0.62 + n.trust * 0.38) * n.appear;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, 6.283185);
        ctx.fill();
        ctx.globalAlpha = 1;

        if (n === st.hover || n === st.selected || (opts.highlight && opts.highlight(n))) {
          ctx.strokeStyle = "#141413";
          ctx.lineWidth = n === st.selected ? 2 : 1.2;
          ctx.beginPath();
          ctx.arc(px, py, r + 3.5 * boost, 0, 6.283185);
          ctx.stroke();
        }
      }

      // Labels for the principles carrying the most reuse.
      //
      // Labels overlapping the overlaid copy are skipped entirely: they are a
      // decorative hint at content, so colliding with the headline costs far more
      // than showing fewer of them. Positions are also spaced apart.
      if (opts.labels !== false) {
        const blocked = textSafeRects();
        const placed = [];
        const candidates = principles
          .filter((n) => n.appear > 0.6 && n.text && visible(n))
          .sort((a, b) => b.usage - a.usage);

        ctx.font = '500 10.5px "DiMESans", "Helvetica Neue", Arial, sans-serif';
        ctx.textAlign = "center";

        let shown = 0;
        const limit = opts.labelCount || 6;
        for (const n of candidates) {
          if (shown >= limit) break;
          const px = sx(n);
          const py = sy(n) + principleRadius(n) * boost + 12;
          if (px < 70 || px > width - 70 || py < 26 || py > height - 26) continue;
          // A label is ~150px wide and centred, so test its full box.
          if (blocked.some((r) => px + 78 > r.x0 && px - 78 < r.x1 && py + 8 > r.y0 && py - 10 < r.y1))
            continue;
          let clash = false;
          for (const q of placed) {
            if (Math.abs(q.x - px) < 150 && Math.abs(q.y - py) < 18) {
              clash = true;
              break;
            }
          }
          if (clash) continue;
          placed.push({ x: px, y: py });
          shown++;

          const words = n.text.split(/\s+/).slice(0, 4).join(" ") + "…";
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = "rgba(250,249,245,0.95)";
          ctx.strokeText(words, px, py);
          ctx.fillStyle = "rgba(20,20,19,0.55)";
          ctx.fillText(words, px, py);
        }
      }
    }

    function hexA(hex, a) {
      const n = parseInt(hex.slice(1), 16);
      return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
    }

    // ── frame loop ────────────────────────────────────────────────────
    function frame(now) {
      const dt = Math.min(0.05, st.lastTime ? (now - st.lastTime) / 1000 : 0.016);
      st.lastTime = now;
      advance(dt, now);
      st.raf = requestAnimationFrame(frame);
    }

    function advance(dt, now) {

      if (st.playing) {
        st.progress += dt / opts.secondsPerIter;
        if (st.progress >= nIter - 1) {
          if (opts.loop) {
            // Hold on the finished structure, then dissolve and regrow.
            st.progress = nIter - 1;
            if (!st.holdUntil) st.holdUntil = now + 4200;
            else if (now > st.holdUntil) {
              st.holdUntil = 0;
              st.progress = 0;
            }
          } else {
            st.progress = nIter - 1;
            st.playing = false;
          }
        }
      }

      const frameState = applyIterationState();

      // Ease presence. Growth is quicker than removal so pruning reads as a
      // deliberate fade rather than a flicker.
      const upRate = Math.min(1, dt * 3.2);
      const downRate = Math.min(1, dt * 2.0);
      for (const n of nodes) {
        const d = n.target - n.appear;
        n.appear += d * (d > 0 ? upRate : downRate);
      }
      for (const bd of backdrop) {
        const d = bd.target - bd.appear;
        bd.appear += d * (d > 0 ? upRate : downRate);
      }

      sim.tick();
      draw();

      const r = readout(frameState);
      if (opts.onFrame) opts.onFrame(r);
      return r;
    }

    // ── sizing ────────────────────────────────────────────────────────
    function resize() {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      safeCache = null; // copy reflows with the viewport
      computeFit();
    }

    // ── interaction ───────────────────────────────────────────────────
    function pick(cx, cy) {
      const proj = projector();
      const zk = proj.k;
      let best = null;
      let bestD = Infinity;
      // Principles win ties: they carry the text worth reading.
      for (const n of principles) {
        if (n.appear < 0.4 || !visible(n)) continue;
        const dx = proj.x(n) - cx;
        const dy = proj.y(n) - cy;
        const d = dx * dx + dy * dy;
        const reach = Math.max(principleRadius(n) * zk + 8, 11);
        if (d < reach * reach && d < bestD) {
          bestD = d;
          best = n;
        }
      }
      if (best) return best;
      for (const n of evidence) {
        if (n.appear < 0.4) continue;
        if (opts.filter && !n.parents.some((pi) => visible(principles[pi]))) continue;
        const dx = proj.x(n) - cx;
        const dy = proj.y(n) - cy;
        const d = dx * dx + dy * dy;
        const reach = Math.max(2.1 * zk + 5, 7);
        if (d < reach * reach && d < bestD) {
          bestD = d;
          best = n;
        }
      }
      return best;
    }

    let tip = null;
    function ensureTip() {
      if (tip) return tip;
      tip = document.createElement("div");
      tip.className = "graph-tip";
      document.body.appendChild(tip);
      return tip;
    }

    function showTip(node, cx, cy) {
      const el = ensureTip();
      if (node.kind === "principle") {
        const kind = node.pkind === "m" ? "Method" : node.pkind === "t" ? "Check" : "Principle";
        el.innerHTML =
          `<div class="graph-tip__head">${kind} · written in round ${node.created}${node.held ? " · held back" : ""}</div>` +
          (node.text ? `<div>${escapeHtml(node.text)}</div>` : `<div class="graph-tip__note" style="margin-top:0">Text not shown here: only a reviewed set of principles is shown in full.</div>`) +
          `<div class="graph-tip__meta">trust ${node.trust.toFixed(2)} · reused ${Math.round(
            node.usage
          )}× · ${node.subject ? escapeHtml(node.subject) : node.domains.length ? escapeHtml(node.domains.join(", ").replace(/_/g, " ")) : "untagged"}</div>` +
          `<div class="graph-tip__note">Written by the model from its own attempts, without the answer. May be wrong.</div>`;
      } else {
        const label =
          node.state === STATE_ACTIVE
            ? "retained"
            : node.state === STATE_DORMANT
            ? "dormant"
            : MAP ? "no longer backs a live principle" : "removed by trust decay";
        const whole = node.ctype === "run";
        el.innerHTML =
          `<div class="graph-tip__head">${whole ? "Evidence: one whole attempt" : "Evidence from one attempt"}</div>` +
          `<div>${whole ? `An attempt at problem ${escapeHtml(node.qid)}, made in round ${node.created}.` : `${escapeHtml(node.ctype)} item, made in round ${node.created}.`}</div>` +
          `<div class="graph-tip__meta">state: ${label} · abstracted into ${node.parents.length} principle${
            node.parents.length === 1 ? "" : "s"
          }</div>`;
      }
      const pad = 16;
      let x = cx + pad;
      let y = cy + pad;
      const w = 340;
      if (x + w > window.innerWidth) x = cx - w - pad;
      if (y + 150 > window.innerHeight) y = cy - 150 - pad;
      el.style.left = Math.max(8, x) + "px";
      el.style.top = Math.max(8, y) + "px";
      el.classList.add("is-visible");
    }

    function hideTip() {
      if (tip) tip.classList.remove("is-visible");
    }

    function escapeHtml(s) {
      return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    }

    if (opts.hover) {
      canvas.addEventListener("mousemove", (ev) => {
        const rect = canvas.getBoundingClientRect();
        const hit = pick(ev.clientX - rect.left, ev.clientY - rect.top);
        st.hover = hit;
        canvas.style.cursor = hit ? "pointer" : opts.interactive ? "grab" : "default";
        if (hit) showTip(hit, ev.clientX, ev.clientY);
        else hideTip();
      });
      canvas.addEventListener("mouseleave", () => {
        st.hover = null;
        hideTip();
      });
      canvas.addEventListener("click", (ev) => {
        const rect = canvas.getBoundingClientRect();
        const hit = pick(ev.clientX - rect.left, ev.clientY - rect.top);
        st.selected = hit && hit.kind === "principle" ? hit : null;
        if (opts.onPick) opts.onPick(st.selected);
      });
    }

    if (opts.interactive) {
      d3.select(canvas).call(
        d3
          .zoom()
          .scaleExtent([0.4, 6])
          .on("zoom", (ev) => {
            transform = { k: ev.transform.k, x: ev.transform.x, y: ev.transform.y };
          })
      );
    }

    // In manual mode nothing redraws on its own, so a resize (which clears the canvas) must repaint the current state.
    const onResize = () => { resize(); if (opts.manual) draw(); };
    window.addEventListener("resize", onResize);

    resize();
    if (!opts.manual) st.raf = requestAnimationFrame(frame);

    // ── public API ────────────────────────────────────────────────────
    return {
      play() {
        // Honour the OS accessibility setting even against an explicit call, so a
        // visibility observer or stray control cannot start the animation.
        if (reduceMotion) return;
        st.playing = true;
        st.holdUntil = 0;
        if (st.progress >= nIter - 1) st.progress = 0;
      },
      prefersReducedMotion() {
        return reduceMotion;
      },
      pause() {
        st.playing = false;
      },
      toggle() {
        // An explicit click is consent, so this is the one path allowed to start
        // playback under reduced-motion.
        if (st.playing) {
          st.playing = false;
        } else {
          st.playing = true;
          st.holdUntil = 0;
          if (st.progress >= nIter - 1) st.progress = 0;
        }
        return st.playing;
      },
      isPlaying() {
        return st.playing;
      },
      seek(fraction) {
        st.playing = false;
        st.holdUntil = 0;
        st.progress = clamp01(fraction) * (nIter - 1);
      },
      seekIteration(i) {
        st.playing = false;
        st.progress = Math.max(0, Math.min(nIter - 1, i));
      },
      // explorer hooks: show only nodes passing fn; ring nodes passing fn; select a principle by id
      setFilter(fn) {
        opts.filter = fn || null;
      },
      setHighlight(fn) {
        opts.highlight = fn || null;
      },
      select(id) {
        st.selected = principles.find((p) => p.id === id) || null;
        return st.selected;
      },
      selected() {
        return st.selected;
      },
      setBackdrop(on) {
        opts.showBackdrop = on;
      },
      iterationCount() {
        return nIter;
      },
      // Manual clock (opts.manual): set the iteration position and advance presence, layout and drawing by dt seconds.
      stepFrame(progress, dt) {
        st.playing = false;
        st.progress = Math.max(0, Math.min(nIter - 1, progress));
        return advance(dt || 1 / 30, 0);
      },
      resize() {
        resize();
      },
      // Screen position of a principle by id, for overlays (the video's zoom card).
      principleScreen(id) {
        const n = principles.find((p) => p.id === id);
        if (!n) return null;
        const proj = projector();
        return { x: proj.x(n), y: proj.y(n), r: principleRadius(n) * zoomBoost(proj.k), appear: n.appear, text: n.text };
      },
      setTransform(t) {
        transform = { k: t.k, x: t.x, y: t.y };
      },
      destroy() {
        cancelAnimationFrame(st.raf);
        window.removeEventListener("resize", onResize);
        if (tip) tip.remove();
      },
    };
  }

  DiMEGraph.load = function (url) {
    return fetch(url).then((r) => {
      if (!r.ok) throw new Error("graph data " + r.status);
      return r.json();
    });
  };

  DiMEGraph.COLOURS = DOMAIN_COLOURS;
  DiMEGraph.EV = { active: EV_ACTIVE, dormant: EV_DORMANT, expired: EV_EXPIRED, store: BACKDROP };
  window.DiMEGraph = DiMEGraph;
})();
