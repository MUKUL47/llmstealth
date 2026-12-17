import { multiply, transformPoint, transformNormal, det3, polygonNormal, cross, sub, dot, normalize, round5, round6 } from './math.mjs';

// A face is { slot, pts: [[x,y,z], ...] } wound counter-clockwise seen from outside.
// Smooth faces also carry `smooth` (smoothing-group id), `crease` (deg) and optionally `nrm` (one normal per point).

export function transformFaces(faces, m) {
  // A mirroring matrix flips winding; reverse so faces still point outward.
  const flip = det3(m) < 0;
  return faces.map((f) => {
    if (f.node) {
      if (flip) throw new Error(`pivot "${f.node}" sits under a mirror; mirrored nodes would need negative scale`);
      return { ...f, outer: multiply(m, f.outer) };
    }
    const pts = f.pts.map((p) => transformPoint(m, p));
    if (flip) pts.reverse();
    const flags = { ...(f.edge ? { edge: true } : {}), ...(f.stub ? { stub: true } : {}) };
    if (f.smooth === undefined) return f.solid === undefined ? { slot: f.slot, pts, ...flags } : { slot: f.slot, pts, solid: f.solid, ...flags };
    const out = { slot: f.slot, pts, smooth: f.smooth, crease: f.crease, ...(f.solid === undefined ? {} : { solid: f.solid }), ...flags };
    if (f.nrm) {
      out.nrm = f.nrm.map((n) => transformNormal(m, n));
      if (flip) out.nrm.reverse();
    }
    return out;
  });
}

export function triangulate(pts) {
  if (pts.length === 3) return [[0, 1, 2]];
  if (pts.length === 4) return [[0, 1, 2], [0, 2, 3]];
  return earClip(pts);
}

// Ear clipping on the polygon projected to its dominant plane; deterministic for a given input.
function earClip(pts) {
  const n = polygonNormal(pts);
  const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
  const [u, v] = ax >= ay && ax >= az ? [1, 2] : ay >= az ? [2, 0] : [0, 1];
  const sign = (ax >= ay && ax >= az ? n[0] : ay >= az ? n[1] : n[2]) >= 0 ? 1 : -1;
  const p2 = pts.map((p) => [p[u], p[v]]);
  const area2 = (a, b, c) => sign * ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  const idx = pts.map((_, i) => i);
  const tris = [];
  let guard = 0;
  while (idx.length > 3 && guard++ < 10000) {
    let clipped = false;
    for (let i = 0; i < idx.length; i++) {
      const ia = idx[(i + idx.length - 1) % idx.length], ib = idx[i], ic = idx[(i + 1) % idx.length];
      const a = p2[ia], b = p2[ib], c = p2[ic];
      if (area2(a, b, c) <= 1e-12) continue;
      let inside = false;
      for (const j of idx) {
        if (j === ia || j === ib || j === ic) continue;
        const p = p2[j];
        if (area2(a, b, p) >= 0 && area2(b, c, p) >= 0 && area2(c, a, p) >= 0) { inside = true; break; }
      }
      if (inside) continue;
      tris.push([ia, ib, ic]);
      idx.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) throw new Error('ear clipping failed: self-intersecting or degenerate polygon');
  }
  tris.push([idx[0], idx[1], idx[2]]);
  return tris;
}

const posKey = (p) => `${p[0]},${p[1]},${p[2]}`;

