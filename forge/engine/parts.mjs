import {
  identity, multiply, translation, rotationEuler, rotationAxis, mirror,
  polygonNormal, sub, dot, add, scale,
} from './math.mjs';
import { transformFaces } from './mesh.mjs';
import { smoothPath, frames, sampleAlong } from './curves.mjs';

function centroid(pts) {
  const c = [0, 0, 0];
  for (const p of pts) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; }
  return c.map((v) => v / pts.length);
}

// For convex solids: flip any face whose normal points toward the interior point.
function outward(pts, interior) {
  return dot(polygonNormal(pts), sub(centroid(pts), interior)) < 0 ? pts.slice().reverse() : pts;
}

const O = [0, 0, 0];
const SIGNS = [1, -1];

function box([w, h, d]) {
  return bevelBox([w, h, d], 0);
}

function bevelBox(size, b, weighted = false) {
  const h = size.map((s) => s / 2);
  const faces = [];
  if (b <= 0) {
    for (let a = 0; a < 3; a++) {
      const a1 = (a + 1) % 3, a2 = (a + 2) % 3;
      for (const sa of SIGNS) {
        const pts = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([s1, s2]) => {
          const p = [0, 0, 0];
          p[a] = sa * h[a]; p[a1] = s1 * h[a1]; p[a2] = s2 * h[a2];
          return p;
        });
        faces.push(outward(pts, O));
      }
    }
    return faces;
  }
  // P(s, a): corner s with axis a at full extent and the other two inset by the bevel.
  const P = (s, a) => s.map((sk, k) => sk * (k === a ? h[k] : h[k] - b));
  const axisN = (s, a) => { const n = [0, 0, 0]; n[a] = s[a]; return n; };
  // Weighted normals: every chamfer corner takes the normal of the big face whose plane it lies on, so the
  // big faces stay flat and the chamfer blends between them (the soft edge highlight of KayKit-style kits).
  const push = (pts, nrm, edge) => {
    if (!weighted) { faces.push(outward(pts, O)); return; }
    const flip = dot(polygonNormal(pts), sub(centroid(pts), O)) < 0;
    faces.push({ pts: flip ? pts.slice().reverse() : pts, nrm: flip ? nrm.slice().reverse() : nrm, wn: true, ...(edge ? { edge: true } : {}) });
  };
  for (let a = 0; a < 3; a++) {
    const a1 = (a + 1) % 3, a2 = (a + 2) % 3;
    for (const sa of SIGNS) {
      const ss = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([s1, s2]) => {
        const s = [0, 0, 0];
        s[a] = sa; s[a1] = s1; s[a2] = s2;
        return s;
      });
      push(ss.map((s) => P(s, a)), ss.map((s) => axisN(s, a)), false);
    }
  }
  for (let a = 0; a < 3; a++) {
    const a2 = (a + 1) % 3, c = (a + 2) % 3;
    for (const sa of SIGNS) for (const sb of SIGNS) {
      const s = (sc) => { const v = [0, 0, 0]; v[a] = sa; v[a2] = sb; v[c] = sc; return v; };
      push([P(s(-1), a), P(s(-1), a2), P(s(1), a2), P(s(1), a)],
        [axisN(s(-1), a), axisN(s(-1), a2), axisN(s(1), a2), axisN(s(1), a)], true);
    }
  }
  for (const sx of SIGNS) for (const sy of SIGNS) for (const sz of SIGNS) {
    const s = [sx, sy, sz];
    push([P(s, 0), P(s, 1), P(s, 2)], [axisN(s, 0), axisN(s, 1), axisN(s, 2)], true);
  }
  return faces;
}

const AXIS_FROM_Y = { y: identity(), x: rotationAxis('z', -90), z: rotationAxis('x', 90) };
const AXIS_FROM_Z = { z: identity(), y: rotationAxis('x', -90), x: rotationAxis('y', 90) };

