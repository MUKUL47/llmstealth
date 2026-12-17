# Headless import of out/scenes/<id>.glb through Blender's own glTF importer, compared with out/scenes/scenes.json.
# Run by validate/scene-smoke.mjs (blender -b --factory-startup --python this -- job.json).
import bpy, json, sys, os

job = json.load(open(sys.argv[sys.argv.index('--') + 1]))
results = []
for e in job['entries']:
    issues = []
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 30
    try:
        bpy.ops.import_scene.gltf(filepath=os.path.join(job['out'], e['file']))
    except Exception as ex:
        results.append({'file': e['file'], 'issues': ['import failed: %s' % ex]})
        continue
    objs = list(bpy.context.scene.objects)
    tris = 0
    for o in objs:
        # Skinned meshes are parented to the armature and may be renamed (the armature can take their name).
        if o.type == 'MESH' and (o.name in e['meshNodes'] or any(m.type == 'ARMATURE' for m in o.modifiers)):
            o.data.calc_loop_triangles()
            tris += len(o.data.loop_triangles)
    if tris != e['triangles']:
        issues.append('triangles %d, scenes.json %d' % (tris, e['triangles']))
    names = {o.name for o in objs} | {b.name for o in objs if o.type == 'ARMATURE' for b in o.data.bones}
    missing = [n for n in e['nodeNames'] if n not in names]
    if missing:
        issues.append('%d nodes did not arrive under their own name, e.g. %s' % (len(missing), ', '.join(missing[:5])))
    lights = {}
    for o in objs:
        if o.type == 'LIGHT':
            lights[o.data.type] = lights.get(o.data.type, 0) + 1
    want = {}
    for l in e['lights']:
        k = {'point': 'POINT', 'spot': 'SPOT', 'directional': 'SUN'}[l['type']]
        want[k] = want.get(k, 0) + 1
    if lights != want:
        issues.append('lights %s, expected %s' % (lights, want))
    cams = [o for o in objs if o.type == 'CAMERA']
    if len(cams) != e['cameras']:
        issues.append('cameras %d, expected %d' % (len(cams), e['cameras']))
    if not any(c.data.type == 'ORTHO' for c in cams):
        issues.append('no orthographic camera')
    # Blender's importer may gather every skin into one armature; each character's joint tree must still arrive whole.
    arms = [o for o in objs if o.type == 'ARMATURE']
    tops = {b.name for a in arms for b in a.data.bones if b.parent is None}
    for root in e['jointRoots']:
        if root not in tops:
            issues.append('joint tree %s did not arrive' % root)
    bones = sum(len(a.data.bones) for a in arms)
    if bones != e['joints']:
        issues.append('%d bones, expected %d' % (bones, e['joints']))
    skinned = [o for o in objs if o.type == 'MESH' and any(m.type == 'ARMATURE' for m in o.modifiers)]
    if len(skinned) != e['characters']:
        issues.append('%d skinned meshes, expected %d' % (len(skinned), e['characters']))
    if e.get('animation') and not any(a.name == e['animation'] or a.name.startswith(e['animation'] + '_') for a in bpy.data.actions):
        issues.append('animation "%s" not imported' % e['animation'])
    results.append({'file': e['file'], 'triangles': tris, 'issues': issues,
                    'note': '%d objects, lights %s, %d cameras, %d armatures holding %d bones, %d skinned meshes, %d actions' % (len(objs), lights, len(cams), len(arms), bones, len(skinned), len(bpy.data.actions))})

print('FORGE_SCENE_SMOKE ' + json.dumps({'blender': bpy.app.version_string, 'results': results}))
