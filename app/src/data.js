// Campus survey data. Pixel coordinates (see geo.js). Sources per item:
//  aerial = traced from imagery · doc = Transsolar DCE report 26/05/2015
//  photo = official ueuromed.org photos · est = estimated
import { px2m, roof2ground, fitRect, rectPoly } from './geo.js';
import { num } from './edits.js';

const roofRect = (pts, H) => fitRect(pts.map((p) => roof2ground(p, H)));
const roofPoly = (pts, H) => pts.map((p) => roof2ground(p, H));
const P = (pts) => pts.map(px2m);

// ---- levels (doc p.20: NGM +400 = 0.00) -----------------------------------
export const LEVELS = { low: [0, 5.25, 9.55], lowTop: 15, high: [5.25, 9.55, 13.85, 18.15], highTop: 23.5 };

// ---- the four teaching / research blocks ----------------------------------
const traced = {
  b1: roofRect([[1275, 675], [1417.5, 628.5], [1455, 770], [1312, 817]], 15),
  b2: roofRect([[1448.5, 617.5], [1595, 572.5], [1642.5, 714], [1492.5, 757.5]], 15),
  b3: roofRect([[1212.5, 497.5], [1356, 452], [1395, 600], [1255, 637]], 23.5),
  b4: roofRect([[1387.5, 442.5], [1532.5, 397.5], [1572.5, 539], [1429, 582.5]], 23.5),
};
// The architects' plan has all four on one strict grid: align traces to it.
const avg = (...v) => v.reduce((a, b) => a + b) / v.length;
const SIZE = 73.5;
const cx = (r) => (r.x0 + r.x1) / 2, cz = (r) => (r.z0 + r.z1) / 2;
const west = avg(cx(traced.b1), cx(traced.b3)), east = avg(cx(traced.b2), cx(traced.b4));
const south = avg(cz(traced.b1), cz(traced.b2)), north = avg(cz(traced.b3), cz(traced.b4));
const sq = (x, z) => ({ x0: x - SIZE / 2, x1: x + SIZE / 2, z0: z - SIZE / 2, z1: z + SIZE / 2 });
export const TRACED = traced;
export const BLOCKS = {
  b1: { ...sq(west, south), base: 0, floors: LEVELS.low, top: 15, patio: '#1f6f6b', loggia: '#f07a1a', notch: true },
  b2: { ...sq(east, south), base: 0, floors: LEVELS.low, top: 15, patio: '#2f7d4f', loggia: '#d9c80e' },
  b3: { ...sq(west, north), base: 0, floors: LEVELS.high, top: 23.5, patio: '#1f55b5', loggia: '#c4473a' },
  b4: { ...sq(east, north), base: 0, floors: LEVELS.high, top: 23.5, patio: '#d9952b', loggia: '#d9c80e' },
};
export const WING = 18; // wing depth, doc p.40 (patio ≈ 37.5 m)
export const CARDO = { x0: BLOCKS.b1.x1, x1: BLOCKS.b2.x0 };
export const NORTH_FACE = BLOCKS.b3.z1; // south façade line of B3/B4
export const STAIR = { z0: NORTH_FACE - 13, z1: NORTH_FACE };

// ---- terrain: height is a piecewise-linear function of z only --------------
// (SRTM: ~410 m north edge → ~397 m at the RN6)
export const PROFILE = [
  [-900, 14], [-330, 9], [BLOCKS.b3.z0, 5.25], [NORTH_FACE - 40, 5.25], [NORTH_FACE, 0],
  [150, 0], [230, -2.5], [900, -8],
];
export function terrain(z) {
  if (z <= PROFILE[0][0]) return PROFILE[0][1];
  for (let i = 1; i < PROFILE.length; i++) {
    const [z1, h1] = PROFILE[i], [z0, h0] = PROFILE[i - 1];
    if (z <= z1) return h0 + ((h1 - h0) * (z - z0)) / (z1 - z0);
  }
  return PROFILE.at(-1)[1];
}
export const inCardo = (x, z) => x > CARDO.x0 && x < CARDO.x1 && z < STAIR.z1 && z > BLOCKS.b3.z0;
export function groundAt(x, z) {
  if (inCardo(x, z)) return 5.25 * Math.min(1, (STAIR.z1 - z) / (STAIR.z1 - STAIR.z0));
  return terrain(z);
}

