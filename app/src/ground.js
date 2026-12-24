import * as THREE from 'three';
import { Batch, rng, tag } from './batch.js';
import * as T from './textures.js';
import * as D from './data.js';
import { px2m, rectPoly, inPoly } from './geo.js';
import { detailed } from './divisions.js';
import { num } from './edits.js';
import osm from './osm.json';

export const OSM_ROADS = osm
  .map((o, i) => ({ ...o, id: `street-${num(i)}`, line: o.p.map(px2m) }))
  .filter((o) => !(o.k === 'service' && o.line.every((q) => inPoly(q, D.CAMPUS))));

const BREAKS = D.PROFILE.map((p) => p[0]);
// Split a triangle at the terrain's fold lines so ground layers hug it exactly.
function fold(tri, emit) {
  let parts = [tri];
  for (const z of BREAKS) {
    const next = [];
    for (const p of parts) {
      if (p.every((v) => v[1] <= z) || p.every((v) => v[1] >= z)) { next.push(p); continue; }
      for (const side of [1, -1]) {
        const o = [];
        p.forEach((a, i) => {
          const b = p[(i + 1) % p.length], da = (a[1] - z) * side, db = (b[1] - z) * side;
          if (da >= 0) o.push(a);
          if (da * db < 0) { const t = da / (da - db); o.push([a[0] + (b[0] - a[0]) * t, z]); }
        });
        if (o.length > 2) next.push(o);
      }
    }
    parts = next;
  }
  for (const p of parts) for (let i = 2; i < p.length; i++) emit(p[0], p[i - 1], p[i]);
}
function drape(b, poly, col) {
  const v = poly.map((p) => new THREE.Vector2(p[0], p[1]));
  for (const t of THREE.ShapeUtils.triangulateShape(v, [])) {
    fold(t.map((i) => poly[i]), (p, q, r) => {
      const [A, B, C] = [p, q, r].map((k) => [k[0], D.terrain(k[1]), k[1]]);
      const up = (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]) > 0;
      up ? b.tri(A, B, C, col) : b.tri(A, C, B, col);
    });
  }
}
function ribbon(b, line, w, col) {
  const h = w / 2;
  for (let i = 1; i < line.length; i++) {
    const [p, q] = [line[i - 1], line[i]], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (l < 0.01) continue;
    const n = [(-(q[1] - p[1]) / l) * h, ((q[0] - p[0]) / l) * h];
    drape(b, [[p[0] + n[0], p[1] + n[1]], [q[0] + n[0], q[1] + n[1]], [q[0] - n[0], q[1] - n[1]], [p[0] - n[0], p[1] - n[1]]], col);
  }
  for (const c of line.slice(1, -1)) drape(b, disc(c, h), col);
}
const disc = ([x, z], r, n = 14) => Array.from({ length: n }, (_, i) => [x + Math.cos((i / n) * 6.2832) * r, z + Math.sin((i / n) * 6.2832) * r]);
const smooth = (line) => (line.length < 3 ? line : new THREE.CatmullRomCurve3(line.map((p) => new THREE.Vector3(p[0], 0, p[1])), false, 'centripetal').getPoints(line.length * 6).map((v) => [v.x, v.z]));
export const PATHS = D.PAVED.map((p, i) => ({ ...p, id: `path-${num(i)}`, line: smooth(p.line) }));
export const ROADS = D.ROADS.map((p, i) => ({ ...p, id: `road-${num(i)}`, line: smooth(p.line) }));

