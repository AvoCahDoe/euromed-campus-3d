# Project divisions

We finish one division, you approve it, then we move to the next. Big buildings stay plain volumes until their division is worked on; everything around them already has textures and details.

**A division is final when:** positions and sizes are confirmed, names are correct, entrances are in the right place, details match photos, and it runs smoothly on a phone.

| # | Division | Contains | Status | Needed to finish it |
|---|---|---|---|---|
| 1 | Ground, roads and paths | Terrain, streets, footpaths, paving | Detailed, to review | Real ground levels; which paths are open |
| 2 | Blocks B1 to B4 | 4 blocks, patio amphitheatre, stairs, footbridges | Blocks plain; stairs and footbridges detailed | Current names; entrances; photos of each side |
| 3 | Agora, library, tower | Library, shops, cafeteria, auditoriums, tower, forecourt, garden | Buildings plain, library location confirmed; forecourt and garden detailed | Library length; shops and cafeteria positions; use of the tower |
| 4 | Sports and stadium | Sports centre, pitch, stands, courts | Centre plain; pitch, stands and courts detailed | Entrances; where pool and gyms are |
| 5 | Residences | 7 blocks | Plain | Real block names; entrances |
| 6 | Park, theatre, planting | Park, open-air theatre, play areas, trees, benches | Detailed, to review | Photos from the paths |
| 7 | Gates, parking, pavilions | Entrances, car parks, Faculty Club, east and west buildings | Detailed, except the west building | Which gates are in use; names of 3 buildings |
| 8 | Neighbourhood | Buildings around the campus | Plain | Nothing; lowest priority |

Interiors are not a division yet: they need floor plans.

## How to work on one

1. In the app, open **Project divisions** (layers icon) and press **Isolate**.
2. Correct its positions and names in `app/src/data.js`.
3. Preview its details with `?detail=<id>` (`teaching`, `agora`, `sport`, `residences`, `west`, `context`).
4. When approved, switch its parts to `true` in `DETAIL` in `app/src/divisions.js` and update the status above.
