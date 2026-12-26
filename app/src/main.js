import * as THREE from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import './style.css';
import * as D from './data.js';
import { ll2m, bearing, THETA } from './geo.js';
import { buildGround, PATHS, ROADS, OSM_ROADS } from './ground.js';
import { buildBuildings } from './buildings.js';
import { solids, onFoot } from './solids.js';
import { buildBlockout } from './blockout.js';
import { DIVISIONS, progress, divisionOf } from './divisions.js';
import { Player, EYE, SPEED, JUMP } from './player.js';
import { buildNature } from './nature.js';
import { Nav } from './nav.js';
import { search } from './search.js';
import { STR, COLORS } from './i18n.js';
import { Inspector } from './inspect.js';
import { gone, replaced, rootOf } from './edits.js';
import { ADDED } from './blender/edits.js';
import { loadBlender } from './blender.js';

const $ = (s) => document.querySelector(s);
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } } };
const coarse = matchMedia('(pointer:coarse)').matches, still = matchMedia('(prefers-reduced-motion:reduce)').matches;
let lang = store.get('lang') || (navigator.language.startsWith('fr') ? 'fr' : 'en');
const t = (k) => STR[lang][k];
const byId = Object.fromEntries(D.PLACES.map((p) => [p.id, p]));

// ---- renderer & scene ----------------------------------------------------------
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('#c'), antialias: true, powerPreference: 'high-performance' }); } catch (e) { $('#boot').innerHTML = `<p>${t('nogl')}</p>`; throw e; }
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.08;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, 1, 1, 6000);
scene.fog = new THREE.Fog('#c9dbe6', 900, 2600);
const sunDir = new THREE.Vector3(-0.5, 0.78, 0.5).normalize();
const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { s: { value: sunDir } },
  vertexShader: 'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
  fragmentShader: 'varying vec3 d;uniform vec3 s;void main(){vec3 n=normalize(d);float h=max(n.y,0.);vec3 c=mix(vec3(.60,.73,.82),vec3(.13,.33,.66),pow(h,.55));float k=max(dot(n,s),0.);c+=vec3(1.,.85,.6)*(pow(k,350.)*2.+pow(k,8.)*.12);gl_FragColor=vec4(c,1.);\n#include <colorspace_fragment>\n}' });
const sky = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 12), skyMat); sky.frustumCulled = false; sky.renderOrder = -100;
const pm = new THREE.PMREMGenerator(renderer), es = new THREE.Scene(); es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), new THREE.ShaderMaterial({ ...{ side: THREE.BackSide, uniforms: skyMat.uniforms, fragmentShader: skyMat.fragmentShader }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}' })));
const env = pm.fromScene(es).texture; pm.dispose();
scene.add(sky);
scene.add(new THREE.HemisphereLight('#dcebf7', '#b3aa94', 2.3));
const sun = new THREE.DirectionalLight('#fff1dc', 3.1); sun.castShadow = true; scene.add(sun, sun.target);

const SOLIDS = solids();
const groups = Object.fromEntries(DIVISIONS.map((d) => { const g = new THREE.Group(); g.name = d.id; scene.add(g); return [d.id, g]; }));
buildGround(scene, groups.ground); buildBlockout(groups, SOLIDS); buildBuildings(groups, env);
const thin = buildNature(groups);
let nav; const getNav = () => (nav ??= new Nav(SOLIDS.filter(onFoot), PATHS.filter((p) => !gone(p.id)), [...ROADS, ...OSM_ROADS].filter((p) => !gone(p.id))));

// invisible volumes for tapping a building
const picks = new THREE.Group();
for (const s of SOLIDS) {
  if (!s.id) continue;
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(s.poly.map((p) => new THREE.Vector2(p[0], -p[1]))), { depth: s.h + 2, bevelEnabled: false }).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g); m.userData = { id: s.id, div: s.div }; picks.add(m);
}
picks.updateMatrixWorld(true);

// ---- controls ---------------------------------------------------------------------
const controls = new MapControls(camera, renderer.domElement);
Object.assign(controls, { enableDamping: !still, dampingFactor: 0.09, maxPolarAngle: 1.42, minDistance: 25, maxDistance: 1100, zoomToCursor: true });
let dirty = 2; const wake = () => { dirty = 2; };
controls.addEventListener('change', wake);
const home = () => { const m = innerWidth < innerHeight; return { p: m ? [-230, 640, 660] : [-190, 270, 400], t: m ? [10, 0, 20] : [20, 0, 0] }; };
{ const h = home(); camera.position.set(...h.p); controls.target.set(...h.t); }

let mode = 'map', tween = null;
function flyTo(target, pos, ms = 1300) {
  if (mode === 'walk') leaveWalk();
  const a = { p: camera.position.clone(), t: controls.target.clone() }, b = { p: new THREE.Vector3(...pos), t: new THREE.Vector3(...target) };
  if (still) { camera.position.copy(b.p); controls.target.copy(b.t); wake(); return; }
  tween = { a, b, s: performance.now(), ms };
}
function flyPlace(p) {
  const d = p.h > 20 ? 170 : p.cat === 'home' ? 150 : p.id === 'park' ? 260 : 135, y = D.groundAt(...p.at), k = innerWidth < innerHeight ? 1.35 : 1;
  const az = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
  // On phones the info sheet covers the lower half: aim below the place.
  const off = innerWidth <= 640 ? 45 : 0, c = [p.at[0] + Math.sin(az) * off, y, p.at[1] + Math.cos(az) * off];
  flyTo(c, [c[0] + Math.sin(az) * d * k, y + d * 0.85 * k, c[2] + Math.cos(az) * d * k]);
}

