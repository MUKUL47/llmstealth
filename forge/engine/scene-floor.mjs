// Floor value breakup for scenes (loop 2 art #4): a smooth, low-frequency value field multiplied into the merged floor
// tiles' COLOR_0 at scene build, so floors stop reading as one flat value without a grid coming back.
//
// Why a field sampled per vertex and not one value per slab: tile corners sit at the same world points as their
// neighbours', so a field read at each vertex is continuous across tiles and has no edges; a per-slab step (tried
// first, 2 m slabs) drew a 2 m checker under lamp light, which is the grid back.
// Why the amplitude is wider than the critic's 3-5%: the game's night grade keeps only 0.6 x sqrt(albedo) of the
// floor value in the dark, so an 8% albedo swing lands near 2-3% on screen; in the pools it shows at full strength.
export const FIELD = { cell: 2.5, amp: 0.08 };

// Integer hash (lowbias32) of a lattice point to [-1, 1]: deterministic, no RNG state.
function lattice(i, j) {
  let h = (Math.imul(i | 0, 0x27d4eb2d) ^ Math.imul(j | 0, 0x165667b1)) >>> 0;
  h ^= h >>> 16; h = Math.imul(h, 0x7feb352d) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 0x846ca68b) >>> 0;
  h ^= h >>> 16;
  return ((h >>> 0) / 4294967295) * 2 - 1;
}

// Value noise with a smoothstep blend between lattice points; mean 1, so the room's floor value contract holds as
// the room mean.
export function floorShade(x, z, { cell, amp } = FIELD) {
  const u = x / cell, v = z / cell, i = Math.floor(u), j = Math.floor(v);
  const s = (t) => t * t * (3 - 2 * t);
  const fu = s(u - i), fv = s(v - j);
  const a = lattice(i, j) + (lattice(i + 1, j) - lattice(i, j)) * fu;
  const b = lattice(i, j + 1) + (lattice(i + 1, j + 1) - lattice(i, j + 1)) * fu;
  return 1 + amp * (a + (b - a) * fv);
}
