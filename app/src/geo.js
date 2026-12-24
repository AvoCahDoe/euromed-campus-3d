// Georeferencing. Campus data is traced in pixels of a zoom-18 Web-Mercator
// mosaic (tile origin below), so every pixel has an exact WGS84 position.
// World frame: 1 unit = 1 metre, x = campus "east" (cardo-perpendicular),
// z = campus "south". The campus grid is rotated ~17.2° from true north.
const Z = 18, TX = 127378, TY = 104676;
const WORLD = 256 * 2 ** Z;
const OX = 1350, OY = 800; // origin pixel
const LAT0 = 34.0444;
export const M_PER_PX = (40075016.686 * Math.cos((LAT0 * Math.PI) / 180)) / WORLD;
export const THETA = (17.2 * Math.PI) / 180;
const C = Math.cos(THETA), S = Math.sin(THETA);

export function px2m([px, py]) {
  const dx = (px - OX) * M_PER_PX, dy = (py - OY) * M_PER_PX;
  return [dx * C - dy * S, dx * S + dy * C];
}
export function m2px([x, z]) {
  return [(x * C + z * S) / M_PER_PX + OX, (-x * S + z * C) / M_PER_PX + OY];
}
export function ll2px(lat, lon) {
  const r = (lat * Math.PI) / 180;
  return [
    ((lon + 180) / 360) * WORLD - TX * 256,
    ((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * WORLD - TY * 256,
  ];
}
export const ll2m = (lat, lon) => px2m(ll2px(lat, lon));
export function m2ll(p) {
  const [px, py] = m2px(p);
  const lon = ((px + TX * 256) / WORLD) * 360 - 180;
  const n = Math.PI * (1 - (2 * (py + TY * 256)) / WORLD);
  return [(Math.atan(Math.sinh(n)) * 180) / Math.PI, lon];
}
// Compass bearing (deg, clockwise from true north) of a world direction.
export const bearing = (x, z) =>
  ((Math.atan2(x * C + z * S, x * S - z * C) * 180) / Math.PI + 360) % 360;

// The satellite looked from the south-east: a roof H metres up is displaced
// up-left. This moves a traced roof point back over its real footprint.
const LEAN = 0.5;
export const roof2ground = ([px, py], H) =>
  px2m([px + (LEAN * H) / M_PER_PX, py + (LEAN * H) / M_PER_PX]);

// ---- polygon helpers -------------------------------------------------------
export function inPoly([x, y], poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
export function segDist([x, y], [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}
export const polyDist = (p, poly) =>
  poly.reduce((d, a, i) => Math.min(d, segDist(p, a, poly[(i + 1) % poly.length])), Infinity);
export const lineDist = (p, line) => {
  let d = Infinity;
  for (let i = 1; i < line.length; i++) d = Math.min(d, segDist(p, line[i - 1], line[i]));
  return d;
};
export const area = (p) =>
  p.reduce((s, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]; return s + x * b - a * y; }, 0) / 2;
export const centroid = (p) => {
  const n = p.length;
  return [p.reduce((s, q) => s + q[0], 0) / n, p.reduce((s, q) => s + q[1], 0) / n];
};
// Axis-aligned rectangle best matching 4 traced corners (NW, NE, SE, SW).
export const fitRect = ([a, b, c, d]) => ({
  x0: (a[0] + d[0]) / 2, x1: (b[0] + c[0]) / 2,
  z0: (a[1] + b[1]) / 2, z1: (c[1] + d[1]) / 2,
});
export const rectPoly = ({ x0, x1, z0, z1 }) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