// Corner normals for smooth faces: analytic ones when the primitive gave them, otherwise the
// area-weighted average of the group's faces at that point whose normals lie within the crease angle.
function smoothNormals(faces) {
  const at = new Map();
  const info = [];
  for (const f of faces) {
    if (f.smooth === undefined) { info.push(null); continue; }
    const pts = f.pts.map((p) => p.map(round5));
    let area = 0;
    for (let i = 1; i + 1 < pts.length; i++) area += Math.hypot(...cross(sub(pts[i], pts[0]), sub(pts[i + 1], pts[0])));
    const n = polygonNormal(pts);
    info.push({ pts, n, area });
    if (area < 1e-10 || f.nrm) continue;
    for (const p of pts) {
      const k = `${f.smooth}|${posKey(p)}`;
      if (!at.has(k)) at.set(k, []);
      at.get(k).push({ n, w: area });
    }
  }
  return faces.map((f, i) => {
    const fi = info[i];
    if (!fi) return null;
    if (fi.area < 1e-10) return { ...fi, skip: true };
    if (f.nrm) return { ...fi, corner: f.nrm.map((n) => normalize(n).map(round6)) };
    const cos = Math.cos(((f.crease ?? 40) * Math.PI) / 180);
    const corner = fi.pts.map((p) => {
      const s = [0, 0, 0];
      for (const g of at.get(`${f.smooth}|${posKey(p)}`)) {
        if (dot(g.n, fi.n) >= cos - 1e-9) { s[0] += g.n[0] * g.w; s[1] += g.n[1] * g.w; s[2] += g.n[2] * g.w; }
      }
      return (Math.hypot(...s) > 1e-12 ? normalize(s) : fi.n).map(round6);
    });
    return { ...fi, corner };
  });
}

// Groups faces by palette slot into indexed primitives. Flat faces own their vertices (hard edges
// whatever the importer does); smooth faces share vertices within their smoothing group.
export function toPrimitives(faces) {
  const order = [];
  const bySlot = new Map();
  const smooth = faces.some((f) => f.smooth !== undefined) ? smoothNormals(faces) : null;
  faces.forEach((f, i) => {
    if (!bySlot.has(f.slot)) { bySlot.set(f.slot, []); order.push(f.slot); }
    bySlot.get(f.slot).push(i);
  });
  return order.map((slot) => {
    const positions = [], normals = [], indices = [], colors = [];
    const weld = new Map();
    const shaded = bySlot.get(slot).some((fi) => faces[fi].col);
    const colOf = (f, k) => (f.col ? f.col[k] : [1, 1, 1]);
    for (const fi of bySlot.get(slot)) {
      const f = faces[fi];
      const sm = smooth?.[fi];
      if (sm) {
        if (sm.skip) continue;
        const ids = sm.pts.map((p, k) => {
          const key = `${f.smooth}|${posKey(p)}|${sm.corner[k].join(',')}${shaded ? `|${colOf(f, k).join(',')}` : ''}`;
          let id = weld.get(key);
          if (id === undefined) {
            id = positions.length / 3;
            weld.set(key, id);
            positions.push(...p);
            normals.push(...sm.corner[k]);
            if (shaded) colors.push(...colOf(f, k));
          }
          return id;
        });
        for (const [a, b, c] of triangulate(sm.pts)) {
          if (Math.hypot(...cross(sub(sm.pts[b], sm.pts[a]), sub(sm.pts[c], sm.pts[a]))) < 1e-10) continue;
          indices.push(ids[a], ids[b], ids[c]);
        }
        continue;
      }
      const pts = f.pts.map((p) => p.map(round5));
      const nrm = polygonNormal(pts).map(round6);
      // Skip zero-area slivers so triangle counts reflect visible geometry; a face with no area left
      // writes no vertices at all, or it would leave zero normals and possibly an empty accessor.
      const tris = triangulate(pts).filter(([a, b, c]) => Math.hypot(...cross(sub(pts[b], pts[a]), sub(pts[c], pts[a]))) >= 1e-10);
      if (!tris.length) continue;
      const base = positions.length / 3;
      pts.forEach((p, k) => { positions.push(...p); normals.push(...nrm); if (shaded) colors.push(...colOf(f, k)); });
      for (const [a, b, c] of tris) indices.push(base + a, base + b, base + c);
    }
    return {
      slot,
      positions: new Float32Array(positions),
      normals: new Float32Array(normals),
      ...(shaded ? { colors: new Float32Array(colors) } : {}),
      indices: positions.length / 3 > 65535 ? new Uint32Array(indices) : new Uint16Array(indices),
    };
  }).filter((p) => p.indices.length > 0);
}

export function bounds(prims) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const p of prims) {
    for (let i = 0; i < p.positions.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        const v = p.positions[i + k];
        if (v < min[k]) min[k] = v;
        if (v > max[k]) max[k] = v;
      }
    }
  }
  return { min, max };
}
