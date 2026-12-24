import { PLACES } from './data.js';
export const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’'–-]/g, ' ').replace(/\s+/g, ' ').trim();
const index = PLACES.map((p) => ({ p, name: norm(`${p.fr} ${p.en}`), kw: norm(p.kw) }));
const lev1 = (a, b) => { // edit distance ≤ 1, for typos
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
};
export function search(q, cat) {
  const words = norm(q).split(' ').filter(Boolean);
  const hits = index.map(({ p, name, kw }) => {
    if (cat && p.cat !== cat) return null;
    let score = 0, fuzzy = false;
    for (const w of words) {
      const N = name.split(' '), K = kw.split(' ');
      const s = N.includes(w) ? 10 : N.some((t) => t.startsWith(w)) ? 7 : K.includes(w) ? 6 : K.some((t) => t.startsWith(w)) ? 4 : w.length > 3 && [...N, ...K].some((t) => lev1(t, w) || lev1(t.slice(0, w.length), w)) ? 2 : 0;
      if (!s) return null; score += s; fuzzy ||= s === 2;
    }
    return { p, score, fuzzy };
  }).filter(Boolean).sort((a, b) => b.score - a.score);
  // typo matches only count when nothing matches properly
  const exact = hits.filter((h) => !h.fuzzy);
  return (exact.length ? exact : hits).map((h) => h.p);
}
