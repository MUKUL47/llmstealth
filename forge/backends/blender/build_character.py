# Blender side of the character backend. Run by backends/blender/cli.mjs, never by hand:
#   blender -b --factory-startup --python build_character.py -- <job.json> <out.glb>
# A job is either a character (geometry, no clips) or a rig's animation library (no geometry, every clip).
# The job holds finished geometry (built by the pure-JS core), the rig and per-frame quaternions,
# so this script only assembles the armature, binds each segment 100% to its bone, keys the actions and exports.
# A character with a `base` also imports an artist-made skinned body, decimates it, fits it onto our rig and
# moves its skin weights to our bones (load_base below) before the scene is reset and built as usual.
import json
import math
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector
from mathutils.bvhtree import BVHTree

job_path, out_path = sys.argv[sys.argv.index("--") + 1:][:2]
with open(job_path, encoding="utf-8") as f:
    job = json.load(f)



def gl(v):
    return Vector((v[0], v[2], -v[1]))


def matches(bone, names):
    # A capitalised name (UpperLeg) stands for both sides.
    return any(bone == n or (n[:1].isupper() and bone.endswith(n)) for n in names)


def region_ok(r, bone, c):
    if "bones" in r and not matches(bone, r["bones"]):
        return False
    return (r.get("yMin", -9) <= c.y < r.get("yMax", 9) and r.get("zMin", -9) <= c.z < r.get("zMax", 9)
            and r.get("absXMin", -9) <= abs(c.x) < r.get("absXMax", 9))


