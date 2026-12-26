# blender -b campus.blend -P pull.py -- edits.glb report.json
# Exports every element that was edited or added; lists the deleted ones.
import json, os, sys
import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import division, survey  # noqa: E402

glb, report = sys.argv[sys.argv.index('--') + 1:][:2]
elements, changed, deleted = survey()
known = {i.split('/')[0] for i in json.loads(bpy.context.scene.get('eu_ids', '[]'))}
if not known:
    sys.exit('This file was not made by `npm run blender:build`.')

for c in bpy.data.collections:  # hidden things can not be selected
    c.hide_viewport = c.hide_select = False


def show(lc):
    lc.exclude = lc.hide_viewport = False
    for ch in lc.children:
        show(ch)


show(bpy.context.view_layer.layer_collection)
for ob in bpy.context.scene.objects:
    ob.hide_viewport = ob.hide_select = False
    ob.hide_set(False)
    ob.select_set(False)
faces, dg = {}, bpy.context.evaluated_depsgraph_get()
for root in sorted(changed):
    for ob, eid in elements[root]:
        copied = ob.get('eid') != eid
        ob['eid'], ob['div'] = eid, division(ob) or ob.get('div') or 'landscape'
        if copied and 'layer' in ob:  # a copied piece of ground is a normal object
            del ob['layer']
        ob.select_set(True)
        me = ob.evaluated_get(dg).to_mesh()
        faces[root] = faces.get(root, 0) + sum(p.loop_total - 2 for p in me.polygons)
if changed:
    bpy.ops.export_scene.gltf(filepath=os.path.abspath(glb), export_format='GLB', use_selection=True, export_extras=True, export_apply=True,
                              export_yup=True, export_animations=False, export_skins=False, export_morph=False, export_cameras=False, export_lights=False)
with open(report, 'w', encoding='utf8') as f:
    json.dump({'edited': sorted(changed), 'new': sorted(changed - known), 'deleted': deleted, 'triangles': faces}, f)
print('PULLED', len(changed), 'edited or new,', len(deleted), 'deleted')
