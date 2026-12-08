/* DiME memory graph — canvas renderer shared by the hero, the explore teaser, the explorer and the video.
   Data: assets/data/memory_v<N>.json (scripts/build_memory_data.py). Positions are fixed; round R decides what is drawn.
   A lesson is coloured by subject once it has been used 5+ times (as in the paper's Fig. 3a), grey before that
   (opts.allColour: every lesson in its subject colour, paler below 5 uses),
   and drawn as an orange ring in rounds where it is held back. */
(function (global) {
  const SUBJ = ["#82323D", "#36638A", "#28772D", "#686B2C"];
  const LOW = "#C3CFD3", HELD = "#D9822B", HI = 5;

  function useAt(p, R) {              // cumulative use at (integer) round R
    let u = 0;
    for (const [r, v] of p.u) { if (r <= R) u = v; else break; }
    return u;
  }

  class MemGraph {
    constructor(canvas, data, opts = {}) {
      this.c = canvas; this.ctx = canvas.getContext("2d"); this.d = data;
      this.o = Object.assign({ pad: 0.06, scale: 1, cx: 0.5, cy: 0.5, alpha: 1, sizeK: 1, links: true, highlight: null, filter: null }, opts);
      this.P = data.principles; this.Q = data.problems;
      this.resize();
      this._ro = new ResizeObserver(() => { this.resize(); this.draw(this.R || 1); });
      this._ro.observe(canvas);
    }
    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = this.c.clientWidth || this.c.width, h = this.c.clientHeight || this.c.height;
      this.W = w; this.H = h; this.dpr = dpr;
      this.c.width = Math.round(w * dpr); this.c.height = Math.round(h * dpr);
      const s = Math.min(w, h) * (0.5 - this.o.pad) * this.o.scale;
      this.sx = s; this.ox = w * this.o.cx; this.oy = h * this.o.cy;
    }
    xy(p) { return [this.ox + p.x * this.sx, this.oy - p.y * this.sx]; }
    radius(u) { return (1.2 + 1.05 * Math.sqrt(u)) * this.o.sizeK * Math.max(0.75, Math.min(1.4, this.sx / 330)); }
    state(p, R) {                      // R may be fractional: fade-in between rounds
      const r = Math.floor(R);
      if (p.b > Math.ceil(R)) return null;
      const fade = Math.max(0, Math.min(1, R - p.b + 1));
      const u = useAt(p, r);
      const held = p.h.indexOf(r) >= 0;
      return { u, held, fade };
    }
    draw(R) {
      this.R = R;
      const ctx = this.ctx, dpr = this.dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, this.W, this.H);
      ctx.globalAlpha = this.o.alpha;
      const f = this.o.filter, hl = this.o.highlight;
      // faint links from lesson to its problem centre
      if (this.o.links) {
        ctx.lineWidth = 0.5; ctx.strokeStyle = "rgba(20,20,19,0.07)";
        ctx.beginPath();
        for (const p of this.P) {
          const s = this.state(p, R); if (!s || (f && !f(p))) continue;
          const q = this.Q[p.q]; const [x, y] = this.xy(p); const [qx, qy] = this.xy(q);
          ctx.moveTo(qx, qy); ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      // low-use grey first, then coloured, then held rings on top
      const coloured = [], held = [];
      for (const p of this.P) {
        const s = this.state(p, R); if (!s || (f && !f(p))) continue;
        if (s.held) { held.push([p, s]); continue; }
        if (s.u >= HI) { coloured.push([p, s]); continue; }
        const [x, y] = this.xy(p);
        ctx.globalAlpha = this.o.alpha * s.fade * (hl && !hl(p) ? 0.25 : this.o.allColour ? 0.55 : 0.9);
        ctx.fillStyle = this.o.allColour ? SUBJ[p.s] : LOW; ctx.beginPath(); ctx.arc(x, y, this.radius(0) * 0.95, 0, 6.2832); ctx.fill();
      }
      coloured.sort((a, b) => a[1].u - b[1].u);
      for (const [p, s] of coloured) {
        const [x, y] = this.xy(p);
        ctx.globalAlpha = this.o.alpha * s.fade * (hl && !hl(p) ? 0.25 : 0.92);
        ctx.fillStyle = SUBJ[p.s]; ctx.beginPath(); ctx.arc(x, y, this.radius(s.u), 0, 6.2832); ctx.fill();
        ctx.lineWidth = 0.8; ctx.strokeStyle = "rgba(255,253,249,0.9)"; ctx.stroke();
      }
      ctx.lineWidth = 0.9; ctx.strokeStyle = HELD;
      for (const [p, s] of held) {
        const [x, y] = this.xy(p);
        ctx.globalAlpha = this.o.alpha * s.fade * (hl && !hl(p) ? 0.2 : (this.o.heldAlpha || 0.55));
        ctx.beginPath(); ctx.arc(x, y, Math.max(1.8, this.radius(Math.min(s.u, 3)) * 0.85), 0, 6.2832); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    stats(R) {
      const r = Math.floor(R); let live = 0, heldN = 0;
      for (const p of this.P) { if (p.b > r) continue; if (p.h.indexOf(r) >= 0) heldN++; else live++; }
      return { live, held: heldN, acc: this.d.meta.accuracy[r - 1] };
    }
    play(from, to, ms, onTick, onDone) {
      if (this._raf) cancelAnimationFrame(this._raf);
      const t0 = performance.now();
      const step = (t) => {
        const k = Math.min(1, (t - t0) / ms);
        const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        const R = from + (to - from) * e;
        this.draw(R); if (onTick) onTick(R);
        if (k < 1) this._raf = requestAnimationFrame(step); else if (onDone) onDone();
      };
      this._raf = requestAnimationFrame(step);
    }
    hit(mx, my, R) {                   // nearest visible lesson within its radius + 4 px
      let best = null, bd = Infinity;
      for (const p of this.P) {
        const s = this.state(p, R); if (!s) continue;
        if (this.o.filter && !this.o.filter(p)) continue;
        const [x, y] = this.xy(p); const d = (x - mx) ** 2 + (y - my) ** 2;
        const rr = (s.u >= HI ? this.radius(s.u) : 3) + 4;
        if (d < rr * rr && d < bd) { bd = d; best = p; }
      }
      return best;
    }
  }
  MemGraph.useAt = useAt; MemGraph.SUBJ = SUBJ; MemGraph.HELD = HELD; MemGraph.LOW = LOW;
  global.MemGraph = MemGraph;
})(window);
