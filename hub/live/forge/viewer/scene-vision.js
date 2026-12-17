// Sight on the floor plane for scenes: occluder boxes (extras.forge.occluders in a scene) and a view fan clipped by
// them. Plain functions with no Three dependency, shared by viewer/scene-player.js and validate/scene.test.mjs.
// Angles: yaw 0 looks along +Z, 90 along +X (the scene's rotY convention). Points are [x, z].

// The four edges of an occluder box { c: [x, z], h: [hx, hz], rotY }.
export function boxEdges(o) {
  const a = (o.rotY ?? 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  // rotY turns +Z toward +X: local (x, z) -> (x c + z s, -x s + z c).
  const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => {
    const x = u * o.h[0], z = v * o.h[1];
    return [o.c[0] + x * c + z * s, o.c[1] - x * s + z * c];
  });
  return p.map((q, i) => [q, p[(i + 1) % 4]]);
}

// Distance along a ray from `o` in direction `d` (unit) to the first edge, or `max`.
export function rayDistance(o, d, max, edges) {
  let best = max;
  for (const [a, b] of edges) {
    const ex = b[0] - a[0], ez = b[1] - a[1];
    const den = d[0] * ez - d[1] * ex;
    if (Math.abs(den) < 1e-12) continue;
    const ax = a[0] - o[0], az = a[1] - o[1];
    const t = (ax * ez - az * ex) / den;
    const u = (ax * d[1] - az * d[0]) / den;
    if (t > 1e-4 && t < best && u >= 0 && u <= 1) best = t;
  }
  return best;
}

export function occluderEdges(occluders, { minTop = 0 } = {}) {
  return occluders.filter((o) => (o.top ?? Infinity) >= minTop).flatMap(boxEdges);
}

// Radii of a fan of `steps` + 1 rays across [yaw - half, yaw + half], each stopped at the first occluder edge.
// An eye inside a box (a guard brushing a wall) ignores that box, or the whole fan would collapse.
export function clipFan(origin, yawDeg, halfDeg, range, occluders, steps = 48) {
  const inside = (o) => {
    const a = (o.rotY ?? 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const x = origin[0] - o.c[0], z = origin[1] - o.c[1];
    const lx = x * c - z * s, lz = x * s + z * c;
    return Math.abs(lx) <= o.h[0] && Math.abs(lz) <= o.h[1];
  };
  const edges = occluders.filter((o) => !inside(o)).flatMap(boxEdges);
  const radii = [];
  for (let k = 0; k <= steps; k++) {
    const yaw = (yawDeg - halfDeg + (2 * halfDeg * k) / steps) * Math.PI / 180;
    radii.push(rayDistance(origin, [Math.sin(yaw), Math.cos(yaw)], range, edges));
  }
  return radii;
}