def load_base(base, bones):
    """Fitted, decimated base meshes in glTF space: positions, triangles, material per triangle, rig weights."""
    rig_heads = {b["name"]: b["head"] for b in bones}
    bpy.ops.wm.read_factory_settings(use_empty=True)
    off = Vector(base["offset"])
    imported = set()

    def import_file(path):
        if path not in imported:
            # glTF splits vertices at UV seams; merged, smooth shading has no seams and Decimate no barriers.
            bpy.ops.import_scene.gltf(filepath=path, merge_vertices=True)
            imported.add(path)

    import_file(base["skeleton"])
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    joints = {b.name: gl(arm.matrix_world @ b.head_local) + off for b in arm.data.bones}
    parent = {b.name: b.parent.name if b.parent else None for b in arm.data.bones}

    def src_point(p):
        return joints[p] if isinstance(p, str) else Vector(p) + off

    def dst_point(p):
        return Vector(rig_heads[p]) if isinstance(p, str) else Vector(p)

    # One affine map per fit entry, as a posed source bone would carry its vertices:
    # v' = a_dst + R (v - a + (s - 1) ((v - a) . u) u), u the source bone direction, s the length ratio.
    maps = {}
    for name, f in base["fit"].items():
        a, d = src_point(f["src"][0]), dst_point(f["dst"][0])
        axes = f.get("axes", "xyz")
        a_dst = Vector([d[k] if "xyz"[k] in axes else a[k] for k in range(3)])
        R, u, s = Matrix.Identity(3), Vector((0, 1, 0)), 1.0
        if len(f["src"]) == 2:
            ds, dd = src_point(f["src"][1]) - a, dst_point(f["dst"][1]) - d
            u, s = ds.normalized(), dd.length / ds.length
            if f.get("rotate", True):
                R = ds.rotation_difference(dd).to_matrix()
        maps[name] = (a, a_dst, R, u, s)

    def nearest(table, bone):
        while bone is not None and bone not in table:
            bone = parent.get(bone)
        return bone

    def apply_map(bone, v):
        key = nearest(maps, bone)
        if key is None:
            return v.copy()
        a, a_dst, R, u, s = maps[key]
        x = v - a
        return a_dst + R @ (x + (s - 1) * x.dot(u) * u)

    def decimate(ob, ratio, group=None, invert=False):
        dec = ob.modifiers.new("decimate", "DECIMATE")
        dec.decimate_type = "COLLAPSE"
        dec.ratio = ratio
        # Mirror-exact collapse keeps the two sides identical, as the rig is.
        dec.use_symmetry = True
        dec.symmetry_axis = "X"
        dec.use_collapse_triangulate = True
        if group:
            # Blender collapses the group's vertices; invert spares them (measured: 6,222 of 7,000 kept vs 656).
            dec.vertex_group = group
            dec.invert_vertex_group = invert
            dec.vertex_group_factor = 1.0

    children = {}
    for b, par in parent.items():
        if par is not None:
            children.setdefault(par, []).append(b)

    def slim_offset(p, src):
        """Deflates muscle volume: each slimmed source bone pulls its share of the vertex towards the bone's
        axis (vertical through the joint for spine bones), so lats, delts and pecs shrink without moving joints."""
        d = Vector((0, 0, 0))
        for bone, w in src:
            key = bone[:-2] if bone[-2:] in ("_l", "_r") else bone
            s = base.get("slim", {}).get(key)
            if s is None:
                continue
            a = joints[bone]
            kids = children.get(bone, [])
            u = Vector((0, 1, 0)) if bone.startswith("spine") or not kids else (joints[kids[0]] - a).normalized()
            x = p - a
            d += w * (s - 1) * (x - x.dot(u) * u)
        return d

    def eye_classes(m, ob, me):
        """Material per face from the source texture at the face's UV centre (sclera, iris, pupil), so the eyes
        keep the CC0 texture's read without shipping a texture."""
        img = bpy.data.images.load(m["texture"]["path"], check_existing=True)
        w, h = img.size
        px = list(img.pixels)
        uv = me.uv_layers[0].data

        def sample(u, v):
            x = min(w - 1, max(0, int((u % 1.0) * w)))
            y = min(h - 1, max(0, int((v % 1.0) * h)))
            i = 4 * (y * w + x)
            return px[i:i + 3]

        out_mat = []
        for poly in me.polygons:
            u = sum(uv[li].uv.x for li in poly.loop_indices) / poly.loop_total
            v = sum(uv[li].uv.y for li in poly.loop_indices) / poly.loop_total
            r, g, b = sample(u, v)
            lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
            sat = (max(r, g, b) - min(r, g, b)) / max(max(r, g, b), 1e-6)
            for c in m["texture"]["classes"]:
                if lum <= c.get("maxLum", 9) and sat >= c.get("minSat", -1) and lum >= c.get("minLum", -1):
                    out_mat.append(c["material"])
                    break
            else:
                raise RuntimeError(f"eye texture: no class for colour {r:.2f} {g:.2f} {b:.2f}")
        return out_mat

    def hand_morphs(ob, hands):
        """Hand poses as morph targets: the source finger bones are curled (about their local X, which closes the
        fingers towards the palm on both sides) and the evaluated mesh minus the rest mesh is the target."""
        mod = ob.modifiers.new("forge_pose", "ARMATURE")
        mod.object = arm
        for pb in arm.pose.bones:
            pb.rotation_mode = "QUATERNION"

        def evaluate():
            bpy.context.view_layer.update()
            dg = bpy.context.evaluated_depsgraph_get()
            em = ob.evaluated_get(dg).to_mesh()
            pts = [gl(ob.matrix_world @ v.co) for v in em.vertices]
            ob.evaluated_get(dg).to_mesh_clear()
            return pts

        for pb in arm.pose.bones:
            pb.rotation_quaternion = (1, 0, 0, 0)
        rest = evaluate()
        targets = {}
        for side, sfx in (("L", "_l"), ("R", "_r")):
            for name, pose in hands["poses"].items():
                for pb in arm.pose.bones:
                    pb.rotation_quaternion = (1, 0, 0, 0)
                for finger, angles in pose.items():
                    for k, deg in enumerate(angles):
                        bone = f"{finger}_0{k + 1}{sfx}"
                        if bone in arm.pose.bones:
                            arm.pose.bones[bone].rotation_quaternion = Quaternion(Vector((1, 0, 0)), math.radians(deg))
                posed = evaluate()
                deltas = {i: posed[i] - rest[i] for i in range(len(rest)) if (posed[i] - rest[i]).length > 1e-5}
                targets[f"hand{side}_{name}"] = deltas
        for pb in arm.pose.bones:
            pb.rotation_quaternion = (1, 0, 0, 0)
        ob.modifiers.remove(mod)
        return targets

    out = {"positions": [], "triangles": [], "materials": [], "weights": [], "morphs": {}}
    body_range = None
    for m in base["meshes"]:
        import_file(m["source"])
        ob = bpy.data.objects[m["mesh"]]
        for mod in list(ob.modifiers):
            ob.modifiers.remove(mod)
        names = {g.index: g.name for g in ob.vertex_groups}
        tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
        if m["triangles"] < tris and not m.get("texture"):
            keep = m.get("keep")
            if keep:
                # Two passes: shrink the rest of the body first with the kept bones spared, then the kept bones alone.
                kept = set(keep["bones"])

                def is_kept(bone):
                    while bone is not None:
                        if bone in kept:
                            return True
                        bone = parent.get(bone)
                    return False

                vg = ob.vertex_groups.new(name="forge_keep")
                for v in ob.data.vertices:
                    w = sum(g.weight for g in v.groups if g.group in names and is_kept(names[g.group]))
                    vg.add([v.index], min(1.0, w), "REPLACE")
                kept_tris = sum(len(p.vertices) - 2 for p in ob.data.polygons
                                if sum(vg.weight(i) for i in p.vertices) / len(p.vertices) > 0.5)
                rest = m["triangles"] - keep["triangles"]
                mid = kept_tris + rest
                decimate(ob, min(1.0, mid / tris), "forge_keep", invert=True)
                decimate(ob, min(1.0, m["triangles"] / mid), "forge_keep", invert=False)
            else:
                decimate(ob, m["triangles"] / tris)
        ob.modifiers.new("triangulate", "TRIANGULATE")
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
        base_index = len(out["positions"])
        first_tri = len(out["triangles"])
        if m["material"] is None and base.get("hands"):
            # Morphs are taken on the decimated mesh, so their vertex order is the one exported.
            for mod in list(ob.modifiers):
                mod.show_viewport = False
            hob = bpy.data.objects.new("forge_hands", me.copy())
            bpy.context.scene.collection.objects.link(hob)
            hob.matrix_world = ob.matrix_world
            for g in ob.vertex_groups:
                hob.vertex_groups.new(name=g.name)
            for v in me.vertices:
                for g in v.groups:
                    hob.vertex_groups[g.group].add([v.index], g.weight, "REPLACE")
            for name, deltas in hand_morphs(hob, base["hands"]).items():
                out["morphs"][name] = {base_index + i: [round(c, 5) + 0.0 for c in d] for i, d in deltas.items()}
        eye_mats = eye_classes(m, ob, me) if m.get("texture") else None
        for v in me.vertices:
            p = gl(ob.matrix_world @ v.co) + off
            src = [(names[g.group], g.weight) for g in v.groups if g.weight > 0 and g.group in names]
            total = sum(w for _, w in src)
            if total <= 0:
                raise RuntimeError(f"base mesh {m['mesh']}: vertex {v.index} has no skin weight")
            if m["material"] is None and base.get("slim"):
                p = p + slim_offset(p, [(b, w / total) for b, w in src])
            fitted = Vector((0, 0, 0))
            rig_w = {}
            for bone, w in src:
                fitted += (w / total) * apply_map(bone, p)
                target = base["boneMap"][nearest(base["boneMap"], bone)]
                rig_w[target] = rig_w.get(target, 0) + w / total
            for pr in base.get("proportions", []):
                w = sum(rig_w.get(bn, 0.0) for bn in pr["bones"])
                if w > 0:
                    c0 = Vector(pr["about"])
                    d = fitted - c0
                    fitted = fitted + w * (Vector([d[k] * pr["scale"][k] for k in range(3)]) - d)
            top = sorted(rig_w.items(), key=lambda kv: (-kv[1], kv[0]))[:4]
            t = sum(w for _, w in top)
            out["positions"].append([round(c, 5) + 0.0 for c in fitted])
            out["weights"].append([(b, w / t) for b, w in top])
        if base.get("headShape"):
            head_shape(out, base_index, len(me.vertices), base["headShape"], m["material"] is None)
        if m["material"] is None and base.get("soften"):
            soften(out, base_index, me, base["soften"])
        for poly in me.polygons:
            tri = [base_index + i for i in poly.vertices]
            out["triangles"].append(tri)
            if eye_mats is not None:
                out["materials"].append(eye_mats[poly.index])
                continue
            if m["material"] is not None:
                out["materials"].append(m["material"])
                continue
            bone, c = face_bone(out, tri)
            for r in base["regions"]:
                if region_ok(r, bone, c):
                    out["materials"].append(r["material"])
                    break
            else:
                raise RuntimeError(f"no region matches a face on {bone} at {tuple(round(x, 3) for x in c)}")
        if m["material"] is None:
            body_range = (first_tri, len(out["triangles"]))
    out["surface"] = list(range(*body_range)) if body_range else []
    out["body"] = set(out["surface"])
    if body_range and base.get("clothes"):
        dress(out, body_range, base["clothes"], bones)
    if base.get("hood"):
        add_hood(out, base["hood"])
    for strap in base.get("straps", []):
        add_strap(out, strap)
    return compact(out)


