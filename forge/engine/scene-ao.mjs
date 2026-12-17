// Baked ambient occlusion for scenes (art round 4, V4-2 / VI4-1): a soft contact shade under props, in wall-floor
// creases and between neighbours, multiplied into the merged statics' COLOR_0 at scene build. It lives in the
// vertex colours, so every engine that draws COLOR_0 gets it with no AO pass at run time.
//
// Why at scene build, not per prop at generation: a prop alone cannot know the floor it stands on, the wall behind
// it or the desk next to it, and those contacts are the AO a KayKit diorama shows. Per-prop shading already darkens
// a prop's own touching parts (build.mjs bakeShade); this pass adds the between-object term.
//
// Method: the static geometry is rasterised into a voxel grid (VOXEL m), then each vertex marches a fixed,
// cosine-weighted set of hemisphere rays (the usual per-vertex hemisphere sampling, as in OptiX Prime's AO baker
// and Unity vertex-colour bakers) through the grid up to RADIUS m. A voxel grid keeps it to about a second per level.
export const AO = { voxel: 0.1, radius: 0.6, rays: 12, strength: 0.65, floor: 0.45 };

// Fixed directions in a +Z-up frame (cosine-weighted, golden-angle spiral): deterministic output, no RNG.
function hemisphere(n) {
  const out = [];
  for (let k = 0; k < n; k++) {
    const u = (k + 0.5) / n, r = Math.sqrt(u), a = k * 2.399963;
    out.push([r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - u)]);
  }
  return out;
}

// meshes: [{ pos: Float32Array, nor: Float32Array, idx: typed array, col: Float32Array | null }] in world space.
// Writes AO into col (creating it, all ones, where missing) and returns stats.
export function bakeSceneAO(meshes, opts = {}) {
  const { voxel: V, radius: R, rays, strength, floor: minAO } = { ...AO, ...opts };
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const m of meshes) for (let i = 0; i < m.pos.length; i += 3) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], m.pos[i + k]); hi[k] = Math.max(hi[k], m.pos[i + k]); }
  if (!meshes.length || !Number.isFinite(lo[0])) return { vertices: 0 };
  for (let k = 0; k < 3; k++) { lo[k] -= R; hi[k] += R; }
  const nx = Math.ceil((hi[0] - lo[0]) / V) + 1, ny = Math.ceil((hi[1] - lo[1]) / V) + 1, nz = Math.ceil((hi[2] - lo[2]) / V) + 1;
  const grid = new Uint8Array(nx * ny * nz);
  const cell = (x, y, z) => {
    const i = Math.floor((x - lo[0]) / V), j = Math.floor((y - lo[1]) / V), k = Math.floor((z - lo[2]) / V);
    return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? -1 : (k * ny + j) * nx + i;
  };
  // Rasterise: barycentric samples at half a voxel so thin slabs leave no holes.
  for (const m of meshes) {
    const P = m.pos, I = m.idx;
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3;
      const e = Math.max(Math.hypot(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]), Math.hypot(P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]), Math.hypot(P[c] - P[b], P[c + 1] - P[b + 1], P[c + 2] - P[b + 2]));
      const n = Math.max(1, Math.ceil(e / (V * 0.5)));
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
        const u = i / n, v = j / n, w = 1 - u - v;
        const ci = cell(P[a] * w + P[b] * u + P[c] * v, P[a + 1] * w + P[b + 1] * u + P[c + 1] * v, P[a + 2] * w + P[b + 2] * u + P[c + 2] * v);
        if (ci >= 0) grid[ci] = 1;
      }
    }
  }
  const dirs = hemisphere(rays);
  const steps = Math.ceil(R / V);
  let vertices = 0, sum = 0;
  for (const m of meshes) {
    const P = m.pos, N = m.nor, nv = P.length / 3;
    if (!m.col) m.col = new Float32Array(nv * 3).fill(1);
    for (let q = 0; q < nv; q++) {
      const px = P[q * 3], py = P[q * 3 + 1], pz = P[q * 3 + 2];
      let n0 = N[q * 3], n1 = N[q * 3 + 1], n2 = N[q * 3 + 2];
      const nl = Math.hypot(n0, n1, n2) || 1; n0 /= nl; n1 /= nl; n2 /= nl;
      // Tangent frame around the normal.
      let t0, t1, t2;
      if (Math.abs(n1) < 0.9) { t0 = n2; t1 = 0; t2 = -n0; } else { t0 = 0; t1 = -n2; t2 = n1; }
      const tl = Math.hypot(t0, t1, t2); t0 /= tl; t1 /= tl; t2 /= tl;
      const b0 = n1 * t2 - n2 * t1, b1 = n2 * t0 - n0 * t2, b2 = n0 * t1 - n1 * t0;
      // Start past the vertex's own voxel layer so a surface never occludes itself.
      const ox = px + n0 * V * 1.5, oy = py + n1 * V * 1.5, oz = pz + n2 * V * 1.5;
      let occ = 0;
      for (const [x, y, z] of dirs) {
        const dx = t0 * x + b0 * y + n0 * z, dy = t1 * x + b1 * y + n1 * z, dz = t2 * x + b2 * y + n2 * z;
        for (let s = 1; s <= steps; s++) {
          const ci = cell(ox + dx * s * V, oy + dy * s * V, oz + dz * s * V);
          if (ci >= 0 && grid[ci]) { occ += 1 - (s - 1) / steps; break; }
        }
      }
      const ao = Math.max(minAO, 1 - strength * occ / dirs.length);
      for (let k = 0; k < 3; k++) m.col[q * 3 + k] *= ao;
      vertices++; sum += ao;
    }
  }
  return { vertices, meanAO: Math.round((sum / Math.max(1, vertices)) * 1000) / 1000, grid: [nx, ny, nz], ...AO, ...opts };
}