// ---- south complex ---------------------------------------------------------
export const HALL = roofRect([[997, 956], [1110, 925], [1178, 1148], [1068, 1182]], 13);
export const PITCH = fitRect(P([[1168, 922], [1300, 882], [1358, 1084], [1228, 1123.2]]));
export const EASTWING = roofRect([[1332, 854], [1372, 842], [1440, 1062], [1396, 1074]], 8);
export const PREAU = roofRect([[1415, 995], [1540, 955], [1560, 1015], [1440, 1060]], 10);
export const COMPLEX = roofRect([[1507, 795], [1740, 727], [1812, 950], [1562, 1022]], 12);
export const AGORA = { za: COMPLEX.z0 + 29, zb: COMPLEX.z0 + 71, xm: COMPLEX.x0 + 87 };
// Library: west end of the north bar, facing B2 (confirmed on site; its length is estimated).
export const LIBRARY = { x0: COMPLEX.x0, x1: COMPLEX.x0 + 42, z0: COMPLEX.z0, z1: AGORA.za };
export const SERVICES = { x0: LIBRARY.x1, x1: COMPLEX.x1, z0: COMPLEX.z0, z1: AGORA.za };
export const TOWER = (() => {
  const t = roofRect([[1535, 927], [1562, 920], [1588, 1004], [1555, 1012]], 30);
  return { ...t, x1: t.x0 + 14, top: 30, foot: 15 }; // east side leans out 15 m (aerial+photo)
})();
export const CLUB = roofRect([[1800, 837], [1862, 820], [1876, 877], [1817, 900]], 8);
export const INCUB = roofRect([[1644, 595], [1727, 577], [1740, 630], [1660, 650]], 5);

// Stands: a flat white back strip, then rows stepping down to the pitch; the middle bay is open.
export const STANDS = [[HALL.x1, PITCH.x0, 10.5], [EASTWING.x0, PITCH.x1, 9]].map(([back, front, top]) => {
  const s = Math.sign(front - back), rows = 14, lip = back + s * 8, end = front - s * 2.5, zm = (HALL.z0 + HALL.z1) / 2, hs = (top - 1.4) / rows;
  return { eid: s > 0 ? 'stand-w' : 'stand-e', back, front, top, s, rows, lip, end, step: (end - lip) / rows, rowTop: (i) => top - 0.6 - hs * i, bays: [[PITCH.z0 + 1, zm - 10], [zm + 10, PITCH.z1 + 8]] };
});

