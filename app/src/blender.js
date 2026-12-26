// Shows the elements that were edited in Blender (see blender/README.md).
import * as THREE from 'three';
import { EDITED } from './blender/edits.js';
import { gone, replaced, rootOf } from './edits.js';
import { MeshBody } from './meshbody.js';
const url = Object.values(import.meta.glob('./blender/edits.glb', { query: '?url', import: 'default', eager: true }))[0];

// same shading as the elements made by the code, unless the material is shiny or special
const seen = new Map(), matt = (m) => {
  if (seen.has(m)) return seen.get(m);
  const plain = m.roughness >= 0.85 && !m.metalness && !m.normalMap && !m.roughnessMap && !m.emissiveMap && m.emissive.getHex() === 0;
  const r = plain ? new THREE.MeshLambertMaterial({ name: m.name, color: m.color, map: m.map, side: m.side, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, vertexColors: m.vertexColors }) : m;
  seen.set(m, r); return r;
};
// `solid(root)`: does this element stop the player? Returns the collision bodies.
export async function loadBlender(groups, env, solid) {
  if (!url || !EDITED.some(replaced)) return [];
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { scene } = await new GLTFLoader().loadAsync(url), tris = {}, found = [];
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isMesh) return;
    let n = o; while (n && !n.userData.eid) n = n.parent;
    if (n && !gone(n.userData.eid)) found.push([o, n.userData]);
  });
  for (const [o, { eid, div, layer, lift = 0 }] of found) {
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld), flat = layer !== undefined, m = flat ? matt(o.material).clone() : matt(o.material);
    if (o.matrixWorld.determinant() < 0) m.side = THREE.DoubleSide;
    if (m.map) m.map.anisotropy = 8;
    if (m.roughness < 0.4) { m.envMap = env; m.envMapIntensity = 0.9; }
    if (flat) { g.translate(0, -lift, 0); Object.assign(m, { depthWrite: layer === -40, polygonOffset: true, polygonOffsetFactor: layer === -40 ? 2 : 0, polygonOffsetUnits: layer === -40 ? 8 : -2 * (layer + 40) }); }
    const mesh = new THREE.Mesh(g, m), d = groups[div] ? div : 'landscape';
    mesh.userData.id = eid; mesh.receiveShadow = true; mesh.castShadow = !flat && !m.transparent; mesh.matrixAutoUpdate = false;
    if (flat) mesh.renderOrder = layer; else if (m.transparent) { mesh.renderOrder = 5; m.depthWrite = false; }
    groups[d].add(mesh);
    if (!flat && solid(rootOf(eid))) { const a = g.attributes.position; (tris[d] ??= []); for (let i = 0; i < a.count; i++) tris[d].push(a.getX(i), a.getY(i), a.getZ(i)); }
  }
  return Object.entries(tris).map(([d, t]) => new MeshBody(d, t));
}
