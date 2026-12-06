"""Procedural Kestrel lander. Run: python3 build.py [render|export|both] [config]
All dimensions in metres. Nose up along +Z, base at z=0, heat shield below."""
import bpy, bmesh, math, sys, os
from mathutils import Vector, Matrix

OUT = os.path.dirname(os.path.abspath(__file__)) + '/out'
os.makedirs(OUT, exist_ok=True)
TAU = math.tau

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)

# ---------- helpers ----------
def link(ob, coll=None):
    (coll or bpy.context.scene.collection).objects.link(ob)
    return ob

def lathe(name, prof, seg=128, smooth_angle=35):
    """prof: list of (r, z). Revolve around Z."""
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    rings = []
    for i in range(seg):
        a = TAU * i / seg; c, s = math.cos(a), math.sin(a)
        rings.append([bm.verts.new((r * c, r * s, z)) for r, z in prof])
    for i in range(seg):
        A, B = rings[i], rings[(i + 1) % seg]
        for j in range(len(prof) - 1):
            if prof[j][0] < 1e-6 and prof[j + 1][0] < 1e-6: continue
            q = [A[j], B[j], B[j + 1], A[j + 1]]
            if prof[j][0] < 1e-6: q = [A[j], B[j + 1], A[j + 1]]
            elif prof[j + 1][0] < 1e-6: q = [A[j], B[j], B[j + 1]]
            try: bm.faces.new(q)
            except ValueError: pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    ob = link(bpy.data.objects.new(name, me))
    smooth(ob, smooth_angle)
    cyl_uv(ob)
    return ob

def smooth(ob, angle=35):
    for p in ob.data.polygons: p.use_smooth = True
    me = ob.data
    # Mark sharp edges by angle so crisp grooves stay crisp.
    bm = bmesh.new(); bm.from_mesh(me)
    for e in bm.edges:
        if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(angle):
            e.smooth = False
    bm.to_mesh(me); bm.free()

def cyl_uv(ob):
    me = ob.data
    uv = me.uv_layers.new(name='UVMap')
    for poly in me.polygons:
        us = []
        for li in poly.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co
            us.append((math.atan2(v.y, v.x) / TAU + 0.5, v.z / 8))
        # fix seam wrap
        if max(u for u, _ in us) - min(u for u, _ in us) > 0.5:
            us = [(u + 1 if u < 0.5 else u, w) for u, w in us]
        for li, uvv in zip(poly.loop_indices, us): uv.data[li].uv = uvv

def box(name, size, loc=(0, 0, 0), bevel=0.0, seg=3):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    ob = bpy.context.object; ob.name = name; ob.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if bevel: bev(ob, bevel, seg)
    return ob

def bev(ob, w, seg=3):
    m = ob.modifiers.new('bev', 'BEVEL'); m.width = w; m.segments = seg; m.limit_method = 'ANGLE'
    m.harden_normals = False
    apply_mods(ob)
    for p in ob.data.polygons: p.use_smooth = True
    smooth(ob, 40)

def apply_mods(ob):
    bpy.context.view_layer.objects.active = ob
    for o in bpy.context.selected_objects: o.select_set(False)
    ob.select_set(True)
    for m in list(ob.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)

def cyl(name, r, p0, p1, seg=32, cap=True):
    p0, p1 = Vector(p0), Vector(p1); d = p1 - p0
    bpy.ops.mesh.primitive_cylinder_add(vertices=seg, radius=r, depth=d.length, location=(p0 + p1) / 2, end_fill_type='NGON' if cap else 'NOTHING')
    ob = bpy.context.object; ob.name = name
    ob.rotation_mode = 'QUATERNION'; ob.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    bpy.ops.object.transform_apply(rotation=True)
    for p in ob.data.polygons: p.use_smooth = True
    smooth(ob, 40)
    return ob

def sphere(name, r, loc, seg=24):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, radius=r, location=loc)
    ob = bpy.context.object; ob.name = name
    for p in ob.data.polygons: p.use_smooth = True
    return ob

def join(objs, name):
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join(); objs[0].name = name
    return objs[0]

def mat_assign(ob, mat):
    ob.data.materials.clear(); ob.data.materials.append(mat)

# ---------- materials ----------
def nodes_mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; bsdf = nt.nodes['Principled BSDF']
    return m, nt, bsdf

def N(nt, kind, **kw):
    n = nt.nodes.new(kind)
    for k, v in kw.items():
        if k in n.inputs: n.inputs[k].default_value = v
        else: setattr(n, k, v)
    return n

def L(nt, a, b): nt.links.new(a, b)