def head_shape(out, base_index, count, e, is_body):
    """Rounds the skull toward a sphere and pushes the lower face back toward the cheek plane. The skull term is a
    function of position only, so hair and brows on the same head move with the scalp under them."""
    c = Vector(e["centre"])
    R = e["radius"]
    P = out["positions"]
    face = e.get("face")
    for i in range(base_index, base_index + count):
        wh = sum(w for bn, w in out["weights"][i] if bn == "head")
        if wh <= 0:
            continue
        p = Vector(P[i])
        d = p - c
        t = min(1.0, max(0.0, (d.y - e.get("roundFrom", 0.0)) / 0.06))
        t = t * t * (3 - 2 * t)
        k = e["round"] * wh * t
        if k > 0 and d.length > 1e-6:
            p = c + d * (1 + k * (R / d.length - 1))
        if is_body and face and p.z > face["front"]:
            depth = face["eyeY"] - p.y
            if depth > 0:
                f = min(1.0, depth / max(1e-6, face.get("fade", 0.03)))
                f = f * f * (3 - 2 * f) * min(1.0, wh / 0.6)
                p.z = p.z - f * (1 - face["scale"]) * (p.z - face["front"])
        P[i] = [round(v, 5) + 0.0 for v in p]


def soften(out, base_index, me, entries):
    """Cartoon faces: Taubin-smooths the vertices mostly on the listed rig bones, so the sculpted nose, lips and
    cheekbones melt into one simple form while the head keeps its size (Taubin does not shrink)."""
    P = out["positions"]
    nbr = [set() for _ in me.vertices]
    for poly in me.polygons:
        vs = list(poly.vertices)
        for a, b in zip(vs, vs[1:] + vs[:1]):
            nbr[a].add(b)
            nbr[b].add(a)
    for e in entries:
        sel = [i for i in range(len(me.vertices))
               if sum(w for bn, w in out["weights"][base_index + i] if bn in e["bones"]) >= e.get("minWeight", 0.5)]
        pos = {i: Vector(P[base_index + i]) for i in range(len(me.vertices))}
        for _ in range(e["passes"]):
            for f in (0.5, -0.53):
                nxt = dict(pos)
                for i in sel:
                    if nbr[i]:
                        avg = sum((pos[j] for j in nbr[i]), Vector()) / len(nbr[i])
                        nxt[i] = pos[i] + f * (avg - pos[i])
                pos = nxt
        for i in sel:
            P[base_index + i] = [round(c, 5) + 0.0 for c in pos[i]]


def face_bone(out, tri):
    """The bone carrying most of a face's weight, and its centre."""
    c = sum((Vector(out["positions"][i]) for i in tri), Vector()) / 3
    load = {}
    for i in tri:
        for b, w in out["weights"][i]:
            load[b] = load.get(b, 0) + w
    return max(sorted(load), key=lambda b: load[b]), c


