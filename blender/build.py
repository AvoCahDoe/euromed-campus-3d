# blender -b [campus.blend] -P build.py -- data.json out.blend
# Creates campus.blend, or refreshes it: elements you changed or deleted in
# Blender are left alone, the others are made again from the site's code.
import base64, json, os, sys, tempfile
import bmesh, bpy
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import Hasher, root_of, survey  # noqa: E402

src, out = sys.argv[sys.argv.index('--') + 1:][:2]
with open(src, encoding='utf8') as f:
    data = json.load(f)
fresh = not bpy.data.filepath
scene = bpy.context.scene
keep = set()
if fresh:
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob)
    for c in list(bpy.data.collections):
        bpy.data.collections.remove(c)
else:
    elements, changed, deleted = survey()
    keep = changed | set(deleted)
    for root, obs in elements.items():
        if root not in keep:
            for ob, _ in obs:
                bpy.data.objects.remove(ob)
    for ob in [o for o in bpy.data.objects if o.get('eu_group') and o['eu_group'] not in keep]:
        bpy.data.objects.remove(ob)
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    print('KEPT', len(changed), 'changed and', len(deleted), 'deleted elements')

# ---- textures and materials ---------------------------------------------------
images = {}
for name, url in data['textures'].items():
    img = bpy.data.images.get(name)
    if not img:
        path = os.path.join(tempfile.gettempdir(), f'eu-{name}.png')
        with open(path, 'wb') as f:
            f.write(base64.b64decode(url.split(',')[1]))
        img = bpy.data.images.load(path)
        img.pack()
        img.name = name
        img.filepath = f'//{name}.png'
        os.remove(path)
    images[name] = img


def material(key, m):
    mat = bpy.data.materials.get(key)
    if mat:
        return mat
    mat = bpy.data.materials.new(key)
    if not mat.node_tree:
        mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    col = (*m['color'], 1)
    mat.diffuse_color = (*m['color'], m['alpha'])  # colour in Solid view
    bsdf.inputs['Base Color'].default_value = col
    bsdf.inputs['Roughness'].default_value = m['rough']
    bsdf.inputs['Metallic'].default_value = m['metal']
    bsdf.inputs['Alpha'].default_value = m['alpha']
    if m['alpha'] < 1:
        mat.surface_render_method = 'BLENDED'
    if m.get('tex'):
        tex, mix = nt.nodes.new('ShaderNodeTexImage'), nt.nodes.new('ShaderNodeMix')
        tex.image, tex.location, mix.location = images[m['tex']], (-700, 200), (-300, 200)
        mix.data_type, mix.blend_type = 'RGBA', 'MULTIPLY'
        mix.inputs['Factor'].default_value = 1
        a, b = [s for s in mix.inputs if s.type == 'RGBA'][:2]
        nt.links.new(tex.outputs['Color'], a)
        b.default_value = col
        nt.links.new([s for s in mix.outputs if s.type == 'RGBA'][0], bsdf.inputs['Base Color'])
    return mat


# ---- one collection per division, one per kind of element inside it ------------
def collection(name, parent, div):
    c = next((c for c in parent.children if c.name.split('.')[0] == name.split('.')[0]), None)
    if not c:
        c = bpy.data.collections.new(name)
        c['div'] = div
        parent.children.link(c)
    return c


NAMES = {'ground': 'Ground, roads and paths', 'teaching': 'Blocks B1 to B4', 'agora': 'Agora, library, tower', 'sport': 'Sports and stadium',
         'residences': 'Residences', 'landscape': 'Park, theatre, planting', 'edges': 'Gates, parking, pavilions', 'context': 'Neighbourhood'}
KIND = {'ground': ('road', 'path', 'field', 'grass', 'patch'), 'landscape': ('palm', 'olive', 'shrub', 'hedge', 'cypress', 'lamp', 'bench', 'banner'), 'edges': ('car',)}


def home(root, div):
    top = collection(NAMES[div], scene.collection, div)
    kind = root.replace('-', '_').split('_')[0]
    return collection(f'{kind} ({div})', top, div) if kind in KIND.get(div, ()) else top


# ---- objects -------------------------------------------------------------------
def make(o):
    co = [Vector((o['p'][i], -o['p'][i + 2], o['p'][i + 1])) for i in range(0, len(o['p']), 3)]  # y up -> z up
    lo = Vector([min(c[k] for c in co) for k in range(3)])
    hi = Vector([max(c[k] for c in co) for k in range(3)])
    at = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))  # origin: middle of the base
    me = bpy.data.meshes.new(o['id'])
    me.from_pydata([c - at for c in co], [], [(i, i + 1, i + 2) for i in range(0, len(co), 3)])
    me.polygons.foreach_set('material_index', o['m'])
    me.uv_layers.new(name='UVMap').data.foreach_set('uv', o['uv'])
    for k in o['mats']:
        me.materials.append(material(k, data['materials'][k]))
    area = sum(p.area for p in me.polygons)
    bm = bmesh.new()  # triangle soup -> clean faces that are easy to edit
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
    bmesh.ops.dissolve_limit(bm, angle_limit=0.002, verts=bm.verts, edges=bm.edges, delimit={'MATERIAL', 'UV'})
    bm.to_mesh(me)
    bm.free()
    me.update()
    off = abs(sum(p.area for p in me.polygons) - area)
    if off > 0.002 * area + 0.01:
        warn.append((o['id'], round(area, 2), round(off, 2)))
    ob = bpy.data.objects.new(o['id'], me)
    ob.location = at
    ob['eid'], ob['div'] = o['id'], o['div']
    if 'layer' in o:
        ob['layer'], ob['lift'] = o['layer'], o['lift']
    home(root_of(o['id']), o['div']).objects.link(ob)
    return ob


warn, made = [], {}
for o in data['objects']:
    if root_of(o['id']) not in keep:
        made[o['id']] = make(o)

# parts follow their element: move `road-03` and `road-03/kerb` comes along
groups = {}
for eid, ob in made.items():
    if '/' in eid:
        groups.setdefault(root_of(eid), []).append(ob)
for root, parts in groups.items():
    p = made.get(root)
    if not p:
        p = bpy.data.objects.new(root, None)
        p['eu_group'] = root
        p.empty_display_size = 2
        p.location = parts[0].location
        home(root, parts[0]['div']).objects.link(p)
    for ob in parts:
        ob.parent = p
        ob.matrix_parent_inverse = Matrix.Translation(-p.location)

bpy.context.view_layer.update()
hasher = Hasher()
for ob in made.values():
    ob['eu_hash'] = hasher(ob)
scene['eu_ids'] = json.dumps([o['id'] for o in data['objects']])

# ---- view ----------------------------------------------------------------------
if fresh:
    scene.unit_settings.system = 'METRIC'
    sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN'))
    sun.data.energy, sun.rotation_euler = 3, (0.67, 0.0, -0.8)
    scene.collection.objects.link(sun)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                s = area.spaces.active
                s.clip_start, s.clip_end = 0.1, 8000
                s.shading.type, s.shading.color_type = 'SOLID', 'MATERIAL'
                s.overlay.show_relationship_lines = False
                r = s.region_3d
                r.view_location, r.view_distance = (20, 0, 0), 520
                r.view_perspective = 'PERSP'
    bpy.context.preferences.filepaths.use_relative_paths = True
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out), compress=True)
print('BUILT', len(made), 'objects,', sum(len(o.data.polygons) for o in made.values()), 'faces,', len(bpy.data.materials), 'materials')
if warn:
    print('SURFACE DIFFERS', warn[:20])