export function buildGround(scene, group) {
  const det = detailed('ground'); // off: flat colours, no markings or patterns
  let order = -40;
  const layer = (map, fn, base = false) => {
    const b = new Batch(); fn(b);
    const k = order++;
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, map, depthWrite: base, polygonOffset: true, polygonOffsetFactor: base ? 2 : 0, polygonOffsetUnits: base ? 8 : -2 * (k + 40) });
    const mesh = new THREE.Mesh(b.geometry(), m);
    mesh.renderOrder = k; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; (base ? scene : group).add(mesh);
  };
  const grass = det ? T.grassTex() : null, concrete = det ? T.concreteTex() : null, soil = det ? T.soilTex() : null, asphalt = det ? T.asphaltTex() : null, lattice = det ? T.latticeTex() : null, stone = det ? '#ffffff' : '#c2c4c6';
  const R = 2600;
  layer(soil, (b) => { tag('terrain'); drape(b, [[-R, -R], [R, -R], [R, R], [-R, R]], '#b3a688'); }, true);
  layer(soil, (b) => { D.FIELDS.forEach((f, i) => { tag(`field-${num(i)}`); drape(b, f.poly, f.c); }); tag('campus-soil'); drape(b, D.CAMPUS, '#b9a98a'); tag('residence-soil'); drape(b, D.RESID, '#c2b196'); });
  layer(grass, (b) => { D.GRASS.forEach((g, i) => { tag(`grass-${num(i)}`); drape(b, g, i === 0 ? '#7f9a5c' : '#7a9c5a'); }); });
  // darker planted patches seen in the park
  if (det) layer(grass, (b) => { const r = rng(9); for (let i = 0; i < 26; i++) { const c = px2m([1090 + r() * 230, 340 + r() * 480]), k = 7 + r() * 11; const d = disc(c, k, 11).map((p) => [p[0] + (r() - 0.5) * k * 0.5, p[1] + (r() - 0.5) * k * 0.5]); if (d.every((p) => inPoly(p, D.GRASS[0]))) tag(`patch-${num(i)}`), drape(b, d, r() > 0.6 ? '#94886a' : '#6b8650'); } });
  // roads: kerb, asphalt, markings
  const roads = [...ROADS, ...OSM_ROADS.map((o) => ({ id: o.id, w: o.w, line: smooth(o.line), dirt: o.k === 'track', main: o.k === 'primary' }))];
  layer(concrete, (b) => { roads.filter((r) => !r.dirt).forEach((r) => { tag(`${r.id}/kerb`); ribbon(b, r.line, r.w + 2.4, '#c9c0b0'); }); roads.filter((r) => r.dirt).forEach((r) => { tag(r.id); ribbon(b, r.line, r.w, '#b39a74'); }); });
  layer(asphalt, (b) => { roads.filter((r) => !r.dirt).forEach((r) => { tag(r.id); ribbon(b, r.line, r.w, r.main ? '#4a4d52' : '#6d6e70'); }); D.PARKINGS.forEach((p) => { tag(p.id); drape(b, p.poly, '#5f6164'); }); });
  if (det) layer(null, (b) => {
    for (const r of roads) if (!r.dirt && r.w >= 8 && r.w < 16) for (let i = 1; i < r.line.length; i++) {
      tag(`${r.id}/markings`); const [p, q] = [r.line[i - 1], r.line[i]], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      for (let s = 1; s + 2 < l; s += 6) ribbon(b, [[p[0] + ((q[0] - p[0]) * s) / l, p[1] + ((q[1] - p[1]) * s) / l], [p[0] + ((q[0] - p[0]) * (s + 2.4)) / l, p[1] + ((q[1] - p[1]) * (s + 2.4)) / l]], 0.16, '#e8e8e4');
    }
    // visitor car park bays
    tag('park_s/markings'); const [A, B, C, E] = D.PARKINGS[0].poly, lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    for (let row = 0; row < 6; row++) for (let i = 1; i < 58; i++) { const f = 0.06 + row * 0.165; const p = lerp(lerp(A, B, i / 58), lerp(E, C, i / 58), f), q = lerp(lerp(A, B, i / 58), lerp(E, C, i / 58), f + 0.085); ribbon(b, [p, q], 0.12, '#e8e8e4'); }
  });
  layer(concrete, (b) => {
    PATHS.forEach((p) => { tag(p.id); ribbon(b, p.line, p.w, '#d8cdb9'); });
    // hard standing around the south complex and theatre
    tag('south-paving'); drape(b, rectPoly({ x0: D.HALL.x0 - 5, x1: D.COMPLEX.x1 + 5, z0: D.COMPLEX.z0 - 2, z1: D.COMPLEX.z1 + 9 }), '#d5cbbb');
    tag('theatre/stage'); drape(b, disc(D.THEATRE.c, D.THEATRE.r0, 32), '#efeade');
    for (const k of ['b1', 'b2']) tag(`${k}/patio-floor`), drape(b, rectPoly({ x0: D.BLOCKS[k].x0 - 2, x1: D.BLOCKS[k].x1, z0: D.BLOCKS[k].z0, z1: D.BLOCKS[k].z1 }), '#cfc3ae');
  });
  layer(lattice, (b) => {
    tag('promenade'); drape(b, rectPoly(D.PROMENADE), stone);
    tag('central-street'); drape(b, rectPoly({ x0: D.CARDO.x0, x1: D.CARDO.x1, z0: D.NORTH_FACE, z1: D.PROMENADE.z0 }), stone);
    tag('cross-street'); drape(b, rectPoly({ x0: D.BLOCKS.b1.x0, x1: D.BLOCKS.b2.x1, z0: D.NORTH_FACE, z1: D.BLOCKS.b1.z0 }), stone);
    tag('garden-walk'); drape(b, rectPoly({ x0: D.GARDEN.x1 - 11, x1: D.GARDEN.x1, z0: D.GARDEN.z0 - 1, z1: D.GARDEN.z1 }), stone);
  });
  // patios and the honour garden
  layer(grass, (b) => {
    for (const [k, B] of Object.entries(D.BLOCKS)) { if (k === 'b1') continue; const w = D.WING; tag(`${k}/patio-garden`); drape(b, rectPoly({ x0: B.x0 + w, x1: B.x1 - w, z0: B.z0 + w, z1: B.z1 - w }), k === 'b3' ? '#7d9a66' : '#e0c79a'); }
    if (!det) { const G = D.GARDEN; tag('garden'); drape(b, rectPoly({ x0: G.x0 + 5, x1: G.x1 - 14, z0: G.z0 + 5, z1: G.z1 - 4 }), '#8fa873'); return; }
    const G = D.GARDEN, gx = (G.x0 + G.x1 - 11) / 2, gz = (G.z0 + G.z1) / 2, k = Math.SQRT1_2;
    for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) {
      if (i === 0 || j === 2) continue; // the two crossing walks
      const u = i * 6.4, v = j * 6.4, c = [[-2.8, -2.8], [2.8, -2.8], [2.8, 2.8], [-2.8, 2.8]].map(([a, d]) => [gx + (u + a - v - d) * k, gz + (u + a + v + d) * k]);
      if (c.every(([x, z]) => x > G.x0 + 3 && x < G.x1 - 12 && z > G.z0 + 3 && z < G.z1 - 2)) tag(`garden/bed_${i}_${j}`), drape(b, c, i === -3 && j === 5 ? '#2c53a8' : (i + j) % 3 ? '#7a9060' : '#8d8765');
    }
  });
  layer(asphalt, (b) => { D.PLAYGROUNDS.forEach((p, i) => { tag(`playground-${num(i)}`); drape(b, p, '#3f7ec4'); }); D.COURTS.forEach((c, i) => { tag(`court-${num(i)}`); drape(b, c.poly, c.c); }); const Q = D.PITCH; tag('pitch/surround'); drape(b, rectPoly({ x0: Q.x0 - 2.5, x1: Q.x1 + 2.5, z0: Q.z0 - 2.4, z1: Q.z1 + 3.8 }), '#5b93b8'); });
  layer(grass, (b) => { const Q = D.PITCH, n = det ? 14 : 1; tag('pitch'); for (let i = 0; i < n; i++) drape(b, rectPoly({ x0: Q.x0, x1: Q.x1, z0: Q.z0 + ((Q.z1 - Q.z0) * i) / n, z1: Q.z0 + ((Q.z1 - Q.z0) * (i + 1)) / n }), i % 2 ? '#4e7f48' : '#588c50'); });
  if (det) layer(null, (b) => {
    const Q = D.PITCH, cx = (Q.x0 + Q.x1) / 2, cz = (Q.z0 + Q.z1) / 2, W = '#f7f7f7';
    tag('pitch/lines');
    const loop = (x0, z0, x1, z1) => ribbon(b, [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]], 0.14, W);
    loop(Q.x0, Q.z0, Q.x1, Q.z1); ribbon(b, [[Q.x0, cz], [Q.x1, cz]], 0.14, W);
    const ring = (x, z, a, e) => ribbon(b, Array.from({ length: 33 }, (_, i) => { const t = a + ((e - a) * i) / 32; return [x + Math.cos(t) * 9.15, z + Math.sin(t) * 9.15]; }), 0.14, W);
    ring(cx, cz, 0, Math.PI * 2);
    for (const [z, s] of [[Q.z0, 1], [Q.z1, -1]]) { loop(cx - 20.16, z, cx + 20.16, z + 16.5 * s); loop(cx - 9.16, z, cx + 9.16, z + 5.5 * s); s > 0 ? ring(cx, z + 11, 0.645, Math.PI - 0.645) : ring(cx, z - 11, Math.PI + 0.645, 2 * Math.PI - 0.645); }
    for (const [i, c] of D.COURTS.entries()) { tag(`court-${num(i)}/lines`); const p = c.poly, m = (a, d) => [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2]; ribbon(b, [...p, p[0]], 0.12, W); ribbon(b, [m(p[1], p[2]), m(p[3], p[0])], 0.12, W); }
  });
}