// ---- generic extruded buildings -------------------------------------------
const res = (pts, H) => roofPoly(pts.map(([x, y]) => [250 + x / 2.5, 560 + y / 2.5]), H);
export const EXTRUDED = [
  { id: 'r1', eid: 'r1-north', kind: 'res', white: true, h: 16.5, poly: res([[120, 145], [330, 82], [352, 152], [218, 196], [245, 290], [155, 302]], 16.5) },
  { id: 'r1', eid: 'r1-south', kind: 'res', white: true, h: 16.5, poly: res([[172, 335], [250, 315], [275, 392], [430, 360], [455, 425], [230, 500]], 16.5) },
  { id: 'r2', kind: 'res', h: 16.5, poly: res([[380, 505], [445, 488], [540, 800], [470, 825]], 16.5) },
  { id: 'r3', kind: 'res', h: 16.5, poly: res([[175, 562], [240, 547], [285, 680], [370, 655], [390, 720], [240, 765]], 16.5) },
  { id: 'r4', kind: 'res', h: 16.5, poly: res([[218, 828], [280, 810], [380, 1130], [315, 1150]], 16.5) },
  { id: 'r5', kind: 'res', h: 16.5, poly: res([[410, 900], [570, 862], [625, 1060], [565, 1078], [520, 940], [430, 970]], 16.5) },
  { id: 'r6', kind: 'res', h: 16.5, poly: res([[580, 1130], [645, 1108], [735, 1430], [672, 1447]], 16.5) },
  { id: 'r7', kind: 'res', h: 16.5, poly: res([[362, 1195], [428, 1175], [520, 1490], [460, 1512]], 16.5) },
  { id: 'west', kind: 'office', h: 12, poly: roofPoly([[866, 1152], [972, 1128], [998, 1225], [893, 1252]], 12) },
  { eid: 'annex-1', kind: 'plain', h: 5, poly: roofPoly([[866, 1088], [955, 1065], [966, 1104], [878, 1128]], 5) },
  { eid: 'annex-2', kind: 'plain', h: 4.5, poly: roofPoly([[1615, 497], [1672, 482], [1685, 512], [1620, 532]], 4.5) },
  { eid: 'annex-3', kind: 'plain', h: 4, poly: roofPoly([[1537, 240], [1552, 236], [1574, 317], [1556, 322]], 4) },
  { eid: 'annex-4', kind: 'plain', h: 4, poly: roofPoly([[843, 572], [903, 556], [908, 588], [850, 604]], 4) },
  { kind: 'plain', h: 5, poly: roofPoly([[1572, 1118], [1610, 1108], [1613, 1125], [1577, 1135]], 5), id: 'gate_s' },
  { kind: 'plain', h: 6, poly: roofPoly([[1053, 1254], [1085, 1246], [1088, 1262], [1056, 1270]], 6), id: 'gate_w' },
];
// Neighbourhood context (outside the campus; massing only, approximate).
export const CONTEXT = [
  [[1735, 190], [1850, 150], [1860, 180], [1745, 215], 13], [[1740, 250], [1845, 205], [1860, 245], [1755, 285], 13],
  [[1735, 95], [1760, 90], [1770, 130], [1745, 135], 14], [[1822, 135], [1850, 130], [1855, 165], [1830, 170], 14],
  [[1900, 200], [1945, 190], [2000, 350], [1955, 365], 13], [[1950, 385], [2000, 370], [2045, 500], [1995, 520], 13],
  [[1985, 100], [2055, 90], [2062, 130], [1995, 140], 13], [[2010, 40], [2045, 35], [2055, 80], [2020, 85], 14],
  [[2065, 200], [2105, 190], [2125, 290], [2080, 300], 13], [[2110, 190], [2160, 180], [2175, 260], [2125, 270], 13],
  [[1985, 230], [2030, 225], [2040, 330], [2000, 340], 13], [[2030, 370], [2080, 360], [2095, 440], [2050, 450], 13],
  [[2095, 350], [2150, 335], [2175, 470], [2125, 480], 13], [[2165, 330], [2215, 320], [2240, 440], [2190, 450], 13],
  [[2075, 80], [2105, 75], [2145, 160], [2115, 165], 13], [[1825, 585], [1860, 580], [1880, 640], [1840, 645], 17],
  [[1877, 565], [1920, 560], [1945, 620], [1890, 625], 17], [[1945, 545], [1975, 540], [1995, 595], [1960, 600], 17],
  [[1965, 615], [1995, 610], [2015, 675], [1985, 680], 17], [[2085, 655], [2290, 600], [2300, 635], [2095, 695], 14],
  [[2060, 700], [2300, 640], [2304, 690], [2075, 760], 14], [[2080, 790], [2300, 730], [2304, 780], [2095, 840], 14],
  [[2110, 870], [2300, 815], [2304, 850], [2120, 905], 14], [[2005, 905], [2055, 890], [2065, 940], [2015, 950], 17],
  [[2030, 960], [2135, 945], [2145, 1005], [2045, 1025], 17],
  [[1600, 1275], [1780, 1215], [1810, 1290], [1620, 1345], 9], [[1650, 1335], [1810, 1290], [1865, 1405], [1720, 1465], 9],
  [[1025, 1435], [1110, 1400], [1165, 1525], [1070, 1536], 8],
].map((r, i) => ({ eid: `city-${num(i)}`, h: r[4], poly: roofPoly(r.slice(0, 4), r[4]) }));