def temp_object(name, positions, tris, weights=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([Vector(p) for p in positions], [], [tuple(t) for t in tris])
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def dress(out, body_range, clothes, bones):
    """Clothes as shells: copy the faces a garment covers, smooth away the muscle, push it outside the body
    (Shrinkwrap, Outside), add folds and hems, then drop the body faces it hides. Weights stay the body's."""
    P, T, W = out["positions"], out["triangles"], out["weights"]
    body = list(range(*body_range))
    owner = {}
    for ti in body:
        bone, c = face_bone(out, T[ti])
        for gi, g in enumerate(clothes):
            if any(region_ok(r, bone, c) for r in g["covers"]):
                owner[ti] = gi
                break
    used = sorted({i for ti in body for i in T[ti]})
    at = {v: k for k, v in enumerate(used)}
    body_tris = [[at[i] for i in T[ti]] for ti in body]
    body_pos = [Vector(P[i]) for i in used]
    body_nbr = [set() for _ in used]
    for t in body_tris:
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            body_nbr[a].add(b)
            body_nbr[b].add(a)
    body_nbr = [sorted(n) for n in body_nbr]
    targets = {}
    heads = {b["name"]: Vector(b["head"]) for b in bones}
    child = {}
    for b in bones:
        if b["parent"] is not None and b["parent"] not in child:
            child[b["parent"]] = b["name"]
    vert_faces = {}
    for ti in body:
        for i in T[ti]:
            vert_faces.setdefault(i, []).append(ti)

    drop = set()
    for gi, g in enumerate(clothes):
        faces = [ti for ti in body if owner.get(ti) == gi]
        if not faces:
            raise RuntimeError(f"clothes {g['name']}: covers no body face")
        verts = sorted({i for ti in faces for i in T[ti]})
        local = {v: k for k, v in enumerate(verts)}
        ltris = [[local[i] for i in T[ti]] for ti in faces]
        edge_count = {}
        nbr = {k: set() for k in range(len(verts))}
        for t in ltris:
            for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
                key = (min(a, b), max(a, b))
                edge_count[key] = edge_count.get(key, 0) + 1
                nbr[a].add(b)
                nbr[b].add(a)
        rim_nbr = {}
        for (a, b), n in edge_count.items():
            if n == 1:
                rim_nbr.setdefault(a, set()).add(b)
                rim_nbr.setdefault(b, set()).add(a)
        rim = set(rim_nbr)
        # Taubin smoothing washes out the muscle without shrinking the garment. Open edges smooth only along
        # themselves: faces picked by their centres leave a saw-tooth edge, and this straightens it into a hem.
        pos = taubin([Vector(P[v]) for v in verts], [sorted(rim_nbr.get(k, nbr[k])) for k in range(len(verts))], g["smooth"])
        if g.get("straightHem", True):
            pos = straighten_hems(pos, rim_nbr, [W[v] for v in verts], heads, child)
        shell = temp_object("forge_shell_" + g["name"], pos, ltris)
        # The shell keeps clear of the body smoothed the same way, not of every muscle: the body under it is
        # removed, so only its smoothed form has to stay inside.
        if g["smooth"] not in targets:
            targets[g["smooth"]] = temp_object(f"forge_body_{g['smooth']}", taubin(body_pos, body_nbr, g["smooth"]), body_tris)
        sw = shell.modifiers.new("shrinkwrap", "SHRINKWRAP")
        sw.target = targets[g["smooth"]]
        sw.wrap_method = "NEAREST_SURFACEPOINT"
        # Outside: a vertex already clear of the body stays (cloth bridges hollows); one closer than offset moves out.
        sw.wrap_mode = "OUTSIDE"
        sw.offset = g["offset"]
        dg = bpy.context.evaluated_depsgraph_get()
        sme = bpy.data.meshes.new_from_object(shell.evaluated_get(dg), depsgraph=dg)
        pos = [v.co.copy() for v in sme.vertices]
        nrm = [v.normal.copy() for v in sme.vertices]
        if g.get("loosen"):
            pos = loosen(pos, nrm, nbr, g["loosen"])
        # Shrinkwrap's nearest-point pull moves rim vertices along the bone again where the body narrows: cut once more.
        if g.get("straightHem", True):
            pos = straighten_hems(pos, rim_nbr, [W[v] for v in verts], heads, child)
        for k, v in enumerate(verts):
            push = g["hem"] if k in rim else 0.0
            for f in g["folds"]:
                for bone, w in W[v]:
                    if not matches(bone, f["bones"]) or bone not in child:
                        continue
                    a, b = heads[bone], heads[child[bone]]
                    axis = b - a
                    s = (pos[k] - a).dot(axis.normalized())
                    if f["from"] * axis.length <= s <= f["to"] * axis.length:
                        push += w * f["amplitude"] * 0.5 * (1 - math.cos(2 * math.pi * s / f["wavelength"]))
            pos[k] = pos[k] + push * nrm[k]
        base_index = len(P)
        for k, v in enumerate(verts):
            P.append([round(c, 5) + 0.0 for c in pos[k]])
            W.append(list(W[v]))
            for deltas in out["morphs"].values():
                if v in deltas:
                    deltas[len(P) - 1] = deltas[v]
        shell_tris = [[base_index + i for i in t] for t in ltris]
        planes = region_planes(g["regions"])
        if planes:
            # Colour blocks get straight edges: faces are cut along each region bound before they are classified,
            # instead of a saw-tooth of whole decimated faces (the round-3 yoke and cuffs).
            shell_tris = split_planes(P, W, shell_tris, planes)
        first_shell = len(T)
        for tri in shell_tris:
            T.append(tri)
            bone, c = face_bone(out, tri)
            out["materials"].append(next((r["material"] for r in g["regions"] if region_ok(r, bone, c)), g["material"]))
        # Body faces under this garment go, except `keepRing` rings under its edges (seen through cuffs and hems).
        inner = {v for v in verts if all(owner.get(ti) == gi for ti in vert_faces[v])}
        for _ in range(g["keepRing"]):
            inner = {v for v in inner if all(all(i in inner for i in T[ti]) for ti in vert_faces[v])}
        drop.update(ti for ti in faces if all(i in inner for i in T[ti]))
        out["surface"].extend(range(first_shell, len(T)))
    out["drop"] = drop


def region_planes(regions):
    planes = []
    for r in regions:
        for key, k in (("yMin", 1), ("yMax", 1), ("zMin", 2), ("zMax", 2)):
            if key in r:
                planes.append((k, r[key]))
        for key in ("absXMin", "absXMax"):
            if key in r:
                planes += [(0, r[key]), (0, -r[key])]
    return sorted(set(planes))


def split_planes(P, W, tris, planes):
    """Cuts triangles along axis-aligned planes (rest pose). A new vertex on a cut edge takes the lerped position and
    the blend of its two ends' skin weights (top 4, renormalised), so it deforms with the cloth around it."""
    for k, v in planes:
        cut = {}

        def mid(a, b):
            key = (min(a, b), max(a, b))
            if key not in cut:
                pa, pb = P[a], P[b]
                t = (v - pa[k]) / (pb[k] - pa[k])
                # A cut through an existing vertex reuses it (no sliver triangles).
                if t <= 1e-6:
                    cut[key] = a
                    return a
                if t >= 1 - 1e-6:
                    cut[key] = b
                    return b
                P.append([round(pa[i] + t * (pb[i] - pa[i]), 5) + 0.0 for i in range(3)])
                mix = {}
                for bone, w in W[a]:
                    mix[bone] = mix.get(bone, 0) + (1 - t) * w
                for bone, w in W[b]:
                    mix[bone] = mix.get(bone, 0) + t * w
                top = sorted(mix.items(), key=lambda kv: (-kv[1], kv[0]))[:4]
                tw = sum(w for _, w in top)
                W.append([(bone, w / tw) for bone, w in top])
                cut[key] = len(P) - 1
            return cut[key]

        nxt = []
        for t in tris:
            side = [P[i][k] - v or 1e-9 for i in t]
            if all(d >= -1e-7 for d in side) or all(d <= 1e-7 for d in side):
                nxt.append(t)
                continue
            # Rotate so t[0] is alone on its side; then one triangle on that side and a quad (two) on the other.
            for r in range(3):
                a, b, c = t[r], t[(r + 1) % 3], t[(r + 2) % 3]
                sa, sb, sc = side[r], side[(r + 1) % 3], side[(r + 2) % 3]
                if (sa > 0) != (sb > 0) and (sa > 0) != (sc > 0):
                    break
            ab, ac = mid(a, b), mid(a, c)
            nxt += [q for q in ([a, ab, ac], [ab, b, c], [ab, c, ac]) if len(set(q)) == 3]
        tris = nxt
    return tris


def straighten_hems(pos, rim_nbr, weights, heads, child):
    """Faces picked by their centres leave a saw-tooth edge. Each open edge loop is cut straight across its bone:
    every rim vertex moves along the bone axis to the loop's outermost point, so the hem is one plane and no
    tooth folds back over the cloth."""
    seen, loops = set(), []
    for k in rim_nbr:
        if k in seen:
            continue
        stack, comp = [k], []
        seen.add(k)
        while stack:
            a = stack.pop()
            comp.append(a)
            for b in rim_nbr[a]:
                if b not in seen:
                    seen.add(b)
                    stack.append(b)
        loops.append(comp)
    mean_all = sum(pos, Vector()) / len(pos)
    out = list(pos)
    for comp in loops:
        load = {}
        for k in comp:
            for bone, w in weights[k]:
                load[bone] = load.get(bone, 0) + w
        bone = max(sorted(load), key=lambda b: load[b])
        if bone in ("hips", "spine", "chest", "neck", "head") or bone not in child:
            axis = Vector((0, 1, 0))
        else:
            axis = (heads[child[bone]] - heads[bone]).normalized()
        s = [pos[k].dot(axis) for k in comp]
        centre = sum((pos[k] for k in comp), Vector()) / len(comp)
        across = max(((pos[k] - centre) - (pos[k] - centre).dot(axis) * axis).length for k in comp)
        # Only rings round the bone (cuffs, waists, collars); a patch's outline (a face mask) is not one plane.
        if max(s) - min(s) > 0.6 * across:
            continue
        # The open side is away from the garment's bulk along the axis.
        target = min(s) if centre.dot(axis) < mean_all.dot(axis) else max(s)
        for k, sk in zip(comp, s):
            out[k] = pos[k] + (target - sk) * axis
    return out


def loosen(pos, nrm, nbr, zones):
    """Cloth that stands off the body where it would cling (crotch, chest, belly): push along the normal with a
    soft falloff, then relax the zone so the push leaves no bump of its own."""
    pos = list(pos)
    wgt = [0.0] * len(pos)
    for z in zones:
        for sx in ((1, -1) if z.get("mirror") else (1,)):
            at = Vector(z["at"]) * Vector((sx, 1, 1))
            for k, p in enumerate(pos):
                f = math.exp(-((p - at).length / z["radius"]) ** 2)
                if f > 0.01:
                    pos[k] = p + z["offset"] * f * nrm[k]
                    wgt[k] = max(wgt[k], f)
    for _ in range(6):
        nxt = list(pos)
        for k, n in nbr.items():
            if wgt[k] > 0.05 and n:
                avg = sum((pos[j] for j in n), Vector()) / len(n)
                nxt[k] = pos[k].lerp(avg, 0.5 * wgt[k])
        pos = nxt
    return pos


def vertex_normals(pos, tris):
    nrm = [Vector() for _ in pos]
    for t in tris:
        n = (pos[t[1]] - pos[t[0]]).cross(pos[t[2]] - pos[t[0]])
        for i in t:
            nrm[i] += n
    return [n.normalized() if n.length > 0 else Vector((0, 1, 0)) for n in nrm]


def add_hood(out, h):
    """A soft hood as its own grid around the head, the way a hood is cut: rows from the crown down to a hem on
    the shoulders, columns round the head, and a face opening that is a gap in each row's columns, so the
    opening's edge is a clean grid edge rather than a saw-tooth of body faces. Each grid point sits `offset`
    outside the outermost body or garment surface on its ray from `centre`; the radii are then smoothed as an
    upper envelope (never below that), so the cloth bridges the neck and drapes from head to shoulders."""
    P, T, W = out["positions"], out["triangles"], out["weights"]
    drop = out.setdefault("drop", set())
    surface = [ti for ti in out["surface"] if ti not in drop and matches(face_bone(out, T[ti])[0], h["onBones"])]
    tree = BVHTree.FromPolygons([Vector(p) for p in P], [T[ti] for ti in surface])
    c = Vector(h["centre"])
    o = h["opening"]
    rows, cols = h["rows"], h["cols"]
    top = h["top"]

    def hem(a):
        # Hem elevation by azimuth: `front` at a = 0, `back` at 180 degrees, eased between.
        k = 0.5 * (1 - math.cos(math.radians(a)))
        return h["hem"]["front"] + k * (h["hem"]["back"] - h["hem"]["front"])

    def elev(s, a):
        return top - s * (top - hem(a))

    def rho(a, e):
        a = (a + 180) % 360 - 180
        return math.hypot(a / o["width"], (e - o["centre"]) / o["height"])

    def half_width(s):
        if rho(0, elev(s, 0)) >= 1:
            return 0.0
        lo, hi = 0.0, 180.0
        for _ in range(40):
            mid = (lo + hi) / 2
            lo, hi = (mid, hi) if rho(mid, elev(s, mid)) < 1 else (lo, mid)
        return lo

    def direction(a, e):
        a, e = math.radians(a), math.radians(e)
        return Vector((math.cos(e) * math.sin(a), math.sin(e), math.cos(e) * math.cos(a)))

    grid = []
    for r in range(rows + 1):
        s = r / rows
        aw = half_width(s)
        grid.append([(aw + (360 - 2 * aw) * j / cols, s) for j in range(cols + 1)])
    pts = [direction(0, 90)] + [direction(a, elev(s, a)) for row in grid for a, s in row]
    ang = [(0.0, 90.0)] + [(a, elev(s, a)) for row in grid for a, s in row]

    def cast(d):
        loc, _, index, _ = tree.ray_cast(c + h["reach"] * d, -d, h["reach"])
        if loc is None:
            # A ray between shoulder and armpit misses the torso; the nearest surface holds the cloth there.
            loc, _, index, _ = tree.find_nearest(c + 0.5 * h["reach"] * d)
        return loc, index

    hits = [cast(d) for d in pts]
    radius = [(loc - c).length + h["offset"] for loc, _ in hits]
    floor = list(radius)
    nbr = [set() for _ in pts]

    def vid(r, j):
        # Closed rows weld their seam; row r's vertex j is pts index 1 + r * (cols + 1) + j.
        if j == cols and grid[r][0][0] == 0.0:
            j = 0
        return 1 + r * (cols + 1) + j

    tris = []
    # Wound so the faces point away from the centre (azimuth grows towards +X, rows go down).
    for j in range(cols):
        tris.append([0, vid(0, j), vid(0, j + 1)])
    for r in range(rows):
        for j in range(cols):
            q = [vid(r, j), vid(r + 1, j), vid(r + 1, j + 1), vid(r, j + 1)]
            tris += [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]
    tris = [t for t in tris if len(set(t)) == 3]
    for t in tris:
        for x, y in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            nbr[x].add(y)
            nbr[y].add(x)
    for _ in range(h["drape"]):
        radius = [max(f, sum(radius[j] for j in n) / len(n)) if n else rd for rd, f, n in zip(radius, floor, nbr)]
    pos = [c + rd * d for rd, d in zip(radius, pts)]
    for bump in h.get("bumps", []):
        for sx in ((1, -1) if bump.get("mirror") else (1,)):
            at = Vector(bump["at"]) * Vector((sx, 1, 1))
            move = Vector(bump["move"]) * Vector((sx, 1, 1))
            pos = [p + math.exp(-((p - at).length / bump["radius"]) ** 2) * move for p in pos]

    # Weights from the surface under each point, then smoothed along the cloth so it bends without creases.
    wts = []
    for loc, index in hits:
        tri = T[surface[index]]
        mix = {}
        for wi, i in zip(barycentric(loc, [Vector(P[i]) for i in tri]), tri):
            for bone, bw in W[i]:
                mix[bone] = mix.get(bone, 0) + wi * bw
        wts.append(mix)
    for _ in range(h["weightSmooth"]):
        nxt = []
        for k, n in enumerate(nbr):
            mix = dict((b, 0.5 * w) for b, w in wts[k].items())
            for j in n:
                for b, w in wts[j].items():
                    mix[b] = mix.get(b, 0) + 0.5 * w / len(n)
            nxt.append(mix)
        wts = nxt
    used = sorted({i for t in tris for i in t})
    at = {}
    for k in used:
        top4 = sorted(wts[k].items(), key=lambda kv: (-kv[1], kv[0]))[:4]
        tw = sum(w for _, w in top4)
        at[k] = len(P)
        P.append([round(x, 5) + 0.0 for x in pos[k]])
        W.append([(b, w / tw) for b, w in top4])
    crown = h.get("crown")
    for t in tris:
        T.append([at[i] for i in t])
        # The crown is what the iso camera sees of the hood: it carries the role colour as one mass.
        up = crown and min(ang[i][1] for i in t) >= crown["above"]
        out["materials"].append(crown["material"] if up else h["material"])
    nrm = vertex_normals(pos, tris)

    # Lining: the inside of the hood round the opening, facing the head, in the shadow colour, so looking in
    # shows a dark hollow framing the face instead of the hood's culled back faces.
    lin = h["lining"]
    inside = {k for k in used if rho(*ang[k]) < lin["reach"]}
    lin_at = {}
    for t in tris:
        if all(i in inside for i in t):
            for i in t:
                if i not in lin_at:
                    lin_at[i] = len(P)
                    P.append([round(x, 5) + 0.0 for x in pos[i] - lin["inset"] * nrm[i]])
                    W.append(list(W[at[i]]))
            T.append([lin_at[t[0]], lin_at[t[2]], lin_at[t[1]]])
            out["materials"].append(lin["material"])

    # Trim along the opening: the welded tip above it, down one edge, the tip below, up the other. Each rail
    # point steps from the edge towards the next point away from the opening, along the cloth.
    open_rows = [r for r in range(rows + 1) if grid[r][0][0] > 0]
    r0, r1 = open_rows[0], open_rows[-1]
    if r0 < 1 or r1 >= rows:
        raise RuntimeError("hood: the opening must close above and below")
    loop = [(vid(r0 - 1, 0), vid(r0 - 2, 0) if r0 >= 2 else 0)]
    loop += [(vid(r, 0), vid(r, 1)) for r in range(r0, r1 + 1)]
    loop.append((vid(r1 + 1, 0), vid(r1 + 2, 0) if r1 + 2 <= rows else vid(r1 + 1, 0)))
    loop += [(vid(r, cols), vid(r, cols - 1)) for r in range(r1, r0 - 1, -1)]
    tr = h["trim"]
    rail = []
    for k, inner in loop:
        d = pos[inner] - pos[k]
        q = pos[k] + d * min(1.0, tr["width"] / max(d.length, 1e-6))
        lift = tr["lift"] * nrm[k]
        rail.append((pos[k] + lift, q + lift, at[k], nrm[k]))
    first = len(P)
    for a_, b_, src, _ in rail:
        for p in (a_, b_):
            P.append([round(x, 5) + 0.0 for x in p])
            W.append(list(W[src]))
    for k in range(len(rail)):
        k1 = (k + 1) % len(rail)
        quad = [first + 2 * k, first + 2 * k1, first + 2 * k1 + 1, first + 2 * k + 1]
        pa, pb, pc = (Vector(P[i]) for i in quad[:3])
        if (pb - pa).cross(pc - pa).dot(rail[k][3]) < 0:
            quad.reverse()
        for tri in ([quad[0], quad[1], quad[2]], [quad[0], quad[2], quad[3]]):
            T.append(tri)
            out["materials"].append(tr["material"])

    # Body faces deep inside the hood can never be seen; the ones near the opening stay.
    for ti in range(len(T)):
        if ti in drop or ti not in out["body"]:
            continue
        bone, ctr = face_bone(out, T[ti])
        if bone not in h["hides"]:
            continue
        d = ctr - c
        a = math.degrees(math.atan2(d.x, d.z))
        e = math.degrees(math.asin(max(-1, min(1, d.y / max(d.length, 1e-9)))))
        if rho(a, e) > h["hideBeyond"]:
            drop.add(ti)


def taubin(pos, nbrs, passes):
    """Taubin's lambda/mu smoothing (0.5, -0.53): removes bumps without the shrinking plain Laplacian brings."""
    for _ in range(passes):
        for f in (0.5, -0.53):
            pos = [p + f * (sum((pos[j] for j in n), Vector()) / len(n) - p) if n else p for p, n in zip(pos, nbrs)]
    return pos


def add_strap(out, s):
    """A ribbon round the torso where the plane through `from`, `to` and the front axis cuts the outer surface.
    Each point is cast from outside onto body and clothes and takes the weights under it."""
    P, T = out["positions"], out["triangles"]
    drop = out.get("drop", set())
    surface = [ti for ti in out["surface"] if ti not in drop]
    tree = BVHTree.FromPolygons([Vector(p) for p in P], [T[ti] for ti in surface])
    a, b = Vector(s["from"]), Vector(s["to"])
    u = (b - a).normalized()
    front = Vector((0, 0, 1))
    n = u.cross(front).normalized()
    centre = (a + b) / 2
    hits = []
    for k in range(s["segments"]):
        th = 2 * math.pi * k / s["segments"]
        d = math.cos(th) * u + math.sin(th) * front
        hit = tree.ray_cast(centre + d, -d, 1.0)[0]
        if hit is None:
            raise RuntimeError(f"strap {s['name']}: no surface at {th:.2f} rad")
        hits.append(hit)
    # A strap is taut: smooth the centre line along the loop. Its width lies in the surface, across the line
    # (the plane's own normal points into the body where the loop turns round the hip).
    N = len(hits)
    for _ in range(3):
        hits = [hits[k].lerp((hits[k - 1] + hits[(k + 1) % N]) / 2, 0.5) for k in range(N)]
    rails = [[], []]
    for k, h in enumerate(hits):
        normal = tree.find_nearest(h)[1]
        across = (hits[(k + 1) % N] - hits[k - 1]).cross(normal).normalized()
        for r, side in enumerate((-0.5, 0.5)):
            # Cast in from outside along the centre's normal: the nearest point could lie under a hem.
            loc, _, index, _ = tree.ray_cast(h + side * s["width"] * across + 0.1 * normal, -normal, 0.2)
            if loc is None:
                loc, _, index, _ = tree.find_nearest(h + side * s["width"] * across)
            tri = T[surface[index]]
            w = barycentric(loc, [Vector(P[i]) for i in tri])
            mix = {}
            for wi, i in zip(w, tri):
                for bone, bw in out["weights"][i]:
                    mix[bone] = mix.get(bone, 0) + wi * bw
            if s.get("bones"):
                # A belt rides the pelvis only: thigh weights would pull its back into a U when the hips flex.
                mix = {b: x for b, x in mix.items() if b in s["bones"]} or {s["bones"][0]: 1.0}
            top = sorted(mix.items(), key=lambda kv: (-kv[1], kv[0]))[:4]
            tw = sum(x for _, x in top)
            rails[r].append((loc + s["offset"] * normal, [(bone, x / tw) for bone, x in top], normal))
    base_index = len(P)
    for rail in rails:
        for p, w, _ in rail:
            P.append([round(c, 5) + 0.0 for c in p])
            out["weights"].append(w)
    for k in range(N):
        k1 = (k + 1) % N
        quad = [base_index + k, base_index + k1, base_index + N + k1, base_index + N + k]
        pa, pb, pc = (Vector(P[i]) for i in quad[:3])
        if (pb - pa).cross(pc - pa).dot(rails[0][k][2]) < 0:
            quad.reverse()
        for tri in ([quad[0], quad[1], quad[2]], [quad[0], quad[2], quad[3]]):
            T.append(tri)
            out["materials"].append(s["material"])


def barycentric(p, tri):
    a, b, c = tri
    v0, v1, v2 = b - a, c - a, p - a
    d00, d01, d11, d20, d21 = v0.dot(v0), v0.dot(v1), v1.dot(v1), v2.dot(v0), v2.dot(v1)
    den = d00 * d11 - d01 * d01
    if abs(den) < 1e-14:
        return (1 / 3, 1 / 3, 1 / 3)
    v = (d11 * d20 - d01 * d21) / den
    w = (d00 * d21 - d01 * d20) / den
    v, w = min(max(v, 0), 1), min(max(w, 0), 1)
    return (1 - v - w, v, w)


def compact(out):
    """Drops hidden faces and the vertices only they used."""
    drop = out.pop("drop", set())
    out.pop("surface", None)
    out.pop("body", None)
    keep = [ti for ti in range(len(out["triangles"])) if ti not in drop]
    used = sorted({i for ti in keep for i in out["triangles"][ti]})
    remap = {v: k for k, v in enumerate(used)}
    return {
        "morphs": {name: {remap[v]: d for v, d in deltas.items() if v in remap} for name, deltas in out.get("morphs", {}).items()},
        "positions": [out["positions"][v] for v in used],
        "weights": [out["weights"][v] for v in used],
        "triangles": [[remap[i] for i in out["triangles"][ti]] for ti in keep],
        "materials": [out["materials"][ti] for ti in keep],
    }


base_geo = load_base(job["base"], job["bones"]) if job.get("base") else None

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = job["name"]
scene.render.fps = job["fps"]
scene.render.fps_base = 1
bpy.context.preferences.edit.keyframe_new_interpolation_type = "LINEAR"


def bl(v):
    # glTF (+Y up, +Z front) to Blender (+Z up, -Y front); the exporter applies the inverse.
    return Vector((v[0], -v[2], v[1]))


# Scale fix 2026-12-18: bodies are fitted at the authoring size and the whole character (joints, skin, sockets)
# shipped at job["scale"]; rotations are untouched by a uniform scale about the origin.
S = float(job.get("scale", 1.0))


def bls(v):
    return bl(v) * S


def bl_quat(q):
    x, y, z, w = q
    return Quaternion((w, x, -z, y))


# Armature: every bone points along Blender +Z with zero roll, so its local axes (X, Y=up, Z=front) are
# exactly the model's glTF axes. The exporter then writes identity rest rotations, and a clip's
# quaternion can be keyed on the pose bone unchanged.
arm = bpy.data.armatures.new(job["name"])
rig_ob = bpy.data.objects.new(job["name"], arm)
scene.collection.objects.link(rig_ob)
bpy.context.view_layer.objects.active = rig_ob
bpy.ops.object.mode_set(mode="EDIT")
for b in job["bones"]:
    eb = arm.edit_bones.new(b["name"])
    eb.head = bls(b["head"])
    eb.tail = eb.head + Vector((0, 0, 0.08))
    eb.roll = 0
    if b["parent"] is not None:
        eb.parent = arm.edit_bones[b["parent"]]
        eb.use_connect = False
bpy.ops.object.mode_set(mode="OBJECT")
for k, v in job["extras"].items():
    scene[k] = v

materials = []
for m in job["materials"]:
    mat = bpy.data.materials.new(m["name"])
    # Culling on exports doubleSided: false, as the prop path does; every face is wound outward.
    mat.use_backface_culling = True
    mat["slot"] = m["slot"]
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*m["baseColor"], 1)
    bsdf.inputs["Metallic"].default_value = m["metallic"]
    bsdf.inputs["Roughness"].default_value = m["roughness"]
    if m.get("emissive"):
        bsdf.inputs["Emission Color"].default_value = (*m["emissive"], 1)
        bsdf.inputs["Emission Strength"].default_value = 1.0
    materials.append(mat)

