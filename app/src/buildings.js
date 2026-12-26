import * as THREE from 'three';
import { Batch, Edge, edgesOf, rng, tag } from './batch.js';
import * as T from './textures.js';
import * as D from './data.js';
import { rectPoly } from './geo.js';
import { blockOutline } from './solids.js';
import { detailed } from './divisions.js';
import { undrawn, num, posId } from './edits.js';

const side = (e) => (Math.abs(e.o[0]) > Math.abs(e.o[1]) ? (e.o[0] > 0 ? 'east' : 'west') : e.o[1] > 0 ? 'south' : 'north');

const WHITE = '#f1f0ec', SLATE = '#5a5f6d', DARK = '#262c36', ROOF = '#cbb9a3', GREY = '#878f95', STEEL = '#aab0b5';

// Detailed geometry, built only for divisions switched to detail.
export function buildBuildings(groups, env) {
  let solid, glass, mouch, res, solar, lattice, veil, scene;
  const mats = {};
  const begin = (div, part = div) => {
    if (!detailed(part)) return false;
    [solid, glass, mouch, res, solar, lattice, veil] = Array.from({ length: 7 }, () => new Batch()); scene = groups[div]; tag(undefined);
    return true;
  };
  const r = rng(42);
  const roofKit = (rect, y, n) => {
    for (let i = 0; i < n; i++) {
      const x = rect.x0 + 2 + r() * (rect.x1 - rect.x0 - 6), z = rect.z0 + 2 + r() * (rect.z1 - rect.z0 - 5);
      solid.box(x, y, z, x + 1.2 + r() * 3, y + 0.7 + r() * 1.2, z + 1 + r() * 2, r() > 0.5 ? '#9aa1a4' : '#b9b4aa');
    }
  };
  const parapet = (edges, y, h, col) => edges.forEach((e) => solid.slab(e, 0, e.len, y - 0.1, y + h, -0.35, 0.02, col));

  // ---- teaching blocks -----------------------------------------------------
  if (begin('teaching')) {
  for (const [id, b] of Object.entries(D.BLOCKS)) {
    const { outer, hole } = blockOutline(b);
    tag(`${id}/roof`); solid.flat(outer, b.top, ROOF, hole ? [hole] : []);
    const isOut = (e) => Math.min(...[[0, b.x0], [0, b.x1], [1, b.z0], [1, b.z1]].map(([k, v]) => Math.max(Math.abs(e.a[k] - v), Math.abs(e.b[k] - v)))) < 0.01;
    const edges = edgesOf(outer);
    if (hole) edges.push(...edgesOf(hole).map((e) => new Edge(e.b, e.a)));
    parapet(edges, b.top, 0.9, WHITE);
    const low = b.top < 20;
    const rows = low ? [[3.9, 9.55], [9.55, 15]] : b.floors.map((f, i) => [f, b.floors[i + 1] ?? b.top]);
    for (const e of edges) {
      const out = isOut(e), cap = !out && e.len < 19 && b.notch, wallId = `${id}/${out || cap ? 'facade' : 'patio'}-${side(e)}`;
      tag(wallId);
      solid.wall(e, b.base, b.top, out ? SLATE : cap ? WHITE : b.patio);
      if (cap) continue;
      if (!out) { // coloured patio walls, tall narrow windows
        for (const f of b.floors) for (let s = 1.5; s < e.len - 1.5; s += 2.7) glass.slab(e, s, s + 1, f + 0.7, f + 3.4, 0, 0.06, DARK);
        for (const f of b.floors.slice(1)) solid.slab(e, 0, e.len, f - 0.12, f + 0.08, 0, 0.12, '#e6e3dc');
        continue;
      }
      // loggia: one per block on the face the photos show
      const face = { b1: [1, 0], b2: [-1, 0], b3: [-1, 0], b4: [1, 0] }[id];
      const has = Math.round(e.o[0]) === face[0] && Math.round(e.o[1]) === face[1];
      const toS = e.t[1] > 0; // does s grow southwards?
      const lg = has ? (toS ? [e.len - 19, e.len - 5] : [5, 19]) : null;
      const ly = low ? [5.25, 13.6] : [9.55, 17.6];
      const hit = (s0, s1, y0, y1) => lg && s1 > lg[0] && s0 < lg[1] && y1 > ly[0] + 0.3 && y0 < ly[1] - 0.3;
      if (lg) {
        tag(`${id}/loggia`);
        solid.slab(e, lg[0], lg[1], ly[0], ly[1], 0, 0.05, b.loggia);
        solid.slab(e, lg[0], lg[0] + 0.25, ly[0], ly[1], 0, 1.25, b.loggia);
        solid.slab(e, lg[1] - 0.25, lg[1], ly[0], ly[1], 0, 1.25, b.loggia);
        solid.slab(e, lg[0], lg[1], ly[1] - 0.25, ly[1], 0, 1.25, b.loggia);
        solid.slab(e, lg[0], lg[1], ly[0] - 0.3, ly[0], 0, 1.4, WHITE);
        glass.slab(e, lg[0] + 1.5, lg[1] - 1.5, ly[0] + 0.3, ly[1] - 2.8, 0.05, 0.12, '#33465a');
        veil.slab(e, lg[0] + 0.3, lg[1] - 0.3, ly[0], ly[0] + 1.05, 1.2, 1.24, '#bcd3da');
        solid.slab(e, lg[0], lg[1], ly[0] + 5, ly[0] + 5.12, 0.4, 2.6, '#333b46');
        tag(wallId);
      }
      if (low) for (let s = 2; s < e.len - 3; s += 4.2) glass.slab(e, s, s + 1.9, 0.1, 3.7, 0, 0.05, DARK);
      for (const [y0, y1] of rows) {
        const cut = hit(0, e.len, y0, y1);
        const spans = cut ? [[-1.2, lg[0]], [lg[1], e.len + 1.2]] : [[-1.2, e.len + 1.2]];
        for (const [p, q] of spans) {
          solid.slab(e, p, q, y0 - 0.16, y0 + 0.16, 0, 1.3, WHITE);
          solid.slab(e, p, q, y1 - 0.2, y1 + 0.16, 0, 1.3, WHITE);
        }
        for (let s = 1; s < e.len - 1.5; s += 2.9) if (!hit(s, s + 1, y0, y1)) glass.slab(e, s, s + 0.9, y0 + 0.5, y0 + 3.6, 0, 0.05, DARK);
        for (let s = -1; s < e.len + 0.8;) { // irregular vertical fins
          const w = r() < 0.16 ? 0.95 : 0.2;
          if (!hit(s, s + w, y0, y1)) solid.slab(e, s, s + w, y0, y1, 0.8, 1.2, WHITE);
          s += w + 0.75 + r() * 0.75;
        }
      }
    }
    // photovoltaic pergolas above the inner part of the north and east wings
    const w = D.WING, y = b.top + 2.6;
    tag(`${id}/solar-roof`); solar.box(b.x0 + 13, y, b.z0 + 6, b.x1 - 4, y + 0.15, b.z0 + w + 3, '#ffffff');
    solar.box(b.x1 - w - 3, y, b.z0 + w + 3, b.x1 - 6, y + 0.15, b.z1 - w - 6, '#ffffff');
    for (let x = b.x0 + 14; x < b.x1 - 4; x += 7) for (const z of [b.z0 + 7, b.z0 + 16]) solid.box(x, b.top, z, x + 0.2, y, z + 0.2, STEEL);
    for (let z = b.z0 + 24; z < b.z1 - 24; z += 7) for (const x of [b.x1 - 17, b.x1 - 7]) solid.box(x, b.top, z, x + 0.2, y, z + 0.2, STEEL);
    tag(`${id}/roof-units`); roofKit({ x0: b.x0, x1: b.x0 + w, z0: b.z0, z1: b.z0 + (b.notch ? 40 : 70) }, b.top, 12);
    roofKit({ x0: b.x0 + 27, x1: b.x1, z0: b.z1 - w, z1: b.z1 }, b.top, 12);
  }

  // lecture theatre in the B1 patio: faceted blue-glass cap
  {
    tag('amphi'); const { c, r: R, h } = D.DOME, n = 24;
    const ring = (rad, y) => Array.from({ length: n }, (_, i) => { const a = (-i / n) * Math.PI * 2; return [c[0] + Math.cos(a) * rad, y, c[1] + Math.sin(a) * rad]; });
    const rings = [ring(R, 0), ring(R, h - 2.2), ring(R * 0.72, h - 0.7), ring(R * 0.4, h - 0.1), ring(0.01, h)];
    rings.slice(1).forEach((hi, k) => { const lo = rings[k]; for (let i = 0; i < n; i++) { const j = (i + 1) % n; (k ? glass : solid).quad(lo[i], lo[j], hi[j], hi[i], k ? ['#3f9bc0', '#55b4d2', '#7ccbe0'][k - 1] : WHITE); } });
  }

  end(); }

  if (begin('teaching', 'stairs')) {
  // ---- footbridges over the cardo: two decks each (photos) -------------------
  for (const z of [D.STAIR.z0 - 5, D.BLOCKS.b3.z0 + 14]) {
    const x0 = D.CARDO.x0, x1 = D.CARDO.x1, id = z > D.STAIR.z0 - 6 ? 'bridge-south' : 'bridge-north'; tag(id);
    for (const y of [9.55, 13.85]) {
      solid.box(x0, y - 0.5, z - 2, x1, y, z + 2, WHITE);
      for (const s of [-2, 1.95]) {
        veil.box(x0, y, z + s, x1, y + 2.9, z + s + 0.05, '#a9c6cf');
        for (let x = x0 + 1.5; x < x1; x += 2.6) solid.box(x, y, z + s - 0.03, x + 0.12, y + 2.9, z + s + 0.08, WHITE);
      }
      const S = new Edge([x0, z + 2.1], [x1, z + 2.1]), N = new Edge([x1, z - 2.1], [x0, z - 2.1]);
      for (const e of [S, N]) mouch.slab(e, 0, e.len, y + 2.9, y + 4.2, -0.05, 0.05, '#ffffff');
      solid.box(x0, y + 4.1, z - 2, x1, y + 4.25, z + 2, WHITE);
      if (z > D.STAIR.z0 - 6 && !undrawn(`${id}/sign`)) { // lettering seen from the street
        const m = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.25), new THREE.MeshLambertMaterial({ map: T.signTex() }));
        m.position.set(x0 + 4, y + 3.55, z + 2.2); m.userData.id = `${id}/sign`; scene.add(m);
      }
    }
  }
  // ---- grand stairs with central cascade --------------------------------------
  {
    const { x0, x1 } = D.CARDO, { z0, z1 } = D.STAIR, n = 33, m0 = x0 + 6.6, m1 = x1 - 6.6;
    tag('stairs/steps');
    for (let i = 0; i < n; i++) {
      const za = z1 - ((i + 1) * (z1 - z0)) / n, y = ((i + 1) * 5.25) / n;
      for (const [a, b] of [[x0, m0], [m1, x1]]) solid.box(a, 0, za, b, y, za + (z1 - z0) / n, i % 2 ? '#8b8f97' : '#969aa2');
    }
    tag('stairs/cascade');
    for (let i = 0; i < 4; i++) {
      const a = z1 - i * 3.25;
      solid.box(m0, 0, a - 3.25, m1, 0.6 + i * 1.5, a, '#1d2026');
      glass.box(m0 + 0.4, 0.6 + i * 1.5, a - 3, m1 - 0.4, 0.68 + i * 1.5, a - 0.2, '#4d8fa8');
      if (i) veil.box(m0 + 0.6, i * 1.5 - 0.8, a + 0.02, m1 - 0.6, 0.6 + i * 1.5, a + 0.06, '#d7eef5');
    }
    tag('stairs/railings'); for (const x of [m0, m1]) for (let i = 0; i < 8; i++) veil.box(x - 0.03, (i * 5.25) / 8, z1 - ((i + 1) * 13) / 8, x + 0.03, ((i + 1) * 5.25) / 8 + 1.1, z1 - (i * 13) / 8, '#cfe3e6');
    tag('upper-street'); lattice.quad([x0, 5.25, z0], [x1, 5.25, z0], [x1, 5.25, D.BLOCKS.b3.z0], [x0, 5.25, D.BLOCKS.b3.z0], '#ffffff');
  }

  end(); }

  // ---- helpers for the big southern volumes -------------------------------------
  const vol = (rc, y1, wall, roof = GREY, y0 = -1) => { solid.box(rc.x0, y0, rc.z0, rc.x1, y1, rc.z1, wall, roof); parapet(edgesOf(rectPoly(rc)), y1, 0.6, WHITE); };
  const saw = (x0, x1, z0, z1, y, n, mat = solid, h = 1.5) => { // north-light sheds
    const d = (z1 - z0) / n;
    for (let i = 0; i < n; i++) {
      const a = z0 + i * d, b = a + d * 0.86;
      mat.quad([x0, y, b], [x1, y, b], [x1, y + h, a], [x0, y + h, a], mat === solid ? '#768089' : '#54786a');
      solid.quad([x1, y, a], [x0, y, a], [x0, y + h, a], [x1, y + h, a], '#5f6f78');
      solid.tri([x0, y, a], [x0, y, b], [x0, y + h, a], WHITE); solid.tri([x1, y, b], [x1, y, a], [x1, y + h, a], WHITE);
    }
  };
  const curtain = (e, y0, y1, s0 = 0, s1 = e.len) => {
    glass.slab(e, s0, s1, y0, y1, 0, 0.08, '#3c5262');
    for (let s = s0; s <= s1 - 0.1; s += 2.4) solid.slab(e, s, s + 0.12, y0, y1, 0, 0.28, WHITE);
    solid.slab(e, s0, s1, (y0 + y1) / 2, (y0 + y1) / 2 + 0.12, 0, 0.2, WHITE);
  };
  const face = (rc) => { const [a, b, c, d] = rectPoly(rc); return { S: new Edge(d, c), N: new Edge(b, a), E: new Edge(c, b), W: new Edge(a, d) }; };

  const H = D.HALL, zm = (H.z0 + H.z1) / 2;
  if (begin('sport')) {
  // sports hall
  tag('sports-hall'); vol(H, 13, WHITE); const hf = face(H);
  curtain(hf.W, 0.3, 6); curtain(hf.N, 0.3, 9, 6, 46); curtain(hf.S, 0, 9, 6, 46);
  solid.slab(hf.W, 0, hf.W.len, 7, 7.4, 0, 1.4, WHITE);
  saw(H.x0 + 9, H.x1 - 5, H.z0 + 12, zm - 9, 13, 11); saw(H.x0 + 9, H.x1 - 5, zm + 12, H.z1 - 8, 13, 11);
  roofKit({ x0: H.x0 + 3, x1: H.x1 - 4, z0: zm - 8, z1: zm + 10 }, 13, 18);

  end(); }

  if (begin('sport', 'stadium')) {
  // stands: seats step down towards the pitch, centre bay is open
  const seat = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.45, 0.42), new THREE.MeshLambertMaterial(), 6000), seatIds = [];
  let ns = 0; const M = new THREE.Matrix4(), colr = ['#d3402f', '#2d5fae', '#2f9e4c'].map((c) => new THREE.Color(c));
  const Q = D.PITCH;
  const stand = ({ eid, back, front, top, s, rows, lip, end, step, rowTop, bays }) => {
    const X = (a, b) => [Math.min(a, b), Math.max(a, b)];
    for (const [j, [z0, z1]] of bays.entries()) {
      const id = `${eid}-${j ? 's' : 'n'}`; tag(id);
      for (let i = 0; i < rows; i++) {
        const [a, b] = X(lip + step * i, lip + step * (i + 1)), y = rowTop(i);
        solid.box(a, 0, z0, b, y, z1, '#c9c2b6');
        for (let z = z0 + 0.8; z < z1 - 0.6; z += 0.62) {
          if (Math.abs(z - (z0 + z1) / 2) < 0.9 || i === 9 || ns >= 6000) continue;
          const tint = colr[r() < 0.42 ? 1 : r() < 0.6 ? 0 : 2]; if (undrawn(`${id}/seats`)) continue;
          M.setPosition((a + b) / 2, y + 0.22, z); seat.setMatrixAt(ns, M);
          seatIds.push(`${id}/seats`); seat.setColorAt(ns++, tint);
        }
      }
      const [w0, w1] = X(back, end);
      for (const z of [z0 - 0.5, z1]) { // raked white cheeks
        const f = (x) => (s > 0 ? x : x);
        solid.box(w0, 0, z, w1, 1.2, z + 0.5, WHITE);
        for (const [zz, dir] of [[z, -1], [z + 0.5, 1]]) {
          const p = [[f(back), 0, zz], [end, 0, zz], [end, 1.6, zz], [lip, top + 0.4, zz], [back, top + 0.4, zz]];
          for (let i = 1; i < 4; i++) (s * dir > 0) ? solid.tri(p[0], p[i], p[i + 1], WHITE) : solid.tri(p[0], p[i + 1], p[i], WHITE);
        }
      }
    }
    const [a, b] = X(back, lip);
    tag(`${eid}-top`); solid.box(a, top - 0.8, Q.z0 - 6, b, top, Q.z1 + 11, WHITE);
    tag(`${eid}-centre`); solid.box(a, 0, zm - 10, b, 3.4, zm + 10, '#b9b2a6');
    const g = new Edge(s > 0 ? [lip, zm - 10] : [lip, zm + 10], s > 0 ? [lip, zm + 10] : [lip, zm - 10]);
    const gx = lip - s * 3; glass.box(gx - 0.05, 3.4, zm - 10, gx + 0.05, top - 0.8, zm + 10, '#2f3f4c'); void g;
  };
  D.STANDS.forEach(stand);
  seat.count = ns; seat.userData.ids = seatIds; seat.receiveShadow = true; scene.add(seat);
  tag('stadium-wall-n'); solid.box(H.x1, 0, Q.z0 - 3, Q.x1 - 14, 2.6, Q.z0 - 2.4, WHITE); // opening = pitch entrance
  tag('stadium-wall-s'); solid.box(H.x1, 0, Q.z1 + 4, D.EASTWING.x0, 2.6, Q.z1 + 4.6, WHITE);
  // goals and floodlights
  const gx = (Q.x0 + Q.x1) / 2;
  for (const [z, d] of [[Q.z0 + 0.3, -2], [Q.z1 - 0.3, 2]]) {
    tag(d < 0 ? 'goal-n' : 'goal-s');
    for (const x of [gx - 3.66, gx + 3.6]) solid.box(x, 0, z - 0.06, x + 0.12, 2.44, z + 0.06, '#ffffff');
    solid.box(gx - 3.66, 2.38, z - 0.06, gx + 3.72, 2.5, z + 0.06, '#ffffff');
    veil.box(gx - 3.66, 0, Math.min(z, z + d), gx + 3.7, 2.4, Math.max(z, z + d), '#f4f4f4');
  }
  for (const x of [Q.x0 + 4, Q.x1 - 4]) for (const z of [Q.z0 - 5, Q.z1 + 7]) { tag(`floodlight-${z < zm ? 'n' : 's'}${x < gx ? 'w' : 'e'}`); solid.box(x, 0, z, x + 0.5, 26, z + 0.5, '#4a4f55'); solid.box(x - 1.8, 24, z - 0.2, x + 2.3, 27, z + 0.3, '#2c3036'); }

  end(); }

  if (begin('sport')) {
  // garden wing
  const W = D.EASTWING; tag('garden-wing'); vol(W, 8, WHITE); curtain(face(W).E, 0.2, 6.5, 2, face(W).E.len - 2); curtain(face(W).N, 0.2, 6.5, 2, 20);
  saw(W.x0 + 9, W.x1 - 3, W.z0 + 10, W.z0 + 36, 8, 7); saw(W.x0 + 9, W.x1 - 3, W.z1 - 34, W.z1 - 18, 8, 5);
  end(); }

  if (begin('agora', 'preau')) {
  const C = D.PREAU; tag('preau/roof');
  for (const z of [C.z0, C.z1 - 3]) solid.box(C.x0, 9.2, z, C.x1 + 4, 10, z + 3, WHITE);
  for (const x of [C.x0, C.x1 + 1]) solid.box(x, 9.2, C.z0, x + 3, 10, C.z1, WHITE);
  { const n = 12, d = (C.x1 - C.x0 - 2) / n; for (let i = 0; i < n; i++) { const a = C.x0 + 3 + i * d; veil.quad([a, 9.4, C.z1 - 3], [a + d / 2, 11, C.z1 - 3], [a + d / 2, 11, C.z0 + 3], [a, 9.4, C.z0 + 3], '#5f9484'); veil.quad([a + d / 2, 11, C.z1 - 3], [a + d, 9.4, C.z1 - 3], [a + d, 9.4, C.z0 + 3], [a + d / 2, 11, C.z0 + 3], '#4b7d6f'); solid.box(a - 0.08, 9.1, C.z0 + 3, a + 0.08, 9.4, C.z1 - 3, WHITE); } }
  tag('preau/columns'); for (let x = C.x0 + 4; x < C.x1 + 2; x += 10) for (const z of [C.z0 + 1.2, C.z1 - 1.8]) solid.box(x, -1, z, x + 0.5, 9.2, z + 0.5, WHITE);

  end(); }

  if (begin('agora')) {
  // agora complex
  const G = D.COMPLEX, za = G.z0 + 29, zb = G.z0 + 71, xm = G.x0 + 87;
  tag('library'); vol(D.LIBRARY, 11, WHITE); tag('services'); vol(D.SERVICES, 11, WHITE); tag('agora-west'); vol({ x0: G.x0, x1: xm, z0: za, z1: zb }, 13, WHITE); tag('agora-east'); vol({ x0: xm, x1: G.x1, z0: za, z1: G.z1 }, 12, WHITE);
  const A = { x0: D.TOWER.x1, x1: xm, z0: zb, z1: G.z1 };
  tag('agora-south'); solid.box(A.x0, -1, A.z0, A.x1, 13, A.z1, WHITE, GREY);
  solid.quad([A.x0, 13.1, A.z1 + 2], [A.x1, 13.1, A.z1 + 2], [A.x1, 16, A.z0], [A.x0, 16, A.z0], '#66727b');
  for (let x = A.x0 + 1; x < A.x1; x += 2.6) solid.box(x, 13, A.z0, x + 0.12, 13.35, A.z1, '#7d8992');
  solid.quad([A.x1, 13, A.z0], [A.x0, 13, A.z0], [A.x0, 16, A.z0], [A.x1, 16, A.z0], WHITE);
  solid.tri([A.x1, 13, A.z1 + 2], [A.x1, 13, A.z0], [A.x1, 16, A.z0], WHITE); solid.tri([A.x0, 13, A.z0], [A.x0, 13, A.z1 + 2], [A.x0, 16, A.z0], WHITE);
  const Gf = face(G);
  tag('agora/facade-north'); curtain(Gf.N, 0.3, 4.6, 6, 118); mouch.slab(Gf.N, 0, Gf.N.len, 5.2, 11, 0, 0.35, '#ffffff');
  tag('agora/facade-west'); curtain(Gf.W, 0.3, 4.6, 2, 70); mouch.slab(Gf.W, 0, 29, 5.2, 11, 0, 0.35, '#ffffff'); curtain(Gf.W, 5.2, 11.5, 30, 70);
  tag('agora-south'); curtain(face(A).S, 0.3, 11.5); tag('agora/facade-east'); curtain(Gf.E, 0.5, 8.5, 6, 80);
  tag('agora/facade-south'); mouch.slab(new Edge([xm, G.z1], [G.x1, G.z1]), 0, G.x1 - xm, 0.2, 12, 0, 0.3, '#ffffff');
  tag('agora/roof'); saw(G.x0 + 16, G.x0 + 50, G.z0 + 9, G.z0 + 20, 11, 4); saw(G.x0 + 18, G.x0 + 62, za + 8, zb - 9, 13, 8); saw(xm + 7, G.x1 - 12, zb + 10, G.z1 - 22, 12, 7);
  lattice.box(xm - 13, 13.05, za + 1, xm - 4, 13.1, zb - 1, '#dddddd');
  solid.box(G.x1 - 36, 11, G.z0 + 9, G.x1 - 8, 12.6, G.z0 + 21, '#e9e6df'); solid.box(G.x0 + 58, 11.02, G.z0 + 9, G.x0 + 82, 11.06, G.z0 + 22, '#22282f');
  roofKit({ x0: G.x0 + 4, x1: G.x0 + 74, z0: za + 1, z1: za + 8 }, 13, 9); roofKit({ x0: xm + 2, x1: G.x1 - 3, z0: za + 3, z1: zb + 8 }, 12, 16);

  // landmark tower: perforated west wall, glazed north/south, leaning east side
  {
    tag('tower'); const t = D.TOWER, a = t.x0, b = t.x1, f = b + t.foot, y = t.top, z0 = t.z0, z1 = t.z1 - 2;
    const We = new Edge([a, z0], [a, z1]);
    solid.wall(We, 0, y, WHITE); mouch.slab(We, 1, We.len - 1, 5, y - 1, 0, 0.3, '#ffffff'); curtain(We, 0.2, 4.5);
    glass.quad([a, 0, z1], [f, 0, z1], [b, y, z1], [a, y, z1], '#3a4c5a'); glass.quad([f, 0, z0], [a, 0, z0], [a, y, z0], [b, y, z0], '#3a4c5a');
    solid.quad([f, 0, z1], [f, 0, z0], [b, y, z0], [b, y, z1], WHITE);
    glass.quad([f - 5.5 + 0.1, 11.2, z1 - 14], [f - 5.5 + 0.1, 11.2, z0 + 14], [b + 4.1, 22, z0 + 14], [b + 4.1, 22, z1 - 14], '#3a4c5a');
    for (let k = 1; k < 7; k++) { const h = (k * y) / 7, xe = f - (t.foot * h) / y; solid.box(a, h - 0.12, z1, xe, h + 0.12, z1 + 0.18, WHITE); solid.box(a, h - 0.12, z0 - 0.18, xe, h + 0.12, z0, WHITE); }
    solid.box(a, y, z0, b, y + 0.05, z1, GREY); parapet(edgesOf(rectPoly({ x0: a, x1: b, z0, z1 })), y, 0.9, WHITE);
    roofKit({ x0: a, x1: b, z0, z1 }, y, 9);
  }

  end(); }

  if (begin('edges')) {
  // pavilions
  const K = D.CLUB, yk = D.terrain(K.z0); tag('club'); vol(K, 7, SLATE, GREY); Object.values(face(K)).forEach((e) => { for (let s = 0.5; s < e.len; s += 1.5) solid.slab(e, s, s + 0.2, 0.2, 7, 0.5, 0.8, WHITE); glass.slab(e, 1, e.len - 1, 0.4, 5.6, 0, 0.06, DARK); });
  tag('club/solar-roof'); solar.box(K.x0 + 3, 8, K.z0 + 3, K.x1 - 3, 8.15, K.z1 - 3, '#ffffff'); void yk;
  const I = D.INCUB, yi = D.terrain((I.z0 + I.z1) / 2); tag('incub'); vol(I, yi + 4.6, '#d9c7ae', '#bfa88d'); Object.values(face(I)).forEach((e) => glass.slab(e, 2, e.len - 2, yi + 0.4, yi + 3.4, 0, 0.06, DARK));
  tag('incub/roof-units'); for (const f of [0, 1]) for (let x = I.x0 + 1; x < I.x1; x += 2) solid.box(x, yi + 4.7, f ? I.z1 - 5 : I.z0 + 1, x + 1.6, yi + 5.1, f ? I.z1 - 1 : I.z0 + 5, WHITE);

  end(); }

  // ---- extruded buildings -------------------------------------------------------
  for (const [div, part] of [['residences', 'residences'], ['edges', 'edges'], ['edges', 'west']]) if (begin(div, part)) {
  for (const e of D.EXTRUDED) {
    if ((e.kind === 'res' ? 'residences' : e.id === 'west' ? 'west' : 'edges') !== part) continue;
    tag(e.eid ?? e.id);
    if (e.id?.startsWith('gate')) { // canopy on posts: people and cars pass under
      const y = Math.min(...e.poly.map((p) => D.terrain(p[1]))), t = y + e.h, ed = edgesOf(e.poly);
      solid.flat(e.poly, t, GREY); solid.flat(e.poly, t - 1.6, '#dcd8cf');
      for (const k of ed) { solid.wall(k, t - 1.6, t, WHITE); mouch.slab(k, 0.5, k.len - 0.5, t - 1.4, t - 0.2, 0, 0.08, '#ffffff'); for (let q = 0.6; q < k.len; q += k.len - 1.4) solid.slab(k, q, q + 0.45, y - 1, t - 1.6, -0.6, -0.15, SLATE); }
      continue;
    }
    const y0 = Math.min(...e.poly.map((p) => D.terrain(p[1]))), y1 = y0 + e.h, ed = edgesOf(e.poly);
    solid.flat(e.poly, y1, e.kind === 'res' ? (e.white ? '#e6d9c6' : '#8f8d85') : e.kind === 'office' ? '#d9a48d' : '#b9b2a6');
    parapet(ed, y1, 0.8, WHITE);
    for (const k of ed) {
      if (e.kind === 'res') { // y measured from the foot so windows line up with floors
        const A_ = k.a, B_ = k.b, n = Math.max(1, Math.round(k.len / 3.3)) * 3.3;
        res.quad([A_[0], y0 - 1, A_[1]], [B_[0], y0 - 1, B_[1]], [B_[0], y1, B_[1]], [A_[0], y1, A_[1]], e.white ? '#f4f1ea' : '#e3e2de', [[0, -1], [n, -1], [n, e.h], [0, e.h]]);
        for (let s = 13; s < k.len - 5; s += 26) { solid.slab(k, s, s + 3.4, y0, y1 + 0.4, 0, 0.35, '#5d6b7c'); for (let f = 0; f < 5; f++) glass.slab(k, s + 0.8, s + 2.6, y0 + 0.8 + f * 3.3, y0 + 2.6 + f * 3.3, 0.35, 0.4, DARK); }
      } else {
        solid.wall(k, y0 - 1.5, y1, e.kind === 'office' ? '#e9e2d6' : '#ddd6ca');
        for (let f = 0; f < Math.floor(e.h / 3.8); f++) for (let s = 1.2; s < k.len - 2.2; s += 3.2) glass.slab(k, s, s + 1.8, y0 + 1 + f * 3.8, y0 + 3 + f * 3.8, 0, 0.06, DARK);
      }
    }
    if (e.kind === 'office') { const c = ed[0].at(ed[0].len / 2, -24); solid.box(c[0] - 7, y1, c[1] - 15, c[0] + 7, y1 + 1.8, c[1] + 15, '#8b9298'); }
  }
  end(); }
  if (begin('context')) {
  for (const e of D.CONTEXT) {
    const y = D.terrain(e.poly[0][1]), i = r(); tag(e.eid); solid.flat(e.poly, y + e.h, '#ded8cc');
    edgesOf(e.poly).forEach((k) => res.quad([k.a[0], y - 3, k.a[1]], [k.b[0], y - 3, k.b[1]], [k.b[0], y + e.h, k.b[1]], [k.a[0], y + e.h, k.a[1]], i > 0.7 ? '#e6d3c4' : '#e4e0d8', [[0, -3], [k.len, -3], [k.len, e.h], [0, e.h]]));
  }

  end(); }

  if (begin('edges')) {
  // ---- solar carports ---------------------------------------------------------------
  for (const [k, [a, b]] of D.CARPORTS.entries()) {
    tag(`carport-${num(k)}`);
    const e = new Edge(a, b), y = D.terrain((a[1] + b[1]) / 2);
    const n = Math.ceil(e.len / 12);
    for (let i = 0; i < n; i++) {
      const s0 = (i * e.len) / n, s1 = ((i + 1) * e.len) / n, yy = D.terrain(e.at((s0 + s1) / 2)[1]) + 2.7;
      const p = (s, d, h) => { const q = e.at(s, d); return [q[0], yy + h, q[1]]; };
      solar.quad(p(s0, 2.8, 0), p(s1, 2.8, 0), p(s1, -2.8, 0.5), p(s0, -2.8, 0.5), '#ffffff'); solar.quad(p(s1, 2.8, -0.08), p(s0, 2.8, -0.08), p(s0, -2.8, 0.42), p(s1, -2.8, 0.42), '#888888');
      const q = e.at(s0 + 0.5, 0); solid.box(q[0] - 0.1, yy - 3, q[1] - 0.1, q[0] + 0.1, yy + 0.2, q[1] + 0.1, WHITE);
    } void y;
  }

  end(); }

  if (begin('landscape')) {
  // ---- open-air theatre ----------------------------------------------------------------
  {
    tag('theatre');
    const { c, r0, r1, a0, a1 } = D.THEATRE, rows = 10, n = 36, dr = (r1 - r0) / rows, pt = (a, R, y) => [c[0] + Math.cos(a) * R, y, c[1] + Math.sin(a) * R];
    for (let i = 0; i < rows; i++) for (let k = 0; k < n; k++) {
      const p = a0 + ((a1 - a0) * k) / n, q = a0 + ((a1 - a0) * (k + 1)) / n, A0 = r0 + i * dr, y = 0.42 * (i + 1), col = k % 6 === 0 ? '#d8d2c6' : '#f0ece3';
      solid.quad(pt(p, A0, y), pt(p, A0 + dr, y), pt(q, A0 + dr, y), pt(q, A0, y), col); // tread
      solid.quad(pt(p, A0, y - 0.42), pt(p, A0, y), pt(q, A0, y), pt(q, A0, y - 0.42), '#dcd6ca'); // riser
      if (i === rows - 1) solid.quad(pt(q, r1, 0), pt(q, r1, y), pt(p, r1, y), pt(p, r1, 0), '#cfc9bd');
      if (k === 0) solid.quad(pt(p, A0, 0), pt(p, A0 + dr, 0), pt(p, A0 + dr, y), pt(p, A0, y), WHITE);
      if (k === n - 1) solid.quad(pt(q, A0 + dr, 0), pt(q, A0, 0), pt(q, A0, y), pt(q, A0 + dr, y), WHITE);
    }
  }
  // playground shade canopies, lamps, benches, flags
  for (const [i, p] of D.PLAYGROUNDS.entries()) {
    tag(`playground-${num(i)}/shade`);
    const m = [0, 1].map((k) => (p[0][k] + p[1][k] + p[2][k]) / 3), y = D.terrain(m[1]);
    solid.box(m[0] - 3, y + 2.8, m[1] - 2, m[0] + 3, y + 2.95, m[1] + 2, WHITE);
    for (const sx of [-2.6, 2.5]) solid.box(m[0] + sx, y - 0.5, m[1], m[0] + sx + 0.12, y + 2.8, m[1] + 0.12, STEEL);
  }
  const lamp = (x, z) => { tag(posId('lamp', x, z)); const y = D.groundAt(x, z); solid.box(x - 0.07, y, z - 0.07, x + 0.07, y + 4.4, z + 0.07, '#4a5160'); solid.box(x - 0.3, y + 4.4, z - 0.3, x + 0.3, y + 4.9, z + 0.3, '#e9e6d8'); };
  const bench = (x, z) => { tag(posId('bench', x, z)); const y = D.groundAt(x, z); solid.box(x - 0.25, y + 0.38, z - 0.9, x + 0.25, y + 0.46, z + 0.9, '#d9902f'); solid.box(x - 0.2, y, z - 0.8, x + 0.2, y + 0.38, z - 0.72, '#23272d'); solid.box(x - 0.2, y, z + 0.72, x + 0.2, y + 0.38, z + 0.8, '#23272d'); };
  const cols = ['#23a39a', '#e07b28', '#3457b1', '#2f9e4c', '#5a3f94'];
  for (let i = 0, z = D.NORTH_FACE + 14; z < D.BLOCKS.b1.z1; z += 12, i++) for (const x of [D.CARDO.x0 + 5, D.CARDO.x1 - 5]) { lamp(x, z); tag(posId('banner', x, z)); solid.box(x + 0.1, 2.6, z, x + 0.9, 3.9, z + 0.05, cols[i % 5]); bench(x < 70 ? x - 1.4 : x + 1.4, z + 5); }
  for (let x = D.PROMENADE.x0 + 8; x < D.PROMENADE.x1; x += 22) for (const z of [D.PROMENADE.z0 + 5, D.PROMENADE.z1 - 5]) lamp(x, z);

  end(); }

  function end() {
  const lam = (o = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, ...o });
  const add = (b, m, cast = true) => { if (!b.p.length) return; const g = new THREE.Mesh(b.geometry(), m); g.castShadow = cast; g.receiveShadow = true; g.matrixAutoUpdate = false; scene.add(g); return g; };
  mats.solid ??= lam({ side: THREE.DoubleSide }); mats.res ??= lam({ map: T.resTex() }); mats.mouch ??= lam({ map: T.mouchTex() }); mats.solar ??= lam({ map: T.solarTex() }); mats.lattice ??= lam({ map: T.latticeTex() });
  add(solid, mats.solid);
  add(res, mats.res); add(mouch, mats.mouch); add(solar, mats.solar);
  add(lattice, mats.lattice, false);
  add(glass, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.35, envMap: env, envMapIntensity: 0.9, side: THREE.DoubleSide }), false);
  const v = add(veil, new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }), false);
  if (v) v.renderOrder = 5;
  }
}

