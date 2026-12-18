# Retarget source clips (Quaternius UAL, KayKit, CMU BVH) onto rigs/humanoid-v2.json in headless Blender.
#   blender -b --factory-startup --python tools/retarget.py -- tools/retarget-jobs.json clips-imported/raw [name ...]
# Writes clips-imported/raw/<name>.json: per frame (30 fps) the forge-local rotation of every rig bone and the hips
# world position in forge axes. tools/retarget-clean.mjs turns that into a clip (loop window, in-place, foot lock).
#
# Method: copy each mapped bone's world-space rotation *delta from the source's T-pose* onto the forge bone, whose
# rest rotation is identity. A per-bone offset C rotates the forge rest direction onto the source's T-pose direction,
# so a source that is not quite in T-pose (CMU legs, KayKit hands) keeps its own shape instead of snapping.
import bpy, sys, json, os, math
from mathutils import Matrix, Quaternion, Vector

argv = sys.argv[sys.argv.index('--') + 1:]
JOBS, OUTDIR, ONLY = argv[0], argv[1], set(argv[2:])
FORGE = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
FPS = 30

rig = json.load(open(os.path.join(FORGE, 'rigs', 'humanoid-v2.json')))
# Raw takes stay at the authoring size (tools/retarget-clean.mjs scales on write): undo the rig's bodyScale.
_S = rig.get('bodyScale', 1.0)
for _b in rig['bones']:
    _b['head'] = [v / _S for v in _b['head']]
    _b['tail'] = [v / _S for v in _b['tail']]
# Finger joints are not retargeted: the libraries key them from the clip's hand pose (rig `hands`).
BONES = [b for b in rig['bones'] if 'curl' not in b]
BY = {b['name']: b for b in BONES}

# Blender is Z-up with characters facing -Y; the forge is Y-up facing +Z. forge = M @ blender.
M = Matrix(((1, 0, 0), (0, 0, 1), (0, -1, 0)))
MT = M.transposed()

MAPS = {
    'ue': {  # Quaternius UAL (Unreal-style names)
        'hips': 'pelvis', 'spine': 'spine_01', 'chest': 'spine_03', 'neck': 'neck_01', 'head': 'Head',
        'leftShoulder': 'clavicle_l', 'rightShoulder': 'clavicle_r',
        'leftUpperArm': 'upperarm_l', 'leftLowerArm': 'lowerarm_l', 'leftHand': 'hand_l',
        'rightUpperArm': 'upperarm_r', 'rightLowerArm': 'lowerarm_r', 'rightHand': 'hand_r',
        'leftUpperLeg': 'thigh_l', 'leftLowerLeg': 'calf_l', 'leftFoot': 'foot_l',
        'rightUpperLeg': 'thigh_r', 'rightLowerLeg': 'calf_r', 'rightFoot': 'foot_r',
    },
    'kaykit': {  # KayKit Rig_Medium; it has no neck, so the forge neck follows the chest
        'hips': 'hips', 'spine': 'spine', 'chest': 'chest', 'neck': None, 'head': 'head',
        'leftShoulder': None, 'rightShoulder': None,
        'leftUpperArm': 'upperarm.l', 'leftLowerArm': 'lowerarm.l', 'leftHand': 'hand.l',
        'rightUpperArm': 'upperarm.r', 'rightLowerArm': 'lowerarm.r', 'rightHand': 'hand.r',
        'leftUpperLeg': 'upperleg.l', 'leftLowerLeg': 'lowerleg.l', 'leftFoot': 'foot.l',
        'rightUpperLeg': 'upperleg.r', 'rightLowerLeg': 'lowerleg.r', 'rightFoot': 'foot.r',
    },
    'cmu': {  # Hahne's MotionBuilder-style names in the CMU BVH conversion
        'hips': 'Hips', 'spine': 'LowerBack', 'chest': 'Spine1', 'neck': 'Neck', 'head': 'Head',
        'leftShoulder': 'LeftShoulder', 'rightShoulder': 'RightShoulder',
        'leftUpperArm': 'LeftArm', 'leftLowerArm': 'LeftForeArm', 'leftHand': 'LeftHand',
        'rightUpperArm': 'RightArm', 'rightLowerArm': 'RightForeArm', 'rightHand': 'RightHand',
        'leftUpperLeg': 'LeftUpLeg', 'leftLowerLeg': 'LeftLeg', 'leftFoot': 'LeftFoot',
        'rightUpperLeg': 'RightUpLeg', 'rightLowerLeg': 'RightLeg', 'rightFoot': 'RightFoot',
    },
    '100style': {  # Mason et al. 100STYLE BVH: five-joint spine (Chest..Chest4), Collar = clavicle, Shoulder = upper arm
        'hips': 'Hips', 'spine': 'Chest2', 'chest': 'Chest4', 'neck': 'Neck', 'head': 'Head',
        'leftShoulder': 'LeftCollar', 'rightShoulder': 'RightCollar',
        'leftUpperArm': 'LeftShoulder', 'leftLowerArm': 'LeftElbow', 'leftHand': 'LeftWrist',
        'rightUpperArm': 'RightShoulder', 'rightLowerArm': 'RightElbow', 'rightHand': 'RightWrist',
        'leftUpperLeg': 'LeftHip', 'leftLowerLeg': 'LeftKnee', 'leftFoot': 'LeftAnkle',
        'rightUpperLeg': 'RightHip', 'rightLowerLeg': 'RightKnee', 'rightFoot': 'RightAnkle',
    },
}
# Source joints whose position stands for the forge hip joints and ankles (for the size ratio).
LEGS = {'ue': ('thigh_l', 'foot_l'), 'kaykit': ('upperleg.l', 'foot.l'), 'cmu': ('LeftUpLeg', 'LeftFoot'), '100style': ('LeftHip', 'LeftAnkle')}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS
    bpy.context.scene.render.fps_base = 1