// ---- walk mode ------------------------------------------------------------------------
const me = new Player(SOLIDS.filter((s) => !replaced(s.eid)), D.groundAt), keys = new Set(), joy = { x: 0, y: 0, jump: false };
const num = (k, r) => { const v = parseFloat(store.get(k)); return v >= r.min && v <= r.max ? v : r.def; };
me.speed = num('speed', SPEED); me.jump = num('jump', JUMP);
// Mouse look like in a game: the browser hides the cursor until Esc.
const cvs = renderer.domElement, locked = () => document.pointerLockElement === cvs; let freed = 0;
function lock() { if (coarse || locked() || !cvs.requestPointerLock) return; try { cvs.requestPointerLock()?.catch?.(() => hint(t('walkFree'), 6000)); } catch { /* unsupported: drag still looks around */ } }
document.addEventListener('pointerlockchange', () => {
  const on = locked(); $('#aim').hidden = !on; down = null; if (on && mode !== 'walk') { document.exitPointerLock(); return; }
  if (!on) { freed = performance.now(); keys.clear(); if (mode === 'walk') hint(t('walkFree'), 6000); } else hint(t('walkD'), 6000);
});
document.addEventListener('mousemove', (e) => {
  if (!locked() || mode !== 'walk' || Math.abs(e.movementX) > 500 || Math.abs(e.movementY) > 500) return; // some browsers report rare jumps
  me.yaw -= e.movementX * 0.0022; me.pitch = THREE.MathUtils.clamp(me.pitch - e.movementY * 0.0022, -1.45, 1.45); wake();
});
function setClip(on, say) { me.clip = on; store.set('collision', on ? '1' : '0'); $('#col').checked = on; if (say) hint(t(on ? 'colOn' : 'colOff'), 2500); wake(); }
function setSpeed(v) { me.speed = THREE.MathUtils.clamp(Math.round(v), SPEED.min, SPEED.max); store.set('speed', me.speed); $('#spd').value = me.speed; $('#spv').textContent = `${me.speed} km/h`; }
function enterWalk(at) {
  const n = getNav(), k = n.snap(at ?? [controls.target.x, controls.target.z]), p = k < 0 ? byId.gate_s.door : n.pos(k);
  me.place(p[0], p[1]);
  if (at?.look) me.yaw = Math.atan2(-(at.look[0] - me.x), -(at.look[1] - me.z)); else me.yaw = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
  me.pitch = 0.05; mode = 'walk'; tween = null; controls.enabled = false;
  camera.near = 0.15; camera.fov = innerWidth < innerHeight ? 72 : 62; camera.updateProjectionMatrix();
  document.body.classList.add('walk'); $('#exit').hidden = false; $('#stick').hidden = $('#jump').hidden = !coarse; $('#hud').hidden = false; $('#t-walk').ariaPressed = 'true';
  closeCard(); hint(coarse ? t('walkM') : t('walkD'), 6000); $('#c').focus(); lock(); wake();
}
function leaveWalk() {
  if (mode !== 'walk') return;
  mode = 'map'; if (locked()) document.exitPointerLock(); $('#hint').hidden = true; keys.clear(); joy.x = joy.y = 0; controls.enabled = true; camera.near = 1; camera.fov = 45; camera.updateProjectionMatrix();
  document.body.classList.remove('walk'); $('#exit').hidden = true; $('#stick').hidden = $('#jump').hidden = $('#hud').hidden = true; joy.jump = false; $('#t-walk').ariaPressed = 'false';
  controls.target.set(me.x, D.groundAt(me.x, me.z), me.z);
  camera.position.set(me.x + Math.sin(me.yaw) * 110, controls.target.y + 90, me.z + Math.cos(me.yaw) * 110); controls.update(); wake();
}
function stepWalk(dt) {
  let f = joy.y, s = joy.x;
  const K = (...a) => a.some((k) => keys.has(k));
  if (K('KeyW', 'ArrowUp')) f += 1; if (K('KeyS', 'ArrowDown')) f -= 1; if (K('KeyD')) s += 1; if (K('KeyA')) s -= 1;
  if (K('ArrowLeft')) me.yaw += 1.7 * dt; if (K('ArrowRight')) me.yaw -= 1.7 * dt;
  if (me.step(dt, { f, s, run: K('ShiftLeft', 'ShiftRight'), jump: keys.has('Space') || joy.jump || joy.tap }) || K('ArrowLeft', 'ArrowRight')) wake();
  joy.tap = false; // a tap shorter than one frame still counts
  camera.position.set(me.x, me.y + EYE, me.z);
  camera.rotation.set(me.pitch, me.yaw, 0, 'YXZ');
}
addEventListener('keydown', (e) => {
  if (mode === 'walk' && !/INPUT|SELECT/.test(e.target.tagName)) { if (e.key === '+' || e.key === '=') setSpeed(me.speed + 2); if (e.key === '-') setSpeed(me.speed - 2); if (e.code === 'KeyC' && !e.repeat && !e.ctrlKey && !e.metaKey) setClip(!me.clip, true); if (e.code === 'Space') { e.preventDefault(); joy.tap = true; } }
  if (e.code === 'Escape' && !locked() && performance.now() - freed > 300) { if (!$('#drop').hidden) closeDrop(); else if (mode === 'walk') leaveWalk(); else if (inspecting) setInspect(false); else closeCard(); } if (mode === 'walk' && !/INPUT|SELECT/.test(e.target.tagName)) { keys.add(e.code); if (e.code.startsWith('Arrow')) e.preventDefault(); } });
addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());

addEventListener('wheel', (e) => { if (mode === 'walk' && e.target === renderer.domElement) setSpeed(me.speed - Math.sign(e.deltaY) * 2); }, { passive: true });
$('#spd').min = SPEED.min; $('#spd').max = SPEED.max; setSpeed(me.speed);
$('#spd').oninput = (e) => setSpeed(+e.target.value); $('#spd').onchange = () => $('#c').focus();
setClip(store.get('collision') !== '0'); $('#col').onchange = (e) => { setClip(e.target.checked, true); $('#c').focus(); };
{ const j = $('#jump'), off = () => { joy.jump = false; }; j.addEventListener('pointerdown', (e) => { e.preventDefault(); j.setPointerCapture(e.pointerId); joy.jump = joy.tap = true; }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) j.addEventListener(n, off); j.oncontextmenu = (e) => e.preventDefault(); }

// pointer: look around in walk mode, tap to pick in map mode
let down = null; const cv = renderer.domElement;
cv.addEventListener('pointerdown', (e) => { closeDrop(); tween = null; down = down ? { multi: true } : { id: e.pointerId, x: e.clientX, y: e.clientY, X: e.clientX, Y: e.clientY }; if (mode === 'walk' && !locked()) cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', (e) => { if (mode !== 'walk' || locked() || !down || down.id !== e.pointerId) return; const k = coarse ? 0.0052 : 0.0036; me.yaw += (e.clientX - down.x) * k; me.pitch = THREE.MathUtils.clamp(me.pitch + (e.clientY - down.y) * k, -1.2, 1.3); down.x = e.clientX; down.y = e.clientY; wake(); });
const ray = new THREE.Raycaster();
cv.addEventListener('pointerup', (e) => {
  if ((mode === 'map' || inspecting || e.pointerType === 'mouse') && down && !down.multi && Math.hypot(e.clientX - down.X, e.clientY - down.Y) < 6) {
    if (mode === 'walk' && !coarse && !locked() && e.pointerType === 'mouse' && cvs.requestPointerLock) { down = null; lock(); return; }
    const at = locked() ? new THREE.Vector2() : new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
    if (inspecting) { down = null; pickId(at); return; }
    if (mode === 'walk') { down = null; return; }
    ray.setFromCamera(at, camera);
    const hit = ray.intersectObjects(picks.children.filter((o) => groups[o.userData.div].visible))[0]; hit && byId[hit.object.userData.id] ? select(byId[hit.object.userData.id], false) : closeCard();
  }
  down = null;
});
cv.addEventListener('pointercancel', () => { down = null; });
const st = $('#stick'), knob = st.firstElementChild; let sid = null;
const stick = (e) => { const b = st.getBoundingClientRect(); let x = (e.clientX - b.left - b.width / 2) / 44, y = (e.clientY - b.top - b.height / 2) / 44; const l = Math.max(1, Math.hypot(x, y)); x /= l; y /= l; joy.x = x; joy.y = -y; knob.style.transform = `translate(${x * 36}px,${y * 36}px)`; };
st.addEventListener('pointerdown', (e) => { sid = e.pointerId; st.setPointerCapture(sid); stick(e); });
st.addEventListener('pointermove', (e) => e.pointerId === sid && stick(e));
for (const n of ['pointerup', 'pointercancel']) st.addEventListener(n, () => { sid = null; joy.x = joy.y = 0; knob.style.transform = ''; });

// ---- element ids (development only: ?dev in the URL, or the local dev server) ----------
const dev = import.meta.env.DEV || new URLSearchParams(location.search).has('dev');
let inspector = null, inspecting = false, picked = [], several = false, missed = false;
function setInspect(on) {
  if (on) { inspector ??= new Inspector(scene); closeCard(); }
  inspecting = on; picked = []; missed = false; document.body.classList.toggle('ids', on); $('#t-ids').ariaPressed = String(on); $('#ids').hidden = !on; drawIds();
}
function pickId(at) {
  const h = inspector.pick(at, camera, { x: 2 / innerWidth, y: 2 / innerHeight }); missed = !h;
  if (h) { const known = picked.some((p) => p.id === h.id); picked = !several ? [h] : known ? picked.filter((p) => p.id !== h.id) : [...picked, h]; } else if (!several) picked = [];
  drawIds();
}
function drawIds() {
  inspector?.mark(picked.map((p) => p.id)); wake(); if (!inspecting) return;
  const one = picked.length === 1 && picked[0].id.includes('/') && rootOf(picked[0].id), name = (id) => DIVISIONS.find((d) => d.id === id)[lang];
  $('#ids').innerHTML = `<button class="x" aria-label="${t('close')}">×</button><h2>${t('ids')}</h2>${picked.length ? `<ul>${picked.map((p) => `<li><code>${p.id}</code><small>${name(p.div)} · x ${p.at.x.toFixed(0)}, z ${p.at.z.toFixed(0)}</small></li>`).join('')}</ul><div class="acts"><button class="btn pri" id="idc">${t('copy')}</button>${one ? `<button class="btn" id="idw">${t('whole')(one)}</button>` : ''}<button class="btn" id="idx">${t('clear')}</button></div>` : `<p>${t(missed ? 'idsNone' : 'idsHelp')}</p>`}<label><input type="checkbox" id="idm" ${several ? 'checked' : ''}>${t('multi')}</label>`;
  $('#ids .x').onclick = () => setInspect(false); $('#idm').onchange = (e) => { several = e.target.checked; };
  if (!picked.length) return;
  $('#idc').onclick = async () => { const s = picked.map((p) => p.id).join(', '); try { await navigator.clipboard.writeText(s); $('#idc').textContent = '✓'; setTimeout(() => { if ($('#idc')) $('#idc').textContent = t('copy'); }, 1500); } catch { hint(s, 8000); } };
  $('#idx').onclick = () => { picked = []; drawIds(); };
  if (one) $('#idw').onclick = () => { picked = [{ ...picked[0], id: one }]; drawIds(); };
}
$('#t-ids').hidden = !dev; $('#t-ids').onclick = () => setInspect(!inspecting);
if (dev) addEventListener('keydown', (e) => { if (e.code === 'KeyI' && !e.ctrlKey && !e.metaKey && !e.altKey && !/INPUT|SELECT/.test(e.target.tagName)) setInspect(!inspecting); });

// ---- labels -----------------------------------------------------------------------------
const PRI = ['agora', 'b1', 'b2', 'b3', 'b4', 'sport', 'gate_s', 'stadium', 'theatre', 'tower', 'garden', 'r1', 'stairs', 'gate_w'];
const labels = [...D.PLACES].sort((a, b) => (PRI.indexOf(a.id) + 1 || 99) - (PRI.indexOf(b.id) + 1 || 99)).map((p) => {
  const el = document.createElement('div'); el.className = 'lb'; el.innerHTML = `<span class="dot" style="background:${COLORS[p.cat]}"></span><span></span>`;
  el.onclick = () => select(p, mode === 'map'); $('#labels').append(el);
  return { p, div: divisionOf(p), el, v: new THREE.Vector3(p.at[0], D.groundAt(...p.at) + p.h + 3, p.at[1]), w: 0 };
});
let showLabels = store.get('labels') !== '0', selected = null; const pv = new THREE.Vector3();
function drawLabels() {
  const u = $('#tools').getBoundingClientRect(), boxes = [[u.left - 4, u.top, u.right, u.bottom]], far = mode === 'walk' ? 170 : 1500;
  const list = selected ? [...labels].sort((a, b) => (b.p === selected) - (a.p === selected)) : labels;
  for (const l of list) {
    pv.copy(l.v); if (mode === 'walk') pv.y = Math.min(pv.y, D.groundAt(...l.p.at) + 5);
    const d = pv.distanceTo(camera.position); pv.project(camera);
    let ok = (showLabels || l.p === selected) && groups[l.div].visible && pv.z < 1 && Math.abs(pv.x) < 1 && Math.abs(pv.y) < 1 && (d < far || l.p === selected) && !(mode === 'walk' && d < 6);
    if (ok) {
      l.w ||= l.el.offsetWidth || 130;
      const x = ((pv.x + 1) / 2) * innerWidth, y = ((1 - pv.y) / 2) * innerHeight, b = [x - l.w / 2 - 5, y - 32, x + l.w / 2 + 5, y + 2];
      ok = !boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
      if (ok) { boxes.push(b); l.el.style.transform = `translate(${(x - l.w / 2).toFixed(1)}px,${(y - 28).toFixed(1)}px)`; }
    }
    l.el.style.visibility = ok ? '' : 'hidden'; l.el.classList.toggle('on', l.p === selected);
  }
}

// ---- route & GPS markers --------------------------------------------------------------------
let routeMesh = null;
const pin = new THREE.Group(); pin.add(new THREE.Mesh(new THREE.ConeGeometry(2.2, 6, 4).rotateX(Math.PI).translate(0, 3, 0), new THREE.MeshLambertMaterial({ color: '#e8492f' }))); pin.visible = false; scene.add(pin);
const gps = new THREE.Group(), ringM = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2f7df0', transparent: true, opacity: 0.2, depthTest: false })), dotM = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshBasicMaterial({ color: '#1766e0', depthTest: false })), halo = new THREE.Mesh(new THREE.SphereGeometry(1.35, 20, 14), new THREE.MeshBasicMaterial({ color: '#fff', depthTest: false }));
ringM.renderOrder = 20; halo.renderOrder = 21; dotM.renderOrder = 22; gps.add(ringM, halo, dotM); gps.visible = false; scene.add(gps);
function drawRoute(points) {
  if (routeMesh) { scene.remove(routeMesh); routeMesh.geometry.dispose(); routeMesh = null; } wake();
  if (!points) return;
  const p = []; for (let i = 1; i < points.length; i++) { const [a, b] = [points[i - 1], points[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2)); for (let k = i > 1 ? 1 : 0; k <= n; k++) p.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); }
  const pos = [], idx = [], W = 1.1;
  p.forEach((q, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (-(b[1] - a[1]) / l) * W, nz = ((b[0] - a[0]) / l) * W, y = D.groundAt(...q) + 0.35; pos.push(q[0] + nx, y, q[1] + nz, q[0] - nx, y, q[1] - nz); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k, k - 1, k + 1); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  // solid where visible, ghosted where a building hides it
  routeMesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: '#0a6cf0', side: THREE.DoubleSide, transparent: true, opacity: 0.75, depthTest: false })); routeMesh.renderOrder = 15; routeMesh.frustumCulled = false; scene.add(routeMesh);
}
let fix = null, watch = null, follow = false, waiters = [];
const metres = (d) => (d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(d < 10000 ? 1 : 0)} km`);
const offCampus = (m) => { const d = Math.hypot(m[0] + 100, m[1]); return d > 750 ? d : 0; };
function onFix(pos) {
  const m = ll2m(pos.coords.latitude, pos.coords.longitude), first = !fix; fix = { m, acc: pos.coords.accuracy };
  const far = offCampus(m);
  gps.visible = !far; gps.position.set(m[0], D.groundAt(...m) + 1, m[1]); ringM.scale.setScalar(Math.min(120, fix.acc));
  if (first || follow) { if (far) { if (first) hint(t('gpsFar')(metres(far)), 6000); follow = false; } else { if (first) hint(t('gpsOn')(Math.round(fix.acc)), 4000); if (mode === 'map') flyTo([m[0], 0, m[1]], [m[0], 120, m[1] + 110], 900); follow = false; } }
  $('#t-gps').ariaPressed = String(!far); waiters.splice(0).forEach((f) => f(fix)); if (routeState?.from === 'me' && !first) computeRoute(true); wake();
}
function onGpsError() { if (watch !== null) navigator.geolocation.clearWatch(watch); watch = null; $('#t-gps').ariaPressed = 'false'; hint(t('gpsOff'), 6000); waiters.splice(0).forEach((f) => f(null)); }
function locate() {
  if (!navigator.geolocation) return onGpsError();
  follow = true; if (fix) { const f = offCampus(fix.m); if (f) hint(t('gpsFar')(metres(f)), 5000); else flyTo([fix.m[0], 0, fix.m[1]], [fix.m[0], 120, fix.m[1] + 110], 900); follow = false; } else hint(t('gpsWait'), 15000);
  if (watch === null) watch = navigator.geolocation.watchPosition(onFix, onGpsError, { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 });
}

// ---- place card & directions ------------------------------------------------------------------
let routeState = null, hintT;
function hint(s, ms) { const h = $('#hint'); h.textContent = s; h.hidden = false; clearTimeout(hintT); hintT = setTimeout(() => { h.hidden = true; }, ms); }
const door = (p) => p.door ?? p.at;
function closeCard() { $('#card').hidden = true; selected = null; pin.visible = false; routeState = null; drawRoute(null); if (location.hash) history.replaceState(null, '', location.pathname + location.search); wake(); }
function select(p, fly = true) {
  selected = p; routeState = null; drawRoute(null); $('#settings').hidden = true; panel = null; if (!groups[divisionOf(p)].visible) showDivision(divisionOf(p), true); closeDrop();
  pin.position.set(p.at[0], D.groundAt(...p.at) + p.h + 5, p.at[1]); pin.visible = true;
  history.replaceState(null, '', `#${p.id}`);
  $('#card').innerHTML = `<button class="x" aria-label="${t('close')}">×</button><h2>${p[lang]}</h2><p>${p['d' + lang]}</p>${p.v ? '' : `<p class="warn">${t('warn')}</p>`}<div class="acts"><button class="btn pri" id="go">${t('go')}</button><button class="btn" id="wk">${t('here')}</button><button class="btn" id="sh">${t('share')}</button></div>`;
  $('#card').hidden = false; $('#card .x').onclick = closeCard;
  $('#go').onclick = () => openRoute(p); $('#wk').onclick = () => { const a = [...door(p)]; if (door(p)[0] !== p.at[0] || door(p)[1] !== p.at[1]) a.look = p.at; enterWalk(a); };
  $('#sh').onclick = async () => { const url = location.href; try { if (coarse && navigator.share) await navigator.share({ title: p[lang], url }); else { await navigator.clipboard.writeText(url); hint(t('copied'), 2500); } } catch (e) { if (e.name !== 'AbortError') hint(url, 8000); } };
  if (fly) flyPlace(p); wake();
}
function openRoute(p) {
  routeState = { to: p, from: p.id === 'gate_s' ? 'gate_w' : 'gate_s', noStairs: store.get('nostairs') === '1' };
  const opt = D.PLACES.filter((q) => q !== p).map((q) => `<option value="${q.id}">${q[lang]}</option>`).join('');
  $('#card').innerHTML = `<button class="x" aria-label="${t('close')}">×</button><h2>${p[lang]}</h2><label>${t('from')}<select id="rf"><option value="me">${t('me')}</option>${opt}</select></label><label><input type="checkbox" id="ns" ${routeState.noStairs ? 'checked' : ''}>${t('nostairs')}</label><div id="ro" aria-live="polite"></div>`;
  $('#rf').value = routeState.from; $('#card .x').onclick = closeCard;
  $('#rf').onchange = (e) => { routeState.from = e.target.value; computeRoute(); };
  $('#ns').onchange = (e) => { routeState.noStairs = e.target.checked; store.set('nostairs', e.target.checked ? '1' : '0'); computeRoute(); };
  computeRoute();
}
async function computeRoute(quiet) {
  const s = routeState; if (!s) return; let a;
  if (s.from === 'me') {
    if (!fix) { $('#ro').textContent = t('gpsWait'); locate(); await new Promise((r) => waiters.push(r)); if (routeState !== s || s.from !== 'me') return; }
    if (!fix || offCampus(fix.m)) { drawRoute(null); $('#ro').textContent = fix ? t('gpsFar')(metres(offCampus(fix.m))) : t('gpsOff'); return; }
    a = fix.m;
  } else a = door(byId[s.from]);
  const r = getNav().route(a, door(s.to), s); s.result = r;
  if (!r) { drawRoute(null); $('#ro').textContent = t('noroute'); return; }
  $('#ro').innerHTML = `<p class="sum">${r.minutes} ${t('min')} · ${metres(r.length)}</p><p>${r.stairs ? t('stairs') + '. ' : ''}${t('approx')}</p>`;
  drawRoute(r.points);
  if (quiet) return;
  const xs = r.points.map((q) => q[0]), zs = r.points.map((q) => q[1]), x = (Math.min(...xs) + Math.max(...xs)) / 2, z = (Math.min(...zs) + Math.max(...zs)) / 2, d = Math.max(110, Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) * (innerWidth < innerHeight ? 1.7 : 1.05), o = innerWidth <= 640 ? d * 0.18 : 0;
  flyTo([x, 0, z + o], [x, d * 1.05, z + o + d * 0.55]);
}

