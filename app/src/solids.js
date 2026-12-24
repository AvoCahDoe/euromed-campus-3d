// Every simple volume of the campus. Drawing (blockout), collision, routing and
// tapping all read this list, so what you see is what you bump into.
// { id, div, poly, h } — h is the absolute top; `y0` marks an overhead volume.
import * as D from './data.js';
import { rectPoly } from './geo.js';

export function blockOutline(b) {
  const { x0, x1, z0, z1 } = b, w = D.WING, S = x1 - x0;
  if (!b.notch) return { outer: rectPoly(b), hole: [[x0 + w, z0 + w], [x1 - w, z0 + w], [x1 - w, z1 - w], [x0 + w, z1 - w]] };
  const n = z0 + S * 0.58, m = x0 + S * 0.35; // SW corner is open (aerial)
  return { outer: [[x0, z0], [x1, z0], [x1, z1], [m, z1], [m, z1 - w], [x1 - w, z1 - w], [x1 - w, z0 + w], [x0 + w, z0 + w], [x0 + w, n], [x0, n]] };
}
const foot = (poly) => Math.min(...poly.map((p) => D.terrain(p[1])));

export function solids() {
  const out = [];
  const add = (id, div, poly, h, extra) => out.push({ id, div, part: div, poly, h, ...extra });
  const R = (id, div, rc, h, extra) => add(id, div, rectPoly(rc), h, extra);
  // 2. teaching
  for (const [id, b] of Object.entries(D.BLOCKS)) { const { outer, hole } = blockOutline(b); add(id, 'teaching', outer, b.top, { hole }); }
  const { c, r, h } = D.DOME;
  add('amphi', 'teaching', Array.from({ length: 20 }, (_, i) => [c[0] + Math.cos((i / 20) * 6.2832) * r, c[1] + Math.sin((i / 20) * 6.2832) * r]), h);
  R('stairs', 'teaching', { x0: D.CARDO.x0 + 6.6, x1: D.CARDO.x1 - 6.6, z0: D.STAIR.z0, z1: D.STAIR.z1 + 0.3 }, 5.3, { part: 'stairs' });
  // 3. agora
  const G = D.COMPLEX, { za, zb, xm } = D.AGORA;
  R('library', 'agora', D.LIBRARY, 11, { color: '#e79a4d' });
  R('services', 'agora', D.SERVICES, 11);
  R('agora', 'agora', { x0: G.x0, x1: xm, z0: za, z1: zb }, 13);
  R('agora', 'agora', { x0: xm, x1: G.x1, z0: za, z1: G.z1 }, 12);
  R('agora', 'agora', { x0: D.TOWER.x1, x1: xm, z0: zb, z1: G.z1 }, 14);
  R('tower', 'agora', { ...D.TOWER, z0: zb }, 30);
  // 4. sport
  R('sport', 'sport', D.HALL, 13); R('sport', 'sport', D.EASTWING, 8);
  const Q = D.PITCH, st = { part: 'stadium' };
  for (const k of D.STANDS) {
    const X = (a, b) => ({ x0: Math.min(a, b), x1: Math.max(a, b) });
    for (const [z0, z1] of k.bays) {
      R('stadium', 'sport', { ...X(k.back, k.lip), z0, z1 }, k.top, st);
      for (let i = 0; i < k.rows; i++) R('stadium', 'sport', { ...X(k.lip + k.step * i, k.lip + k.step * (i + 1)), z0, z1 }, k.rowTop(i), st);
    }
    R('stadium', 'sport', { ...X(k.back, k.lip), z0: k.bays[0][1], z1: k.bays[1][0] }, 3.4, st);
    R(null, 'sport', { ...X(k.back, k.lip), z0: Q.z0 - 6, z1: Q.z1 + 11 }, k.top, { ...st, y0: k.top - 0.8 });
  }
  R(null, 'sport', { x0: Q.x0 - 2.5, x1: Q.x1 - 14, z0: Q.z0 - 3, z1: Q.z0 - 2.4 }, 2.6, st); // gap = pitch entrance
  R(null, 'sport', { x0: Q.x0 - 2.5, x1: Q.x1 + 2.5, z0: Q.z1 + 4, z1: Q.z1 + 4.6 }, 2.6, st);
  // 6. theatre: ten low rows one can walk up, as drawn in buildings.js
  const t = D.THEATRE, n = 36;
  for (let i = 0; i < 10; i++) {
    const a = t.r0 + ((t.r1 - t.r0) * i) / 10, b = t.r0 + ((t.r1 - t.r0) * (i + 1)) / 10;
    const arc = (R_) => Array.from({ length: n + 1 }, (_, k) => { const q = t.a0 + ((t.a1 - t.a0) * k) / n; return [t.c[0] + Math.cos(q) * R_, t.c[1] + Math.sin(q) * R_]; });
    add('theatre', 'landscape', [...arc(a), ...arc(b).reverse()], 0.42 * (i + 1));
  }
  // 5 + 7. residences, pavilions, gates (gates are lintels one walks under)
  R('club', 'edges', D.CLUB, 8); R('incub', 'edges', D.INCUB, 9);
  for (const e of D.EXTRUDED) {
    const y = foot(e.poly), gate = e.id?.startsWith('gate');
    add(e.id ?? null, e.kind === 'res' ? 'residences' : 'edges', e.poly, y + e.h, gate ? { y0: y + e.h - 1.6 } : e.id === 'west' ? { part: 'west' } : {});
  }
  for (const e of D.CONTEXT) add(null, 'context', e.poly, foot(e.poly) + e.h);
  // overhead: canopy and footbridges
  R('preau', 'agora', D.PREAU, 10, { y0: 9.2, part: 'preau' });
  for (const z of [D.STAIR.z0 - 5, D.BLOCKS.b3.z0 + 14]) R(null, 'teaching', { x0: D.CARDO.x0, x1: D.CARDO.x1, z0: z - 2, z1: z + 2 }, 18.1, { y0: 9, part: 'stairs' });
  return out;
}
export const onFoot = (s) => s.y0 === undefined; // blocks a walker at ground level
