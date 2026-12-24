// Element ids. Every visible element has one; in the app, open it with ?dev
// and press the ID button (or key I), then tap the element.
//   b1, path-07, lamp_58_20   the element; loose objects are named by position (x_z in metres)
//   road-03/kerb              one part of an element
// To delete an element, add its id here. Listing `road-03` also removes its parts.
// Never delete or reorder entries in data.js instead: numbered ids would shift.
export const REMOVED = [];
// Preview without editing: ?hide=b1,path-07
const ask = typeof location === 'undefined' ? [] : (new URLSearchParams(location.search).get('hide') || '').split(',').filter(Boolean);
const removed = new Set([...REMOVED, ...ask]);
export const rootOf = (id) => id.split('/')[0];
export const gone = (id, set = removed) => !!id && (set.has(id) || set.has(rootOf(id)));
export const num = (i) => String(i + 1).padStart(2, '0');
export const posId = (kind, x, z) => `${kind}_${Math.round(x) || 0}_${Math.round(z) || 0}`;
// Name a list of { x, z } by position; a letter separates items in the same square metre.
export function nameAll(kind, list) {
  const seen = new Map();
  for (const o of list) { const id = posId(kind, o.x, o.z), n = seen.get(id) ?? 0; seen.set(id, n + 1); o.id = n ? id + String.fromCharCode(97 + n) : id; }
  return list;
}
