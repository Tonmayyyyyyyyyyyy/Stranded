"""Export the Kestrel lander as one game-ready glb (both configurations).

Run from the repo root:   python3 scripts/kestrel/export_glb.py
Optional check renders:   python3 scripts/kestrel/export_glb.py --check OUTDIR

Builds 'entry' and 'landed' with build.py, bakes the procedural materials
(base color, roughness, tangent-space normal) to images, swaps every material
for a plain Principled BSDF the glTF exporter understands, joins parts into
named groups and writes public/models/kestrel.glb.
"""
import bpy, bmesh, math, os, re, shutil, sys, tempfile
import numpy as np
from mathutils import Vector, kdtree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build as B

REPO = os.path.abspath(os.path.join(HERE, '..', '..'))
GLB = os.path.join(REPO, 'public', 'models', 'kestrel.glb')
TAU = math.tau
SAMPLES = 8
TMP = None  # temp folder for baked PNGs, made in main()


def base(name):
    return re.sub(r'\.\d{3}$', '', name)


def select(objs, active=None):
    if bpy.context.object and bpy.context.object.mode != 'OBJECT':
        bpy.ops.object.mode_set(mode='OBJECT')
    for o in bpy.context.view_layer.objects: o.select_set(False)
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = active or objs[0]


# ---------------- scene assembly ----------------
def assemble():
    B.reset()
    entry = B.build('entry')
    ent_names = {base(o.name) for o in entry}
    landed = B.build('landed')
    extra = []
    for o in landed:
        if base(o.name) in ent_names: bpy.data.objects.remove(o)
        else: extra.append(o)
    # landed build made duplicate materials (X.001): point its parts at the entry ones
    for o in extra:
        for i, m in enumerate(o.data.materials):
            o.data.materials[i] = bpy.data.materials[base(m.name)]
    for m in list(bpy.data.materials):
        if m.users == 0: bpy.data.materials.remove(m)
    groups = {'Hull': [], 'HeatShield': [], 'LegsDeployed': [], 'Bell': [], 'NavRed': [], 'NavGreen': []}
    for o in entry + extra:
        n = base(o.name)
        if n in ('HeatShield', 'ShieldRim'): g = 'HeatShield'
        elif n in ('Bell', 'EngineMount'): g = 'Bell'
        elif o.data.materials[0].name == 'NavRed': g = 'NavRed'
        elif o.data.materials[0].name == 'NavGreen': g = 'NavGreen'
        elif o in extra: g = 'LegsDeployed'
        else: g = 'Hull'
        groups[g].append(o)
    return groups


def dissolve(o, deg):
    """Planar decimation (text decals and leg-bay plates are heavily subdivided)."""
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(deg), verts=bm.verts, edges=bm.edges)
    bm.to_mesh(o.data); bm.free()


# ---------------- UVs ----------------
def ensure_uv(o):
    me = o.data
    while len(me.uv_layers) > 1: me.uv_layers.remove(me.uv_layers[-1])
    if not me.uv_layers: me.uv_layers.new(name='UVMap')
    me.uv_layers[0].name = 'UVMap'; me.uv_layers.active = me.uv_layers[0]
    return me.uv_layers[0]


