// Finds which element is under the pointer and highlights elements by id.
import * as THREE from 'three';
import { rootOf } from './edits.js';

const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
const runAt = (runs, face) => { let lo = 0, hi = runs.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; runs[m][0] <= face ? (lo = m) : (hi = m - 1); } return runs[lo][1]; };
const match = (id, want) => id === want || (!!id && rootOf(id) === want);

export class Inspector {
  constructor(scene) {
    this.scene = scene; this.ray = new THREE.Raycaster(); this.marks = new THREE.Group(); scene.add(this.marks);
    this.meshes = []; scene.traverse((o) => { if (o.isMesh && (o.geometry.userData.runs || o.userData.ids || o.userData.id)) this.meshes.push(o); });
    // strong where visible, faint where something stands in front
    const m = (o) => new THREE.MeshBasicMaterial({ color: '#ff2fa0', transparent: true, side: THREE.DoubleSide, depthWrite: false, ...o });
    this.mats = [m({ opacity: 0.12, depthTest: false }), m({ opacity: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 })];
  }
  idOf(hit) { const o = hit.object; return o.userData.ids?.[hit.instanceId] ?? o.userData.id ?? runAt(o.geometry.userData.runs, hit.faceIndex); }
  // `px` is one screen pixel in ndc units: a tap that only finds ground looks
  // a few pixels around for something thin, like a lamp post or a bench.
  pick(ndc, camera, px) {
    const hit = this.cast(ndc, camera); if (!px || (hit && hit.div !== 'ground')) return hit;
    for (const r of [4, 9]) for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4, h = this.cast({ x: ndc.x + Math.cos(a) * r * px.x, y: ndc.y + Math.sin(a) * r * px.y }, camera, true);
      if (h) return h;
    }
    return hit;
  }
  cast(ndc, camera, thin = false) {
    this.ray.setFromCamera(ndc, camera);
    const hits = this.ray.intersectObjects(this.meshes.filter(shown), false); if (!hits.length) return null;
    // ground layers lie on top of each other: the one drawn last is the one seen
    const d = hits[0].distance, near = hits.filter((h) => h.distance < d + 0.01 + d * 1e-5);
    const h = near.reduce((a, b) => (b.object.renderOrder - a.object.renderOrder || (b.object === a.object ? b.faceIndex - a.faceIndex : 0)) > 0 ? b : a);
    const id = this.idOf(h), div = h.object.parent.name || 'ground';
    return thin && !/^(lamp|bench|banner|palm|olive|shrub|hedge|cypress|car|goal|floodlight|playground)[_-]/.test(id) ? null : { id, div, at: h.point };
  }
  all() { // every id in the scene; undefined would mean an untagged element
    const s = new Set(); for (const m of this.meshes) (m.userData.ids ?? (m.userData.id ? [m.userData.id] : m.geometry.userData.runs.map((r) => r[1]))).forEach((i) => s.add(i)); return [...s];
  }
  mark(ids) {
    for (const m of this.marks.children) m.isInstancedMesh ? m.dispose() : m.geometry.dispose();
    this.marks.clear();
    const want = (id) => ids.some((w) => match(id, w)), pos = [], M = new THREE.Matrix4(), v = new THREE.Vector3();
    const put = (m) => { m.renderOrder = 30; m.frustumCulled = false; this.marks.add(m); };
    for (const o of this.meshes) {
      if (o.userData.ids) {
        const at = o.userData.ids.flatMap((id, i) => (want(id) ? [i] : [])); if (!at.length) continue;
        for (const mat of this.mats) { const m = new THREE.InstancedMesh(o.geometry, mat, at.length); at.forEach((i, k) => { o.getMatrixAt(i, M); m.setMatrixAt(k, M); }); put(m); } continue;
      }
      const p = o.geometry.attributes.position, ix = o.geometry.index, n = (ix ? ix.count : p.count) / 3, runs = o.userData.id ? [[0, o.userData.id]] : o.geometry.userData.runs;
      runs.forEach(([a, id], k) => { if (want(id)) for (let i = a * 3, e = (runs[k + 1]?.[0] ?? n) * 3; i < e; i++) { v.fromBufferAttribute(p, ix ? ix.getX(i) : i); if (o.userData.id) v.applyMatrix4(o.matrixWorld); pos.push(v.x, v.y, v.z); } });
    }
    if (pos.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); for (const mat of this.mats) put(new THREE.Mesh(g, mat)); }
  }
}
