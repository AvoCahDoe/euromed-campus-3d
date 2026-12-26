# Shared by build.py and pull.py: element ids and change detection.
import array, hashlib, json, re
import bpy

KINDS = {'MESH', 'CURVE', 'SURFACE', 'FONT'}
root_of = lambda eid: eid.split('/')[0]


def node_text(tree, seen=()):
    """A material's node setup as text, so that any change to it is noticed."""
    out = []
    for n in sorted(tree.nodes, key=lambda n: n.name):
        vals = [tuple(round(x, 4) for x in s.default_value) if hasattr(s.default_value, '__len__') and not isinstance(s.default_value, str)
                else round(s.default_value, 4) if isinstance(s.default_value, float) else str(s.default_value)
                for s in n.inputs if hasattr(s, 'default_value')]
        img = getattr(n, 'image', None)
        pic = (img.name, hashlib.sha1(img.packed_file.data).hexdigest() if img.packed_file else img.filepath) if img else None
        out.append((n.bl_idname, vals, pic, getattr(n, 'blend_type', None)))
        sub = getattr(n, 'node_tree', None)
        if sub and sub.name not in seen:
            out.append(node_text(sub, (*seen, sub.name)))
    out += sorted((l.from_node.name, l.from_socket.identifier, l.to_node.name, l.to_socket.identifier) for l in tree.links)
    return repr(out)


class Hasher:
    """Fingerprint of what an object looks like: shape, place, materials."""

    def __init__(self):
        self.mats = {}
        self.dg = bpy.context.evaluated_depsgraph_get()

    def mat(self, m):
        if m is None:
            return ''
        if m.name not in self.mats:
            self.mats[m.name] = hashlib.sha1((node_text(m.node_tree) if m.node_tree else repr(tuple(m.diffuse_color))).encode()).hexdigest()
        return self.mats[m.name]

    def __call__(self, ob):
        ev = ob.evaluated_get(self.dg)
        me = ev.to_mesh()
        h = hashlib.sha1()

        def add(seq, attr, n, kind):
            a = array.array(kind, [0]) * (len(seq) * n)
            seq.foreach_get(attr, a)
            h.update(array.array('i', [round(v * 2000) for v in a]).tobytes() if kind == 'f' else a.tobytes())

        if me:
            add(me.vertices, 'co', 3, 'f')
            add(me.loops, 'vertex_index', 1, 'i')
            add(me.polygons, 'loop_total', 1, 'i')
            add(me.polygons, 'material_index', 1, 'i')
            if me.uv_layers.active:
                add(me.uv_layers.active.data, 'uv', 2, 'f')
        ev.to_mesh_clear()
        h.update(repr([round(v, 3) + 0.0 for row in ob.matrix_world for v in row]).encode())
        h.update('|'.join(self.mat(s.material) for s in ob.material_slots).encode())
        return h.hexdigest()


def division(ob):
    for c in ob.users_collection:
        d = c.get('div')
        if d:
            return d
    return None


def survey():
    """What changed since the file was built.

    Returns {root id: [(object, id)]} for every element, the set of changed
    roots and the list of deleted roots.
    """
    bpy.context.view_layer.update()
    known = json.loads(bpy.context.scene.get('eu_ids', '[]'))
    hasher, elements, changed, taken = Hasher(), {}, set(), set()
    obs = [o for o in bpy.context.scene.objects if o.type in KINDS]
    # A copy keeps the custom properties of its original: the one still carrying
    # the id as its name is the original, the others are new objects.
    obs.sort(key=lambda o: (o.name != o.get('eid'), o.name))
    for ob in obs:
        eid = ob.get('eid')
        if not eid or eid in taken:  # new object
            if ob.hide_render:
                continue
            eid = re.sub(r'[^\w./-]+', '-', ob.name).strip('/-') or 'object'
            p = ob.parent
            if p and p.get('eid') and not eid.startswith(root_of(p['eid']) + '/'):
                eid = root_of(p['eid']) + '/' + eid.replace('/', '-')
            base, n = eid, 2
            while eid in taken or eid in known:
                eid = f'{base}-{n}'
                n += 1
            changed.add(root_of(eid))
        elif hasher(ob) != ob.get('eu_hash'):
            changed.add(root_of(eid))
        taken.add(eid)
        elements.setdefault(root_of(eid), []).append((ob, eid))
    missing = [i for i in known if i not in taken]
    deleted = sorted({root_of(i) for i in missing if root_of(i) not in elements})
    changed |= {root_of(i) for i in missing if root_of(i) in elements}  # lost one of its parts
    return elements, changed, deleted
