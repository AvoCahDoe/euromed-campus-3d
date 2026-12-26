import * as THREE from 'three';
import { rng } from './batch.js';
function make(name, size, metres, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.name = name; t.repeat.set(1 / metres, 1 / metres);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const noise = (g, s, n, a, r) => {
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,0,0'},${a * r()})`;
    const k = 1 + r() * 3; g.fillRect(r() * s, r() * s, k, k);
  }
};
const blot = (g, s, n, k, a, r) => { // soft seamless patches
  for (let i = 0; i < n; i++) {
    const x = r() * s, y = r() * s, q = k * (0.5 + r()), c = r() > 0.5 ? '255,255,255' : '0,0,0';
    for (const ox of [-s, 0, s]) for (const oy of [-s, 0, s]) { const h = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, q); h.addColorStop(0, `rgba(${c},${a})`); h.addColorStop(1, `rgba(${c},0)`); g.fillStyle = h; g.fillRect(x + ox - q, y + oy - q, q * 2, q * 2); }
  }
};
const base = (g, s, c) => { g.fillStyle = c; g.fillRect(0, 0, s, s); };
export const grassTex = () => make('grass', 512, 7, (g, s) => { // short blades
  const r = rng(3); base(g, s, '#dcdcd6'); blot(g, s, 60, 70, 0.035, r);
  for (let i = 0; i < 15000; i++) { const x = r() * s, y = r() * s, l = 3 + r() * 8, v = Math.floor(120 + r() * 135); g.strokeStyle = `rgba(${v},${v},${Math.floor(v * 0.8)},.42)`; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 5, y - l); g.stroke(); }
});
export const soilTex = () => make('soil', 512, 14, (g, s) => { // dry earth with clods and stones
  const r = rng(4); base(g, s, '#e4e0da'); blot(g, s, 90, 60, 0.03, r); noise(g, s, 14000, 0.2, r);
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(90,80,65,${0.15 + r() * 0.25})`; g.beginPath(); g.ellipse(r() * s, r() * s, 1 + r() * 3, 1 + r() * 2, r() * 3, 0, 7); g.fill(); }
});
export const asphaltTex = () => make('asphalt', 512, 6, (g, s) => { const r = rng(6); base(g, s, '#e6e6e6'); blot(g, s, 40, 80, 0.025, r); noise(g, s, 26000, 0.2, r); });
export const concreteTex = () => make('concrete', 512, 4, (g, s) => { // large slabs with joints
  const r = rng(5); base(g, s, '#f0efec'); blot(g, s, 40, 80, 0.02, r); noise(g, s, 6000, 0.08, r);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.fillStyle = `rgba(0,0,0,${r() * 0.05})`; g.fillRect((i * s) / 2, (j * s) / 2, s / 2, s / 2); }
  g.strokeStyle = 'rgba(70,60,45,.3)'; g.lineWidth = 3; g.strokeRect(0, 0, s, s); g.strokeRect(s / 2, -4, s, s + 8); g.strokeRect(-4, s / 2, s + 8, s);
});
// Promenade paving: dark stone lozenges framed by pale diagonal bands (photo).
export const latticeTex = () => make('lattice', 512, 7, (g, s) => {
  g.fillStyle = '#6f737d'; g.fillRect(0, 0, s, s);
  g.strokeStyle = 'rgba(255,255,255,.13)'; g.lineWidth = 2;
  for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(0, (i * s) / 8); g.lineTo(s, (i * s) / 8); g.moveTo((i * s) / 8, 0); g.lineTo((i * s) / 8, s); g.stroke(); }
  g.strokeStyle = '#d6d3cc'; g.lineWidth = s * 0.13;
  for (const o of [-s, 0, s]) { g.beginPath(); g.moveTo(o - 40, -40); g.lineTo(o + s + 40, s + 40); g.moveTo(o + s + 40, -40); g.lineTo(o - 40, s + 40); g.stroke(); }
  noise(g, s, 4000, 0.08, rng(8));
});
// White perforated panels ("moucharabieh") of the tower and agora.
export const mouchTex = () => make('mouch', 256, 5, (g, s) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); g.fillStyle = '#4b5361';
  const r = rng(12), n = 8, k = s / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    if (r() < 0.3) continue;
    const x = (i + 0.5) * k, y = (j + 0.5) * k, q = k * (0.22 + r() * 0.2);
    g.beginPath(); g.moveTo(x - q, y); g.lineTo(x, y - q); g.lineTo(x + q, y); g.lineTo(x, y + q); g.fill();
  }
});
// Residence façade, one 3.3 × 3.3 m bay
export const resTex = () => make('res', 256, 3.3, (g, s) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s);
  g.fillStyle = '#c9ccd0'; g.fillRect(s * 0.28, s * 0.16, s * 0.4, s * 0.58);
  g.fillStyle = '#39434f'; g.fillRect(s * 0.32, s * 0.19, s * 0.32, s * 0.52);
  g.fillStyle = '#e8e8e8'; g.fillRect(s * 0.47, s * 0.19, s * 0.02, s * 0.52);
  g.strokeStyle = '#50555c'; g.lineWidth = 3; g.strokeRect(s * 0.28, s * 0.55, s * 0.4, s * 0.19);
  g.beginPath(); g.moveTo(s * 0.28, s * 0.64); g.lineTo(s * 0.68, s * 0.64); g.stroke();
});
export const signTex = () => {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d'); g.fillStyle = '#f4f3ef'; g.fillRect(0, 0, 512, 128);
  g.fillStyle = '#4b5361'; g.font = '700 104px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('UEMF', 256, 68);
  const t = new THREE.CanvasTexture(c); t.name = 'sign'; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
};
export const solarTex = () => make('solar', 256, 4, (g, s) => {
  g.fillStyle = '#1b2738'; g.fillRect(0, 0, s, s); g.strokeStyle = '#8d9aa8'; g.lineWidth = 5; g.strokeRect(0, 0, s / 2, s); g.strokeRect(s / 2, 0, s / 2, s);
  g.lineWidth = 1; g.strokeStyle = '#3d5270'; for (let i = 1; i < 16; i++) { g.beginPath(); g.moveTo(0, (i * s) / 16); g.lineTo(s, (i * s) / 16); g.moveTo((i * s) / 16, 0); g.lineTo((i * s) / 16, s); g.stroke(); }
});
