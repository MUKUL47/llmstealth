// Collision sidecar (<id>.physics.json): shapes in OMI_physics_shape terms (box size is the full size,
// capsule height tip to tip), kept out of the .glb because every physics extension is still a draft.
// Default: one box per node around that node's own mesh, in the node's space, so door leaves carry
// their own box and follow their pivot through every state.
import { round5, quatFromMatrix, rotationEuler } from './math.mjs';

const NO_COLLIDER = new Set(['item', 'decal', 'ceiling', 'flat']);

export function physicsSidecar(spec, glb) {
  const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
  const json = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + dv.getUint32(12, true))));
  const skip = spec.class === 'item' || (spec.tags ?? []).some((t) => NO_COLLIDER.has(t));
  const shapes = [];
  if (spec.colliders) {
    for (const { at, rot, node, ...c } of spec.colliders) {
      shapes.push({ node: node ?? 'root', ...c, translation: at ?? [0, 0, 0], rotation: quatFromMatrix(rotationEuler(rot ?? [0, 0, 0])) });
    }
  } else if (!skip) {
    for (const n of json.nodes) {
      if (n.mesh === undefined) continue;
      const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
      for (const p of json.meshes[n.mesh].primitives) {
        const a = json.accessors[p.attributes.POSITION];
        for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], a.min[k]); max[k] = Math.max(max[k], a.max[k]); }
      }
      shapes.push({
        node: n.extras?.forge?.pivot ?? 'root',
        shape: 'box',
        size: max.map((v, k) => round5(Math.max(0.01, v - min[k]))),
        translation: max.map((v, k) => round5((v + min[k]) / 2)),
        rotation: [0, 0, 0, 1],
      });
    }
  }
  return { id: spec.id, units: 'metres', vocabulary: 'OMI_physics_shape', shapes: shapes.map((s) => JSON.parse(JSON.stringify(s))) };
}
