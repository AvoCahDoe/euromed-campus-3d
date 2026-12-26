// First-person player physics. No three.js here, so it is tested in Node.
import { inPoly, polyDist } from './geo.js';
export const EYE = 1.68, RADIUS = 0.45, STEP = 0.45, GRAVITY = 12;
export const SPEED = { min: 3, max: 40, def: 12 };     // km/h
export const JUMP = { min: 0.5, max: 6, def: 1.2 };    // metres
export const RUN = 2;                                  // Shift multiplier
export class Player {
  constructor(solids, ground) {
    this.ground = ground; this.hidden = new Set(); this.bodies = []; // MeshBody list: elements edited in Blender
    this.solids = solids.map((s) => { const xs = s.poly.map((p) => p[0]), zs = s.poly.map((p) => p[1]); return { ...s, bx: [Math.min(...xs) - 1, Math.max(...xs) + 1, Math.min(...zs) - 1, Math.max(...zs) + 1] }; });
    Object.assign(this, { x: 0, y: 0, z: 0, vy: 0, yaw: 0, pitch: 0, grounded: true, clip: true, speed: SPEED.def, jump: JUMP.def });
  }
  meshes() { return this.bodies.filter((b) => !this.hidden.has(b.div)); }
  near(x, z) { return this.solids.filter((s) => !this.hidden.has(s.div) && x > s.bx[0] && x < s.bx[1] && z > s.bx[2] && z < s.bx[3]); }
  inside(s, x, z) { return inPoly([x, z], s.poly) && !(s.hole && inPoly([x, z], s.hole)); }
  // highest surface at or just above the feet
  floor(x, z, y) {
    let f = this.ground(x, z);
    for (const s of this.near(x, z)) if (s.h <= y + STEP && s.h > f && this.inside(s, x, z)) f = s.h;
    for (const b of this.meshes()) f = Math.max(f, b.floor(x, z, y + STEP));
    return f;
  }
  // Dropping off a ledge leaves you closer to its wall than RADIUS: let the player walk clear.
  // With `clip` off walls do not stop you; floors, roofs and stairs still carry you.
  blocked(x, z, y) {
    if (!this.clip) return false;
    if (this.ground(x, z) > y + 0.9) return true;
    if (this.meshes().some((b) => b.hits(x, z, y + STEP, y + EYE + 0.15, RADIUS))) return true;
    return this.near(x, z).some((s) => s.h > y + STEP && (s.y0 === undefined || s.y0 < y + EYE + 0.15) && (this.inside(s, x, z) || polyDist([x, z], s.poly) < RADIUS || (s.hole && polyDist([x, z], s.hole) < RADIUS)));
  }
  // Only possible after switching collision back on inside a building.
  embedded() { return this.near(this.x, this.z).some((s) => s.y0 === undefined && s.h > this.y + STEP && this.inside(s, this.x, this.z)) || this.meshes().some((b) => b.within(this.x, this.z, this.y + STEP)); }
  place(x, z) { this.x = x; this.z = z; this.vy = 0; this.y = this.ground(x, z); this.grounded = true; }
  // f/s: forward and sideways input (-1..1). Returns true if anything moved.
  step(dt, { f = 0, s = 0, run = false, jump = false } = {}) {
    const l = Math.hypot(f, s), v = l > 0.05 ? (this.speed / 3.6) * (run ? RUN : 1) * Math.min(1, l) : 0;
    if (!v && this.grounded && !jump) { const g = this.floor(this.x, this.z, this.y); if (Math.abs(g - this.y) < 1e-4) return false; }
    if (jump && this.grounded) { this.vy = Math.sqrt(2 * GRAVITY * this.jump); this.grounded = false; }
    const S = Math.sin(this.yaw), C = Math.cos(this.yaw), dx = v ? ((-S * f + C * s) / l) * v : 0, dz = v ? ((-C * f - S * s) / l) * v : 0;
    const n = Math.max(1, Math.ceil((v * dt) / 0.25), Math.ceil(dt / 0.02)), h = dt / n; // small steps: no tunnelling
    for (let i = 0; i < n; i++) {
      const X = this.x + dx * h, Z = this.z + dz * h;
      if (v && this.blocked(this.x, this.z, this.y)) {
        if (this.embedded()) { this.x = X; this.z = Z; } // walk out freely
        else if (this.ground(X, Z) <= this.y + 0.9 && !this.near(X, Z).some((q) => q.h > this.y + STEP && q.y0 === undefined && this.inside(q, X, Z)) && !this.meshes().some((b) => b.hits(X, Z, this.y + STEP, this.y + EYE + 0.15, 0.15))) { this.x = X; this.z = Z; }
      } else if (v) {
        if (!this.blocked(X, Z, this.y)) { this.x = X; this.z = Z; }
        else if (!this.blocked(X, this.z, this.y)) this.x = X; // slide along walls
        else if (!this.blocked(this.x, Z, this.y)) this.z = Z;
      }
      const g = this.floor(this.x, this.z, this.y);
      if (this.grounded && this.y - g < STEP) { this.y = g; continue; } // follow slopes and steps
      this.grounded = false;
      this.y += this.vy * h - 0.5 * GRAVITY * h * h; this.vy -= GRAVITY * h;
      const roof = this.clip && this.vy > 0 && this.near(this.x, this.z).find((q) => q.y0 !== undefined && this.y + EYE + 0.15 > q.y0 && this.y < q.y0 && this.inside(q, this.x, this.z));
      if (roof) { this.y = roof.y0 - EYE - 0.15; this.vy = 0; }
      if (this.clip && this.vy > 0) for (const b of this.meshes()) { const c = b.ceiling(this.x, this.z, this.y + STEP); if (this.y + EYE + 0.15 > c) { this.y = c - EYE - 0.15; this.vy = 0; } }
      if (this.vy <= 0 && this.y <= g) { this.y = g; this.vy = 0; this.grounded = true; }
    }
    return true;
  }
}