// ---- search UI -----------------------------------------------------------------------------------
let cat = null, res = [], cur = -1; const q = $('#q');
function closeDrop() { $('#drop').hidden = true; q.ariaExpanded = 'false'; cur = -1; if (document.activeElement === q) q.blur(); }
function list() {
  res = search(q.value, cat); cur = q.value && res.length ? 0 : -1;
  $('#cats').innerHTML = [null, 'study', 'life', 'sport', 'home', 'outdoor', 'gate', 'parking', 'admin'].map((c) => `<button type="button" data-c="${c ?? ''}" aria-pressed="${c === cat}">${t(c ?? 'all')}</button>`).join('');
  $('#results').innerHTML = res.length ? res.map((p, i) => `<li role="option" id="o${i}" data-i="${i}" aria-selected="${i === cur}"><span class="dot" style="background:${COLORS[p.cat]}"></span>${p[lang]}<small>${t(p.cat)}</small></li>`).join('') : `<li class="none">${t('none')}</li>`;
  $('#drop').hidden = false; q.ariaExpanded = 'true';
}
q.addEventListener('focus', list); q.addEventListener('input', list);
q.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && res.length) { const p = res[Math.max(0, cur)]; q.value = ''; select(p); }
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); cur = (cur + (e.key === 'ArrowDown' ? 1 : -1) + res.length) % (res.length || 1); document.querySelectorAll('#results li').forEach((l, i) => { l.ariaSelected = String(i === cur); if (i === cur) l.scrollIntoView({ block: 'nearest' }); }); q.setAttribute('aria-activedescendant', `o${cur}`); }
});
$('#cats').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { cat = b.dataset.c || null; list(); } });
$('#results').addEventListener('click', (e) => { const l = e.target.closest('[data-i]'); if (l) { const p = res[l.dataset.i]; q.value = ''; select(p); } });

