// Plain volumes: one flat colour per division, dark outlines, nothing else.
import * as THREE from 'three';
import { Batch, edgesOf, tag } from './batch.js';
import { detailed, tint } from './divisions.js';
import { replaced } from './edits.js';
import * as D from './data.js';
export function buildBlockout(groups, solids) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const ink = new THREE.LineBasicMaterial({ color: '#4d5c66', transparent: true, opacity: 0.55 });
  for (const [div, group] of Object.entries(groups)) {
    if (div === 'ground') continue;
    const b = new Batch(), lines = [];
    for (const s of solids) {
      if (s.div !== div || detailed(s.part) || replaced(s.eid)) continue;
      tag(s.eid);
      const lo = s.y0 ?? Math.min(-1, ...s.poly.map((p) => D.terrain(p[1]) - 1)), col = s.color ?? tint(div);
      b.flat(s.poly, s.h, col, s.hole ? [s.hole] : []);
      if (s.y0 !== undefined) b.flat(s.poly, s.y0, col);
      for (const ring of [s.poly, s.hole]) if (ring) for (const e of edgesOf(ring)) {
        b.wall(e, lo, s.h, col);
        lines.push(e.a[0], s.h, e.a[1], e.b[0], s.h, e.b[1]);
        if (s.poly.length < 15) lines.push(e.a[0], lo, e.a[1], e.a[0], s.h, e.a[1]);
      }
    }
    if (div === 'teaching' && !detailed('stairs')) { // stairs as two ramps, then the upper street
      const { x0, x1 } = D.CARDO, { z0, z1 } = D.STAIR, c = '#a9aeb5';
      tag('stairs'); b.quad([x0, 0, z1], [x1, 0, z1], [x1, 5.25, z0], [x0, 5.25, z0], c);
      tag('upper-street'); b.quad([x0, 5.25, z0], [x1, 5.25, z0], [x1, 5.25, D.BLOCKS.b3.z0], [x0, 5.25, D.BLOCKS.b3.z0], '#c2c4c6');
    }
    if (!b.p.length) continue;
    const m = new THREE.Mesh(b.geometry(), mat); m.castShadow = m.receiveShadow = true; group.add(m);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3)); group.add(new THREE.LineSegments(g, ink));
  }
}
