# EUROMED Fès – Campus 3D

A Three.js replica of the Université Euromed de Fès (UEMF) campus, at 1:1 scale (1 unit = 1 metre), that runs in the browser on computers and phones.

## Vision

- **Navigate**: orbit the campus like a map, or walk through it in first person
- **Search**: find any place in French, English or Arabic, tolerant of accents and typos
- **Directions**: walking routes with time and distance, with an option to avoid the grand stairs
- **GPS**: show your real position on the model and route from it
- **Quality control**: Low / Medium / High, or Auto, which steps down when frames are slow
- **PC and phone**: keyboard and mouse, or touch and an on-screen joystick

## Current stage

Big buildings are **plain volumes**; everything around them (ground, paths, garden, park, theatre, stadium, stairs, gates, parking, cars) has textures and details. Divisions are finalised one at a time: see [DIVISIONS.md](DIVISIONS.md). To preview fully detailed buildings, add `?detail=all` to the URL.

## Element ids (for editing)

Every element has an id. Open the app with [`?dev`](https://avocahdoe.github.io/euromed-campus-3d/?dev) (always on with `npm run dev`), press **ID** or the **I** key, then tap an element: it turns pink and its id can be copied. It also works in walk mode.

- `b1`, `path-07`, `stand-w-n`: one element. `lamp_65_-61`, `olive_-15_170`: loose objects, named by position in metres.
- `road-03/kerb`: a part of an element; `road-03` means all of it.
- Preview a removal with `?hide=b1,path-07`. To make it permanent, add the id to `REMOVED` in `app/src/edits.js`; the other ids stay the same.

## Editing in Blender

`blender/campus.blend` has one object per element id. Edit it, save, then run `npm run blender:pull` in `app/` to update the site. See [blender/README.md](blender/README.md).

## Walk mode controls

| Action | PC | Phone |
|---|---|---|
| Walk | WASD / ZQSD, or up and down arrows | Joystick |
| Look | Mouse (the cursor is hidden; Esc frees it, a click resumes), or left and right arrows | Drag |
| Jump | Space | Jump button |
| Speed (3–40 km/h) | Slider, mouse wheel, `+` / `-` | Slider |
| Collision on/off (walk through walls) | `C`, or the checkbox | Checkbox |
| Run (×2) | Shift | Raise the speed |
| Jump height (0.5–6 m) | Display settings | Display settings |

## Run it

```bash
cd app
npm install
npm run dev       # http://localhost:5173
npm test          # accuracy, routing and search checks
npm run build     # static site in app/dist
```

GPS only works over HTTPS or on `localhost` (browser rule).

## How accurate is it?

| Element | Source | Confidence |
|---|---|---|
| Positions, footprints, paths, car parks | Traced from aerial imagery (0.49 m/pixel), corrected for building lean | About ±2 m; not a land survey |
| Football pitch | Traced at 67.7 × 103.9 m (standard: 68 × 105 m) | Scale check |
| Levels of B1/B2 (0.00, +5.25, +9.55, parapet +15.00) | Transsolar DCE report, 26 May 2015, p. 20 | Design values |
| Façades, patio colours, footbridges, stands | Official photos on ueuromed.org | Visual match |
| Other heights, terrain slope, positions of doors | Estimated from photos, shadows and SRTM | **Approximate** |
| Names B1–B4, Agora, Faculty Club | 2015 plan labels | Current use may differ |
| Building interiors | No source available | **Not modelled** |

Places whose name or use is not confirmed show a notice in the app (`v: false` in `data.js`).

## Correcting or adding a place

Everything about the campus lives in `app/src/data.js`: footprints, heights, paths and the `PLACES` list (names, keywords, entrance). Coordinates are pixels of a zoom-18 aerial mosaic; `geo.js` converts them to metres and to latitude/longitude. Run `npm test` afterwards: it checks that every place can still be reached on foot.

| File | Role |
|---|---|
| `geo.js` | GPS ↔ pixels ↔ metres |
| `data.js` | Campus data |
| `divisions.js` | The 8 divisions and their detail switch |
| `solids.js` | Simple volumes, shared by drawing, collision and routing |
| `blockout.js` | Draws the simple volumes |
| `ground.js`, `buildings.js`, `nature.js` | Terrain and detailed geometry |
| `player.js` | Walking, speed, jumping, collision |
| `nav.js`, `search.js` | Routing and search |
| `main.js` | Camera, UI, GPS, quality |

## To make it closer to 1:1

1. Architects' plans (DWG or IFC) for exact heights, doors and interiors
2. Current names and uses of the buildings marked "to be confirmed"
3. A few GPS readings taken at building corners, to measure the real offset

## Credits

Roads © OpenStreetMap contributors (ODbL). Footprints traced from Esri World Imagery. The source report, photos and imagery are kept local and are not redistributed. Unofficial project.
