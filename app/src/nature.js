import * as THREE from 'three';
import { Edge, rng } from './batch.js';
import * as D from './data.js';
import { PATHS, ROADS, OSM_ROADS } from './ground.js';
import { solids } from './solids.js';
import { detailed } from './divisions.js';
import { undrawn, nameAll } from './edits.js';
import { px2m, inPoly, lineDist, polyDist } from './geo.js';

// Merge simple parts into one vertex-coloured geometry.
function merge(parts) {
  const p = [], n = [], c = [];
  for (const [g0, col] of parts) {
    const g = g0.index ? g0.toNonIndexed() : g0, k = new THREE.Color(col);
    p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i++) c.push(k.r, k.g, k.b);
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  o.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  o.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return o;
}
const at = (g, x, y, z) => g.translate(x, y, z);
function models() {
  const blob = (r, y, x = 0, z = 0) => { // lumpy faceted foliage
    const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), k = 1 + 0.13 * Math.sin(a * 7 / r + b * 5 / r) * Math.cos(c * 6 / r - b * 3 / r); p.setXYZ(i, a * k, b * k * 0.85, c * k); }
    g.computeVertexNormals(); return at(g, x, y, z);
  };
  const palm = [[at(new THREE.CylinderGeometry(0.16, 0.26, 7, 6), 0, 3.5, 0), '#8c7355']];
  for (let i = 0; i < 9; i++) {
    const leaf = new THREE.ConeGeometry(0.34, 3.4, 4).scale(1, 1, 0.25).translate(0, 1.7, 0).rotateZ(-1.35 - (i % 3) * 0.32).rotateY((i / 9) * Math.PI * 2);
    palm.push([at(leaf, 0, 7, 0), i % 2 ? '#7b8f5c' : '#6a7f4e']);
  }
  return {
    palm: merge(palm),
    olive: merge([[at(new THREE.CylinderGeometry(0.12, 0.2, 1.4, 5), 0, 0.7, 0), '#6b5a45'], [blob(1.5, 2.4), '#8b9a78'], [blob(1, 2.9, 0.8, 0.4), '#98a686']]),
    shrub: merge([[blob(0.75, 0.55), '#70875a'], [blob(0.5, 0.6, 0.6, 0.2), '#7f9566']]),
    hedge: merge([[blob(1.5, 1.9), '#64804f'], [blob(1.2, 1.2, 1, 0.3), '#74905b'], [blob(1.1, 2.7, -0.4, 0.2), '#7f9a63']]),
    cypress: merge([[at(new THREE.ConeGeometry(1, 7, 7), 0, 3.7, 0), '#566b4e']]),
    car: merge([[at(new THREE.BoxGeometry(1.75, 0.65, 4.2), 0, 0.65, 0), '#ffffff'], [at(new THREE.BoxGeometry(1.5, 0.55, 2.2), 0, 1.2, 0.15), '#2b3138'], [at(new THREE.BoxGeometry(1.8, 0.4, 0.6), 0, 0.3, 1.3), '#15171a'], [at(new THREE.BoxGeometry(1.8, 0.4, 0.6), 0, 0.3, -1.3), '#15171a']]),
  };
}

