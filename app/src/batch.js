import * as THREE from 'three';
import { area } from './geo.js';
import { undrawn } from './edits.js';
// Collects flat-shaded, vertex-coloured triangles into one draw call.
const cache = new Map();
const rgb = (c) => {
  if (!cache.has(c)) cache.set(c, new THREE.Color(c).toArray());
  return cache.get(c);
};
// Triangles added after tag(id) belong to that element (see edits.js).
let cur, skip = false;
export const tag = (id) => { cur = id; skip = undrawn(id); };
export class Batch {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.runs = []; }
  tri(a, b, c, col, uv) {
    if (skip) return;
    if (!this.runs.length || this.runs.at(-1)[1] !== cur) this.runs.push([this.p.length / 9, cur]);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const k = rgb(col);
    [a, b, c].forEach((v, i) => {
      this.p.push(v[0], v[1], v[2]); this.n.push(nx, ny, nz); this.c.push(k[0], k[1], k[2]);
      if (uv) this.u.push(uv[i][0], uv[i][1]); else this.u.push(v[0], v[2]);
    });
  }
  // a,b,c,d counter-clockwise seen from outside
  quad(a, b, c, d, col, uv) {
    this.tri(a, b, c, col, uv && [uv[0], uv[1], uv[2]]);
    this.tri(a, c, d, col, uv && [uv[0], uv[2], uv[3]]);
  }
  box(x0, y0, z0, x1, y1, z1, col, top = col) {
    const q = this.quad.bind(this);
    q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], top);
    q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], col);
    q([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], col);
    q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], col);
    q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], col);
    q([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], col);
  }
  // vertical wall along edge a->b (outside on the right-hand side, see Edge)
  wall(e, y0, y1, col, s0 = 0, s1 = e.len, d = 0) {
    const A = e.at(s0, d), B = e.at(s1, d);
    this.quad([A[0], y0, A[1]], [B[0], y0, B[1]], [B[0], y1, B[1]], [A[0], y1, A[1]], col,
      [[s0, y0], [s1, y0], [s1, y1], [s0, y1]]);
  }
  // box attached to an edge: s along it, d outwards
  slab(e, s0, s1, y0, y1, d0, d1, col) {
    const p = (s, d, y) => { const q = e.at(s, d); return [q[0], y, q[1]]; };
    const q = this.quad.bind(this);
    q(p(s0, d1, y0), p(s1, d1, y0), p(s1, d1, y1), p(s0, d1, y1), col, [[s0, y0], [s1, y0], [s1, y1], [s0, y1]]);
    q(p(s0, d0, y0), p(s0, d1, y0), p(s0, d1, y1), p(s0, d0, y1), col);
    q(p(s1, d1, y0), p(s1, d0, y0), p(s1, d0, y1), p(s1, d1, y1), col);
    q(p(s0, d1, y1), p(s1, d1, y1), p(s1, d0, y1), p(s0, d0, y1), col);
    q(p(s0, d0, y0), p(s1, d0, y0), p(s1, d1, y0), p(s0, d1, y0), col);
    if (d0 > 0.05) q(p(s1, d0, y0), p(s0, d0, y0), p(s0, d0, y1), p(s1, d0, y1), col);
  }
  flat(poly, y, col, holes = []) {
    const v = (a) => a.map((p) => new THREE.Vector2(p[0], p[1]));
    const all = [poly, ...holes].flat();
    for (const t of THREE.ShapeUtils.triangulateShape(v(poly), holes.map(v))) {
      const [a, b, c] = t.map((i) => [all[i][0], y, all[i][1]]);
      const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > 0;
      up ? this.tri(a, b, c, col) : this.tri(a, c, b, col);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.userData.runs = this.runs; // [first triangle, element id]
    this.p = this.n = this.c = this.u = [];
    return g;
  }
}
export class Edge {
  constructor(a, b) {
    this.a = a; this.b = b;
    const dx = b[0] - a[0], dz = b[1] - a[1];
    this.len = Math.hypot(dx, dz);
    this.t = [dx / this.len, dz / this.len];
    this.o = [-this.t[1], this.t[0]]; // outward normal
  }
  at(s, d = 0) { return [this.a[0] + this.t[0] * s + this.o[0] * d, this.a[1] + this.t[1] * s + this.o[1] * d]; }
}
// Edges of a polygon with outward normals whatever the input winding.
export function edgesOf(poly) {
  const p = area(poly) > 0 ? [...poly].reverse() : poly;
  return p.map((a, i) => new Edge(a, p[(i + 1) % p.length]));
}
export function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
