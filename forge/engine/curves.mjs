// Paths for sweep and the `along` modifier: optional Catmull-Rom smoothing, arc-length sampling,
// and parallel-transport frames (no sudden flips where a Frenet frame would spin).
import { sub, add, scale, dot, cross, normalize } from './math.mjs';

export function smoothPath(points, steps, closed) {
  if (!steps || steps < 2 || points.length < 3) return points.map((p) => p.slice());
  const n = points.length;
  const at = (i) => (closed ? points[(i + n) % n] : points[Math.max(0, Math.min(n - 1, i))]);
  const out = [];
  const spans = closed ? n : n - 1;
  for (let i = 0; i < spans; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    for (let s = 0; s < steps; s++) {
      const t = s / steps, t2 = t * t, t3 = t2 * t;
      out.push([0, 1, 2].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t
        + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  if (!closed) out.push(points[n - 1].slice());
  return out;
}

function tangents(pts, closed) {
  const n = pts.length;
  return pts.map((p, i) => {
    const prev = closed ? pts[(i - 1 + n) % n] : pts[Math.max(0, i - 1)];
    const next = closed ? pts[(i + 1) % n] : pts[Math.min(n - 1, i + 1)];
    return normalize(sub(next, prev));
  });
}

export function frames(pts, closed) {
  const T = tangents(pts, closed);
  const t0 = T[0];
  const ref = Math.abs(t0[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  let N = normalize(cross(cross(t0, ref), t0));
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    if (i > 0) N = normalize(sub(N, scale(T[i], dot(N, T[i]))));
    out.push({ p: pts[i], T: T[i], N, B: cross(T[i], N) });
  }
  if (closed && pts.length > 2) {
    // Spread the leftover twist along the loop so the seam closes without a kink.
    const endN = normalize(sub(N, scale(T[0], dot(N, T[0]))));
    const first = out[0];
    const twist = Math.atan2(dot(cross(endN, first.N), first.T), dot(endN, first.N));
    out.forEach((f, i) => {
      const a = (twist * i) / pts.length, c = Math.cos(a), s = Math.sin(a);
      f.N = normalize(add(scale(f.N, c), scale(f.B, s)));
      f.B = cross(f.T, f.N);
    });
  }
  return out;
}

// `count` frames spaced evenly by arc length (ends included on open paths).
export function sampleAlong(pts, count, closed) {
  const loop = closed ? [...pts, pts[0]] : pts;
  const lens = [0];
  for (let i = 1; i < loop.length; i++) lens.push(lens[i - 1] + Math.hypot(...sub(loop[i], loop[i - 1])));
  const total = lens[lens.length - 1];
  const fr = frames(pts, closed);
  const out = [];
  for (let c = 0; c < count; c++) {
    const d = closed ? (total * c) / count : count === 1 ? total / 2 : (total * c) / (count - 1);
    let i = 1;
    while (i < lens.length - 1 && lens[i] < d) i++;
    const u = (d - lens[i - 1]) / ((lens[i] - lens[i - 1]) || 1);
    const a = fr[(i - 1) % fr.length], b = fr[i % fr.length];
    const T = normalize(add(scale(a.T, 1 - u), scale(b.T, u)));
    const N = normalize(sub(add(scale(a.N, 1 - u), scale(b.N, u)), scale(T, dot(add(scale(a.N, 1 - u), scale(b.N, u)), T))));
    out.push({ p: add(scale(loop[i - 1], 1 - u), scale(loop[i], u)), T, N, B: cross(T, N) });
  }
  return out;
}