// ---- quality control ---------------------------------------------------------------------------------
const Q = { low: { dpr: 1, sh: 0, tree: 0.4 }, med: { dpr: 1.5, sh: 2048, tree: 0.75 }, high: { dpr: 2, sh: 4096, tree: 1 } };
let quality = store.get('quality') || 'auto', eff, dpr, stats = false;
const guess = () => (coarse ? ((navigator.deviceMemory ?? 4) >= 6 ? 'med' : 'low') : 'high');
function applyQuality(level) {
  eff = level; const s = Q[level]; dpr = Math.min(devicePixelRatio, s.dpr); renderer.setPixelRatio(dpr);
  if (renderer.shadowMap.enabled !== !!s.sh) { renderer.shadowMap.enabled = !!s.sh; scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); }
  if (s.sh) { sun.shadow.map?.dispose(); sun.shadow.map = null; sun.shadow.mapSize.set(s.sh, s.sh); }
  thin(s.tree); shadowKey = ''; resize();
}
let shadowKey = '';
function placeShadow() {
  if (!renderer.shadowMap.enabled) return;
  const w = mode === 'walk', c = w ? [me.x, me.z] : [controls.target.x, controls.target.z], R = w ? 95 : THREE.MathUtils.clamp(camera.position.distanceTo(controls.target) * 0.85, 120, 460), g = R / 5;
  const r = Math.round(R / 40) * 40 + 20, x = Math.round(c[0] / g) * g, z = Math.round(c[1] / g) * g, key = `${r}|${x}|${z}`;
  if (key === shadowKey) return; shadowKey = key;
  sun.target.position.set(x, 0, z); sun.position.set(x, 0, z).addScaledVector(sunDir, 700);
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 50, far: 1400 }); sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = (r / sun.shadow.mapSize.x) * 2.5; sun.shadow.bias = -0.0004; renderer.shadowMap.needsUpdate = true;
}
// In Auto, sustained slow frames lower resolution first, then the preset.
let fps = 0, winT = 0, winN = 0;
function adapt(dt) { // dt: real seconds between two consecutive drawn frames
  winT += dt; winN++; if (winT < 1.2) return;
  fps = winN / winT; winT = winN = 0;
  if (quality !== 'auto' || fps > 26) return;
  if (dpr > 1.01) { dpr = Math.max(1, dpr * 0.75); renderer.setPixelRatio(dpr); resize(); } else if (eff !== 'low') applyQuality(eff === 'high' ? 'med' : 'low'); else if (dpr > 0.7) { dpr = 0.7; renderer.setPixelRatio(dpr); resize(); }
}
function drawSettings() {
  $('#settings').innerHTML = `<button class="x" aria-label="${t('close')}">×</button><h2>${t('set')}</h2><div id="ql">${t('q')}</div><div class="seg" role="radiogroup" aria-labelledby="ql">${['auto', 'low', 'med', 'high'].map((k) => `<button role="radio" data-q="${k}" aria-checked="${k === quality}">${t(k)}</button>`).join('')}</div><label><input type="checkbox" id="sl" ${showLabels ? 'checked' : ''}>${t('labels')}</label><label><input type="checkbox" id="ss" ${stats ? 'checked' : ''}>${t('stats')}</label><label>${t('jumpH')}<input type="range" id="jh" min="${JUMP.min}" max="${JUMP.max}" step="0.1" value="${me.jump}"><output id="jv">${me.jump.toFixed(1)} m</output></label><small id="sv"></small>`;
  $('#settings .x').onclick = () => { $('#settings').hidden = true; panel = null; };
  $('#settings .seg').onclick = (e) => { const k = e.target.dataset.q; if (!k) return; quality = k; store.set('quality', k); applyQuality(k === 'auto' ? guess() : k); drawSettings(); };
  $('#sl').onchange = (e) => { showLabels = e.target.checked; store.set('labels', showLabels ? '1' : '0'); wake(); };
  $('#jh').oninput = (e) => { me.jump = +e.target.value; store.set('jump', me.jump); $('#jv').textContent = `${me.jump.toFixed(1)} m`; };
  $('#ss').onchange = (e) => { stats = e.target.checked; $('#sv').textContent = ''; wake(); };
}