// ---- ground surfaces, painted in order ------------------------------------
export const GRASS = [
  [[1085, 378], [1325, 303], [1366, 462], [1228, 508], [1275, 640], [1290, 690], [1325, 838], [1015, 905], [945, 690], [930, 615], [1000, 580], [985, 520], [1095, 485], [1090, 440]],
  [[1350, 292], [1540, 215], [1565, 290], [1600, 320], [1642, 388], [1560, 418], [1392, 466]],
  [[1602, 565], [1715, 530], [1742, 570], [1800, 680], [1655, 722]],
  [[1590, 490], [1615, 484], [1622, 535], [1690, 515], [1694, 524], [1602, 552]],
  [[1748, 715], [1812, 700], [1925, 915], [1818, 950]],
  [[1440, 1095], [1560, 1060], [1580, 1135], [1450, 1168]],
  [[1600, 1048], [1715, 1008], [1737, 1035], [1700, 1085], [1615, 1115]],
  [[1090, 1235], [1140, 1222], [1150, 1262], [1100, 1272]],
  [[990, 1120], [1012, 1110], [1040, 1180], [1045, 1245], [1000, 1262], [1005, 1215]],
  [[270, 620], [288, 615], [328, 775], [305, 780]],
  [[355, 640], [390, 630], [412, 685], [370, 700]], [[418, 655], [430, 650], [442, 705], [430, 708]],
  [[368, 785], [392, 780], [402, 805], [375, 812]], [[378, 875], [425, 865], [430, 885], [400, 915]],
  [[395, 930], [420, 985], [450, 1015], [430, 1022], [400, 980]], [[450, 990], [470, 975], [480, 1000], [462, 1012]],
  [[443, 1030], [460, 1028], [500, 1150], [470, 1160]], [[470, 1022], [485, 1020], [515, 1150], [505, 1160]],
].map(P);
export const FIELDS = [
  { poly: [[1010, 385], [1330, 260], [1590, 170], [1455, 0], [960, 0]], c: '#b5a888' },
  { poly: [[1640, 0], [1990, 0], [2010, 45], [1650, 130], [1580, 165], [1455, 0]], c: '#a8957a' },
  { poly: [[-400, -300], [130, -300], [140, 220], [330, 960], [335, 1100], [-400, 1240]], c: '#938a78' },
  { poly: [[430, 575], [610, 480], [700, 860], [775, 1080], [600, 1125]], c: '#b8a488' },
  { poly: [[1690, 330], [1900, 280], [1960, 480], [1850, 560], [1790, 540]], c: '#a08a72' },
  { poly: [[-400, 1240], [400, 1100], [415, 1290], [-400, 1440]], c: '#a59a7c' },
  { poly: [[130, 1450], [990, 1360], [1010, 1536], [170, 1700]], c: '#ab9678' },
  { poly: [[1130, 1370], [1480, 1300], [1700, 1536], [1200, 1700]], c: '#b5a585' },
].map((f) => ({ ...f, poly: P(f.poly) }));

