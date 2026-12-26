# blender -b [campus.blend] -P build.py -- data.json out.blend
# Creates campus.blend, or refreshes it: elements you changed or deleted in
# Blender are left alone, the others are made again from the site's code.
import base64, json, math, os, sys, tempfile
import bmesh, bpy
from mathutils import Euler, Matrix, Vector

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
    if not m['metal']:
        bsdf.inputs['Specular IOR Level'].default_value = 0  # matt, like the site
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
    if o.get('outline'):  # dark edges in the viewport, as in the site; not part of the shape
        ob.show_wire = ob.show_all_edges = True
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

# ---- same look as the site (values from app/src/main.js) -----------------------
def lin(h):
    v = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in v]


def look():
    scene.render.engine = 'BLENDER_EEVEE'
    scene.view_settings.view_transform = 'Khronos PBR Neutral'  # = THREE.NeutralToneMapping
    scene.view_settings.look = 'None'
    scene.view_settings.exposure = math.log2(1.08)
    scene.view_settings.gamma = 1
    sun = bpy.data.objects.get('Sun')
    if not sun:
        sun = bpy.data.objects.new('Sun', bpy.data.lights.new('Sun', 'SUN'))
        scene.collection.objects.link(sun)
    sun.data.energy, sun.data.color, sun.data.angle = 3.1, lin('#fff1dc'), 0.005
    sun.rotation_euler = Vector((-0.5, -0.5, 0.78)).to_track_quat('Z', 'Y').to_euler()
    # world: light from above and below as in the site; the camera sees the blue sky
    w = scene.world or bpy.data.worlds.new('World')
    scene.world = w
    if not w.node_tree:
        w.use_nodes = True
    w.sun_threshold = 0
    nt = w.node_tree
    nt.nodes.clear()
    new, link = nt.nodes.new, nt.links.new
    geo, sep = new('ShaderNodeTexCoord'), new('ShaderNodeSeparateXYZ')
    link(geo.outputs['Generated'], sep.inputs[0])

    def ramp(stops, mode='LINEAR'):
        r = new('ShaderNodeValToRGB')
        r.color_ramp.interpolation = mode
        while len(r.color_ramp.elements) < len(stops):
            r.color_ramp.elements.new(0.5)
        for e, (at, col) in zip(r.color_ramp.elements, stops):
            e.position, e.color = at, (*col, 1)
        link(sep.outputs['Z'], r.inputs[0])
        return r

    half = new('ShaderNodeMath')  # is this direction above the horizon?
    half.operation, half.inputs[1].default_value = 'GREATER_THAN', 0
    link(sep.outputs['Z'], half.inputs[0])
    light = new('ShaderNodeMix')
    light.data_type = 'RGBA'
    link(half.outputs[0], light.inputs['Factor'])
    lo, hi = [s for s in light.inputs if s.type == 'RGBA'][:2]
    lo.default_value, hi.default_value = (*lin('#b3aa94'), 1), (*lin('#dcebf7'), 1)
    low, high = (0.60, 0.73, 0.82), (0.13, 0.33, 0.66)
    sky = ramp([(t, [a + (b - a) * t ** 0.55 for a, b in zip(low, high)]) for t in (0, 0.02, 0.06, 0.15, 0.3, 0.5, 0.75, 1)])
    b1, b2, path, mix, out_ = new('ShaderNodeBackground'), new('ShaderNodeBackground'), new('ShaderNodeLightPath'), new('ShaderNodeMixShader'), new('ShaderNodeOutputWorld')
    b1.inputs['Strength'].default_value, b2.inputs['Strength'].default_value = 2.3 / math.pi, 1 / 1.08
    link([s for s in light.outputs if s.type == 'RGBA'][0], b1.inputs['Color'])
    link(sky.outputs[0], b2.inputs['Color'])
    see = new('ShaderNodeMath')  # glass reflects the visible sky
    see.operation = 'MAXIMUM'
    link(path.outputs['Is Camera Ray'], see.inputs[0])
    link(path.outputs['Is Glossy Ray'], see.inputs[1])
    link(see.outputs[0], mix.inputs[0])
    link(b1.outputs[0], mix.inputs[1])
    link(b2.outputs[0], mix.inputs[2])
    link(mix.outputs[0], out_.inputs[0])
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                s = area.spaces.active
                s.clip_start, s.clip_end = 1, 8000
                s.shading.type, s.shading.color_type = 'RENDERED', 'MATERIAL'
                s.shading.use_scene_lights_render = s.shading.use_scene_world_render = True
                s.overlay.show_relationship_lines = False
                if fresh:
                    r = s.region_3d
                    r.view_perspective, r.view_location, r.view_distance = 'PERSP', (20, 0, 0), 420
                    r.view_rotation = Euler((0.95, 0, -0.5)).to_quaternion()


scene.unit_settings.system = 'METRIC'
look()
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(out), compress=True)
print('BUILT', len(made), 'objects,', sum(len(o.data.polygons) for o in made.values()), 'faces,', len(bpy.data.materials), 'materials')
if warn:
    print('SURFACE DIFFERS', warn[:20])
