# Editing the campus in Blender

`campus.blend` holds the whole campus: **one object per element id**, with the
same names as in the site's ID mode (`?dev`, key I). Search an id in the
Outliner to find it. Objects are sorted into one collection per division.

| Command (in `app/`) | What it does |
|---|---|
| `npm run blender:build` | makes `campus.blend` from the site, or refreshes it. Elements you edited or deleted are left alone |
| `npm run blender:pull` | reads the **saved** `campus.blend` and puts your changes in the site |

Set the `BLENDER` environment variable if Blender is not at `D:/Blender/blender.exe`.

## Same look as the site

The file opens in **Rendered** view (last round button at the top right of the
3D view) with the site's textures, sun, sky and colours. Solid view is lighter
but shows flat colours only. Thin edges on plain buildings are display only.

## Rules

- Edit, move, recolour or delete any object. Save (Ctrl+S), then pull.
- An element changes as a whole: editing `road-03/kerb` takes over `road-03` too.
  From then on Blender is its master and code changes no longer affect it.
- A new object becomes a new element named after the object. Parent it to an
  element (`b1`) to make it a part of it (`b1/entrance`). Copies (Shift+D) count as new.
- The id is stored in the custom property `eid`; renaming an object does not change it.
- Materials are shared: changing `plain #b9cbe6` changes every element using it.
  Make it single-user first (the number next to its name) to change one element.
- Collision in walk mode follows the edited shape. Search, labels and walking
  routes still use the footprint in `app/src/data.js`: update it if a building moves.
- Ground layers are raised by 2.5 cm steps in Blender only, to display properly.
- Phones: keep a building under 60 000 triangles; the pull warns above that.
- `campus.blend` is not in git: back it up. Undo a pull by reverting `app/src/blender/`.
- `?source` in the site's address shows the original version without Blender edits.

Before `blender:build`, save and close the file in Blender, or your next save
there would overwrite the refreshed file.

Claude talks to a running Blender through Blender Lab's official MCP add-on
(`blender-mcp`, port 9876, this computer only). It can run Python in Blender: save first.