// ---- toolbar & language ----------------------------------------------------------------------------------
const zoom = (k) => { const v = camera.position.clone().sub(controls.target); v.setLength(THREE.MathUtils.clamp(v.length() * k, 25, 1100)); flyTo(controls.target.toArray(), controls.target.clone().add(v).toArray(), 250); };
$('#t-in').onclick = () => zoom(0.7); $('#t-out').onclick = () => zoom(1.4);
$('#t-compass').onclick = () => { if (mode === 'walk') { me.yaw = THETA; wake(); return; } const v = camera.position.clone().sub(controls.target), h = Math.hypot(v.x, v.z), o = controls.target; flyTo(o.toArray(), [o.x + Math.sin(THETA) * h, camera.position.y, o.z + Math.cos(THETA) * h], 600); };
$('#t-gps').onclick = locate; $('#t-walk').onclick = () => (mode === 'walk' ? leaveWalk() : enterWalk()); $('#exit').onclick = leaveWalk;
// one panel, two contents: display settings or project divisions
let panel = null;
function togglePanel(k) { const s = $('#settings'); panel = s.hidden || panel !== k ? k : null; s.hidden = !panel; if (panel) redrawPanel(); }
const redrawPanel = () => (panel === 'div' ? drawDivisions() : drawSettings());
$('#t-set').onclick = () => togglePanel('set'); $('#t-div').onclick = () => togglePanel('div');
function drawDivisions() {
  $('#settings').innerHTML = `<button class="x" aria-label="${t('close')}">×</button><h2>${t('div')}</h2><small>${t('divHelp')}</small><ul class="divs">${DIVISIONS.map((d) => `<li><label><input type="checkbox" data-d="${d.id}" ${groups[d.id].visible ? 'checked' : ''}><span class="sw" style="background:${d.color}"></span><span>${d[lang]}<small>${t(`${progress(d.id)}_`)}</small></span></label><button class="btn" data-only="${d.id}">${t('only')}</button></li>`).join('')}</ul><button class="btn" data-only="">${t('showAll')}</button>`;
  $('#settings .x').onclick = () => { $('#settings').hidden = true; panel = null; };
}
function showDivision(id, on) { groups[id].visible = on; on ? me.hidden.delete(id) : me.hidden.add(id); shadowKey = ''; wake(); }
$('#settings').addEventListener('change', (e) => { const d = e.target.dataset.d; if (d) showDivision(d, e.target.checked); });
$('#settings').addEventListener('click', (e) => { const b = e.target.closest('[data-only]'); if (!b) return; const id = b.dataset.only; DIVISIONS.forEach((d) => showDivision(d.id, !id || d.id === id || d.id === 'ground')); drawDivisions(); focusDivision(id); });
function focusDivision(id) {
  const pts = SOLIDS.filter((o) => o.div === id).flatMap((o) => o.poly); if (!pts.length) { const h = home(); flyTo(h.t, h.p); return; }
  const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]), x = (Math.min(...xs) + Math.max(...xs)) / 2, z = (Math.min(...zs) + Math.max(...zs)) / 2, d = Math.max(140, Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs))) * (innerWidth < innerHeight ? 1.5 : 0.95);
  flyTo([x, 0, z], [x - d * 0.35, d * 0.75, z + d * 0.75]);
}
function setLang(l) {
  lang = l; store.set('lang', l); document.documentElement.lang = l; $('#lang').textContent = l === 'fr' ? 'EN' : 'FR'; $('#lang').ariaLabel = l === 'fr' ? 'English' : 'Français';
  q.placeholder = t('ph'); q.ariaLabel = t('ph'); $('#exit').textContent = t('exit'); $('#jump').textContent = t('jump'); $('#spl').textContent = t('speed'); $('#cll span').textContent = t('col');
  for (const [id, k] of [['compass', 'north'], ['in', 'zin'], ['out', 'zout'], ['gps', 'gps'], ['walk', 'walk'], ['set', 'set'], ['div', 'div'], ['ids', 'ids']]) { const b = $(`#t-${id}`); b.title = t(k); b.ariaLabel = t(k); }
  $('#credit').innerHTML = `${t('data')} · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>`;
  labels.forEach((o) => { o.el.lastElementChild.textContent = o.p[l]; o.w = 0; });
  if (!$('#settings').hidden) redrawPanel(); if (!$('#drop').hidden) list(); if (inspecting) drawIds(); if (selected) { const p = selected, r = routeState; select(p, false); if (r) openRoute(p); } wake();
}
$('#lang').onclick = () => setLang(lang === 'fr' ? 'en' : 'fr');

