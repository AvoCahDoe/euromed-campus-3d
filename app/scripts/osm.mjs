// Extract nearby public roads from the raw Overpass dump -> src/osm.json (ODbL).
import fs from 'fs';
import { ll2px } from '../src/geo.js';
const W = { primary: 8.5, residential: 7, service: 5, track: 4 };
const d = JSON.parse(fs.readFileSync(new URL('../../data/osm/raw.json', import.meta.url)));
const inside = ([x, y]) => x > -500 && x < 2900 && y > -400 && y < 1950;
const out = [];
for (const e of d.elements) {
  const t = e.tags || {};
  if (e.type !== 'way' || !W[t.highway]) continue;
  const pts = e.geometry.map((g) => ll2px(g.lat, g.lon).map((v) => Math.round(v * 10) / 10));
  if (!pts.some(inside)) continue;
  out.push({ k: t.highway, w: W[t.highway], p: pts, r: t.junction === 'roundabout' ? 1 : undefined, id: e.id });
}
fs.writeFileSync(new URL('../src/osm.json', import.meta.url), JSON.stringify(out));
console.log(out.length, 'roads');
