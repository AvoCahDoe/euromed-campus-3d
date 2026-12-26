// Collision for elements edited in Blender: they have no footprint in the code,
// so the player is tested against their triangles. No three.js: tested in Node.
import { inPoly, polyDist } from './geo.js';
const CELL = 2;
const key = (i, j) => i * 100003 + j;

export class MeshBody {
  constructor(div, tris) { // tris: flat array, nine numbers per triangle
    this.div = div; this.t = tris; this.grid = new Map();
    for (let o = 0; o < tris.length; o += 9) {
      const xs = [tris[o], tris[o + 3], tris[o + 6]], zs = [tris[o + 2], tris[o + 5], tris[o + 8]];
      for (let i = Math.floor((Math.min(...xs) - 0.5) / CELL); i <= Math.floor((Math.max(...xs) + 0.5) / CELL); i++)
        for (let j = Math.floor((Math.min(...zs) - 0.5) / CELL); j <= Math.floor((Math.max(...zs) + 0.5) / CELL); j++) {
          const k = key(i, j); this.grid.has(k) ? this.grid.get(k).push(o) : this.grid.set(k, [o]);
        }
    }
  }
  cell(x, z) { return this.grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []; }
  // heights of every surface on the vertical line through x, z
  heights(x, z) {
    const t = this.t, out = [];
    for (const o of this.cell(x, z)) {
      const ax = t[o], az = t[o + 2], bx = t[o + 3] - ax, bz = t[o + 5] - az, cx = t[o + 6] - ax, cz = t[o + 8] - az, d = bx * cz - cx * bz;
      if (Math.abs(d) < 1e-9) continue; // vertical
      const u = ((x - ax) * cz - cx * (z - az)) / d, v = (bx * (z - az) - (x - ax) * bz) / d;
      if (u >= 0 && v >= 0 && u + v <= 1) out.push(t[o + 1] + u * (t[o + 4] - t[o + 1]) + v * (t[o + 7] - t[o + 1]));
    }
    return out;
  }
  floor(x, z, max) { let f = -Infinity; for (const h of this.heights(x, z)) if (h <= max && h > f) f = h; return f; }
  ceiling(x, z, min) { let c = Infinity; for (const h of this.heights(x, z)) if (h > min && h < c) c = h; return c; }
  // anything between heights lo and hi closer than r?
  hits(x, z, lo, hi, r) {
    const t = this.t;
    for (const o of this.cell(x, z)) {
      const ys = [t[o + 1], t[o + 4], t[o + 7]]; if (Math.min(...ys) >= hi || Math.max(...ys) <= lo) continue;
      let p = [0, 3, 6].map((k) => [t[o + k], t[o + k + 1], t[o + k + 2]]);
      for (const [y, s] of [[lo, 1], [hi, -1]]) { // keep the part inside the band
        const q = [];
        p.forEach((a, i) => { const b = p[(i + 1) % p.length], da = (a[1] - y) * s, db = (b[1] - y) * s; if (da >= 0) q.push(a); if (da * db < 0) { const k = da / (da - db); q.push([0, 1, 2].map((n) => a[n] + (b[n] - a[n]) * k)); } });
        p = q;
      }
      if (p.length < 2) continue;
      const flat = p.map((a) => [a[0], a[2]]);
      if (polyDist([x, z], flat) < r || inPoly([x, z], flat)) return true;
    }
    return false;
  }
  // inside a closed volume: an odd number of surfaces overhead
  within(x, z, y) { return new Set(this.heights(x, z).filter((h) => h > y).map((h) => h.toFixed(3))).size % 2 === 1; }
}
