// The project is finalised one division at a time. Each division is made of
// parts; `true` shows a part with textures and details, `false` as plain volumes.
// Big buildings stay plain until their division is worked on.
// Preview without editing: ?detail=teaching  or  ?detail=all
export const DETAIL = {
  ground: true, // terrain, roads, paths, paving, garden, pitch and court surfaces
  teaching: false, // B1-B4 and the patio amphitheatre
  stairs: true, // grand stairs, cascade, footbridges
  agora: false, // library, shops, agora, tower
  preau: true, // forecourt canopy
  sport: false, // sports hall and garden wing
  stadium: true, // stands, goals, floodlights
  residences: false,
  landscape: true, // theatre, trees, play areas, lamps, benches
  edges: true, // gates, carports, cars, small pavilions
  west: false, // west building
  context: false, // neighbourhood
};
const PARTS = { teaching: ['teaching', 'stairs'], agora: ['agora', 'preau'], sport: ['sport', 'stadium'], edges: ['edges', 'west'] };
export const DIVISIONS = [
  { id: 'ground', color: '#b7b0a2', fr: '1. Sol, routes et chemins', en: '1. Ground, roads and paths' },
  { id: 'teaching', color: '#b9cbe6', fr: '2. Blocs B1 à B4', en: '2. Blocks B1 to B4' },
  { id: 'agora', color: '#f0d3b2', fr: '3. Agora, bibliothèque, tour', en: '3. Agora, library, tower' },
  { id: 'sport', color: '#b9dcc0', fr: '4. Sport et stade', en: '4. Sports and stadium' },
  { id: 'residences', color: '#d9c6e2', fr: '5. Résidences', en: '5. Residences' },
  { id: 'landscape', color: '#efe8d8', fr: '6. Parc, théâtre, végétation', en: '6. Park, theatre, planting' },
  { id: 'edges', color: '#cdd6dc', fr: '7. Accès, parkings, pavillons', en: '7. Gates, parking, pavilions' },
  { id: 'context', color: '#e2dfd8', fr: '8. Quartier voisin', en: '8. Neighbourhood' },
];
const ask = typeof location === 'undefined' ? [] : (new URLSearchParams(location.search).get('detail') || '').split(',');
const byId = Object.fromEntries(DIVISIONS.map((d) => [d.id, d]));
export const detailed = (id) => DETAIL[id] || ask.includes(id) || ask.includes('all');
// 'all', 'some' or 'none' of a division's parts are detailed
export const progress = (id) => { const p = (PARTS[id] ?? [id]).map(detailed); return p.every(Boolean) ? 'all' : p.some(Boolean) ? 'some' : 'none'; };
export const tint = (id) => byId[id].color;
// which division a searchable place belongs to
export const divisionOf = (p) => ({ b1: 'teaching', b2: 'teaching', b3: 'teaching', b4: 'teaching', amphi: 'teaching', stairs: 'teaching', library: 'agora', agora: 'agora', services: 'agora', tower: 'agora', garden: 'agora', preau: 'agora', sport: 'sport', stadium: 'sport', courts: 'sport', theatre: 'landscape', park: 'landscape' }[p.id] ?? (p.cat === 'home' ? 'residences' : 'edges'));