function cylinder(radius, height, segments, axis) {
  const ring = (y) => Array.from({ length: segments }, (_, i) => {
    const t = (2 * Math.PI * i) / segments;
    return [radius * Math.cos(t), y, radius * Math.sin(t)];
  });
  const lo = ring(-height / 2), hi = ring(height / 2);
  const faces = [outward(lo, O), outward(hi, O)];
  for (let i = 0; i < segments; i++) {
    const j = (i + 1) % segments;
    faces.push(outward([lo[i], lo[j], hi[j], hi[i]], O));
  }
  return withSlot(transformFaces(withSlot(faces), AXIS_FROM_Y[axis]));
}

function torus(radius, tube, segments, tubeSegments, axis) {
  const pt = (i, j) => {
    const t = (2 * Math.PI * i) / segments, f = (2 * Math.PI * j) / tubeSegments;
    const r = radius + tube * Math.cos(f);
    return [r * Math.cos(t), r * Math.sin(t), tube * Math.sin(f)];
  };
  const faces = [];
  for (let i = 0; i < segments; i++) {
    const tm = (2 * Math.PI * (i + 0.5)) / segments;
    const tubeCentre = [radius * Math.cos(tm), radius * Math.sin(tm), 0];
    for (let j = 0; j < tubeSegments; j++) {
      faces.push(outward([pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)], tubeCentre));
    }
  }
  return withSlot(transformFaces(withSlot(faces), AXIS_FROM_Z[axis]));
}