// ---- loop: renders only when something changed (saves phone battery) ----------------------------------------
function resize() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; if (mode === 'walk') camera.fov = innerWidth < innerHeight ? 72 : 62; camera.updateProjectionMatrix(); wake(); }
addEventListener('resize', resize);
let last = performance.now(), prevDrawn = false; const dir = new THREE.Vector3();
function frame(now) {
  requestAnimationFrame(frame); const real = (now - last) / 1000, dt = Math.min(0.1, real); last = now;
  if (tween) { const k = Math.min(1, (now - tween.s) / tween.ms), e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2; camera.position.lerpVectors(tween.a.p, tween.b.p, e); controls.target.lerpVectors(tween.a.t, tween.b.t, e); camera.lookAt(controls.target); if (k === 1) tween = null; wake(); }
  else if (mode === 'walk') stepWalk(dt);
  else { controls.update(); const T = controls.target; if (Math.abs(T.x) > 700 || Math.abs(T.z) > 600) { T.x = THREE.MathUtils.clamp(T.x, -700, 700); T.z = THREE.MathUtils.clamp(T.z, -600, 600); } const g = D.groundAt(camera.position.x, camera.position.z) + 3; if (camera.position.y < g) camera.position.y = g; }
  if (dirty <= 0) { prevDrawn = false; winT = winN = 0; return; } dirty--;
  if (prevDrawn && real > 0 && real < 2) adapt(real); prevDrawn = true;
  if (mode === 'map') { const n = Math.max(1, camera.position.distanceTo(controls.target) / 60); if (Math.abs(n - camera.near) > n * 0.2) { camera.near = n; camera.updateProjectionMatrix(); } }
  const s = THREE.MathUtils.clamp(camera.position.distanceTo(gps.position) / 70, 0.5, 6); dotM.scale.setScalar(s); halo.scale.setScalar(s);
  placeShadow(); renderer.render(scene, camera); drawLabels();
  camera.getWorldDirection(dir); $('#needle').style.transform = `rotate(${-bearing(dir.x, dir.z)}deg)`;
  if (stats && $('#sv')) $('#sv').textContent = `${Math.round(fps)} fps · ${renderer.info.render.calls} draw calls · ${(renderer.info.render.triangles / 1000).toFixed(0)}k tris · ${eff} · ×${dpr.toFixed(2)}`;
}
// elements edited in Blender: solid if the original was, or if it is new
const wasSolid = new Set(SOLIDS.map((s) => rootOf(s.eid))), loose = /^(lamp|bench|banner|palm|olive|shrub|hedge|cypress|car|goal|floodlight)_/;
const fromBlender = loadBlender(groups, env, (id) => wasSolid.has(id) || (ADDED.includes(id) && !loose.test(id))).then((b) => { me.bodies = b; inspector = inspecting ? new Inspector(scene) : null; shadowKey = ''; wake(); }).catch((e) => { console.error(e); hint(t('noBlend'), 8000); });
setLang(lang); applyQuality(quality === 'auto' ? guess() : quality);
const openHash = () => { const p = byId[location.hash.slice(1)]; if (p && p !== selected) select(p); };
addEventListener('hashchange', openHash); openHash();
requestAnimationFrame((n) => { frame(n); const b = $('#boot'); b.style.opacity = 0; setTimeout(() => b.remove(), 450); });
// hooks for the automated browser check
window.__campus = { ready: fromBlender, renderer, scene, camera, controls, me, info: () => ({ mode, eff, dpr, fps, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, gps: gps.visible && gps.position.toArray(), route: routeState?.result && { m: routeState.result.length, stairs: routeState.result.stairs }, selected: selected?.id }), view: (p, q) => { tween = null; camera.position.set(...p); controls.target.set(...q); controls.update(); wake(); }, enterWalk, ids: () => (inspector ??= new Inspector(scene)).all(), picked: () => picked.map((p) => p.id) };
