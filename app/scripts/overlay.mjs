// Emits model footprints in aerial pixels so they can be checked on imagery.
import fs from 'fs';
import * as D from '../src/data.js';
import { m2px, rectPoly, roof2ground, px2m, M_PER_PX } from '../src/geo.js';
const osm = JSON.parse(fs.readFileSync(new URL('../src/osm.json', import.meta.url)));
const g = [], roof = [], lines = [];
const up = (poly, h) => poly.map(m2px).map(([x, y]) => [x - (0.5 * h) / M_PER_PX, y - (0.5 * h) / M_PER_PX]);
for (const b of Object.values(D.BLOCKS)) roof.push(up(rectPoly(b), b.top));
for (const [r, h] of [[D.HALL, 13], [D.EASTWING, 8], [D.PREAU, 10], [D.COMPLEX, 12], [D.TOWER, 30], [D.CLUB, 8], [D.INCUB, 5]]) roof.push(up(rectPoly(r), h));
for (const e of D.EXTRUDED) roof.push(up(e.poly, e.h));
g.push(rectPoly(D.PITCH).map(m2px), rectPoly(D.PROMENADE).map(m2px), rectPoly(D.GARDEN).map(m2px), ...D.GRASS.map((p) => p.map(m2px)));
for (const l of [...D.PAVED, ...D.ROADS]) lines.push(l.line.map(m2px));
for (const o of osm) lines.push(o.p);
fs.writeFileSync('overlay.json', JSON.stringify({ g, roof, lines, pts: D.PLACES.map((p) => [...m2px(p.at), p.id]) }));
const s = (r) => `${(r.x1 - r.x0).toFixed(1)}x${(r.z1 - r.z0).toFixed(1)}`;
console.log('m/px', M_PER_PX.toFixed(4), 'pitch', s(D.PITCH), 'cardo', (D.CARDO.x1 - D.CARDO.x0).toFixed(1), 'decumanus', (D.BLOCKS.b1.z0 - D.BLOCKS.b3.z1).toFixed(1));
for (const k in D.TRACED) console.log(k, s(D.TRACED[k]), 'shift', ((D.TRACED[k].x0 + D.TRACED[k].x1 - D.BLOCKS[k].x0 - D.BLOCKS[k].x1) / 2).toFixed(1), ((D.TRACED[k].z0 + D.TRACED[k].z1 - D.BLOCKS[k].z0 - D.BLOCKS[k].z1) / 2).toFixed(1));
for (const k of ['HALL', 'EASTWING', 'PREAU', 'COMPLEX', 'TOWER', 'GARDEN', 'PROMENADE','PITCH','CARDO','STAIR']) console.log(k, Object.entries(D[k]).map(([a, b]) => a + ' ' + (+b).toFixed(0)).join(' '));