verts, faces, mat_index, groups = [], [], [], {}
if base_geo:
    verts.extend(bls(p) for p in base_geo["positions"])
    faces.extend(tuple(t) for t in base_geo["triangles"])
    mat_index.extend(base_geo["materials"])
    for i, ws in enumerate(base_geo["weights"]):
        for bone, w in ws:
            groups.setdefault(bone, []).append((i, w))
for piece in job["pieces"]:
    base = len(verts)
    p = piece["positions"]
    verts.extend(bls(p[i:i + 3]) for i in range(0, len(p), 3))
    idx = piece["indices"]
    faces.extend((base + idx[i], base + idx[i + 1], base + idx[i + 2]) for i in range(0, len(idx), 3))
    mat_index.extend([piece["material"]] * (len(idx) // 3))
    groups.setdefault(piece["bone"], []).extend((i, 1.0) for i in range(base, len(verts)))

if faces:
    me = bpy.data.meshes.new(job["name"] + "_mesh")
    me.from_pydata(verts, [], faces)
    for mat in materials:
        me.materials.append(mat)
    me.polygons.foreach_set("material_index", mat_index)
    # Base bodies shade smooth; rigid pieces own their vertices per flat face (or share them inside a
    # `shading: smooth` part up to its crease), so smooth shading leaves their hard edges as they are.
    me.polygons.foreach_set("use_smooth", [bool(job.get("smooth"))] * len(faces))
    me.update()
    mesh_ob = bpy.data.objects.new(job["name"] + "_mesh", me)
    scene.collection.objects.link(mesh_ob)
    mesh_ob.parent = rig_ob
    for bone in (b["name"] for b in job["bones"]):
        if bone in groups:
            vg = mesh_ob.vertex_groups.new(name=bone)
            for i, w in groups[bone]:
                vg.add([i], w, "REPLACE")
    mesh_ob.modifiers.new("rig", "ARMATURE").object = rig_ob
    morphs = base_geo["morphs"] if base_geo else {}
    if morphs:
        mesh_ob.shape_key_add(name="Basis", from_mix=False)
        for name in sorted(morphs):
            sk = mesh_ob.shape_key_add(name=name, from_mix=False)
            for i, d in morphs[name].items():
                sk.data[i].co = sk.data[i].co + bls(d)
            sk.value = job.get("morphDefaults", {}).get(name, 0.0)

bpy.context.view_layer.update()
for s in job["sockets"]:
    empty = bpy.data.objects.new("socket_" + s["name"], None)
    empty.empty_display_size = 0.03
    scene.collection.objects.link(empty)
    empty.parent = rig_ob
    empty.parent_type = "BONE"
    empty.parent_bone = s["bone"]
    empty["socket"] = s["name"]
    bpy.context.view_layer.update()
    # Set location and rotation, not matrix_world: decomposing a world matrix leaves scale 1.0000006 noise.
    bone = arm.bones[s["bone"]]
    parent_world = rig_ob.matrix_world @ bone.matrix_local @ Matrix.Translation((0, bone.length, 0))
    local = parent_world.inverted() @ (Matrix.Translation(bls(s["position"])) @ bl_quat(s["rotation"]).to_matrix().to_4x4())
    empty.rotation_mode = "QUATERNION"
    empty.location = [round(v, 6) for v in local.to_translation()]
    empty.rotation_quaternion = local.to_quaternion().normalized()
    empty.scale = (1, 1, 1)

rig_ob.animation_data_create()
for clip in job["clips"]:
    act = bpy.data.actions.new(clip["name"])
    for k, v in clip["extras"].items():
        act[k] = v
    rig_ob.animation_data.action = act
    for bone, track in clip["tracks"].items():
        pb = rig_ob.pose.bones[bone]
        pb.rotation_mode = "QUATERNION"
        for f in range(clip["frames"] + 1):
            x, y, z, w = track["r"][f]
            pb.rotation_quaternion = (w, x, y, z)
            pb.keyframe_insert("rotation_quaternion", frame=f)
            if "t" in track:
                pb.location = track["t"][f]
                pb.keyframe_insert("location", frame=f)
    # The new-key interpolation preference does not reach keyframe_insert in background mode; set it per key,
    # or the exporter writes CUBICSPLINE tangents.
    for layer in act.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                for fc in bag.fcurves:
                    for kp in fc.keyframe_points:
                        kp.interpolation = "LINEAR"
    rig_ob.animation_data.action = None
    nla = rig_ob.animation_data.nla_tracks.new()
    nla.name = clip["name"]
    nla.strips.new(clip["name"], 0, act)

for pb in rig_ob.pose.bones:
    pb.rotation_quaternion = (1, 0, 0, 0)
    pb.location = (0, 0, 0)

bpy.ops.export_scene.gltf(
    filepath=out_path,
    export_format="GLB",
    export_yup=True,
    export_extras=True,
    export_texcoords=False,
    export_normals=True,
    export_tangents=False,
    export_materials="EXPORT",
    export_vertex_color="NONE",
    export_attributes=False,
    export_cameras=False,
    export_lights=False,
    export_morph=True,
    export_morph_normal=True,
    export_morph_tangent=False,
    export_skins=True,
    export_influence_nb=4,
    export_def_bones=False,
    export_leaf_bone=False,
    export_rest_position_armature=True,
    export_reset_pose_bones=True,
    export_animations=True,
    export_animation_mode="ACTIONS",
    export_nla_strips=True,
    # Unsampled: each action exports exactly the channels it keys (every frame), so an overlay touches only its mask.
    export_force_sampling=False,
    export_frame_step=1,
    export_optimize_animation_size=False,
    export_anim_slide_to_zero=False,
    export_current_frame=False,
    # Drops the armature object's node: the root bone and the skinned mesh become scene roots with identity
    # transforms, as the glTF spec and validator expect for skinned meshes.
    export_armature_object_remove=True,
)
print("FORGE_OK", out_path)
