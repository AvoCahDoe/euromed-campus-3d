import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as D from '../src/data.js';
import { ll2m, m2ll, px2m, m2px, bearing, inPoly, rectPoly } from '../src/geo.js';
import { Nav } from '../src/nav.js';
import { search } from '../src/search.js';

const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m}: ${a} vs ${b} (±${tol})`);
const door = (p) => p.door ?? p.at;
const osm = JSON.parse(fs.readFileSync(new URL('../src/osm.json', import.meta.url)));
const B = D.BLOCKS, outline = (b) => b.notch ? [[b.x0, b.z0], [b.x1, b.z0], [b.x1, b.z1], [b.x0 + 25.7, b.z1], [b.x0 + 25.7, b.z1 - 18], [b.x1 - 18, b.z1 - 18], [b.x1 - 18, b.z0 + 18], [b.x0 + 18, b.z0 + 18], [b.x0 + 18, b.z0 + 42.6], [b.x0, b.z0 + 42.6]] : rectPoly(b);
const solids = [...Object.values(B).map((b) => ({ poly: outline(b) })), ...['HALL', 'COMPLEX', 'EASTWING', 'CLUB', 'INCUB'].map((k) => ({ poly: rectPoly(D[k]) })), ...D.EXTRUDED.filter((e) => !e.id?.startsWith('gate')).map((e) => ({ poly: e.poly }))];
const nav = new Nav(solids, D.PAVED, [...D.ROADS, ...osm.map((o) => ({ w: o.w, line: o.p.map(px2m) }))]);

test('GPS conversion round-trips to < 1 cm', () => {
  for (const p of [[0, 0], [-500, 200], [300, -300]]) { const q = ll2m(...m2ll(p)); assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.01); const r = px2m(m2px(p)); assert.ok(Math.hypot(p[0] - r[0], p[1] - r[1]) < 1e-6); }
});
test('GPS lands on known OSM features', () => {
  // OSM university node and the roundabout at the south-east corner
  assert.ok(inPoly(ll2m(34.0442138, -5.0649046), D.CAMPUS));
  const r = m2px(ll2m(34.04304, -5.06312)); near(r[0], 1822, 25, 'roundabout x'); near(r[1], 1148, 25, 'roundabout y');
});
test('scale: 100 m on the ground is 100 units', () => {
  const a = ll2m(34.044, -5.066), b = ll2m(34.0449, -5.066); near(Math.hypot(a[0] - b[0], a[1] - b[1]), 99.8, 0.6, '0.0009° latitude');
});
test('compass: moving north has bearing 0, east 90', () => {
  const o = ll2m(34.044, -5.066), n = ll2m(34.045, -5.066), e = ll2m(34.044, -5.065);
  near((bearing(n[0] - o[0], n[1] - o[1]) + 180) % 360, 180, 0.1, 'north'); near(bearing(e[0] - o[0], e[1] - o[1]), 90, 0.1, 'east');
});
test('dimensions match references', () => {
  near(D.PITCH.x1 - D.PITCH.x0, 68, 1.5, 'pitch width'); near(D.PITCH.z1 - D.PITCH.z0, 105, 2, 'pitch length');
  for (const k in D.TRACED) { const c = (r) => [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2], [a, b] = [c(D.TRACED[k]), c(B[k])]; assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 2, k); }
  assert.deepEqual([D.LEVELS.low[1], D.LEVELS.low[2], D.LEVELS.lowTop], [5.25, 9.55, 15]); // report p.20
});
test('teaching blocks do not overlap', () => { assert.ok(B.b1.x1 < B.b2.x0 && B.b3.z1 < B.b1.z0); });
test('terrain is continuous, stairs climb 5.25 m', () => {
  for (let z = -890; z < 890; z++) assert.ok(Math.abs(D.terrain(z) - D.terrain(z + 1)) < 0.3);
  const x = (D.CARDO.x0 + D.CARDO.x1) / 2; near(D.groundAt(x, D.STAIR.z1 + 0.1), 0, 0.05, 'bottom'); near(D.groundAt(x, D.STAIR.z0 - 0.1), 5.25, 0.01, 'top');
});
test('place ids are unique and texts complete', () => {
  assert.equal(new Set(D.PLACES.map((p) => p.id)).size, D.PLACES.length);
  for (const p of D.PLACES) for (const k of ['fr', 'en', 'dfr', 'den', 'kw']) assert.ok(p[k], `${p.id}.${k}`);
});
test('every place is reachable from the main entrance, never through a wall', () => {
  const from = door(D.PLACES.find((p) => p.id === 'gate_s'));
  for (const p of D.PLACES) {
    const r = nav.route(from, door(p)); assert.ok(r, `no route to ${p.id}`);
    const end = r.points.at(-1), d = Math.hypot(end[0] - door(p)[0], end[1] - door(p)[1]);
    assert.ok(d < (p.cat === 'home' ? 20 : 8), `${p.id} ends ${d.toFixed(1)} m away`);
    for (let i = 1; i < r.points.length; i++) for (let t = 0; t <= 1; t += 0.1) { const q = [0, 1].map((k) => r.points[i - 1][k] + (r.points[i][k] - r.points[i - 1][k]) * t); assert.ok(!solids.some((s) => inPoly(q, s.poly)), `${p.id} crosses a building`); }
  }
});
test('step-free routing avoids the grand stairs', () => {
  const a = [(D.CARDO.x0 + D.CARDO.x1) / 2, D.STAIR.z1 + 8], b = door(D.PLACES.find((p) => p.id === 'b3'));
  const s = nav.route(a, b), f = nav.route(a, b, { noStairs: true });
  assert.ok(s.stairs && f && !f.stairs && f.length > s.length);
});
test('search handles accents, typos, languages', () => {
  const top = (q) => search(q)[0]?.id;
  assert.equal(top('b2'), 'b2'); assert.equal(top('piscine'), 'sport'); assert.equal(top('pool'), 'sport'); assert.equal(top('theatre'), 'theatre'); assert.equal(top('théâtre'), 'theatre');
  assert.equal(top('pisine'), 'sport'); assert.equal(top('مسبح'), 'sport'); assert.equal(search('residence').length, 7); assert.equal(search('zzzz').length, 0); assert.equal(search('', 'gate').length, 2);
});