const L = (kind, w, ...pts) => ({ kind, w, line: P(pts) });
export const PAVED = [
  // garden promenades (beige concrete)
  L('path', 4, [1108, 470], [1135, 437], [1200, 408], [1280, 415], [1366, 434]),
  L('path', 5, [1108, 470], [1110, 520], [1085, 590], [1055, 640], [1045, 700], [1060, 760], [1110, 805], [1200, 830], [1325, 838]),
  L('path', 4, [1080, 372], [1095, 430], [1108, 470]), L('path', 3, [1165, 350], [1180, 385], [1200, 408]),
  L('path', 8, [1160, 705], [1215, 690], [1282, 680]), L('path', 5, [1205, 692], [1268, 625]),
  L('path', 4, [940, 712], [1045, 745]), L('path', 4, [1018, 910], [1095, 805], [1165, 735]),
  L('path', 4, [1045, 745], [1110, 765], [1312, 815]), L('path', 3, [1111, 530], [1225, 503]),
  L('path', 3, [1360, 350], [1440, 355], [1490, 300], [1497, 235]), L('path', 3, [1440, 355], [1605, 315]),
  L('path', 13, [1334, 275], [1378, 432]),
  L('path', 9, [1598, 556], [1692, 526]), L('path', 4, [1668, 712], [1705, 645]),
  L('path', 3, [1765, 808], [1812, 790], [1848, 752]), L('path', 5, [1848, 890], [1872, 955]),
  L('path', 9, [1568, 1045], [1592, 1130]), L('path', 3, [1440, 1112], [1500, 1112], [1570, 1090]),
  L('path', 3, [1090, 1188], [1430, 1090], [1560, 1050], [1800, 975]),
  L('path', 5, [392, 780], [428, 1000], [488, 1170]),
];
export const ROADS = [
  L('road', 15, [908, 402], [1330, 270], [1572, 195]), L('road', 13, [908, 402], [960, 600], [900, 625]),
  L('road', 28, [895, 630], [985, 935]), L('road', 11, [985, 935], [1078, 1275]),
  L('road', 13, [1572, 195], [1700, 440], [1830, 700], [2020, 1025]),
  L('road', 7, [1070, 1195], [1440, 1092], [1700, 1018], [1800, 990], [1990, 935]),
  L('road', 14, [612, 85], [640, 215], [702, 375], [690, 420], [632, 500], [650, 600], [805, 1060]),
  L('road', 14, [430, 1202], [600, 1140], [800, 1078], [1000, 1022]),
  L('road', 9, [590, 1150], [612, 1265]), L('road', 9, [435, 600], [500, 800], [600, 1135]),
  L('road', 26, [1590, 455], [1660, 440]), L('road', 6, [1660, 440], [1725, 555]),
  L('road', 7, [1700, 1075], [1740, 1035], [1800, 1015], [1880, 1035], [2005, 1050]),
];
export const PARKINGS = [
  { id: 'park_s', poly: P([[1085, 1200], [1425, 1108], [1440, 1170], [1105, 1262]]) },
  { id: 'park_se', poly: P([[1735, 1000], [1925, 945], [1945, 990], [1880, 1020], [1800, 1005], [1750, 1025]]) },
];
// Solar carports: [start, end] along their long axis.
export const CARPORTS = [
  [[1100, 358], [1222, 321]], [[1258, 305], [1310, 288]], [[1355, 273], [1440, 246]], [[1450, 247], [1550, 217]],
  [[1605, 293], [1710, 498]], [[1750, 568], [1800, 666]], [[1820, 702], [1845, 748]], [[1865, 784], [1928, 896]],
].map((l) => l.map(px2m));
export const PLAYGROUNDS = [
  [[1063, 607], [1060, 565], [1106, 528]], [[1050, 703], [1060, 648], [1089, 655]], [[1066, 840], [1060, 778], [1098, 806]],
].map(P);
export const COURTS = [
  { c: '#e58a80', poly: P([[955, 425], [1010, 408], [1034, 498], [984, 514]]) },
  { c: '#2c5a37', poly: P([[1015, 407], [1060, 392], [1092, 478], [1042, 496]]) },
];
export const THEATRE = { c: px2m([1160, 706]), r0: 9, r1: 30, a0: Math.PI * 0.87, a1: Math.PI * 1.74 };
export const DOME = { c: [(BLOCKS.b1.x0 + BLOCKS.b1.x1) / 2 - 1, (BLOCKS.b1.z0 + BLOCKS.b1.z1) / 2 + 2], r: 13, h: 7 };
export const PROMENADE = { x0: px2m([1003, 927])[0], x1: px2m([1815, 690])[0], z0: BLOCKS.b1.z1, z1: COMPLEX.z0 };
export const GARDEN = { x0: EASTWING.x1, x1: COMPLEX.x0, z0: COMPLEX.z0, z1: PREAU.z0 };
export const CAMPUS = P([[895, 392], [1575, 178], [2045, 1060], [1600, 1150], [1090, 1285], [1040, 1275], [935, 860], [870, 625], [950, 600]]);
export const RESID = P([[262, 605], [430, 570], [612, 1140], [435, 1200]]);