def armature():
    arms = [o for o in bpy.data.objects if o.type == 'ARMATURE']
    return max(arms, key=lambda o: len(o.data.bones))


def set_action(arm, act):
    ad = arm.animation_data or arm.animation_data_create()
    ad.action = act
    if hasattr(ad, 'action_slot') and len(getattr(act, 'slots', [])):
        ad.action_slot = act.slots[0]


def frame_at(t_seconds, start):
    f = start + t_seconds * FPS
    i = math.floor(f)
    bpy.context.scene.frame_set(i, subframe=f - i)


def world_rot(arm, name):
    pb = arm.pose.bones[name]
    return (arm.matrix_world @ pb.matrix).to_quaternion()


def world_pos(arm, name, tail=False):
    pb = arm.pose.bones[name]
    return arm.matrix_world @ (pb.tail if tail else pb.head)


def to_forge_q(q):
    return (M @ q.to_matrix() @ MT).to_quaternion()


def to_forge_v(v):
    return M @ Vector(v)


def snapshot(arm, mp):
    rot = {t: to_forge_q(world_rot(arm, s)) for t, s in mp.items() if s}
    dirs = {t: to_forge_v(world_pos(arm, s, True) - world_pos(arm, s)).normalized() for t, s in mp.items() if s}
    pos = {s: to_forge_v(world_pos(arm, s)) for s in set(mp.values()) if s}
    return rot, dirs, pos