const insideAny = (p, list) => list.some((s) => inPoly(p, s.poly));
export function buildNature(groups) {
  if (!detailed('landscape') && !detailed('edges')) return () => {};
  const r = rng(77), S = solids(true), G = models(), put = { palm: [], olive: [], shrub: [], hedge: [], cypress: [], car: [] };
  const ways = [...PATHS, ...ROADS, ...OSM_ROADS];
  const clear = (p, m = 1.2) => !insideAny(p, S) && ways.every((w) => lineDist(p, w.line) > w.w / 2 + m) && ![...D.PLAYGROUNDS, ...D.COURTS.map((c) => c.poly)].some((q) => inPoly(p, q));
  const add = (k, x, z, s = 1, a = r() * 6.28, c) => put[k].push({ x, y: D.groundAt(x, z), z, s, a, c });
  const scatter = (poly, n, kinds, m) => {
    const xs = poly.map((p) => p[0]), zs = poly.map((p) => p[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0, h = Math.max(...zs) - z0;
    for (let i = 0, t = 0; i < n && t < n * 6; t++) { const p = [x0 + r() * w, z0 + r() * h]; if (inPoly(p, poly) && polyDist(p, poly) > 1.5 && clear(p, m)) { add(kinds[Math.floor(r() * kinds.length)], p[0], p[1], 0.7 + r() * 0.6); i++; } }
  };
  const T = D.THEATRE, park = D.GRASS[0].slice();
  scatter(park, 620, ['olive', 'shrub', 'shrub'], 1.2);
  put.olive = put.olive.filter((o) => Math.hypot(o.x - T.c[0], o.z - T.c[1]) > 32); put.shrub = put.shrub.filter((o) => Math.hypot(o.x - T.c[0], o.z - T.c[1]) > 31);
  scatter(D.GRASS[1], 130, ['olive', 'shrub'], 1.2);
  for (let i = 2; i < D.GRASS.length; i++) scatter(D.GRASS[i], i < 8 ? 26 : 10, ['olive', 'shrub', 'hedge'], 0.8);
  // promenade palms (two rows) and cardo hedges (photos)
  const P = D.PROMENADE;
  for (let x = P.x0 + 4; x < P.x1 - 4; x += 10.5) for (const z of [P.z0 + 3, P.z1 - 3]) if (!(x > D.CARDO.x0 - 2 && x < D.CARDO.x1 + 2 && z < P.z0 + 5)) add('palm', x, z, 0.75 + r() * 0.3);
  for (let z = D.BLOCKS.b1.z0 + 3; z < D.BLOCKS.b1.z1 - 2; z += 2.6) for (const x of [D.CARDO.x0 + 1.9, D.CARDO.x1 - 1.9]) add('hedge', x, z, 0.85 + r() * 0.3);
  for (let z = D.GARDEN.z0 + 5; z < D.GARDEN.z1; z += 9) for (const x of [D.GARDEN.x1 - 3, D.GARDEN.x1 - 10]) add('palm', x, z, 0.7 + r() * 0.2);
  scatter([[D.GARDEN.x0 + 3, D.GARDEN.z0 + 3], [D.GARDEN.x1 - 12, D.GARDEN.z0 + 3], [D.GARDEN.x1 - 12, D.GARDEN.z1 - 3], [D.GARDEN.x0 + 3, D.GARDEN.z1 - 3]], 90, ['shrub', 'shrub', 'olive'], 0);
  { const b = D.BLOCKS.b3, w = D.WING; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) put.hedge.push({ x: b.x0 + w + 8 + i * 10.5, y: 0, z: b.z0 + w + 8 + j * 10.5, s: 1.3, a: r() * 6 }); }
  // patio floors of B3/B4 sit on the terrain line
  put.hedge.forEach((h) => { h.y = D.groundAt(h.x, h.z); });
  // eastern hedge and road palms
  const along = (k, a, b, gap, s = 1) => { const e = new Edge(px2m(a), px2m(b)); for (let i = 0; i < e.len; i += gap) { const p = e.at(i); add(k, p[0], p[1], s * (0.85 + r() * 0.3)); } };
  along('cypress', [1592, 190], [1850, 655], 3); along('cypress', [1850, 655], [2050, 1035], 3);
  along('palm', [480, 1300], [1080, 1320], 13, 0.8); along('palm', [1120, 1312], [1780, 1120], 13, 0.8);
  // olive orchards (aerial)
  for (let x = 5; x < 400; x += 21) for (let y = 1130; y < 1330; y += 17) if (y < 1330 - (x / 400) * 45) { const p = px2m([x - (y - 1130) * 0.05, y]); if (clear(p, 1)) add('olive', p[0], p[1], 1.2); }
  for (let i = 0; i < 17; i++) for (let j = 0; j < 12; j++) { const p = px2m([1235 + i * 16 + j * 7, 1375 - i * 4.5 + j * 15]); if (clear(p, 1)) add('olive', p[0], p[1], 0.9); }
  // cars: perimeter roads, car parks, residence
  const paint = ['#f4f4f2', '#f4f4f2', '#dfe1e3', '#9da3a8', '#2a2d31', '#2a2d31', '#7c1f22', '#27427a', '#b9a98c'];
  const cars = (a, b, gap, off, fill) => { const e = new Edge(px2m(a), px2m(b)), h = Math.atan2(e.o[0], e.o[1]); for (let i = 1; i < e.len; i += gap) if (r() < fill) { const p = e.at(i, off); add('car', p[0], p[1], 1, h + (r() - 0.5) * 0.06, paint[Math.floor(r() * paint.length)]); } };
  cars([980, 375], [1560, 190], 2.8, 0, 0.75); cars([1612, 225], [1935, 850], 2.8, 0, 0.6);
  cars([938, 735], [990, 920], 2.8, 0, 0.8); cars([958, 728], [1010, 912], 2.8, 0, 0.7); cars([925, 640], [935, 725], 2.8, 0, 0.4);
  cars([478, 760], [570, 1070], 3.2, 0, 0.35);
  { const [A, B, C, E] = D.PARKINGS[0].poly, l = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t], h = Math.atan2(E[0] - A[0], E[1] - A[1]); for (let j = 0; j < 6; j++) for (let i = 0; i < 57; i++) { const t = (i + 0.5) / 58, p = l(l(A, B, t), l(E, C, t), 0.1 + j * 0.165); if (r() < 0.32) add('car', p[0], p[1], 1, h, paint[Math.floor(r() * paint.length)]); else if (i % 7 === 0) add('olive', p[0], p[1], 0.8); } }

  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: false }), M = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  const meshes = [];
  for (const [k, list_] of Object.entries(put)) {
    const div = k === 'car' ? 'edges' : 'landscape';
    if (!detailed(div)) continue;
    let list = nameAll(k, list_);
    // deterministic shuffle so reducing `count` thins trees evenly
    const sh = rng(5); for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(sh() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    list = list.filter((o) => !undrawn(o.id)); if (!list.length) continue;
    const m = new THREE.InstancedMesh(G[k], mat, list.length);
    list.forEach((o, i) => { M.compose(new THREE.Vector3(o.x, o.y, o.z), q.setFromAxisAngle(Y, o.a), new THREE.Vector3(o.s, o.s, o.s)); m.setMatrixAt(i, M); const v = 0.85 + ((i * 37) % 30) / 100; m.setColorAt(i, o.c ? col.set(o.c) : col.setRGB(v, v, v)); });
    m.castShadow = true; m.userData.full = list.length; m.userData.ids = list.map((o) => o.id); m.matrixAutoUpdate = false; m.computeBoundingSphere(); groups[div].add(m); meshes.push(m);
  }
  return (f) => meshes.forEach((m) => { m.count = Math.ceil(m.userData.full * f); });
}