// ---- searchable places -----------------------------------------------------
// v:false marks a name/use that no source confirms for the building as built.
const mid = (r, dz = 0) => [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2 + dz];
const S_ = (r) => [(r.x0 + r.x1) / 2, r.z1 + 3];
const N_ = (r) => [(r.x0 + r.x1) / 2, r.z0 - 3];
const cen = (id) => { const p = EXTRUDED.find((e) => e.id === id).poly; return [avg(...p.map((q) => q[0])), avg(...p.map((q) => q[1]))]; };
const pl = (id, cat, at, h, door, fr, en, kw, dfr, den, v = true) => ({ id, cat, at, h, door, fr, en, kw, dfr, den, v });
export const PLACES = [
  pl('b1', 'study', mid(BLOCKS.b1), 15, S_(BLOCKS.b1), 'B1 – Enseignement', 'B1 – Teaching', 'batiment 1 building cours salles classes amphi patio قاعات الدرس',
    'Salles de cours, R+2, amphithéâtre au centre du patio. Désignation du plan de 2015.', 'Classrooms, 3 levels, lecture theatre in the patio. Name from the 2015 plan.'),
  pl('b2', 'study', mid(BLOCKS.b2), 15, S_(BLOCKS.b2), 'B2 – TP Génie', 'B2 – Engineering labs', 'batiment 2 building travaux pratiques laboratoire lab engineering genie هندسة مختبر',
    'Salles de TP et laboratoires, R+2 autour d’un patio. Désignation du plan de 2015.', 'Practical-work labs, 3 levels around a patio. Name from the 2015 plan.'),
  pl('b3', 'study', mid(BLOCKS.b3), 23.5, [CARDO.x0 + 2.5, mid(BLOCKS.b3)[1]], 'B3 – Recherche SHS', 'B3 – Humanities research', 'batiment 3 building recherche sciences humaines sociales research patio bleu العلوم الإنسانية',
    'Recherche en sciences humaines et sociales, patio bleu. Désignation du plan de 2015.', 'Humanities and social-science research, blue patio. Name from the 2015 plan.'),
  pl('b4', 'study', mid(BLOCKS.b4), 23.5, [CARDO.x1 - 2.5, mid(BLOCKS.b4)[1]], 'B4 – Recherche Génie', 'B4 – Engineering research', 'batiment 4 building recherche ingenierie engineering research patio ocre بحث هندسة',
    'Recherche en ingénierie, patio ocre. Désignation du plan de 2015.', 'Engineering research, ochre patio. Name from the 2015 plan.'),
  pl('amphi', 'study', DOME.c, 7, [DOME.c[0] - 8, DOME.c[1] + 17], 'Amphithéâtre du patio B1', 'B1 patio amphitheatre', 'amphi amphitheatre dome auditorium مدرج',
    'Amphithéâtre circulaire dans le patio du bâtiment B1.', 'Round lecture hall inside the B1 patio.'),
  pl('agora', 'life', mid(COMPLEX), 13, [COMPLEX.x0 - 3, mid(COMPLEX)[1] - 5], 'Agora – Cœur de vie', 'Agora – Campus hub', 'agora coeur de vie centre conference congres auditorium jaune bleu rouge hall forum المركز',
    'Grand complexe central : agora, services, auditoriums (rouge, bleu, jaune).', 'Large central complex: agora, services, auditoriums (red, blue, yellow).'),
  pl('library', 'study', mid(LIBRARY), 11, N_(LIBRARY), 'Bibliothèque', 'Library', 'bibliotheque library livres books lecture reading etude study mediatheque مكتبة',
    'Face au bâtiment B2, à gauche des commerces et de la cafétéria.', 'Opposite block B2, to the left of the shops and cafeteria.'),
  pl('services', 'life', mid(SERVICES), 11, N_(SERVICES), 'Commerces, cafétéria et services', 'Shops, cafeteria and services', 'restaurant cafeteria cafe manger food eat resto commerce shop مطعم مقهى',
    'Façade sur la promenade, d’après le plan de 2015. Occupation actuelle à confirmer.', 'Faces the promenade, per the 2015 plan. Current use to be confirmed.', false),
  pl('tower', 'admin', mid(TOWER), 30, [TOWER.x0 - 3, mid(TOWER)[1] - 6], 'Tour', 'Tower', 'tour tower administration presidence direction scolarite إدارة',
    'Volume blanc à moucharabieh, repère du campus. Fonction exacte à confirmer.', 'White perforated landmark block. Exact use to be confirmed.', false),
  pl('garden', 'outdoor', mid(GARDEN), 0, mid(GARDEN), 'Jardin d’honneur', 'Garden of honour', 'jardin honneur place garden plaza حديقة',
    'Jardin en losanges entre le stade et l’agora.', 'Lozenge-pattern garden between the stadium and the agora.'),
  pl('preau', 'outdoor', mid(PREAU), 10, mid(PREAU), 'Préau', 'Covered forecourt', 'preau forum entree hall couvert canopy',
    'Grande verrière en sheds entre l’entrée sud et le jardin.', 'Large saw-tooth canopy between the south entrance and the garden.'),
  pl('sport', 'sport', mid(HALL), 13, [HALL.x0 - 3, mid(HALL)[1]], 'Euromed Sports Center', 'Euromed Sports Center', 'complexe sportif gymnase gym piscine olympique pool swimming musculation fitness escalade judo رياضة مسبح',
    'Piscine olympique, salle omnisports, musculation, arts martiaux, mur d’escalade.', 'Olympic pool, multi-sport hall, weights, martial arts, climbing wall.'),
  pl('stadium', 'sport', mid(PITCH), 2, [PITCH.x1 - 10, PITCH.z0 - 9], 'Stade de football', 'Football stadium', 'stade foot football soccer terrain tribune pitch ملعب',
    'Terrain aux normes FIFA (105 × 68 m), deux tribunes.', 'FIFA-standard pitch (105 × 68 m) with two stands.'),
  pl('courts', 'sport', px2m([1022, 452]), 1, px2m([1100, 455]), 'Terrains de proximité', 'Outdoor courts', 'basket handball volley mini foot court terrain',
    'Terrain multisport et mini-football.', 'Multi-sport court and five-a-side pitch.'),
  pl('theatre', 'outdoor', THEATRE.c, 1, THEATRE.c, 'Théâtre de plein air (Coliséum)', 'Open-air theatre (Coliseum)', 'theatre plein air coliseum colisee amphitheatre gradins outdoor مسرح',
    'Gradins en éventail au milieu du parc.', 'Fan-shaped terraces in the middle of the park.'),
  pl('park', 'outdoor', px2m([1180, 580]), 1, px2m([1108, 500]), 'Parc', 'Park', 'parc pelouse promenade jardin park lawn منتزه',
    'Pelouses, oliviers et boucle de promenade.', 'Lawns, olive trees and a walking loop.'),
  pl('stairs', 'outdoor', [mid(CARDO_()) [0], STAIR.z0], 5, [(CARDO.x0 + CARDO.x1) / 2, STAIR.z1 + 4], 'Escalier et cascade', 'Stairs and cascade', 'escalier cascade fontaine passerelle uemf stairs fountain درج',
    'Grand escalier avec cascade (+5,25 m), sous les passerelles UEMF.', 'Grand stairs with cascade (+5.25 m) below the UEMF footbridges.'),
  pl('club', 'life', mid(CLUB), 8, S_(CLUB), 'Faculty Club', 'Faculty Club', 'faculty club professeurs staff',
    'Pavillon à toiture solaire. Désignation du plan de 2015, usage actuel à confirmer.', 'Solar-roofed pavilion. Name from the 2015 plan, current use to be confirmed.', false),
  pl('incub', 'study', mid(INCUB), 5, S_(INCUB), 'Pavillon est (réserve incubateur)', 'East pavilion (incubator plot)', 'incubateur startup innovation incubator pavillon حاضنة',
    'Construit sur la parcelle réservée à l’incubateur en 2015. Usage à confirmer.', 'Built on the plot reserved for the incubator in 2015. Use to be confirmed.', false),
  pl('west', 'admin', cen('west'), 12, px2m([1010, 1200]), 'Bâtiment ouest', 'West building', 'batiment ouest west annexe',
    'Bâtiment près de l’accès ouest. Nom et fonction à confirmer.', 'Building next to the west gate. Name and use to be confirmed.', false),
  ...['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7'].map((id, i) => pl(id, 'home', cen(id), 16.5, null,
    `Résidence – bloc ${i + 1}`, `Residence – block ${i + 1}`, 'residence universitaire uvillage logement chambre dorm housing سكن إقامة',
    'Résidence universitaire U’Village, R+4. Numérotation propre à cette carte.', 'U’Village student residence, 5 levels. Block numbers are specific to this map.', false)),
  pl('gate_s', 'gate', cen('gate_s'), 5, px2m([1588, 1105]), 'Entrée principale sud', 'Main south entrance', 'entree principale porte gate entrance accueil بوابة مدخل',
    'Accès piéton depuis la route de Meknès (RN6).', 'Pedestrian access from Route de Meknès (RN6).'),
  pl('gate_w', 'gate', cen('gate_w'), 6, px2m([1074, 1245]), 'Accès ouest', 'West gate', 'entree ouest porte vehicule gate voiture بوابة',
    'Accès véhicules côté complexe sportif.', 'Vehicle access on the sports-centre side.'),
  pl('park_s', 'parking', px2m([1262, 1185]), 1, px2m([1262, 1160]), 'Parking visiteurs', 'Visitor parking', 'parking voiture stationnement car park موقف',
    'Parking sud, devant le stade.', 'South car park in front of the stadium.'),
  pl('park_e', 'parking', px2m([1660, 395]), 3, px2m([1690, 440]), 'Parking est (ombrières solaires)', 'East parking (solar carports)', 'parking est solaire ombriere photovoltaique موقف',
    'Stationnement sous ombrières photovoltaïques.', 'Parking under photovoltaic carports.'),
  pl('park_w', 'parking', px2m([950, 790]), 1, px2m([950, 790]), 'Parking ouest', 'West parking', 'parking ouest voiture موقف', 'Parking le long du parc.', 'Car park along the park.'),
];
function CARDO_() { return { ...CARDO, z0: 0, z1: 0 }; }
