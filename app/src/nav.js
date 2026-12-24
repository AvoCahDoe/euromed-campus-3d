// Walking grid + A*. Pure logic (no three.js) so it can be tested in Node.
import * as D from './data.js';
import { inPoly, lineDist, rectPoly } from './geo.js';
export const CELL = 2, X0 = -660, Z0 = -400, NX = 580, NZ = 380;
const BLOCK = 255, COST = { fast: 10, road: 13, grass: 28, field: 60 };

export class Nav {
  // solids: [{poly}], ways: [{line,w}] paths, roads: [{line,w}]
  constructor(solids, paths, roads) {
    const g = (this.g = new Uint8Array(NX * NZ).fill(COST.field));
    const paint = (poly, v, only) => {
      const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]);
      this.each(Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), (i, p) => { if (inPoly(p, poly) && (!only || g[i] > v)) g[i] = v; });
    };
    const stroke = (l, w, v) => { for (let i = 1; i < l.length; i++) { const s = [l[i - 1], l[i]], m = Math.max(w / 2, 1.3); this.each(Math.min(s[0][0], s[1][0]) - m, Math.min(s[0][1], s[1][1]) - m, Math.max(s[0][0], s[1][0]) + m, Math.max(s[0][1], s[1][1]) + m, (k, p) => { if (g[k] > v && lineDist(p, s) <= m) g[k] = v; }); } };
    paint(D.CAMPUS, COST.grass); paint(D.RESID, COST.fast + 3);
    D.PARKINGS.forEach((p) => paint(p.poly, COST.road, true));
    roads.forEach((r) => stroke(r.line, r.w + 2, COST.road));
    paths.forEach((p) => stroke(p.line, p.w, COST.fast));
    const B = D.BLOCKS, fast = (r) => paint(rectPoly(r), COST.fast);
    fast(D.PROMENADE); fast(D.GARDEN); fast(D.PREAU);
    fast({ x0: D.CARDO.x0, x1: D.CARDO.x1, z0: B.b3.z0, z1: D.PROMENADE.z0 });
    fast({ x0: B.b1.x0 - 4, x1: B.b2.x1 + 4, z0: D.NORTH_FACE, z1: B.b1.z0 });
    fast({ x0: D.HALL.x0 - 5, x1: D.COMPLEX.x1 + 5, z0: D.HALL.z1, z1: D.HALL.z1 + 7 });
    fast({ x0: B.b1.x0, x1: B.b1.x1, z0: B.b1.z0, z1: B.b1.z1 });
    this.solids = solids;
    for (const s of solids) {
      const xs = s.poly.map((p) => p[0]), zs = s.poly.map((p) => p[1]);
      this.each(Math.min(...xs) - 1.5, Math.min(...zs) - 1.5, Math.max(...xs) + 1.5, Math.max(...zs) + 1.5, (i, p) => { if (inPoly(p, s.poly) || lineDist(p, [...s.poly, s.poly[0]]) < 0.9) g[i] = BLOCK; });
    }
    // The B3/B4 forecourt ends in a retaining edge at the cardo; only its stairs climb it.
    this.stairs = [];
    this.each(D.CARDO.x0, D.STAIR.z0, D.CARDO.x1, D.STAIR.z1, (i) => this.stairs.push(i));
    this.stairSet = new Set(this.stairs);
  }
  each(x0, z0, x1, z1, fn) {
    const a = Math.max(0, Math.floor((x0 - X0) / CELL)), b = Math.min(NX - 1, Math.ceil((x1 - X0) / CELL)), c = Math.max(0, Math.floor((z0 - Z0) / CELL)), d = Math.min(NZ - 1, Math.ceil((z1 - Z0) / CELL));
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) fn(j * NX + i, [X0 + (i + 0.5) * CELL, Z0 + (j + 0.5) * CELL]);
  }
  cell([x, z]) { const i = Math.floor((x - X0) / CELL), j = Math.floor((z - Z0) / CELL); return i < 0 || j < 0 || i >= NX || j >= NZ ? -1 : j * NX + i; }
  pos(k) { return [X0 + ((k % NX) + 0.5) * CELL, Z0 + (Math.floor(k / NX) + 0.5) * CELL]; }
  // nearest walkable cell within 40 m
  snap(p, noStairs) {
    let best = -1, bd = 1e9;
    this.each(p[0] - 40, p[1] - 40, p[0] + 40, p[1] + 40, (k, q) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < bd && this.g[k] !== BLOCK && !(noStairs && this.stairSet.has(k))) { bd = d; best = k; } });
    return best;
  }
  route(from, to, { noStairs = false } = {}) {
    const s = this.snap(from, noStairs), t = this.snap(to, noStairs);
    if (s < 0 || t < 0) return null;
    const G = new Float32Array(NX * NZ).fill(Infinity), prev = new Int32Array(NX * NZ).fill(-1), done = new Uint8Array(NX * NZ), heap = [];
    const tx = t % NX, tz = Math.floor(t / NX);
    const h = (k) => { const a = Math.abs((k % NX) - tx), b = Math.abs(Math.floor(k / NX) - tz); return COST.fast * (Math.max(a, b) + 0.4142 * Math.min(a, b)); };
    const push = (f, k) => { let i = heap.push([f, k]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const r = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return r[1]; };
    const open = (k) => this.g[k] !== BLOCK && !(noStairs && this.stairSet.has(k));
    G[s] = 0; push(h(s), s);
    while (heap.length) {
      const k = pop(); if (done[k]) continue; done[k] = 1;
      if (k === t) break;
      const x = k % NX, z = Math.floor(k / NX);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if ((!dx && !dz) || x + dx < 0 || x + dx >= NX || z + dz < 0 || z + dz >= NZ) continue;
        const n = k + dx + dz * NX;
        if (done[n] || !open(n) || (dx && dz && (!open(k + dx) || !open(k + dz * NX)))) continue;
        const c = G[k] + (dx && dz ? 1.4142 : 1) * (this.g[n] + this.g[k]) / 2;
        if (c < G[n]) { G[n] = c; prev[n] = k; push(c + h(n), n); }
      }
    }
    if (!done[t]) return null;
    const cells = []; for (let k = t; k !== -1; k = prev[k]) cells.push(k); cells.reverse();
    // string-pull: drop points while the straight line stays walkable and no dearer
    const pts = cells.map((k) => this.pos(k)), out = [pts[0]];
    const clear = (a, b, max) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(d); for (let i = 0; i <= n; i++) { const k = this.cell([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]); if (!open(k) || this.g[k] > max) return false; } return true; };
    for (let i = 0; i < pts.length - 1;) { let j = i + 1, max = Math.max(this.g[cells[i]], this.g[cells[j]]); for (let k = j + 1; k < Math.min(pts.length, i + 90); k++) { max = Math.max(max, this.g[cells[k]]); if (clear(pts[i], pts[k], max)) j = k; } out.push(pts[j]); i = j; }
    let length = 0; for (let i = 1; i < out.length; i++) length += Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]);
    return { points: out, length, minutes: Math.max(1, Math.round(length / 78)), stairs: cells.some((k) => this.stairSet.has(k)) };
  }
  blocked([x, z], r = 0.45) { return this.solids.some((s) => inPoly([x, z], s.poly) || lineDist([x, z], [...s.poly, s.poly[0]]) < r); }
}