def lathe_uv(o, seg, weight=None, vrange=(0.005, 0.995)):
    """u = angle (wrap at -X like build.cyl_uv), v = arc length along the profile."""
    me = o.data; uv = ensure_uv(o)
    co = [v.co.copy() for v in me.vertices]
    # profile = vertices of ring 0 (angle 0), walked along their edges
    ring = {i for i, c in enumerate(co) if abs(c.y) < 1e-7 and c.x > -1e-7}
    adj = {i: [] for i in ring}
    for e in me.edges:
        a, b = e.vertices
        if a in ring and b in ring: adj[a].append(b); adj[b].append(a)
    start = min((i for i in ring if len(adj[i]) == 1), key=lambda i: (co[i].z, co[i].x))
    path, prev = [start], None
    while True:
        nxt = [j for j in adj[path[-1]] if j != prev]
        if not nxt: break
        prev = path[-1]; path.append(nxt[0])
    s = [0.0]
    for a, b in zip(path, path[1:]):
        d = (Vector((co[a].x, co[a].z)) - Vector((co[b].x, co[b].z))).length
        s.append(s[-1] + d * (weight(co[a], co[b]) if weight else 1.0))
    kd = kdtree.KDTree(len(path))
    for k, i in enumerate(path): kd.insert((co[i].x, co[i].z, 0), k)
    kd.balance()
    vs = []
    for c in co:
        _, k, _ = kd.find((math.hypot(c.x, c.y), c.z, 0))
        vs.append(vrange[0] + (vrange[1] - vrange[0]) * s[k] / s[-1])
    def kidx(c):
        if math.hypot(c.x, c.y) < 1e-6: return None
        k = round(math.atan2(c.y, c.x) / TAU * seg) % seg
        return (k + seg // 2) % seg
    ks = [kidx(c) for c in co]
    for p in me.polygons:
        kk = [ks[me.loops[li].vertex_index] for li in p.loop_indices]
        real = [k for k in kk if k is not None]
        if max(real) - min(real) > seg / 2: kk = [seg if k == 0 else k for k in kk]
        real = [k for k in kk if k is not None]
        for li, k in zip(p.loop_indices, kk):
            u = (sum(real) / len(real) if k is None else k) / seg
            uv.data[li].uv = (u, vs[me.loops[li].vertex_index])


def planar_uv(o, half):
    """Top-down projection for the heat shield; its hidden top face goes to a corner."""
    me = o.data; uv = ensure_uv(o)
    for p in me.polygons:
        top = p.normal.z > 0.5 and p.center.z > 0.02
        for li in p.loop_indices:
            c = me.vertices[me.loops[li].vertex_index].co
            u, v = c.x / (2 * half) + 0.5, c.y / (2 * half) + 0.5
            uv.data[li].uv = (0.01 + u * 0.07, 0.01 + v * 0.07) if top else (u, v)


def dedupe(objs):
    """Objects with identical local geometry share one mesh (and so one bake)."""
    seen, uniq = {}, []
    for o in objs:
        key = (len(o.data.vertices), tuple(round(x, 4) for v in o.data.vertices[:64] for x in v.co))
        if key in seen: o.data = seen[key]
        else: seen[key] = o.data; uniq.append(o)
    return uniq


def smart_uv(objs, margin):
    for o in objs: ensure_uv(o)
    select(objs)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=margin, area_weight=0.0, scale_to_bounds=False)
    bpy.ops.uv.pack_islands(margin=margin, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')


# ---------------- baking ----------------
def bsdf(m): return next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
def mout(m): return next(n for n in m.node_tree.nodes if n.type == 'OUTPUT_MATERIAL')


def bake_set(name, mats, objs, res, margin):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = SAMPLES
    sc.cycles.use_denoising = False
    bk = sc.render.bake; bk.margin = margin; bk.margin_type = 'EXTEND'; bk.use_clear = True; bk.target = 'IMAGE_TEXTURES'
    imgs = {}
    for k in ('color', 'orm', 'normal'):
        im = bpy.data.images.new(f'{name}_{k}', res, res, alpha=False)
        if k != 'color': im.colorspace_settings.name = 'Non-Color'
        imgs[k] = im
    nodes = {m: {k: m.node_tree.nodes.new('ShaderNodeTexImage') for k in imgs} for m in mats}
    for m in mats:
        for k, n in nodes[m].items(): n.image = imgs[k]
    select(objs)
    for k, kind in (('color', 'EMIT'), ('orm', 'ROUGHNESS'), ('normal', 'NORMAL')):
        tmp = []
        for m in mats:
            nt = m.node_tree; nt.nodes.active = nodes[m][k]
            if k == 'color':  # bake albedo through an emission shader (metallic-safe, no lighting)
                b = bsdf(m); e = nt.nodes.new('ShaderNodeEmission'); e.inputs['Strength'].default_value = 1
                bc = b.inputs['Base Color']
                if bc.is_linked: nt.links.new(bc.links[0].from_socket, e.inputs['Color'])
                else: e.inputs['Color'].default_value = bc.default_value
                nt.links.new(e.outputs[0], mout(m).inputs['Surface']); tmp.append((m, e))
        print(f'[bake] {name} {k} {res}px', flush=True)
        bpy.ops.object.bake(type=kind, normal_space='TANGENT', margin=margin, use_clear=True)
        for m, e in tmp:
            m.node_tree.nodes.remove(e); m.node_tree.links.new(bsdf(m).outputs[0], mout(m).inputs['Surface'])
    # pack roughness into glTF ORM layout: R=1 (no AO), G=roughness, B=metallic
    metal = bsdf(mats[0]).inputs['Metallic'].default_value
    px = np.empty(res * res * 4, np.float32); imgs['orm'].pixels.foreach_get(px); px = px.reshape(-1, 4)
    px[:, 1] = px[:, 0]; px[:, 0] = 1.0; px[:, 2] = metal; px[:, 3] = 1.0
    imgs['orm'].pixels.foreach_set(px.ravel())
    for k, im in imgs.items():
        im.filepath_raw = os.path.join(TMP, f'{im.name}.png'); im.file_format = 'PNG'; im.save()
    for m in mats: rebuild_baked(m, imgs)
    return imgs


def rebuild_baked(m, imgs):
    b0 = bsdf(m)
    keep = {k: b0.inputs[k].default_value for k in ('Metallic', 'Coat Weight', 'Coat Roughness')}
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial'); b = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(b.outputs[0], out.inputs['Surface'])
    for k, v in keep.items(): b.inputs[k].default_value = v
    c = nt.nodes.new('ShaderNodeTexImage'); c.image = imgs['color']; nt.links.new(c.outputs['Color'], b.inputs['Base Color'])
    o = nt.nodes.new('ShaderNodeTexImage'); o.image = imgs['orm']
    sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(o.outputs['Color'], sp.inputs[0])
    nt.links.new(sp.outputs['Green'], b.inputs['Roughness']); nt.links.new(sp.outputs['Blue'], b.inputs['Metallic'])
    n = nt.nodes.new('ShaderNodeTexImage'); n.image = imgs['normal']
    nm = nt.nodes.new('ShaderNodeNormalMap'); nm.space = 'TANGENT'; nm.uv_map = 'UVMap'
    nt.links.new(n.outputs['Color'], nm.inputs['Color']); nt.links.new(nm.outputs['Normal'], b.inputs['Normal'])


def flatten_constant(m):
    """Constant-factor material: drop noise roughness/bump/anisotropy, keep color, coat, emission."""
    nt = m.node_tree; b = bsdf(m)
    r = b.inputs['Roughness']
    if r.is_linked:
        mr = r.links[0].from_node
        r.default_value = (mr.inputs['To Min'].default_value + mr.inputs['To Max'].default_value) / 2
    for k in ('Roughness', 'Normal', 'Base Color', 'Metallic'):
        for l in list(b.inputs[k].links): nt.links.remove(l)
    b.inputs['Anisotropic'].default_value = 0.0
    for n in list(nt.nodes):
        if n not in (b, mout(m)): nt.nodes.remove(n)


def join(objs, name):
    for o in objs: ensure_uv(o)
    select(objs)
    bpy.ops.object.make_single_user(object=True, obdata=True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = name; o.data.name = name
    return o


def main():
    global TMP
    TMP = tempfile.mkdtemp(prefix='kestrel_bake_')
    groups = assemble()
    allobjs = [o for g in groups.values() for o in g]
    for o in allobjs:
        n = base(o.name)
        if n.startswith('Txt_'): dissolve(o, 2.0)
        elif n.startswith('LegBay'): dissolve(o, 1.0)
    bym = {}
    for o in allobjs:
        for m in o.data.materials: bym.setdefault(m.name, []).append(o)
    hull = next(o for o in groups['Hull'] if o.name == 'Hull')
    bell = next(o for o in groups['Bell'] if o.name == 'Bell')
    shield = next(o for o in groups['HeatShield'] if o.name == 'HeatShield')
    # RCS thruster nozzles use Nozzle too, but at their size the gradient clamps to its
    # exit colour and the ribs vanish: give them a constant copy instead of baking 80 parts.
    small = bpy.data.materials['Nozzle'].copy(); small.name = 'NozzleSmall'
    b = bsdf(small); [small.node_tree.links.remove(l) for l in list(b.inputs['Base Color'].links)]
    b.inputs['Base Color'].default_value = (0.12, 0.11, 0.10, 1); b.inputs['Roughness'].default_value = 0.38
    for o in bym['Nozzle']:
        if o is not bell: o.data.materials[0] = small
    # UVs + bakes
    lathe_uv(hull, 160, weight=lambda a, b: 0.35 if a.z < 1e-6 and b.z < 1e-6 else 1.0)
    bake_set('hull', [bpy.data.materials['Hull'], bpy.data.materials['Tiles']], [hull], 2048, 16)
    planar_uv(shield, 2.12)
    bake_set('shield', [bpy.data.materials['HeatShield']], [shield], 1024, 8)
    lathe_uv(bell, 96)
    bake_set('bell', [bpy.data.materials['Nozzle']], [bell], 1024, 8)
    for mname, res in (('FinTiles', 1024), ('ServiceBand', 1024), ('Door', 512), ('Ablative', 512)):
        uniq = dedupe(bym[mname])
        smart_uv(uniq, 0.01)
        bake_set(mname.lower(), [bpy.data.materials[mname]], uniq, res, 8)
    baked = {'Hull', 'Tiles', 'HeatShield', 'Nozzle', 'FinTiles', 'ServiceBand', 'Door', 'Ablative'}
    for m in bpy.data.materials:
        if m.name not in baked and m.users: flatten_constant(m)
    # join into named nodes
    for name, objs in groups.items():
        if objs: join(objs, name)
    st = bpy.data.objects.new('LegsStowed', None); bpy.context.scene.collection.objects.link(st)
    for m in list(bpy.data.materials):
        if m.users == 0: bpy.data.materials.remove(m)
    os.makedirs(os.path.dirname(GLB), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=GLB, export_format='GLB', export_yup=True, export_apply=True,
                              export_image_format='JPEG', export_jpeg_quality=90, export_image_quality=90,
                              export_tangents=False, export_cameras=False, export_lights=False,
                              export_extras=False, export_materials='EXPORT')
    tris = 0
    for o in bpy.data.objects:
        if o.type == 'MESH': o.data.calc_loop_triangles(); tris += len(o.data.loop_triangles)
    shutil.rmtree(TMP, ignore_errors=True)
    print(f'[export] {GLB}  {os.path.getsize(GLB) / 1e6:.2f} MB  {tris} triangles', flush=True)


# ---------------- verification renders ----------------
def check(outdir):
    shots = []
    for tag, show, ground in (('glb_check', {'Hull', 'HeatShield', 'NavRed', 'NavGreen', 'LegsStowed'}, False),
                              ('glb_check_landed', {'Hull', 'LegsDeployed', 'Bell', 'NavRed', 'NavGreen'}, True)):
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=GLB)
        for o in list(bpy.data.objects):
            top = o
            while top.parent: top = top.parent
            if top.name not in show: o.hide_render = True
        B.setup_scene(ground=ground)
        loc, tgt, lens = (14, -10, 6.0), (0, 0, 2.9), 50
        B.render(os.path.join(outdir, tag + '.png'), B.camera(loc, tgt, lens, 'front34'), samples=32)
        shots.append(tag)
    print('[check] wrote', shots)


if __name__ == '__main__':
    if '--check' in sys.argv:
        check(sys.argv[sys.argv.index('--check') + 1])
    else:
        main()