function extrude(profile, depth) {
  let area = 0;
  for (let i = 0; i < profile.length; i++) {
    const a = profile[i], b = profile[(i + 1) % profile.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  const p = area < 0 ? profile.slice().reverse() : profile;
  const zf = depth / 2, zb = -depth / 2;
  const faces = [p.map(([x, y]) => [x, y, zf]), p.map(([x, y]) => [x, y, zb]).reverse()];
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    faces.push([[a[0], a[1], zb], [b[0], b[1], zb], [b[0], b[1], zf], [a[0], a[1], zf]]);
  }
  return faces;
}


// Box with every edge and corner rounded by `r` in `n` steps: a UV sphere split into octants and
// pushed out to the inner box's corners, so the flat sides stay exactly flat. Normals are analytic.
function roundBox(size, r, n) {
  const e = size.map((s) => Math.max(0, s / 2 - r));
  const cols = [], rows = [];
  for (let q = 0; q < 4; q++) {
    const mid = (q * 90 + 45) * Math.PI / 180;
    for (let i = 0; i <= n; i++) cols.push({ phi: (q * 90 + (90 * i) / n) * Math.PI / 180, sx: Math.sign(Math.cos(mid)), sz: Math.sign(Math.sin(mid)) });
  }
  for (let i = 0; i <= n; i++) rows.push({ th: (90 - (90 * i) / n) * Math.PI / 180, sy: 1 });
  for (let i = 0; i <= n; i++) rows.push({ th: (-90 * i) / n * Math.PI / 180, sy: -1 });
  const P = (ri, ci) => {
    const { th, sy } = rows[ri], { phi, sx, sz } = cols[ci % cols.length];
    const d = [Math.cos(th) * Math.cos(phi), Math.sin(th), Math.cos(th) * Math.sin(phi)];
    return { p: [sx * e[0] + r * d[0], sy * e[1] + r * d[1], sz * e[2] + r * d[2]], n: d };
  };
  const faces = [];
  const push = (vs) => {
    const pts = vs.map((v) => v.p);
    const f = { pts, nrm: vs.map((v) => v.n) };
    if (dot(polygonNormal(pts), sub(centroid(pts), O)) < 0) { f.pts = pts.slice().reverse(); f.nrm = f.nrm.slice().reverse(); }
    faces.push(f);
  };
  for (let ri = 0; ri + 1 < rows.length; ri++) {
    for (let ci = 0; ci < cols.length; ci++) push([P(ri, ci), P(ri, ci + 1), P(ri + 1, ci + 1), P(ri + 1, ci)]);
  }
  const cap = (ri) => push([0, 1, 2, 3].map((q) => P(ri, q * (n + 1))));
  cap(0);
  cap(rows.length - 1);
  return faces;
}

// Revolves an (r, y) outline about Y. Walk the outline so the outside is on your right
// (bottom centre outward, up the side, back in at the top); r = 0 points close the poles.
function lathe(profile, segments, closed) {
  const faces = [];
  const ang = (i) => (2 * Math.PI * i) / segments;
  const P = ([r, y], i) => [r * Math.cos(ang(i)), y, r * Math.sin(ang(i))];
  const spans = closed ? profile.length : profile.length - 1;
  for (let k = 0; k < spans; k++) {
    const a = profile[k], b = profile[(k + 1) % profile.length];
    if (a[0] === 0 && b[0] === 0) continue;
    const dr = b[0] - a[0], dy = b[1] - a[1];
    for (let i = 0; i < segments; i++) {
      const pts = [P(a, i), P(a, i + 1), P(b, i + 1), P(b, i)];
      const tm = ang(i + 0.5);
      const want = [dy * Math.cos(tm), -dr, dy * Math.sin(tm)];
      faces.push(dot(polygonNormal(pts), want) < 0 ? pts.reverse() : pts);
    }
  }
  return faces;
}

function roundedCylinderProfile(radius, height, b, n) {
  const h = height / 2, out = [[0, -h]];
  for (let i = 0; i <= n; i++) {
    const t = (-Math.PI / 2) + (Math.PI / 2) * (i / n);
    out.push([radius - b + b * Math.cos(t), -h + b + b * Math.sin(t)]);
  }
  for (let i = 0; i <= n; i++) {
    const t = (Math.PI / 2) * (i / n);
    out.push([radius - b + b * Math.cos(t), h - b + b * Math.sin(t)]);
  }
  out.push([0, h]);
  return out;
}

const circle = (r, n) => Array.from({ length: n }, (_, i) => [r * Math.cos((2 * Math.PI * i) / n), r * Math.sin((2 * Math.PI * i) / n)]);

function ccw(profile) {
  let area = 0;
  for (let i = 0; i < profile.length; i++) {
    const a = profile[i], b = profile[(i + 1) % profile.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  return area < 0 ? profile.slice().reverse() : profile;
}

// A closed cross-section (circle or profile) carried along a 3D path; open paths get end caps.
function sweep(path, section, closed, caps) {
  const fr = frames(path, closed);
  const sec = ccw(section);
  const rings = fr.map(({ p, N, B }) => sec.map(([x, y]) => add(p, add(scale(N, x), scale(B, y)))));
  const faces = [];
  const spans = closed ? rings.length : rings.length - 1;
  for (let k = 0; k < spans; k++) {
    const A = rings[k], Bn = rings[(k + 1) % rings.length];
    for (let j = 0; j < sec.length; j++) {
      const j1 = (j + 1) % sec.length;
      faces.push([A[j], A[j1], Bn[j1], Bn[j]]);
    }
  }
  if (!closed && caps) {
    faces.push(rings[0].slice().reverse());
    faces.push(rings[rings.length - 1].slice());
  }
  return faces;
}

function decal([w, h], z, shape, segments, radii) {
  // A blob is a star-shaped outline (one radius per evenly spaced angle) for marks that must not read as a regular
  // shape; the face is ear-clipped, so concave dents are fine.
  if (shape === 'blob') return [radii.map((r, k) => { const t = (2 * Math.PI * k) / radii.length; return [Math.cos(t) * r * w / 2, Math.sin(t) * r * h / 2, z]; })];
  if (shape === 'circle') return [circle(1, segments).map(([x, y]) => [x * w / 2, y * h / 2, z])];
  return [[[-w / 2, -h / 2, z], [w / 2, -h / 2, z], [w / 2, h / 2, z], [-w / 2, h / 2, z]]];
}

const SEGMENTS = {
  0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd',
  6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg', '-': 'g',
};

// Seven-segment glyphs as flat strips: readable at prop scale with no font files.
function digits(text, height, stroke, z) {
  const W = 0.55 * height, gap = 0.35 * W, s = stroke, H = height;
  const total = text.length * W + (text.length - 1) * gap;
  const faces = [];
  [...text].forEach((ch, n) => {
    const cx = -total / 2 + W / 2 + n * (W + gap);
    const seg = {
      a: [0, H / 2 - s / 2, W, s], d: [0, -H / 2 + s / 2, W, s], g: [0, 0, W, s],
      f: [-W / 2 + s / 2, H / 4, s, H / 2], b: [W / 2 - s / 2, H / 4, s, H / 2],
      e: [-W / 2 + s / 2, -H / 4, s, H / 2], c: [W / 2 - s / 2, -H / 4, s, H / 2],
    };
    for (const k of SEGMENTS[ch]) {
      // A right-aligned "1" merges with its neighbour into an "H"; centre it instead.
      const [x0, y, w, h] = seg[k];
      const x = ch === '1' ? 0 : x0;
      faces.push([[cx + x - w / 2, y - h / 2, z], [cx + x + w / 2, y - h / 2, z], [cx + x + w / 2, y + h / 2, z], [cx + x - w / 2, y + h / 2, z]]);
    }
  });
  return faces;
}

const withSlot = (faces, slot) => faces.map((f) => (Array.isArray(f) ? { slot, pts: f } : { ...f, slot: slot ?? f.slot }));

// Detail multiplies every segment count; at 1 (the default) output is unchanged.
const segs = (n, ctx, max = 256) => Math.min(max, Math.round(n * ctx.mult));

function primitiveFaces(part, slot, style, ctx) {
  const seg = segs(part.segments ?? style.segments, ctx);
  const decalZ = style.decalOffset * (1 + (part.layer ?? 0));
  const bseg = part.bevelSegments ?? 1;
  switch (part.type) {
    case 'box': {
      // Style auto-bevel: every box gets a chamfer scaled to its smallest side, unless the part says bevel 0
      // or the chamfer would be too small to see.
      const ab = style.autoBevel;
      if (!ab || part.bevel === 0) return withSlot(box(part.size), slot);
      const b = part.bevel ?? Math.min(ab.max, ab.ratio * Math.min(...part.size));
      if (b < ab.min) return withSlot(box(part.size), slot);
      return withSlot(bevelBox(part.size, b, style.bevelNormals === 'weighted'), slot);
    }
    case 'bevelBox': {
      const b = part.bevel ?? style.bevel;
      if (bseg > 1 && b > 0) return withSlot(roundBox(part.size, b, segs(bseg, ctx, 32)), slot);
      return withSlot(bevelBox(part.size, b, style.bevelNormals === 'weighted'), slot);
    }
    case 'cylinder':
      if (part.bevel) {
        const prof = roundedCylinderProfile(part.radius, part.height, part.bevel, segs(bseg, ctx, 32));
        return withSlot(transformFaces(withSlot(lathe(prof, seg, false)), AXIS_FROM_Y[part.axis ?? 'y']), slot);
      }
      return withSlot(cylinder(part.radius, part.height, seg, part.axis ?? 'y'), slot);
    case 'torus': return withSlot(torus(part.radius, part.tube, seg, segs(part.tubeSegments ?? 4, ctx, 128), part.axis ?? 'z'), slot);
    case 'extrude': return withSlot(extrude(part.profile, part.depth), slot);
    case 'lathe':
      return withSlot(transformFaces(withSlot(lathe(part.profile, seg, part.closed ?? false)), AXIS_FROM_Y[part.axis ?? 'y']), slot);
    case 'sweep': {
      const closed = part.closed ?? false;
      const path = smoothPath(part.path, part.pathSegments ? segs(part.pathSegments, ctx, 64) : 0, closed);
      if (!part.profile && !part.radius) throw new Error(`sweep ${part.name ?? ''} needs radius or profile`);
      const section = part.profile ?? circle(part.radius, seg);
      return withSlot(sweep(path, section, closed, part.caps ?? true), slot);
    }
    case 'decal':
      if (part.shape === 'blob' && !(part.radii?.length >= 5)) throw new Error(`decal ${part.name ?? ''}: a blob needs at least 5 radii`);
      return withSlot(decal(part.size, decalZ, part.shape, seg, part.radii), slot);
    case 'digits': return withSlot(digits(part.text, part.height, part.stroke ?? part.height * 0.16, decalZ), slot);
    case 'bolt':
      return withSlot(cylinder(part.radius, part.length, segs(part.segments ?? 6, ctx), part.axis ?? 'z'), slot);
    case 'handle': {
      // Grip runs along the part's local Y and stands off the mount surface along +Z.
      const L = part.length, t = part.thickness ?? 0.025, so = part.standoff ?? 0.04;
      if (part.rounded) {
        // One round bar with arc bends; the bend radius stays above the bar radius so the tube never folds.
        const r = t / 2, y = L / 2 - r, rb = Math.max(r * 1.3, Math.min(so * 0.6, L / 4));
        const n = segs(3, ctx, 16), path = [[0, y, 0]];
        const arc = (cy, cz, a0) => {
          for (let i = 0; i <= n; i++) {
            const a = ((a0 + (90 * i) / n) * Math.PI) / 180;
            path.push([0, cy + rb * Math.cos(a), cz + rb * Math.sin(a)]);
          }
        };
        arc(y - rb, so - rb, 0);
        arc(-y + rb, so - rb, 90);
        path.push([0, -y, 0]);
        return withSlot(sweep(path, circle(r, seg), false, true), slot);
      }
      return withSlot([
        ...transformFaces(withSlot(box([t, L, t])), translation([0, 0, so])),
        ...transformFaces(withSlot(box([t, t, so])), translation([0, L / 2 - t / 2, so / 2])),
        ...transformFaces(withSlot(box([t, t, so])), translation([0, -L / 2 + t / 2, so / 2])),
      ], slot);
    }
    default: throw new Error(`unknown part type: ${part.type}`);
  }
}

function alongMatrices(along, ctx) {
  const closed = along.closed ?? false;
  const path = smoothPath(along.path, along.pathSegments ? segs(along.pathSegments, ctx, 64) : 0, closed);
  return sampleAlong(path, along.count, closed).map(({ p, T, N, B }) => (along.align === false
    ? translation(p)
    // Local X -> path normal, Y -> binormal, Z -> tangent: a ring with axis z threads onto the path.
    : [N[0], N[1], N[2], 0, B[0], B[1], B[2], 0, T[0], T[1], T[2], 0, p[0], p[1], p[2], 1]));
}

// Returns faces in the parent's space: own transform, then repeat/radial/along copies, then mirror copies.
// Chunky style (art round 3, owner's KayKit-style switch): small parts that read as noise at game zoom are left out,
// and thin panels get a minimum thickness across X and Z. Signal, glowing and cut-keep slots always stay, since the readability
// contract depends on them.
function chunkExtent(part) {
  if (part.type === 'box' || part.type === 'bevelBox') return part.size;
  if (part.type === 'cylinder') return [2 * part.radius, part.height, 2 * part.radius];
  if (part.type === 'torus') return [2 * (part.radius + part.tube), 2 * part.tube, 2 * (part.radius + part.tube)];
  return null;
}
function chunkDrops(part, slot, chunk, ctx) {
  if (!chunk.dropBelow || !slot || slot.startsWith('sig.') || ctx.keepSlots?.has(slot)) return false;
  const e = chunkExtent(part);
  return !!e && Math.max(...e) < chunk.dropBelow;
}
function chunkThicken(part, chunk) {
  if (!chunk.minThickness || (part.type !== 'box' && part.type !== 'bevelBox')) return part;
  const lo = chunk.thinFrom ?? 0;
  // Only across X and Z: a part resting on the floor or a shelf would sink if it grew in height.
  const thin = (v, k) => k !== 1 && v >= lo && v < chunk.minThickness;
  if (!part.size.some(thin)) return part;
  return { ...part, size: part.size.map((v, k) => (thin(v, k) ? chunk.minThickness : v)) };
}

// Thickening must not swallow a decal printed on the part's face (locker vents, reader LEDs): a box with a
// sibling decal inside its grown size keeps its own size.
export function chunkGuard(parts, style) {
  if (!style.chunk?.minThickness) return parts;
  const decals = parts.filter((p) => p.type === 'decal');
  if (!decals.length) return parts;
  const grown = (b) => chunkThicken(b, style.chunk).size;
  return parts.map((b) => {
    if ((b.type !== 'box' && b.type !== 'bevelBox') || b.chunk === false) return b;
    const g = grown(b);
    if (g.every((v, k) => v === b.size[k])) return b;
    const at = b.at ?? [0, 0, 0];
    const hit = decals.some((d) => [0, 1, 2].every((k) => Math.abs((d.at ?? [0, 0, 0])[k] - at[k]) <= g[k] / 2 + 0.001));
    return hit ? { ...b, chunk: false } : b;
  });
}

export function buildPart(part, parentSlot, style, ctx = { mult: 1, nextGroup: 0 }, parentShading = 'flat') {
  const slot = part.slot ?? parentSlot;
  const shading = part.shading ?? parentShading;
  if (part.pivot) {
    // A pivot group becomes its own glTF node; ancestors only move its placement, never its mesh.
    if (part.type !== 'group') throw new Error(`pivot "${part.pivot}" must be on a group`);
    for (const k of ['repeat', 'radial', 'along', 'mirror']) {
      if (part[k]) throw new Error(`pivot "${part.pivot}": ${k} would copy a node; write the copies as separate pivot groups`);
    }
    const faces = chunkGuard(part.parts, style).flatMap((p) => buildPart(p, slot, style, ctx, shading));
    return [{ node: part.pivot, faces, outer: identity(), at: part.at ?? [0, 0, 0], rot: part.rot ?? [0, 0, 0] }];
  }
  if (style.chunk && part.type !== 'group' && part.chunk !== false) {
    if (chunkDrops(part, slot, style.chunk, ctx)) return [];
    part = chunkThicken(part, style.chunk);
  }
  let local = part.type === 'group'
    ? chunkGuard(part.parts, style).flatMap((p) => buildPart(p, slot, style, ctx, shading))
    : primitiveFaces(part, slot, style, ctx);
  if (!slot && part.type !== 'group') throw new Error(`part ${part.name ?? part.type} has no palette slot`);
  // Solid id: a cut-away build closes each cut solid with its own cap outline.
  if (part.type !== 'group' && part.type !== 'decal' && part.type !== 'digits') {
    const sid = String(ctx.nextSolid = (ctx.nextSolid ?? 0) + 1);
    local = local.map((f) => ({ ...f, solid: f.solid ? `${sid}.${f.solid}` : sid }));
  }
  if (shading === 'smooth' && part.type !== 'group') {
    const id = String(ctx.nextGroup++);
    const crease = part.creaseDeg ?? style.creaseDeg ?? 40;
    local = local.map((f) => ({ ...f, smooth: id, crease }));
  } else if (part.type !== 'group' && local.some((f) => f.wn)) {
    const id = `w${ctx.nextGroup++}`;
    local = local.map((f) => (f.wn ? { ...f, smooth: id, crease: 180 } : f));
  }
  if (part.stub) local = local.map((f) => (f.node ? f : { ...f, stub: true }));
  const own = multiply(translation(part.at ?? [0, 0, 0]), rotationEuler(part.rot ?? [0, 0, 0]));
  let copies = [own];
  if (part.repeat) {
    const { count, step } = part.repeat;
    copies = Array.from({ length: count }, (_, i) => multiply(translation(step.map((s) => s * i)), own));
  }
  if (part.radial) {
    const { count, axis = 'z', center = [0, 0, 0], startDeg = 0 } = part.radial;
    copies = copies.flatMap((m) => Array.from({ length: count }, (_, i) => multiply(
      translation(center),
      multiply(rotationAxis(axis, startDeg + (360 * i) / count), multiply(translation(center.map((v) => -v)), m)),
    )));
  }
  if (part.along) {
    const placed = alongMatrices(part.along, ctx);
    copies = copies.flatMap((m) => placed.map((a) => multiply(a, m)));
  }
  if (part.mirror) copies = [...copies, ...copies.map((m) => multiply(mirror(part.mirror), m))];
  return copies.flatMap((m, i) => {
    const t = transformFaces(local, m);
    // Copies are separate smoothing groups, so touching copies keep a hard seam between them.
    if (copies.length > 1) for (const f of t) { if (f.smooth !== undefined) f.smooth += `.${i}`; if (f.solid !== undefined) f.solid += `:${i}`; }
    return t;
  });
}