def bake(job):
    kind = job['rig']
    mp = MAPS[kind]
    reset()
    path = os.path.join(FORGE, job['file'])
    if path.endswith('.bvh'):
        # use_fps_scale maps the file's Frame Time (CMU 120 fps, 100STYLE 60 fps) onto the 30 fps scene timeline.
        bpy.ops.import_anim.bvh(filepath=path, use_fps_scale=True, rotate_mode='NATIVE', axis_forward='-Z', axis_up='Y',
                                update_scene_fps=False, update_scene_duration=False)
        arm = armature()
        act = arm.animation_data.action
        start = act.frame_range[0]
        if kind == '100style':
            # 100STYLE has no T-pose frame; its OFFSETs are a T-pose, so the armature rest is the reference.
            set_action(arm, None)
            for pb in arm.pose.bones:
                pb.matrix_basis = Matrix.Identity(4)
            bpy.context.view_layer.update()
            ref = snapshot(arm, mp)
            set_action(arm, act)
        else:
            frame_at(0, start)  # Hahne's added frame 1 is the T-pose reference
            ref = snapshot(arm, mp)
            start += FPS / 120  # first real motion frame, one 120 fps source frame later
    else:
        bpy.ops.import_scene.gltf(filepath=path)
        arm = armature()
        act = bpy.data.actions[job['action']]
        set_action(arm, None)
        for pb in arm.pose.bones:
            pb.matrix_basis = Matrix.Identity(4)
        bpy.context.view_layer.update()
        ref = snapshot(arm, mp)  # glb rest pose is the T-pose for both packs
        set_action(arm, act)
        start = act.frame_range[0]
    end = act.frame_range[1]
    ref_rot, ref_dir, ref_pos = ref

    # Rest direction of every forge bone (head -> tail) and the per-bone offset C (forge rest -> source T-pose dir).
    C = {}
    for b in BONES:
        # A clavicle slants back and up in every source while our shoulder bone is straight along X: copy only its
        # motion (the shrug), never its rest slant, or the whole arm would hang from a point behind the body.
        if b['name'].endswith('Shoulder') and b['name'] in ref_dir:
            C[b['name']] = Quaternion()
        elif b['name'] in ref_dir:
            d = (Vector(b['tail']) - Vector(b['head'])).normalized()
            C[b['name']] = d.rotation_difference(ref_dir[b['name']])
    hip_s, ankle_s = LEGS[kind]
    src_leg = ref_pos[hip_s].y - ref_pos[ankle_s].y if hip_s in ref_pos else None
    if src_leg is None:
        src_leg = (to_forge_v(world_pos(arm, hip_s)) - to_forge_v(world_pos(arm, ankle_s))).y
    forge_leg = BY['leftUpperLeg']['head'][1] - BY['leftFoot']['head'][1]
    scale = forge_leg / src_leg
    hips_src = mp['hips']
    hips_ref = ref_pos[hips_src].copy()
    if kind == '100style':
        # Its rest puts the hips at the origin, not at standing height: stand the rest on its ankles at the forge's
        # ankle height, so a standing frame maps to the forge hips height.
        hips_ref.y = ref_pos[hips_src].y - ref_pos[ankle_s].y + BY['leftFoot']['head'][1] / scale

    t0 = job.get('from', 0.0)
    t1 = job.get('to', (end - start) / FPS)
    n = int(round((t1 - t0) * FPS))
    frames = []
    for f in range(n + 1):
        frame_at(t0 + f / FPS, start)
        world = {}
        local = {}
        for b in BONES:
            name, parent = b['name'], b['parent']
            if name == 'root':
                world[name] = Quaternion()
            elif mp.get(name):
                delta = to_forge_q(world_rot(arm, mp[name])) @ ref_rot[name].inverted()
                world[name] = delta @ C[name]
            else:
                world[name] = world[parent].copy()
            lq = world[parent].inverted() @ world[name] if parent else world[name]
            lq.normalize()
            if lq.w < 0:
                lq.negate()
            local[name] = [round(lq.x, 6), round(lq.y, 6), round(lq.z, 6), round(lq.w, 6)]
        hp = to_forge_v(world_pos(arm, hips_src))
        hips = (hp - hips_ref) * scale + Vector(BY['hips']['head'])
        frames.append({'r': local, 'hips': [round(v, 5) for v in hips]})
    out = {
        'name': job['name'], 'source': job['source'], 'file': job['file'], 'action': job.get('action'),
        'rig': kind, 'fps': FPS, 'from': t0, 'to': t1, 'scale': round(scale, 5), 'frames': frames,
    }
    os.makedirs(OUTDIR, exist_ok=True)
    json.dump(out, open(os.path.join(OUTDIR, job['name'] + '.json'), 'w'))
    print(f"retarget {job['name']}: {len(frames)} frames, scale {scale:.4f}, source {end - start:.1f} frames")


for job in json.load(open(JOBS))['clips']:
    if ONLY and job['name'] not in ONLY:
        continue
    bake(job)
