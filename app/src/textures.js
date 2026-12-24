import * as THREE from 'three';
import { rng } from './batch.js';
function make(size, metres, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / metres, 1 / metres);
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
export const grassTex = () => make(256, 9, (g, s) => { g.fillStyle = '#e9e9e9'; g.fillRect(0, 0, s, s); noise(g, s, 9000, 0.28, rng(3)); });
export const concreteTex = () => make(256, 5, (g, s) => {
  g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, s, s); noise(g, s, 3000, 0.08, rng(5));
  g.strokeStyle = 'rgba(0,0,0,.12)'; g.strokeRect(0, 0, s, s);
});
// Promenade paving: dark stone lozenges framed by pale diagonal bands (photo).
export const latticeTex = () => make(512, 7, (g, s) => {
  g.fillStyle = '#6f737d'; g.fillRect(0, 0, s, s);
  g.strokeStyle = 'rgba(255,255,255,.13)'; g.lineWidth = 2;
  for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(0, (i * s) / 8); g.lineTo(s, (i * s) / 8); g.moveTo((i * s) / 8, 0); g.lineTo((i * s) / 8, s); g.stroke(); }
  g.strokeStyle = '#d6d3cc'; g.lineWidth = s * 0.13;
  for (const o of [-s, 0, s]) { g.beginPath(); g.moveTo(o - 40, -40); g.lineTo(o + s + 40, s + 40); g.moveTo(o + s + 40, -40); g.lineTo(o - 40, s + 40); g.stroke(); }
  noise(g, s, 4000, 0.08, rng(8));
});
// White perforated panels ("moucharabieh") of the tower and agora.
export const mouchTex = () => make(256, 5, (g, s) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s); g.fillStyle = '#4b5361';
  const r = rng(12), n = 8, k = s / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    if (r() < 0.3) continue;
    const x = (i + 0.5) * k, y = (j + 0.5) * k, q = k * (0.22 + r() * 0.2);
    g.beginPath(); g.moveTo(x - q, y); g.lineTo(x, y - q); g.lineTo(x + q, y); g.lineTo(x, y + q); g.fill();
  }
});
// Residence façade, one 3.3 × 3.3 m bay
export const resTex = () => make(256, 3.3, (g, s) => {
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
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
};
export const solarTex = () => make(256, 4, (g, s) => {
  g.fillStyle = '#1b2738'; g.fillRect(0, 0, s, s); g.strokeStyle = '#8d9aa8'; g.lineWidth = 5; g.strokeRect(0, 0, s / 2, s); g.strokeRect(s / 2, 0, s / 2, s);
  g.lineWidth = 1; g.strokeStyle = '#3d5270'; for (let i = 1; i < 16; i++) { g.beginPath(); g.moveTo(0, (i * s) / 16); g.lineTo(s, (i * s) / 16); g.moveTo((i * s) / 16, 0); g.lineTo((i * s) / 16, s); g.stroke(); }
});
