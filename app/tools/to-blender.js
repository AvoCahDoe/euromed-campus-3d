// Runs in the page (dev server, ?source): turns the scene into plain data,
// one object per element id, for blender/build.py.
import * as THREE from 'three';
const LIFT = 0.025; // ground layers share the same height: spread them so Blender shows them properly

export function campusData(scene) {
  const textures = {}, materials = {}, objects = new Map(), M = new THREE.Matrix4(), v = new THREE.Vector3(), c = new THREE.Color();
  const material = (m, col) => {
    const tex = m.map?.name, hex = `#${col.getHexString()}`, kind = tex || (m.metalness ? 'glass' : m.transparent ? 'veil' : 'plain'), key = `${kind} ${hex}`;
    if (tex && !textures[tex]) textures[tex] = m.map.image.toDataURL('image/png');
    materials[key] ??= { color: [col.r, col.g, col.b], tex, alpha: m.transparent ? m.opacity : 1, rough: m.roughness ?? 0.95, metal: m.metalness ?? 0 };
    return key;
  };
  const object = (id, div, layer) => { if (!objects.has(id)) objects.set(id, { id, div, layer, p: [], uv: [], m: [], mats: [] }); return objects.get(id); };
  const slot = (o, k) => { let i = o.mats.indexOf(k); if (i < 0) i = o.mats.push(k) - 1; return i; };
  scene.updateMatrixWorld(true);
  scene.traverse((mesh) => {
    const runs = mesh.isMesh && mesh.geometry.userData.runs, ids = mesh.userData.ids, one = mesh.userData.id;
    if (!runs && !ids && !one) return;
    const g = mesh.geometry, P = g.attributes.position, C = g.attributes.color, U = g.attributes.uv, ix = g.index, map = mesh.material.map;
    const total = (ix ? ix.count : P.count) / 3, div = mesh.parent.name || 'ground', layer = div === 'ground' ? mesh.renderOrder : undefined;
    // pieces of one layer that cover each other (a stage on a path): later ones go slightly higher
    const step = new Map(); let n = 0;
    if (layer !== undefined && runs) { let was; for (const [a, id] of runs) { const k = [0, 1, 2].map((i) => C.array[a * 9 + i].toFixed(3)).join(); if (was !== undefined && k !== was && !step.has(id)) n++; was = k; if (!step.has(id)) step.set(id, n); } if (n > 6) step.clear(); }
    const outline = mesh.material.polygonOffsetFactor === 1; // plain volumes have dark edges in the site
    const put = (id, from, to, matrix, tint) => {
      const o = object(id, div, layer), lift = layer === undefined ? 0 : (layer + 40 + (step.get(id) ?? 0) / (n + 1)) * LIFT; o.lift = lift; if (outline) o.outline = true;
      for (let f = from; f < to; f++) {
        for (let k = 0; k < 3; k++) {
          const i = ix ? ix.getX(f * 3 + k) : f * 3 + k;
          v.fromBufferAttribute(P, i).applyMatrix4(matrix); o.p.push(+v.x.toFixed(4), +(v.y + lift).toFixed(4), +v.z.toFixed(4));
          if (U) o.uv.push(+(U.getX(i) * (map?.repeat.x ?? 1)).toFixed(5), +(U.getY(i) * (map?.repeat.y ?? 1)).toFixed(5)); else o.uv.push(0, 0);
          if (k === 0) { c.copy(mesh.material.color); if (C) c.multiply(new THREE.Color().fromBufferAttribute(C, i)); if (tint) c.multiply(tint); o.m.push(slot(o, material(mesh.material, c))); }
        }
      }
    };
    if (ids) ids.forEach((id, i) => {
      mesh.getMatrixAt(i, M); let tint = null;
      if (mesh.instanceColor && !/^(palm|olive|shrub|hedge|cypress)_/.test(id)) mesh.getColorAt(i, tint = new THREE.Color());
      put(id, 0, total, M.clone().premultiply(mesh.matrixWorld), tint);
    });
    else if (one) put(one, 0, total, mesh.matrixWorld);
    else runs.forEach(([a, id], k) => put(id, a, runs[k + 1]?.[0] ?? total, mesh.matrixWorld));
  });
  return { textures, materials, objects: [...objects.values()] };
}