def hull_mat(name='Hull', base=(0.70, 0.71, 0.70, 1), seams=12, rows=(0.9, 2.05, 3.25, 4.45, 5.55)):
    m, nt, b = nodes_mat(name)
    tc = N(nt, 'ShaderNodeTexCoord'); sep = N(nt, 'ShaderNodeSeparateXYZ'); L(nt, tc.outputs['Object'], sep.inputs[0])
    # Angle around the axis -> vertical panel seams
    at = N(nt, 'ShaderNodeMath', operation='ARCTAN2'); L(nt, sep.outputs['Y'], at.inputs[0]); L(nt, sep.outputs['X'], at.inputs[1])
    sc = N(nt, 'ShaderNodeMath', operation='MULTIPLY'); sc.inputs[1].default_value = seams / TAU; L(nt, at.outputs[0], sc.inputs[0])
    fr = N(nt, 'ShaderNodeMath', operation='FRACT'); L(nt, sc.outputs[0], fr.inputs[0])
    d = N(nt, 'ShaderNodeMath', operation='PINGPONG'); d.inputs[1].default_value = 0.5; L(nt, fr.outputs[0], d.inputs[0])
    # d is 0 at seam, 0.5 mid-panel. Make a thin line.
    seam = N(nt, 'ShaderNodeMapRange', interpolation_type='SMOOTHSTEP'); seam.inputs['From Min'].default_value = 0.0; seam.inputs['From Max'].default_value = 0.008
    L(nt, d.outputs[0], seam.inputs['Value'])
    # Bolts along horizontal seam rows: dots using fract of angle*seams*8
    sc2 = N(nt, 'ShaderNodeMath', operation='MULTIPLY'); sc2.inputs[1].default_value = seams * 10 / TAU; L(nt, at.outputs[0], sc2.inputs[0])
    fr2 = N(nt, 'ShaderNodeMath', operation='FRACT'); L(nt, sc2.outputs[0], fr2.inputs[0])
    pp2 = N(nt, 'ShaderNodeMath', operation='PINGPONG'); pp2.inputs[1].default_value = 0.5; L(nt, fr2.outputs[0], pp2.inputs[0])
    rowdist = None
    for z in rows:
        sub = N(nt, 'ShaderNodeMath', operation='SUBTRACT'); sub.inputs[1].default_value = z + 0.06; L(nt, sep.outputs['Z'], sub.inputs[0])
        ab = N(nt, 'ShaderNodeMath', operation='ABSOLUTE'); L(nt, sub.outputs[0], ab.inputs[0])
        rowdist = ab if rowdist is None else (lambda a, c: (lambda n: (L(nt, a.outputs[0], n.inputs[0]), L(nt, c.outputs[0], n.inputs[1]), n)[2])(N(nt, 'ShaderNodeMath', operation='MINIMUM')))(rowdist, ab)
    # bolt = near row and near bolt center
    bx = N(nt, 'ShaderNodeMath', operation='MULTIPLY'); bx.inputs[1].default_value = 0.09; L(nt, pp2.outputs[0], bx.inputs[0])
    sub05 = N(nt, 'ShaderNodeMath', operation='SUBTRACT'); sub05.inputs[0].default_value = 0.045; L(nt, bx.outputs[0], sub05.inputs[1])  # distance from bolt center (0.5 -> 0)
    hyp = N(nt, 'ShaderNodeVectorMath', operation='LENGTH')
    cmb = N(nt, 'ShaderNodeCombineXYZ'); L(nt, sub05.outputs[0], cmb.inputs[0]); L(nt, rowdist.outputs[0], cmb.inputs[1]); L(nt, cmb.outputs[0], hyp.inputs[0])
    bolt = N(nt, 'ShaderNodeMapRange', interpolation_type='SMOOTHSTEP'); bolt.inputs['From Min'].default_value = 0.012; bolt.inputs['From Max'].default_value = 0.006
    L(nt, hyp.outputs['Value'], bolt.inputs['Value'])
    # Grime / wear
    noise = N(nt, 'ShaderNodeTexNoise', noise_dimensions='3D'); noise.inputs['Scale'].default_value = 3.0; noise.inputs['Detail'].default_value = 10; noise.inputs['Roughness'].default_value = 0.6
    L(nt, tc.outputs['Object'], noise.inputs['Vector'])
    fine = N(nt, 'ShaderNodeTexNoise', noise_dimensions='3D'); fine.inputs['Scale'].default_value = 40; fine.inputs['Detail'].default_value = 6
    L(nt, tc.outputs['Object'], fine.inputs['Vector'])
    # streaks: noise stretched along z
    mp = N(nt, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (14, 14, 0.6); L(nt, tc.outputs['Object'], mp.inputs['Vector'])
    streak = N(nt, 'ShaderNodeTexNoise', noise_dimensions='3D'); streak.inputs['Scale'].default_value = 2.0; streak.inputs['Detail'].default_value = 4
    L(nt, mp.outputs[0], streak.inputs['Vector'])
    # soot rising from the base
    soot_z = N(nt, 'ShaderNodeMapRange'); soot_z.inputs['From Min'].default_value = 2.2; soot_z.inputs['From Max'].default_value = 0.0
    L(nt, sep.outputs['Z'], soot_z.inputs['Value'])
    soot = N(nt, 'ShaderNodeMath', operation='MULTIPLY'); L(nt, soot_z.outputs[0], soot.inputs[0]); L(nt, streak.outputs['Fac'], soot.inputs[1])
    sootc = N(nt, 'ShaderNodeMapRange'); sootc.inputs['From Min'].default_value = 0.3; sootc.inputs['From Max'].default_value = 1.4; L(nt, soot.outputs[0], sootc.inputs['Value'])
    col = N(nt, 'ShaderNodeMix', data_type='RGBA'); col.inputs['A'].default_value = base; col.inputs['B'].default_value = (0.13, 0.11, 0.09, 1)
    L(nt, sootc.outputs[0], col.inputs['Factor'])
    # panel tone variation per panel (fract index)
    flo = N(nt, 'ShaderNodeMath', operation='FLOOR'); L(nt, sc.outputs[0], flo.inputs[0])
    hz = N(nt, 'ShaderNodeMath', operation='MULTIPLY'); hz.inputs[1].default_value = 0.9; L(nt, sep.outputs['Z'], hz.inputs[0])
    fz = N(nt, 'ShaderNodeMath', operation='FLOOR'); L(nt, hz.outputs[0], fz.inputs[0])
    wn = N(nt, 'ShaderNodeTexWhiteNoise', noise_dimensions='2D')
    cc = N(nt, 'ShaderNodeCombineXYZ'); L(nt, flo.outputs[0], cc.inputs[0]); L(nt, fz.outputs[0], cc.inputs[1]); L(nt, cc.outputs[0], wn.inputs['Vector'])
    tone = N(nt, 'ShaderNodeMapRange'); tone.inputs['To Min'].default_value = 0.84; tone.inputs['To Max'].default_value = 1.04; L(nt, wn.outputs['Value'], tone.inputs['Value'])
    mul = N(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); mul.inputs['Factor'].default_value = 1
    L(nt, col.outputs['Result'], mul.inputs['A'])
    tonec = N(nt, 'ShaderNodeCombineColor'); [L(nt, tone.outputs[0], tonec.inputs[i]) for i in range(3)]
    L(nt, tonec.outputs[0], mul.inputs['B'])
    # dark seams
    seamc = N(nt, 'ShaderNodeMix', data_type='RGBA'); seamc.inputs['B'].default_value = (0.08, 0.08, 0.085, 1)
    inv = N(nt, 'ShaderNodeMath', operation='SUBTRACT'); inv.inputs[0].default_value = 1; L(nt, seam.outputs[0], inv.inputs[1])
    sm = N(nt, 'ShaderNodeMath', operation='MULTIPLY'); sm.inputs[1].default_value = 0.8; L(nt, inv.outputs[0], sm.inputs[0])
    L(nt, sm.outputs[0], seamc.inputs['Factor']); L(nt, mul.outputs['Result'], seamc.inputs['A'])
    L(nt, seamc.outputs['Result'], b.inputs['Base Color'])
    # roughness
    rr = N(nt, 'ShaderNodeMapRange'); rr.inputs['To Min'].default_value = 0.32; rr.inputs['To Max'].default_value = 0.62; L(nt, noise.outputs['Fac'], rr.inputs['Value'])
    L(nt, rr.outputs[0], b.inputs['Roughness'])
    b.inputs['Metallic'].default_value = 0.0
    b.inputs['Coat Weight'].default_value = 0.15; b.inputs['Coat Roughness'].default_value = 0.3
    # bump: seams recessed, bolts raised, fine dents
    h = N(nt, 'ShaderNodeMath', operation='ADD'); L(nt, seam.outputs[0], h.inputs[0]); L(nt, bolt.outputs[0], h.inputs[1])
    h2 = N(nt, 'ShaderNodeMath', operation='MULTIPLY_ADD'); h2.inputs[1].default_value = 0.05; L(nt, fine.outputs['Fac'], h2.inputs[0]); L(nt, h.outputs[0], h2.inputs[2])
    bump = N(nt, 'ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.6; bump.inputs['Distance'].default_value = 0.004
    L(nt, h2.outputs[0], bump.inputs['Height']); L(nt, bump.outputs[0], b.inputs['Normal'])
    return m

def simple_mat(name, color, rough=0.5, metal=0.0, bump_scale=0, bump_str=0.2, emit=None, coat=0):
    m, nt, b = nodes_mat(name)
    b.inputs['Base Color'].default_value = color; b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    if emit: b.inputs['Emission Color'].default_value = emit[0]; b.inputs['Emission Strength'].default_value = emit[1]
    if bump_scale:
        tc = N(nt, 'ShaderNodeTexCoord'); n = N(nt, 'ShaderNodeTexNoise', noise_dimensions='3D'); n.inputs['Scale'].default_value = bump_scale; n.inputs['Detail'].default_value = 8
        L(nt, tc.outputs['Object'], n.inputs['Vector'])
        rr = N(nt, 'ShaderNodeMapRange'); rr.inputs['To Min'].default_value = rough * 0.75; rr.inputs['To Max'].default_value = min(1, rough * 1.3); L(nt, n.outputs['Fac'], rr.inputs['Value']); L(nt, rr.outputs[0], b.inputs['Roughness'])
        bp = N(nt, 'ShaderNodeBump'); bp.inputs['Strength'].default_value = bump_str; bp.inputs['Distance'].default_value = 0.002
        L(nt, n.outputs['Fac'], bp.inputs['Height']); L(nt, bp.outputs[0], b.inputs['Normal'])
    return m

def brushed_mat(name, color, rough=0.28):
    m, nt, b = nodes_mat(name)
    tc = N(nt, 'ShaderNodeTexCoord'); mp = N(nt, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (300, 300, 4)
    L(nt, tc.outputs['Object'], mp.inputs['Vector'])
    n = N(nt, 'ShaderNodeTexNoise', noise_dimensions='3D'); n.inputs['Scale'].default_value = 1; n.inputs['Detail'].default_value = 3
    L(nt, mp.outputs[0], n.inputs['Vector'])
    rr = N(nt, 'ShaderNodeMapRange'); rr.inputs['To Min'].default_value = rough * 0.7; rr.inputs['To Max'].default_value = rough * 1.4; L(nt, n.outputs['Fac'], rr.inputs['Value'])
    L(nt, rr.outputs[0], b.inputs['Roughness'])
    b.inputs['Base Color'].default_value = color; b.inputs['Metallic'].default_value = 1.0
    b.inputs['Anisotropic'].default_value = 0.6
    return m

def shield_mat(heat=0.0):
    """Ablative heat shield: hexagonal tiles, charring, optional glow."""
    m, nt, b = nodes_mat('HeatShield')
    tc = N(nt, 'ShaderNodeTexCoord'); vor = N(nt, 'ShaderNodeTexVoronoi', voronoi_dimensions='2D', feature='DISTANCE_TO_EDGE'); vor.inputs['Scale'].default_value = 5.5
    L(nt, tc.outputs['Object'], vor.inputs['Vector'])
    edge = N(nt, 'ShaderNodeMapRange', interpolation_type='SMOOTHSTEP'); edge.inputs['From Min'].default_value = 0.0; edge.inputs['From Max'].default_value = 0.03
    L(nt, vor.outputs['Distance'], edge.inputs['Value'])
    vc = N(nt, 'ShaderNodeTexVoronoi', voronoi_dimensions='2D'); vc.inputs['Scale'].default_value = 5.5; L(nt, tc.outputs['Object'], vc.inputs['Vector'])
    n = N(nt, 'ShaderNodeTexNoise', noise_dimensions='3D'); n.inputs['Scale'].default_value = 6; n.inputs['Detail'].default_value = 12; n.inputs['Roughness'].default_value = 0.65
    L(nt, tc.outputs['Object'], n.inputs['Vector'])
    ramp = N(nt, 'ShaderNodeValToRGB'); r = ramp.color_ramp
    r.elements[0].position = 0.35; r.elements[0].color = (0.035, 0.028, 0.024, 1)
    r.elements[1].position = 0.75; r.elements[1].color = (0.30, 0.20, 0.13, 1)
    L(nt, n.outputs['Fac'], ramp.inputs['Fac'])
    tint = N(nt, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); tint.inputs['Factor'].default_value = 0.35
    L(nt, ramp.outputs['Color'], tint.inputs['A']); L(nt, vc.outputs['Color'], tint.inputs['B'])
    gap = N(nt, 'ShaderNodeMix', data_type='RGBA'); gap.inputs['A'].default_value = (0.02, 0.018, 0.016, 1)
    L(nt, edge.outputs[0], gap.inputs['Factor']); L(nt, tint.outputs['Result'], gap.inputs['B'])
    L(nt, gap.outputs['Result'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.85
    h = N(nt, 'ShaderNodeMath', operation='MULTIPLY_ADD'); h.inputs[1].default_value = 0.25; L(nt, n.outputs['Fac'], h.inputs[0]); L(nt, edge.outputs[0], h.inputs[2])
    bp = N(nt, 'ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.8; bp.inputs['Distance'].default_value = 0.01
    L(nt, h.outputs[0], bp.inputs['Height']); L(nt, bp.outputs[0], b.inputs['Normal'])
    if heat > 0:
        bb = N(nt, 'ShaderNodeBlackbody'); bb.inputs[0].default_value = 1400 + 900 * heat
        L(nt, bb.outputs[0], b.inputs['Emission Color'])
        em = N(nt, 'ShaderNodeMath', operation='MULTIPLY'); em.inputs[1].default_value = 6 * heat; L(nt, edge.outputs[0], em.inputs[0])
        L(nt, em.outputs[0], b.inputs['Emission Strength'])
    return m

def nozzle_mat():
    """Niobium bell: dark with heat tint bands toward the exit."""
    m, nt, b = nodes_mat('Nozzle')
    tc = N(nt, 'ShaderNodeTexCoord'); sep = N(nt, 'ShaderNodeSeparateXYZ'); L(nt, tc.outputs['Object'], sep.inputs[0])
    ramp = N(nt, 'ShaderNodeValToRGB'); r = ramp.color_ramp
    r.elements[0].position = 0.0; r.elements[0].color = (0.30, 0.22, 0.30, 1)
    e = r.elements.new(0.35); e.color = (0.22, 0.25, 0.40, 1)
    e = r.elements.new(0.7); e.color = (0.38, 0.30, 0.18, 1)
    r.elements[-1].position = 1.0; r.elements[-1].color = (0.12, 0.11, 0.10, 1)
    mr = N(nt, 'ShaderNodeMapRange'); mr.inputs['From Min'].default_value = -1.05; mr.inputs['From Max'].default_value = -0.05
    L(nt, sep.outputs['Z'], mr.inputs['Value']); L(nt, mr.outputs[0], ramp.inputs['Fac'])
    L(nt, ramp.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Metallic'].default_value = 1.0; b.inputs['Roughness'].default_value = 0.38
    # cooling-channel ribs
    at = N(nt, 'ShaderNodeMath', operation='ARCTAN2'); L(nt, sep.outputs['Y'], at.inputs[0]); L(nt, sep.outputs['X'], at.inputs[1])
    sc = N(nt, 'ShaderNodeMath', operation='MULTIPLY'); sc.inputs[1].default_value = 120 / TAU; L(nt, at.outputs[0], sc.inputs[0])
    sn = N(nt, 'ShaderNodeMath', operation='SINE'); L(nt, sc.outputs[0], sn.inputs[0])
    bp = N(nt, 'ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.25; bp.inputs['Distance'].default_value = 0.003
    L(nt, sn.outputs[0], bp.inputs['Height']); L(nt, bp.outputs[0], b.inputs['Normal'])
    return m

def tile_mat():
    """Black thermal tiles on the lower skirt, scorched near the shield."""
    m, nt, b = nodes_mat('Tiles')
    tc = N(nt, 'ShaderNodeTexCoord'); sep = N(nt, 'ShaderNodeSeparateXYZ'); L(nt, tc.outputs['Object'], sep.inputs[0])
    at = N(nt, 'ShaderNodeMath', operation='ARCTAN2'); L(nt, sep.outputs['Y'], at.inputs[0]); L(nt, sep.outputs['X'], at.inputs[1])
    u = N(nt, 'ShaderNodeMath', operation='MULTIPLY'); u.inputs[1].default_value = 2.0; L(nt, at.outputs[0], u.inputs[0])
    cmb = N(nt, 'ShaderNodeCombineXYZ'); L(nt, u.outputs[0], cmb.inputs[0]); L(nt, sep.outputs['Z'], cmb.inputs[1])
    br = N(nt, 'ShaderNodeTexBrick'); br.inputs['Scale'].default_value = 6.5; br.inputs['Mortar Size'].default_value = 0.012; br.inputs['Mortar Smooth'].default_value = 0.3
    br.inputs['Color1'].default_value = (0.035, 0.036, 0.04, 1); br.inputs['Color2'].default_value = (0.055, 0.055, 0.06, 1); br.inputs['Mortar'].default_value = (0.012, 0.012, 0.012, 1)
    br.offset = 0.0; br.squash = 1.0
    br.inputs['Brick Width'].default_value = 0.5; br.inputs['Row Height'].default_value = 0.5
    L(nt, cmb.outputs[0], br.inputs['Vector'])
    n = N(nt, 'ShaderNodeTexNoise', noise_dimensions='3D'); n.inputs['Scale'].default_value = 9; n.inputs['Detail'].default_value = 8; L(nt, tc.outputs['Object'], n.inputs['Vector'])
    sc = N(nt, 'ShaderNodeMapRange'); sc.inputs['From Min'].default_value = 0.0; sc.inputs['From Max'].default_value = 0.45; sc.inputs['To Min'].default_value = 0.55; sc.inputs['To Max'].default_value = 0.0; L(nt, sep.outputs['Z'], sc.inputs['Value'])
    burn = N(nt, 'ShaderNodeMath', operation='MULTIPLY'); L(nt, sc.outputs[0], burn.inputs[0]); L(nt, n.outputs['Fac'], burn.inputs[1])
    mix = N(nt, 'ShaderNodeMix', data_type='RGBA'); mix.inputs['B'].default_value = (0.11, 0.07, 0.045, 1)
    L(nt, burn.outputs[0], mix.inputs['Factor']); L(nt, br.outputs['Color'], mix.inputs['A']); L(nt, mix.outputs['Result'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.78
    bp = N(nt, 'ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.5; bp.inputs['Distance'].default_value = 0.006
    L(nt, br.outputs['Fac'], bp.inputs['Height']); L(nt, bp.outputs[0], b.inputs['Normal'])
    return m

def fin_tile_mat():
    m, nt, b = nodes_mat('FinTiles')
    tc = N(nt, 'ShaderNodeTexCoord')
    br = N(nt, 'ShaderNodeTexBrick'); br.inputs['Scale'].default_value = 7.0; br.inputs['Mortar Size'].default_value = 0.01; br.offset = 0.0; br.squash = 1.0
    br.inputs['Brick Width'].default_value = 0.5; br.inputs['Row Height'].default_value = 0.5
    br.inputs['Color1'].default_value = (0.042, 0.042, 0.046, 1); br.inputs['Color2'].default_value = (0.05, 0.05, 0.054, 1); br.inputs['Mortar'].default_value = (0.015, 0.015, 0.015, 1)
    mp = N(nt, 'ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (math.pi / 2, 0, 0); L(nt, tc.outputs['Object'], mp.inputs['Vector']); L(nt, mp.outputs[0], br.inputs['Vector'])
    L(nt, br.outputs['Color'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = 0.75
    bp = N(nt, 'ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.4; bp.inputs['Distance'].default_value = 0.005
    L(nt, br.outputs['Fac'], bp.inputs['Height']); L(nt, bp.outputs[0], b.inputs['Normal'])
    return m

# ---------- geometry ----------
def surface_frame(a, z, lift=0.0):
    """Matrix at the hull surface: X = up along the surface, Y = around, Z = outward normal."""
    h = 0.02; dr = (body_r(z + h) - body_r(z - h)) / (2 * h)
    e = Vector((math.cos(a), math.sin(a), 0)); zz = Vector((0, 0, 1))
    n = (e - dr * zz).normalized(); up = (dr * e + zz).normalized(); side = n.cross(up)
    m = Matrix((up, side, n)).transposed().to_4x4()
    m.translation = e * body_r(z) + zz * z + n * lift
    return m

R = 1.85         # base radius
H = 7.2          # height to nose tip
def body_r(z):
    if z <= 0.95: return R
    t = (z - 0.95) / (H - 0.95)
    return max(0.0, R * (1 - t ** 1.75) ** 0.7)

def groove(prof, z, depth=0.018, w=0.022):
    r = body_r(z)
    prof += [(r, z - w), (r - depth, z - w * 0.6), (r - depth, z + w * 0.6), (body_r(z + w), z + w)]

def build(config='entry', heat=0.0):
    M = dict(
        hull=hull_mat(),
        band=simple_mat('ServiceBand', (0.055, 0.058, 0.062, 1), 0.5, 0.2, bump_scale=60, bump_str=0.15),
        tiles=tile_mat(),
        fintile=fin_tile_mat(),
        dark=simple_mat('DarkMetal', (0.045, 0.047, 0.05, 1), 0.42, 0.85),
        trim=simple_mat('Trim', (0.25, 0.26, 0.27, 1), 0.35, 0.9),
        glass=simple_mat('Glass', (0.008, 0.012, 0.02, 1), 0.03, 0.3, coat=1.0, emit=((1.0, 0.7, 0.42, 1), 0.06)),
        cabin=simple_mat('CabinGlow', (0.0, 0.0, 0.0, 1), 0.5, emit=((1.0, 0.72, 0.45, 1), 2.2)),
        alu=brushed_mat('Aluminium', (0.78, 0.79, 0.80, 1)),
        chrome=brushed_mat('Piston', (0.92, 0.92, 0.93, 1), 0.12),
        rubber=simple_mat('Pad', (0.07, 0.07, 0.07, 1), 0.8, 0, bump_scale=80, bump_str=0.3),
        ablate=simple_mat('Ablative', (0.06, 0.05, 0.045, 1), 0.8, 0, bump_scale=30, bump_str=0.5),
        shield=shield_mat(heat),
        nozzle=nozzle_mat(),
        navR=simple_mat('NavRed', (0.2, 0.0, 0.0, 1), 0.3, emit=((1, 0.05, 0.04, 1), 12)),
        navG=simple_mat('NavGreen', (0.0, 0.2, 0.0, 1), 0.3, emit=((0.1, 1, 0.3, 1), 12)),
        decal=simple_mat('Decal', (0.62, 0.36, 0.08, 1), 0.5),
        door=simple_mat('Door', (0.66, 0.67, 0.66, 1), 0.45, 0, bump_scale=25, bump_str=0.08, coat=0.15),
        finm=simple_mat('FinSkin', (0.6, 0.61, 0.6, 1), 0.5, 0, bump_scale=12, bump_str=0.1, coat=0.1),
        paint=simple_mat('Paint', (0.035, 0.038, 0.045, 1), 0.55),
    )
    parts = []
    # --- hull shell, with real grooves at panel rows
    prof = [(0.0, 0.0), (R - 0.12, 0.0), (R - 0.02, 0.03), (R, 0.08)]
    rows = [0.9, 2.05, 3.25, 4.45, 5.55]
    zs = [0.25, 0.5, 0.75] + [z for z in rows] + [5.9, 6.2, 6.45, 6.62]
    z = 0.08
    for zz in sorted(set([round(0.08 + i * 0.07, 3) for i in range(1, 100) if 0.08 + i * 0.07 < 6.7] + rows)):
        if zz in rows: groove(prof, zz)
        else: prof.append((body_r(zz), zz))
    # nose: docking collar seat
    zn = 6.7; rn = body_r(zn)
    prof += [(rn, zn), (rn - 0.02, zn + 0.02), (0.0, zn + 0.02)]
    hull = lathe('Hull', prof, 160, 30)
    # split service band (0.08..0.9) into its own material by face height
    mat_assign(hull, M['hull']); hull.data.materials.append(M['tiles'])
    for p in hull.data.polygons:
        if 0.1 < p.center.z < 0.88: p.material_index = 1
    parts.append(hull)
    # --- nose: docking ring + tip
    ring = lathe('DockRing', [(rn - 0.05, zn + 0.02), (rn - 0.05, zn + 0.14), (rn - 0.12, zn + 0.18), (rn - 0.24, zn + 0.18), (rn - 0.24, zn + 0.1), (0.0, zn + 0.1)], 96, 30)
    mat_assign(ring, M['trim'])
    # alignment petals
    for i in range(3):
        a = TAU * i / 3 + 0.3
        pet = box(f'Petal{i}', (0.08, 0.16, 0.14), ((rn - 0.18) * math.cos(a), (rn - 0.18) * math.sin(a), zn + 0.25), 0.02)
        pet.rotation_euler = (0, 0, a); bpy.ops.object.transform_apply(rotation=True); mat_assign(pet, M['trim']); parts.append(pet)
    parts.append(ring)
    # --- windows: two canted trapezoid windows facing +X, plus a small upper port
    def rrect(name, w, h, d, r, z0=0.0):
        o = box(name, (w, h, d), (0, 0, z0), r, 5)
        return o
    for i, ang in enumerate((-0.2, 0.2)):
        fm = surface_frame(ang, 4.1)
        outer = rrect(f'WinFrame{i}', 0.62, 0.5, 0.07, 0.1)
        cut = rrect('cut', 0.5, 0.38, 0.3, 0.07)
        bo = outer.modifiers.new('b', 'BOOLEAN'); bo.object = cut; bo.operation = 'DIFFERENCE'; apply_mods(outer); bpy.data.objects.remove(cut); smooth(outer, 40)
        outer.matrix_world = fm; mat_assign(outer, M['trim']); parts.append(outer)
        gl = rrect(f'WinGlass{i}', 0.52, 0.4, 0.012, 0.06, 0.012); gl.matrix_world = fm; mat_assign(gl, M['glass']); parts.append(gl)
        
        # bolts around the frame
        for k in range(10):
            t = TAU * k / 10; bx, by = 0.285 * math.cos(t), 0.225 * math.sin(t)
            b_ = cyl(f'WinBolt{i}{k}', 0.012, (bx, by, 0.03), (bx, by, 0.045), 8); b_.matrix_world = fm @ b_.matrix_world; mat_assign(b_, M['dark']); parts.append(b_)
    fm = surface_frame(0.0, 4.75)
    up = lathe('UpperPortFrame', [(0.09, 0.0), (0.13, 0.0), (0.14, 0.03), (0.12, 0.05), (0.09, 0.04)], 40, 30); up.matrix_world = fm; mat_assign(up, M['trim']); parts.append(up)
    upg = lathe('UpperPortGlass', [(0.0, 0.025), (0.1, 0.025)], 40, 30); upg.matrix_world = fm; mat_assign(upg, M['glass']); parts.append(upg)
    # --- hatch facing -Y: recessed door in a raised rounded frame, handrails, label
    hm = surface_frame(-math.pi / 2, 2.45)
    hf = rrect('HatchFrame', 1.25, 0.86, 0.06, 0.16)
    cut = rrect('cut', 1.13, 0.74, 0.3, 0.11)
    bo = hf.modifiers.new('b', 'BOOLEAN'); bo.object = cut; bo.operation = 'DIFFERENCE'; apply_mods(hf); bpy.data.objects.remove(cut); smooth(hf, 40)
    hf.matrix_world = hm; mat_assign(hf, M['trim']); parts.append(hf)
    hd = rrect('HatchDoor', 1.12, 0.73, 0.03, 0.1, -0.012); hd.matrix_world = hm; mat_assign(hd, M['door']); parts.append(hd)
    # recessed latch handle
    lh = rrect('HatchLatch', 0.08, 0.26, 0.03, 0.012, 0.012); lh.matrix_world = hm @ Matrix.Translation((0.0, 0.0, 0)) @ Matrix.Rotation(math.pi/2, 4, 'Z'); mat_assign(lh, M['dark']); parts.append(lh)
    for k, dy in enumerate((-0.56, 0.56)):
        # handrails: post-bar-post
        for dz in (-0.35, 0.35):
            post = cyl(f'RailPost{k}{dz}', 0.018, (dz, dy, 0.0), (dz, dy, 0.09), 10); post.matrix_world = hm @ post.matrix_world; mat_assign(post, M['decal']); parts.append(post)
        bar = cyl(f'Rail{k}', 0.02, (-0.37, dy, 0.09), (0.37, dy, 0.09), 12); bar.matrix_world = hm @ bar.matrix_world; mat_assign(bar, M['decal']); parts.append(bar)
    # --- painted markings (text as thin mesh decals)
    def decal_text(txt, a, z, size, rot=0.0, mat=None, depth=0.002):
        bpy.ops.object.text_add(); t = bpy.context.object; t.data.body = txt; t.data.size = size
        t.data.align_x = 'CENTER'; t.data.align_y = 'CENTER'; t.data.extrude = depth; t.data.space_character = 1.15
        t.data.resolution_u = 3
        bpy.ops.object.convert(target='MESH'); t.name = 'Txt_' + txt
        t.matrix_world = surface_frame(a, z, 0.004) @ Matrix.Rotation(rot, 4, 'Z')
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.subdivide(number_cuts=6); bpy.ops.object.mode_set(mode='OBJECT')
        sw = t.modifiers.new('sw', 'SHRINKWRAP'); sw.target = hull; sw.wrap_method = 'NEAREST_SURFACEPOINT'; sw.wrap_mode = 'OUTSIDE_SURFACE'; sw.offset = 0.003
        apply_mods(t)
        mat_assign(t, mat or M['paint']); parts.append(t); return t
    decal_text('KESTREL', 0.0, 2.78, 0.34, -math.pi / 2)
    decal_text('KS-04  HALCYON NAV CORPS', 0.0, 2.44, 0.085, -math.pi / 2)
    decal_text('RESCUE', -math.pi / 2, 3.15, 0.09, -math.pi / 2, M['decal'])
    decal_text('KESTREL', math.pi, 2.78, 0.34, -math.pi / 2)
    # warning chevrons near RCS and a black anti-glare panel ahead of the windows
    # umbilical plate near base
    um = rrect('Umbilical', 0.42, 0.3, 0.03, 0.03, 0.0); um.matrix_world = surface_frame(math.radians(140), 1.35, 0.0); mat_assign(um, M['dark']); parts.append(um)
    for k in range(3):
        c_ = cyl(f'UmbPin{k}', 0.035, (0.0, -0.09 + k * 0.09, 0.0), (0.0, -0.09 + k * 0.09, 0.03), 14); c_.matrix_world = surface_frame(math.radians(140), 1.35, 0.0) @ c_.matrix_world; mat_assign(c_, M['alu']); parts.append(c_)
    # vents
    for k, (a, z) in enumerate(((math.radians(200), 3.9), (math.radians(215), 3.9), (math.radians(-30), 1.6))):
        v = rrect(f'Vent{k}', 0.16, 0.1, 0.02, 0.02, 0.0); v.matrix_world = surface_frame(a, z); mat_assign(v, M['dark']); parts.append(v)
    # whip antenna and patch antennas
    ant = cyl('Whip', 0.01, (0, 0, 0), (0, 0, 0.6), 8); ant.matrix_world = surface_frame(math.radians(160), 5.3) @ Matrix.Rotation(-0.35, 4, 'Y') @ ant.matrix_world; mat_assign(ant, M['dark']); parts.append(ant)
    for k in range(2):
        pa = rrect(f'Patch{k}', 0.16, 0.16, 0.015, 0.01, 0.0); pa.matrix_world = surface_frame(math.radians(100 + 160 * k), 5.1); mat_assign(pa, M['band']); parts.append(pa)
    # --- RCS quads near the nose at 45 deg offsets
    for i in range(4):
        a = TAU * i / 4 + TAU / 8
        base = surface_frame(a, 5.85)  # X up, Y around, Z out
        pod = rrect(f'RCS{i}', 0.34, 0.34, 0.2, 0.05, 0.07); pod.matrix_world = base; mat_assign(pod, M['band']); parts.append(pod)
        for j, d in enumerate(((0, 1, 0), (0, -1, 0), (1, 0, 0), (-1, 0, 0), (0, 0, 1))):
            noz = lathe(f'RCSn{i}{j}', [(0.0, 0.0), (0.028, 0.0), (0.032, 0.025), (0.05, 0.08), (0.045, 0.08), (0.026, 0.03), (0.0, 0.03)], 20, 30)
            mat_assign(noz, M['nozzle'])
            dv = Vector(d); q = Vector((0, 0, 1)).rotation_difference(dv).to_matrix().to_4x4()
            off = Vector((0, 0, 0.08)) + dv * (0.17 if d[2] == 0 else 0.1)
            noz.matrix_world = base @ Matrix.Translation(off) @ q; parts.append(noz)
    # --- fins (4, at 0/90/180/270) with dark ablative leading edges
    for i in range(4):
        a = TAU * i / 4
        bm_ = bmesh.new()
        pts = [(body_r(0.15) - 0.05, 0.15), ((R + 0.95), -0.05), ((R + 0.95), 0.42), (body_r(2.0) - 0.05, 2.0)]
        top = [bm_.verts.new((x, 0.05, z)) for x, z in pts]; bot = [bm_.verts.new((x, -0.05, z)) for x, z in pts]
        bm_.faces.new(top); bm_.faces.new(list(reversed(bot)))
        for k in range(4): bm_.faces.new([top[k], top[(k + 1) % 4], bot[(k + 1) % 4], bot[k]])
        me = bpy.data.meshes.new(f'Fin{i}'); bm_.to_mesh(me); bm_.free()
        fin = link(bpy.data.objects.new(f'Fin{i}', me)); bev(fin, 0.03, 3)
        fin.rotation_euler = (0, 0, a); mat_assign(fin, M['fintile']); parts.append(fin)
        # leading edge strip
        le = cyl(f'FinLE{i}', 0.055, ((R + 0.95), 0, 0.42), (body_r(2.0) - 0.04, 0, 2.0), 16)
        le.matrix_world = Matrix.Rotation(a, 4, 'Z') @ le.matrix_basis; mat_assign(le, M['ablate']); parts.append(le)
        tipcap = cyl(f'FinTip{i}', 0.06, ((R + 0.95), 0, -0.07), ((R + 0.95), 0, 0.44), 16); tipcap.matrix_world = Matrix.Rotation(a, 4, 'Z') @ tipcap.matrix_basis; mat_assign(tipcap, M['trim']); parts.append(tipcap)
        # nav light at the fin tip (red on one side, green on the other)
        if i in (1, 3):
            nl = sphere(f'Nav{i}', 0.05, ((R + 0.95), 0, 0.5)); nl.matrix_world = Matrix.Rotation(a, 4, 'Z') @ nl.matrix_basis; mat_assign(nl, M['navR' if i == 1 else 'navG']); parts.append(nl)
    # --- landing legs (4, at 45 deg offsets)
    dep = 1.0 if config == 'landed' else 0.0
    # Leg bays: flush fairings on the skirt (doors open when legs deploy)
    for i in range(4):
        a = TAU * i / 4 + TAU / 8
        bay = box(f'LegBay{i}', (1.25, 0.3, 0.025), (0, 0, 0), 0.01, 2)
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.subdivide(number_cuts=8); bpy.ops.object.mode_set(mode='OBJECT')
        bay.matrix_world = Matrix.Rotation(a, 4, 'Z') @ Matrix.Translation((R + 0.005, 0, 0.88)) @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Rotation(math.pi, 4, 'Z')
        if dep: bay.matrix_world = Matrix.Rotation(a, 4, 'Z') @ Matrix.Translation((R + 0.005, 0, 0.88)) @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Translation((0, 0, 0.0))
        mat_assign(bay, M['band']); parts.append(bay)
        for dz in (-0.45, 0.45):
            hng = cyl(f'BayHinge{i}{dz}', 0.03, (0, 0, 0), (0, 0, 0.08), 12)
            hng.matrix_world = Matrix.Rotation(a, 4, 'Z') @ Matrix.Translation((R + 0.05, -0.2, 0.88 + dz)) @ Matrix.Rotation(math.pi / 2, 4, 'X'); mat_assign(hng, M['dark']); parts.append(hng)
    for i in range(4 if dep else 0):
        a = TAU * i / 4 + TAU / 8
        hinge = Vector((2.06, 0, 0.3))
        if dep:
            foot = Vector((3.55, 0, -1.35)); brace0 = Vector((1.75, 0, 0.95))
        else:
            foot = Vector((R + 0.13, 0, 1.55)); brace0 = Vector((R + 0.03, 0, 0.95))
        mid = hinge.lerp(foot, 0.55)
        Rz = Matrix.Rotation(a, 4, 'Z')
        def P(v): return Rz @ v
        objs = []
        objs.append((cyl(f'Leg{i}', 0.07, P(hinge), P(hinge.lerp(foot, 0.5)), 24), M['alu']))
        objs.append((cyl(f'LegRod{i}', 0.048, P(hinge.lerp(foot, 0.45)), P(foot + (Vector((0, 0, 0.12)) if dep else Vector())), 24), M['chrome']))
        objs.append((cyl(f'LegCollar{i}', 0.085, P(hinge.lerp(foot, 0.47)), P(hinge.lerp(foot, 0.53)), 24), M['dark']))
        objs.append((cyl(f'Brace{i}', 0.035, P(brace0), P(mid), 16), M['alu']))
        for c in (hinge, brace0, mid):
            objs.append((cyl(f'Pivot{i}', 0.07, P(c + Vector((0, -0.09, 0))), P(c + Vector((0, 0.09, 0))), 20), M['dark']))
        pad = lathe(f'Pad{i}', [(0.0, 0.0), (0.32, 0.0), (0.34, 0.03), (0.3, 0.07), (0.1, 0.1), (0.0, 0.1)], 48, 30)
        if dep: pad.location = P(foot)
        else: pad.matrix_world = Matrix.Rotation(a, 4, 'Z') @ Matrix.Translation((R + 0.02, 0, 1.62)) @ Matrix.Rotation(math.pi / 2, 4, 'Y') @ Matrix.Scale(0.7, 4)
        objs.append((pad, M['rubber']))
        ball = sphere(f'Ankle{i}', 0.07, P(foot + (Vector((0, 0, 0.12)) if dep else Vector((0, 0, 0))))); objs.append((ball, M['dark']))
        for o, mm in objs: mat_assign(o, mm); parts.append(o)
    # --- engine bell (visible when shield is gone)
    bell = lathe('Bell', [(0.24, 0.05), (0.25, -0.05), (0.3, -0.25), (0.42, -0.55), (0.6, -1.0), (0.63, -1.05), (0.6, -1.03), (0.4, -0.55), (0.28, -0.25), (0.22, -0.05)], 96, 50)
    mat_assign(bell, M['nozzle']); parts.append(bell)
    if config != 'landed': bpy.data.objects.remove(bell); parts.remove(bell)
    for k, zz in enumerate((-0.3, -0.62)):
        band = lathe(f'BellBand{k}', [(0.0, 0), (0.0, 0)], 4)  # placeholder removed below
        bpy.data.objects.remove(band)
    mount = lathe('EngineMount', [(0.0, 0.0), (0.7, 0.0), (0.7, -0.04), (0.45, -0.12), (0.3, -0.12), (0.3, -0.05)], 64, 40)
    mat_assign(mount, M['dark']); parts.append(mount)
    # --- heat shield (entry config)
    if config != 'landed':
        sh = lathe('HeatShield', [(0.0, -0.32), (0.6, -0.30), (1.2, -0.24), (1.7, -0.14), (2.02, -0.05), (2.08, 0.0), (2.06, 0.03), (1.98, 0.04), (0.0, 0.04)], 160, 25)
        mat_assign(sh, M['shield']); parts.append(sh)
        rim = lathe('ShieldRim', [(2.0, 0.03), (2.09, 0.03), (2.1, 0.07), (2.02, 0.09)], 160, 30); mat_assign(rim, M['dark']); parts.append(rim)
    return parts

# ---------- scene / render ----------
def setup_scene(bg='space', ground=False):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 96; sc.cycles.use_denoising = True
    sc.render.film_transparent = False
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
    w = bpy.data.worlds.new('W'); sc.world = w; w.use_nodes = True
    bgn = w.node_tree.nodes['Background']; bgn.inputs['Color'].default_value = (0.006, 0.008, 0.014, 1); bgn.inputs['Strength'].default_value = 1.0
    # key sun
    sun = bpy.data.lights.new('Sun', 'SUN'); sun.energy = 6.5; sun.angle = math.radians(0.6); sun.color = (1.0, 0.95, 0.88)
    so = link(bpy.data.objects.new('Sun', sun)); so.rotation_euler = (math.radians(62), 0, math.radians(35))
    # cool rim from behind
    rim = bpy.data.lights.new('Rim', 'AREA'); rim.energy = 900; rim.size = 4; rim.color = (0.55, 0.7, 1.0)
    ro = link(bpy.data.objects.new('Rim', rim)); ro.location = (-9, 7, 6); ro.rotation_euler = Vector((9, -7, -3)).to_track_quat('-Z', 'Y').to_euler()
    # warm planet bounce from below
    bnc = bpy.data.lights.new('Bounce', 'AREA'); bnc.energy = 250; bnc.size = 10; bnc.color = (1.0, 0.7, 0.45)
    bo = link(bpy.data.objects.new('Bounce', bnc)); bo.location = (3, -2, -7); bo.rotation_euler = (0, 0, 0)
    if ground:
        bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, -1.45)); g = bpy.context.object
        gm = simple_mat('Regolith', (0.32, 0.22, 0.15, 1), 0.95, 0, bump_scale=3, bump_str=0.6); mat_assign(g, gm)
        bgn.inputs['Color'].default_value = (0.05, 0.045, 0.05, 1)

def camera(loc, target, lens=55, name='Cam'):
    c = bpy.data.cameras.new(name); c.lens = lens; c.clip_end = 500
    o = link(bpy.data.objects.new(name, c)); o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return o

def render(path, cam, res=(900, 900), samples=None):
    sc = bpy.context.scene; sc.camera = cam; sc.render.resolution_x, sc.render.resolution_y = res
    if samples: sc.cycles.samples = samples
    sc.render.filepath = path; bpy.ops.render.render(write_still=True)

if __name__ == '__main__':
    mode = sys.argv[1] if len(sys.argv) > 1 else 'render'
    cfg = sys.argv[2] if len(sys.argv) > 2 else 'entry'
    reset()
    build(cfg)
    if mode in ('render', 'both'):
        setup_scene(ground=(cfg == 'landed'))
        shots = {
            'front34': ((14, -10, 6.0), (0, 0, 2.9), 50),
            'side': ((0, -17, 3.2), (0, 0, 2.9), 50),
            'low': ((9, -9, -2.5), (0, 0, 2.4), 40),
            'detail': ((6.0, -2.5, 5.0), (1.2, 0, 4.2), 60),
        }
        only = sys.argv[3].split(',') if len(sys.argv) > 3 else list(shots)
        for k in only:
            loc, tgt, lens = shots[k]
            render(f'{OUT}/{cfg}_{k}.png', camera(loc, tgt, lens, k), samples=int(os.environ.get('SAMPLES', 64)))
    if mode in ('export', 'both'):
        bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/kestrel_{cfg}.blend')
