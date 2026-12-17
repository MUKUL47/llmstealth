# Headless import smoke test: every shipped .glb through Blender's own glTF importer, compared with the
# manifests. Run by validate/blender-smoke.mjs (blender -b --factory-startup --python this -- job.json).
import bpy, json, sys, os
from mathutils import Vector, Quaternion

job = json.load(open(sys.argv[sys.argv.index('--') + 1]))
out = job['out']
# glTF (x, y, z) is Blender (x, -z, y).
g2b = lambda v: Vector((v[0], -v[2], v[1]))
b2g = lambda v: [v[0], v[2], -v[1]]
FK_TOL = 0.001  # metres

def action_for(name):
    acts = [a for a in bpy.data.actions if a.name == name or a.name.startswith(name + '_') or a.name.startswith(name + '.')]
    # Prefer the exact name; a suffixed match must not be another clip whose name extends this one (walk vs walk_brisk).
    exact = [a for a in acts if a.name == name]
    return exact[0] if exact else (min(acts, key=lambda a: len(a.name)) if acts else None)

def play(arm, act):
    arm.animation_data.action = act
    if hasattr(act, 'slots') and len(act.slots):
        arm.animation_data.action_slot = act.slots[0]

def worst_error(arm, samples):
    w, where = 0.0, ''
    for smp in samples:
        bpy.context.scene.frame_set(smp['frame'])
        for bn, p in smp['bones'].items():
            pb = arm.pose.bones.get(bn)
            if pb is None:
                return 99.0, bn + ' missing'
            g = b2g(arm.matrix_world @ pb.head)
            d = sum((g[i] - p[i]) ** 2 for i in range(3)) ** 0.5
            if d > w:
                w, where = d, '%s f%d' % (bn, smp['frame'])
    return w, where

def check_library(e, objs, issues):
    arm = next((o for o in objs if o.type == 'ARMATURE'), None)
    if not arm:
        issues.append('no armature')
        return None
    if arm.animation_data is None:
        arm.animation_data_create()
    worst = 0.0
    # Each clip from the rest pose: Blender's evaluation must equal the forge FK.
    for name, spec in sorted(e['fk'].items()):
        act = action_for(name)
        if not act:
            continue
        for pb in arm.pose.bones:
            pb.location = (0, 0, 0); pb.rotation_quaternion = (1, 0, 0, 0); pb.scale = (1, 1, 1)
        play(arm, act)
        w, where = worst_error(arm, spec['samples'])
        worst = max(worst, w)
        if w > FK_TOL:
            issues.append('%s: %.1f mm from the forge FK at %s' % (name, w * 1000, where))
    # Back to back, no reset: a base clip must not inherit a channel the previous clip keyed (T2-6).
    leak = 0.0
    names = sorted(n for n, s in e['fk'].items() if s['layer'] == 'base')
    for i, name in enumerate(names + names[:1]):
        act = action_for(name)
        if not act:
            continue
        play(arm, act)
        w, where = worst_error(arm, e['fk'][name]['samples'][:1])
        leak = max(leak, w)
        if w > FK_TOL:
            issues.append('%s after %s: %.1f mm off at %s (a pose leaks between clips)' % (name, names[i - 1], w * 1000, where))
    return 'FK worst %.3f mm over %d clips, back-to-back worst %.3f mm' % (worst * 1000, len(e['fk']), leak * 1000)

results = []
for e in job['entries']:
    issues = []
    bpy.ops.wm.read_factory_settings(use_empty=True)
    # Keys land on whole frames only when the scene runs at the clips' 30 fps during import.
    bpy.context.scene.render.fps = 30
    try:
        bpy.ops.import_scene.gltf(filepath=os.path.join(out, e['file']))
    except Exception as ex:
        results.append({'file': e['file'], 'issues': ['import failed: %s' % ex]})
        continue
    objs = list(bpy.context.scene.objects)
    # Only objects made from the file's mesh nodes: the importer adds an Icosphere bone-shape helper for armatures.
    meshes = [o for o in objs if o.type == 'MESH' and o.name in e['meshNodes']]
    tris = 0
    for o in meshes:
        o.data.calc_loop_triangles()
        tris += len(o.data.loop_triangles)
    if e.get('triangles') is not None and tris != e['triangles']:
        issues.append('triangles %d, manifest %d' % (tris, e['triangles']))
    names = {o.name for o in objs} | {b.name for o in objs if o.type == 'ARMATURE' for b in o.data.bones}
    for n in e['nodeNames']:
        if n not in names:
            issues.append('node "%s" did not arrive under its own name' % n)
    for o in meshes:
        if o.name in e.get('colorMeshes', []) and not len(getattr(o.data, 'color_attributes', o.data.vertex_colors)):
            issues.append('mesh "%s": COLOR_0 did not arrive as a colour attribute' % o.name)
    mats = {s.material.name for o in meshes for s in o.material_slots if s.material}
    for m in e['materials']:
        if m not in mats:
            issues.append('material "%s" missing or renamed' % m)
    for s in e.get('sockets', []):
        want = g2b(s['world'] if s.get('bone') else s['translation'])
        o = bpy.data.objects.get(s['node'])
        if o:
            got = o.matrix_world.translation
        else:
            # A child of a joint may arrive as a bone of the armature rather than an object.
            arm = next((a for a in objs if a.type == 'ARMATURE' and s['node'] in a.data.bones), None)
            if not arm:
                issues.append('socket %s missing' % s['node'])
                continue
            got = arm.matrix_world @ arm.data.bones[s['node']].head_local
        if (got - want).length > 1e-4:
            issues.append('socket %s at %s, expected %s (rest pose)' % (s['node'], tuple(round(x, 4) for x in got), tuple(round(x, 4) for x in want)))
    if e.get('animations'):
        got = {a.name for a in bpy.data.actions}
        for a in e['animations']:
            if not any(g == a or g.startswith(a + '_') or g.startswith(a + '.') for g in got):
                issues.append('animation "%s" not imported' % a)
    note = None
    if e.get('fk'):
        note = check_library(e, objs, issues)
    results.append({'file': e['file'], 'triangles': tris, 'issues': issues, **({'note': note} if note else {})})

print('FORGE_SMOKE ' + json.dumps({'blender': bpy.app.version_string, 'results': results}))
