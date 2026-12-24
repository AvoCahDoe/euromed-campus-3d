// The project is finalised one division at a time.
// detail:false -> plain volumes only. Set detail:true once a division is being
// finished; its detailed geometry is already written in buildings/nature/ground.js.
// Preview without editing: ?detail=teaching  or  ?detail=all
export const DIVISIONS = [
  { id: 'ground', detail: false, color: '#b7b0a2', fr: '1. Sol, routes et chemins', en: '1. Ground, roads and paths' },
  { id: 'teaching', detail: false, color: '#b9cbe6', fr: '2. Blocs B1 à B4', en: '2. Blocks B1 to B4' },
  { id: 'agora', detail: false, color: '#f0d3b2', fr: '3. Agora, bibliothèque, tour', en: '3. Agora, library, tower' },
  { id: 'sport', detail: false, color: '#b9dcc0', fr: '4. Sport et stade', en: '4. Sports and stadium' },
  { id: 'residences', detail: false, color: '#d9c6e2', fr: '5. Résidences', en: '5. Residences' },
  { id: 'landscape', detail: false, color: '#efe8d8', fr: '6. Parc, théâtre, végétation', en: '6. Park, theatre, planting' },
  { id: 'edges', detail: false, color: '#cdd6dc', fr: '7. Accès, parkings, pavillons', en: '7. Gates, parking, pavilions' },
  { id: 'context', detail: false, color: '#e2dfd8', fr: '8. Quartier voisin', en: '8. Neighbourhood' },
];
const ask = typeof location === 'undefined' ? [] : (new URLSearchParams(location.search).get('detail') || '').split(',');
const byId = Object.fromEntries(DIVISIONS.map((d) => [d.id, d]));
export const detailed = (id) => byId[id].detail || ask.includes(id) || ask.includes('all');
export const tint = (id) => byId[id].color;
// which division a searchable place belongs to
export const divisionOf = (p) => ({ b1: 'teaching', b2: 'teaching', b3: 'teaching', b4: 'teaching', amphi: 'teaching', stairs: 'teaching', library: 'agora', agora: 'agora', services: 'agora', tower: 'agora', garden: 'agora', preau: 'agora', sport: 'sport', stadium: 'sport', courts: 'sport', theatre: 'landscape', park: 'landscape' }[p.id] ?? (p.cat === 'home' ? 'residences' : 'edges'));
