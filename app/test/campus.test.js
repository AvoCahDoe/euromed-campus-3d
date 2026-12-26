import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as D from '../src/data.js';
import { ll2m, m2ll, px2m, m2px, bearing, inPoly } from '../src/geo.js';
import { Nav } from '../src/nav.js';
import { solids as solidsOf, onFoot } from '../src/solids.js';
import { Player, SPEED, GRAVITY } from '../src/player.js';
import { DIVISIONS, DETAIL, detailed, divisionOf } from '../src/divisions.js';
import { search } from '../src/search.js';
import { gone, nameAll } from '../src/edits.js';
import { MeshBody } from '../src/meshbody.js';

const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m}: ${a} vs ${b} (±${tol})`);
const door = (p) => p.door ?? p.at;
const osm = JSON.parse(fs.readFileSync(new URL('../src/osm.json', import.meta.url)));
const B = D.BLOCKS, all = solidsOf(), solids = all.filter(onFoot);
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

test('library sits in the north bar, opposite B2, left of the shops', () => {
  const l = D.PLACES.find((p) => p.id === 'library'), s = D.PLACES.find((p) => p.id === 'services');
  assert.ok(l.at[0] > B.b2.x0 && l.at[0] < B.b2.x1 && l.at[1] > B.b2.z1 && l.at[0] < s.at[0]);
  for (const q of ['bibliotheque', 'Bibliothèque', 'library', 'biblio', 'مكتبة']) assert.equal(search(q)[0]?.id, 'library', q);
  assert.ok(nav.route(door(D.PLACES.find((p) => p.id === 'b2')), door(l)).length < 80);
});
test('every volume and place belongs to a known division', () => {
  const ids = new Set(DIVISIONS.map((d) => d.id));
  for (const s of all) { assert.ok(ids.has(s.div)); assert.ok(s.part in DETAIL, s.part); } for (const p of D.PLACES) assert.ok(ids.has(divisionOf(p)));
});
const player = (x, z) => { const p = new Player(all, D.groundAt); p.place(x, z); return p; };
const run = (p, secs, input, dt = 1 / 60) => { let top = p.y; for (let t = 0; t < secs - 1e-9; t += dt) { p.step(dt, input); top = Math.max(top, p.y); } return top; };
test('player speed follows the setting, Shift doubles it', () => {
  for (const kmh of [SPEED.min, 12, SPEED.max]) for (const sprint of [false, true]) {
    const p = player(-60, 20); p.speed = kmh; p.yaw = -Math.PI / 2; run(p, 1, { f: 1, run: sprint });
    near(p.x + 60, (kmh / 3.6) * (sprint ? 2 : 1), 0.4, `${kmh} km/h sprint=${sprint}`);
  }
});
test('jump reaches the set height, lands, at any frame rate', () => {
  for (const fps of [12, 30, 60, 144]) for (const h of [0.5, 1.2, 6]) {
    const p = player(-60, 20); p.jump = h; p.step(1 / fps, { jump: true }); const top = run(p, 2 * Math.sqrt((2 * h) / GRAVITY) + 0.2, {}, 1 / fps);
    near(top, h, 0.2 + h * 0.05, `jump ${h} m at ${fps} fps`); assert.ok(p.grounded); near(p.y, 0, 1e-6, 'landed');
  }
});
test('walls stop the player even sprinting at full speed on a slow phone', () => {
  const p = player(B.b1.x0 + 40, B.b1.z1 + 6); p.speed = SPEED.max; run(p, 3, { f: 1, run: true }, 0.1);
  assert.ok(p.z > B.b1.z1, `went through: ${p.z}`);
});
test('theatre rows can be walked up, and left from the top', () => {
  const t = D.THEATRE, p = player(...t.c), a = (t.a0 + t.a1) / 2, r = () => Math.hypot(p.x - t.c[0], p.z - t.c[1]); p.yaw = Math.atan2(-Math.cos(a), -Math.sin(a));
  while (r() < t.r1 - 1) { const q = r(); run(p, 0.5, { f: 1 }); assert.ok(r() > q + 0.5, `stuck at ${q}`); }
  near(p.y, 4.2, 0.01, 'top row'); run(p, 3, { f: 1 }); assert.ok(r() > t.r1 + 2); near(p.y, D.groundAt(p.x, p.z), 0.01, 'back on the ground');
});
test('grand stairs are walkable and the canopy can be walked under', () => {
  const p = player(D.CARDO.x0 + 3, D.STAIR.z1 + 4); run(p, 7, { f: 1 }); near(p.y, 5.25, 0.01, 'top of stairs');
  const q = player((D.PREAU.x0 + D.PREAU.x1) / 2, D.PREAU.z1 + 6); run(q, 14, { f: 1 }); assert.ok(q.z < D.PREAU.z0, 'blocked under canopy');
});

test('big buildings stay plain, everything around them is detailed', () => {
  for (const id of ['b1', 'b2', 'b3', 'b4', 'library', 'services', 'agora', 'tower', 'sport', 'r1', 'r7', 'west']) for (const s of all.filter((q) => q.id === id)) assert.equal(detailed(s.part), false, id);
  for (const id of ['stadium', 'theatre', 'stairs', 'preau', 'gate_s', 'club']) assert.ok(all.filter((q) => q.id === id).every((s) => detailed(s.part)), id);
  assert.ok(detailed('ground') && detailed('landscape') && detailed('edges'));
});
test('stand rows can be climbed by jumping', () => {
  const k = D.STANDS[0], p = player(k.end + k.s * 1.2, k.bays[0][0] + 20); p.yaw = (k.s * Math.PI) / 2;
  run(p, 12, { f: 1, jump: true }); assert.ok(p.y > k.top - 1.2, `only reached ${p.y}`);
});
test('every solid has an element id, and ids are not shared by different buildings', () => {
  assert.ok(all.every((s) => s.eid));
  const multi = /^(stand-|theatre$)/, once = all.filter((s) => !multi.test(s.eid)).map((s) => s.eid);
  assert.equal(new Set(once).size, once.length);
});
test('removing an element also removes its parts, and nothing else', () => {
  const s = new Set(['road-03', 'b1/roof']);
  for (const id of ['road-03', 'road-03/kerb', 'b1/roof']) assert.ok(gone(id, s), id);
  for (const id of ['road-04', 'road-030', 'b1', 'b1/loggia', undefined]) assert.ok(!gone(id, s), String(id));
});
test('objects in the same square metre get different ids', () => {
  assert.deepEqual(nameAll('olive', [{ x: 1.1, z: -0.2 }, { x: 0.9, z: 0.1 }, { x: -5, z: 3 }]).map((o) => o.id), ['olive_1_0', 'olive_1_0b', 'olive_-5_3']);
});
test('collision off walks through a building; back on inside it, you can still walk out', () => {
  const x = B.b1.x1 - 5, z = B.b1.z1 + 6, p = player(x, z);
  const within = () => solids.some((s) => s.h > p.y + 1 && inPoly([p.x, p.z], s.poly) && !(s.hole && inPoly([p.x, p.z], s.hole)));
  run(p, 3, { f: 1 }); assert.ok(p.z > B.b1.z1, 'stopped by the wall');
  p.clip = false; run(p, 3, { f: 1 }); assert.ok(p.z < B.b1.z1 - 3 && within(), 'went inside'); near(p.y, D.groundAt(p.x, p.z), 0.01, 'stays on the ground');
  p.clip = true; p.yaw = Math.PI; run(p, 6, { f: 1 }); assert.ok(p.z > B.b1.z1, 'walked out');
  p.yaw = 0; run(p, 6, { f: 1 }); assert.ok(p.z > B.b1.z1, 'solid again');
});

test('elements edited in Blender stop, carry and let the player through', () => {
  // a 10 x 10 m room: walls 4 m high, flat roof, 2 m wide door on the south side, 1 m platform inside
  const q = (a, b, c, d) => [...a, ...b, ...c, ...a, ...c, ...d], X = -60, Z = 0, t = [];
  const wall = (x0, z0, x1, z1, y0 = 0, y1 = 4) => t.push(...q([X + x0, y0, Z + z0], [X + x1, y0, Z + z1], [X + x1, y1, Z + z1], [X + x0, y1, Z + z0]));
  const flat = (x0, z0, x1, z1, y) => t.push(...q([X + x0, y, Z + z0], [X + x1, y, Z + z0], [X + x1, y, Z + z1], [X + x0, y, Z + z1]));
  wall(-5, -5, 5, -5); wall(-5, -5, -5, 5); wall(5, -5, 5, 5); wall(-5, 5, -1, 5); wall(1, 5, 5, 5); wall(-1, 5, 1, 5, 2.4, 4); flat(-5, -5, 5, 5, 4); flat(-5, -5, 5, -3, 0.4);
  const at = (x, z) => { const p = new Player([], () => 0); p.bodies = [new MeshBody('edges', t)]; p.place(X + x, Z + z); return p; };
  for (const [fps, speed] of [[60, 12], [10, SPEED.max]]) {
    let p = at(3, 9); p.speed = speed; run(p, 3, { f: 1, run: true }, 1 / fps); near(p.z, Z + 5.45, 0.3, 'stopped by the wall');
    p = at(0, 9); p.speed = speed; run(p, 4, { f: 1 }, 1 / fps); assert.ok(p.z < Z - 4 && p.z > Z - 5, `through the door, stopped by the back wall: ${p.z}`); near(p.y, 0.4, 0.01, 'on the platform');
  }
  let p = at(3, 9); p.clip = false; run(p, 3, { f: 1 }); assert.ok(p.z < Z + 3, 'collision off');
  p = at(0, 0); p.jump = 6; assert.ok(run(p, 1, { jump: true }) < 4 - 1.68, 'head stops at the ceiling');
  p = at(0, 0); p.y = 6; p.grounded = false; run(p, 2, {}); near(p.y, 4, 0.01, 'lands on the roof');
  p = at(3, 9); p.hidden.add('edges'); run(p, 3, { f: 1 }); assert.ok(p.z < Z + 3, 'hidden division');
});
