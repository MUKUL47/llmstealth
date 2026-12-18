import * as THREE from "./vendor/three.module.js";
import { mergeGeometries } from "./vendor/BufferGeometryUtils.js";
import { forgeOf } from "./set-scene.js";

// Static set meshes merged by draw state at bind (perf critic loop 2, issue 2: the frame is CPU-bound on draw submit).
// The forge merges per 2D cell and leaves loose dressing (chairs, desk lamps) as their own meshes; at the game camera a
// room shows a dozen cells per material, so one mesh per material and cut group draws the same pixels in far fewer
// calls. Left alone: anything under an entity node (it moves or swaps material), effects, skinned or instanced meshes,
// the lamp stubs and any cell holding a vehicle (their index ranges are edited at run time).

type T = any;

export interface MergeOptions {
  // Placement instances whose merged ranges the game edits (vehicles); cells holding them stay as they are.
  keepInstances: ReadonlySet<string>;
}

export interface MergeResult {
  before: number;
  after: number;
  groups: number;
}

// The nearest ancestor (or self) the walls-down cut toggles; merged meshes hang under it so the cut still hides them.
function cutNode(o: T, root: T): T | undefined {
  for (let p = o; p && p !== root; p = p.parent) if (forgeOf(p).cutFor) return p;
  return undefined;
}

function underEntity(o: T, root: T): boolean {
  for (let p = o; p && p !== root; p = p.parent) if (typeof forgeOf(p).entityId === "string") return true;
  return false;
}

export function mergeable(o: T, root: T, opts: MergeOptions): boolean {
  if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || Array.isArray(o.material)) return false;
  if (o.material?.userData?.forge?.vfx) return false;
  if (underEntity(o, root)) return false;
  // A multi-primitive node keeps its extras on the group above its meshes.
  for (const n of [o, o.parent]) {
    const f = forgeOf(n);
    if (f.role === "lamp.stubs" || f.fadeOverCharacters) return false;
    const inst = f.merged?.instances as Record<string, unknown> | undefined;
    if (inst) for (const k of Object.keys(inst)) if (opts.keepInstances.has(k)) return false;
  }
  const g = o.geometry;
  if (!g?.attributes?.position || Object.keys(g.morphAttributes ?? {}).length) return false;
  for (const a of Object.values(g.attributes) as T[]) if (a.isInterleavedBufferAttribute) return false;
  return true;
}

// Cut nodes with the same cutFor and band hide and show together (ForgeSet.setFocus), so they share a group.
export function cutSig(cut: T | undefined): string {
  if (!cut) return "";
  const f = forgeOf(cut);
  return `${[...f.cutFor].join(",")}/${f.cutBand ?? ""}`;
}

export function mergeKey(o: T, cut: T | undefined): string {
  const g = o.geometry;
  return [o.material.uuid, cutSig(cut), o.castShadow, o.receiveShadow, o.layers.mask, o.renderOrder, o.frustumCulled, g.index ? "i" : "n", Object.keys(g.attributes).sort().join(",")].join("|");
}

function toFloat(a: T): T {
  const n = a.count;
  const s = a.itemSize;
  const out = new Float32Array(n * s);
  for (let i = 0; i < n; i++) for (let c = 0; c < s; c++) out[i * s + c] = a.getComponent(i, c);
  return new THREE.BufferAttribute(out, s);
}

export function mergeStatics(root: T, opts: MergeOptions): MergeResult {
  root.updateMatrixWorld(true);
  const groups = new Map<string, { parent: T; meshes: T[] }>();
  const users = new Map<T, number>();
  let before = 0;
  root.traverse((o: T) => {
    if (!o.isMesh) return;
    before++;
    users.set(o.geometry, (users.get(o.geometry) ?? 0) + 1);
    if (!mergeable(o, root, opts)) return;
    // A mirrored placement would need its winding flipped; non-indexed ones are rare enough to leave alone.
    if (!o.geometry.index && o.matrixWorld.determinant() < 0) return;
    const cut = cutNode(o, root);
    const k = mergeKey(o, cut);
    let e = groups.get(k);
    if (!e) groups.set(k, (e = { parent: cut ?? root, meshes: [] }));
    e.meshes.push(o);
  });
  let removed = 0;
  let made = 0;
  const inv = new THREE.Matrix4();
  const rel = new THREE.Matrix4();
  for (const { parent, meshes } of groups.values()) {
    if (meshes.length < 2) continue;
    inv.copy(parent.matrixWorld).invert();
    const geos = meshes.map((m: T) => {
      const g = m.geometry.clone();
      // Cells store colour as normalised bytes or shorts, loose props as floats; one merged buffer needs one type.
      for (const [k, a] of Object.entries(g.attributes) as [string, T][]) if (!(a.array instanceof Float32Array)) g.setAttribute(k, toFloat(a));
      rel.multiplyMatrices(inv, m.matrixWorld);
      g.applyMatrix4(rel);
      if (g.index && rel.determinant() < 0) {
        const ix = g.index.array;
        for (let i = 0; i + 2 < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]];
      }
      return g;
    });
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    const src = meshes[0];
    const mesh = new THREE.Mesh(merged, src.material);
    mesh.name = `static-merge-${src.material.name ?? ""}`;
    mesh.castShadow = src.castShadow;
    mesh.receiveShadow = src.receiveShadow;
    mesh.layers.mask = src.layers.mask;
    mesh.renderOrder = src.renderOrder;
    mesh.frustumCulled = src.frustumCulled;
    mesh.userData.forge = { staticMerge: meshes.length };
    parent.add(mesh);
    mesh.updateMatrixWorld(true);
    made++;
    for (const m of meshes) {
      m.parent?.remove(m);
      const n = (users.get(m.geometry) ?? 1) - 1;
      users.set(m.geometry, n);
      if (n === 0) m.geometry.dispose();
      removed++;
    }
  }
  return { before, after: before - removed + made, groups: made };
}
