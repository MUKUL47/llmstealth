// Build-time checks. `preflight` runs on the spec before any geometry is made (part by part, so every
// message names the part); `checkFit` runs on the built entry. Both return error strings; callers throw.
import { buildPart } from './parts.mjs';
import { cross, sub, dot, polygonNormal, round5, rotationEuler, transformPoint } from './math.mjs';

// No style or spec can raise this: it keeps a 1 KB spec from emitting a million triangles.
export const MAX_TRIANGLES = 200000;
// Use spots stand up to a tile in front of the asset, so the side margin is wider than the vertical one.
export const SOCKET_MARGIN = { side: 1, up: 0.25 };
const EPS = 0.001;

// Fields that only mean something on some part types (common fields such as at, rot, slot, repeat,
// radial, mirror, along, shading and pivot are allowed everywhere the schema allows them).
const TYPE_FIELDS = {
  group: ['parts'],
  box: ['size', 'bevel'],
  bevelBox: ['size', 'bevel', 'bevelSegments'],
  cylinder: ['radius', 'height', 'axis', 'segments', 'bevel', 'bevelSegments', 'creaseDeg'],
  torus: ['radius', 'tube', 'axis', 'segments', 'tubeSegments', 'creaseDeg'],
  extrude: ['profile', 'depth', 'creaseDeg'],
  lathe: ['profile', 'segments', 'axis', 'closed', 'creaseDeg'],
  sweep: ['path', 'radius', 'profile', 'segments', 'pathSegments', 'closed', 'caps', 'creaseDeg'],
  decal: ['size', 'layer', 'shape', 'segments', 'radii'],
  digits: ['text', 'height', 'stroke', 'layer'],
  bolt: ['radius', 'length', 'axis', 'segments', 'creaseDeg'],
  handle: ['length', 'thickness', 'standoff', 'rounded', 'segments', 'creaseDeg'],
};
for (const t of ['bevelBox', 'box']) TYPE_FIELDS[t].push('creaseDeg');
const SPECIFIC = new Set(Object.values(TYPE_FIELDS).flat());
const HINT = { bevel: 'use bevelBox, or a cylinder with bevel', size: 'use radius/height', radius: 'use size' };

const label = (path, p) => `${path}${p.name ? ` "${p.name}"` : ''} (${p.type})`;

function copiesOf(p) {
  return (p.repeat?.count ?? 1) * (p.radial?.count ?? 1) * (p.along?.count ?? 1) * (p.mirror ? 2 : 1);
}

function dupPoints(list, closed) {
  const out = [];
  for (let i = 0; i < list.length; i++) {
    if (!closed && i === list.length - 1) break;
    const a = list[i], b = list[(i + 1) % list.length];
    if (a.every((v, k) => Math.abs(v - b[k]) < 1e-9)) out.push(i);
  }
  return out;
}

// Signed volume (divergence theorem) and watertightness of one part's faces, in the part's own frame.
function solidity(faces) {
  let volume = 0, area = 0, flux = 0, absFlux = 0, flatFaces = 0;
  const edges = new Map();
  const key = (p) => p.map(round5).join(',');
  const all = faces.flatMap((f) => f.pts);
  const c = [0, 1, 2].map((k) => all.reduce((s, p) => s + p[k], 0) / (all.length || 1));
  for (const f of faces) {
    const pts = f.pts;
    let fa = [0, 0, 0];
    for (let i = 1; i + 1 < pts.length; i++) {
      const cr = cross(sub(pts[i], pts[0]), sub(pts[i + 1], pts[0]));
      fa = [fa[0] + cr[0], fa[1] + cr[1], fa[2] + cr[2]];
      volume += dot(sub(pts[0], c), cr) / 6;
    }
    const a = Math.hypot(...fa) / 2;
    area += a;
    if (a < 1e-12) flatFaces++;
    if (a > 0) {
      const fc = [0, 1, 2].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length);
      const fl = dot(polygonNormal(pts), sub(fc, c)) * a;
      flux += fl;
      absFlux += Math.abs(fl);
    }
    for (let i = 0; i < pts.length; i++) {
      const ka = key(pts[i]), kb = key(pts[(i + 1) % pts.length]);
      if (ka === kb) continue;
      edges.set(`${ka}>${kb}`, (edges.get(`${ka}>${kb}`) ?? 0) + 1);
    }
  }
  let closed = edges.size > 0;
  for (const [k, n] of edges) {
    const [a, b] = k.split('>');
    if (n !== 1 || edges.get(`${b}>${a}`) !== 1) { closed = false; break; }
  }
  return { volume, area, flux, absFlux, closed, flatFaces };
}

// Primitives whose every face has area when their sizes are positive.
const SOLID = new Set(['box', 'bevelBox', 'cylinder', 'torus', 'bolt', 'handle', 'extrude']);

const BARE = ['at', 'rot', 'repeat', 'radial', 'along', 'mirror', 'pivot'];

export function preflight(spec, style) {
  const errors = [];
  const ctx = { mult: { low: 1, medium: 2, high: 3 }[spec.detail ?? 'low'], nextGroup: 0 };
  let estimate = 0;
  const walk = (parts, path, mult, slot, shading) => {
    parts.forEach((p, i) => {
      const at = `${path}[${i}]`;
      const where = label(at, p);
      const m = mult * copiesOf(p);
      for (const k of Object.keys(p)) {
        if (SPECIFIC.has(k) && !TYPE_FIELDS[p.type]?.includes(k)) {
          errors.push(`${where}: field "${k}" has no effect on ${p.type}${HINT[k] ? `; ${HINT[k]}` : ''}`);
        }
      }
      for (const k of ['profile', 'path']) {
        if (!Array.isArray(p[k])) continue;
        const closedList = k === 'profile' ? p.type !== 'lathe' || p.closed : p.closed;
        const d = dupPoints(p[k], closedList);
        if (d.length) errors.push(`${where}: ${k}[${d[0]}] repeats the next point; remove the duplicate`);
      }
      if (p.type === 'extrude' && Array.isArray(p.profile)) {
        const x = selfCrossing(p.profile);
        if (x) errors.push(`${where}: profile edges ${x[0]} and ${x[1]} cross (a bowtie); reorder the points`);
      }
      const s = p.slot ?? slot, sh = p.shading ?? shading;
      if (p.type === 'group') { walk(p.parts, `${at}.parts`, m, s, sh); return; }
      const bare = Object.fromEntries(Object.entries(p).filter(([k]) => !BARE.includes(k)));
      let faces;
      try {
        faces = buildPart(bare, s ?? '_', style, { ...ctx }, sh);
      } catch (e) {
        errors.push(`${where}: ${e.message}`);
        return;
      }
      // The chunky style leaves small parts out; nothing to check.
      if (!faces.length && style.chunk) return;
      const tris = faces.reduce((n, f) => n + Math.max(0, f.pts.length - 2), 0);
      estimate += tris * m;
      const { volume, area, flux, absFlux, closed, flatFaces } = solidity(faces);
      const scale = Math.max(area, 1e-12) ** 1.5;
      if (area < 1e-8) errors.push(`${where}: zero size (surface area ${area.toExponential(1)} m²)`);
      else if (closed && volume < -1e-6 * scale) errors.push(`${where}: inside out (signed volume ${volume.toExponential(2)} m³); reverse the profile or path order`);
      else if (closed && Math.abs(volume) <= 1e-6 * scale) errors.push(`${where}: degenerate solid (zero volume); a size or radius is 0`);
      else if (SOLID.has(p.type) && Math.abs(volume) <= 1e-6 * scale) errors.push(`${where}: degenerate (zero volume, ${flatFaces} faces with zero area); a size, radius or depth is 0`);
      else if (!closed && !['decal', 'digits'].includes(p.type) && flux < -0.5 * absFlux) {
        errors.push(`${where}: faces point inward (open part, normals face its centre); reverse the profile or path order`);
      }
    });
  };
  walk(spec.parts, '$.parts', 1, undefined, spec.shading);
  if (estimate > MAX_TRIANGLES) errors.unshift(`about ${estimate} triangles before building: over the hard ceiling of ${MAX_TRIANGLES}`);
  return errors;
}

// Footprint, fill, budgets and sockets: the asset must fit where the game places it.
export function checkFit(spec, entry, style) {
  const errors = [];
  const fp = spec.footprint, { min, max } = entry.bounds;
  const t = entry.triangles;
  if (t > spec.budget.triangles) errors.push(`${t} triangles over budget.triangles ${spec.budget.triangles}`);
  if (t > MAX_TRIANGLES) errors.push(`${t} triangles over the hard ceiling ${MAX_TRIANGLES}`);
  const cap = spec.class ? style.budgets?.[spec.class] : undefined;
  if (spec.class && cap === undefined) errors.push(`style ${style.name} has no budget for class "${spec.class}"`);
  if (cap !== undefined && spec.budget.triangles > cap) errors.push(`budget.triangles ${spec.budget.triangles} over the ${spec.class} cap ${cap} in style ${style.name}`);
  // Floor kit lies under the floor surface (conventions.floorTop = 0), so pickups and floor decals on y = 0 show.
  const floor = (spec.tags ?? []).includes('floor');
  if (floor && (min[1] < -fp.h - EPS || max[1] > 0.005)) errors.push(`floor kit spans y ${min[1]}..${max[1]}; its slab must end at y = 0 (decals up to 0.005)`);
  if (!floor && min[1] < -EPS) errors.push(`mesh dips ${min[1]} m below the floor`);
  if (!floor && max[1] > fp.h + EPS) errors.push(`height ${max[1]} m over footprint h ${fp.h}`);
  if (min[0] < -fp.w / 2 - EPS || max[0] > fp.w / 2 + EPS) errors.push(`x ${min[0]}..${max[0]} outside footprint w ${fp.w}`);
  if (min[2] < -fp.d / 2 - EPS || max[2] > fp.d / 2 + EPS) errors.push(`z ${min[2]}..${max[2]} outside footprint d ${fp.d}`);
  const fill = fp.fill ?? 0.7;
  for (const [k, i, size] of [['w', 0, fp.w], ['h', 1, fp.h], ['d', 2, fp.d]]) {
    if (max[i] - min[i] < fill * size - EPS) errors.push(`${k} extent ${round5(max[i] - min[i])} m fills under ${fill} of ${size}`);
  }
  const names = new Set();
  for (const s of spec.sockets ?? []) {
    if (names.has(s.name)) errors.push(`socket "${s.name}" declared twice`);
    names.add(s.name);
    const [x, y, z] = s.at, { side, up } = SOCKET_MARGIN;
    const outside = Math.abs(x) > fp.w / 2 + side || Math.abs(z) > fp.d / 2 + side || y < -up || y > fp.h + up;
    if (outside && !s.note) errors.push(`socket "${s.name}" at [${s.at}] is outside the footprint plus ${side} m to the side or ${up} m up/down; move it or add a "note" saying why`);
  }
  return errors;
}

const COLLIDER_MARGIN = 0.25;
const qrot = (q, v) => {
  const [x, y, z, w] = q;
  const t = [2 * (y * v[2] - z * v[1]), 2 * (z * v[0] - x * v[2]), 2 * (x * v[1] - y * v[0])];
  return [v[0] + w * t[0] + (y * t[2] - z * t[1]), v[1] + w * t[1] + (z * t[0] - x * t[2]), v[2] + w * t[2] + (x * t[1] - y * t[0])];
};

// References the readability and collision contract makes to other things: VFX ids, other assets, pivot
// nodes. `refs` = { assetIds, vfxIds } from the spec folders, so the result does not depend on build order.
export function checkContract(spec, entry, refs) {
  const errors = [];
  const standIn = spec.iso?.standIn;
  if (standIn && !refs.vfxIds.has(standIn)) errors.push(`iso.standIn "${standIn}" is not an effect in vfx/`);
  const stub = spec.iso?.stub;
  if (stub && (stub === spec.id || !refs.assetIds.has(stub))) errors.push(`iso.stub "${stub}" is not another asset in specs/`);
  const proxy = spec.proxy?.id;
  if (proxy === spec.id) errors.push(`proxy.id "${proxy}" is the asset itself`);
  else if (proxy && !refs.assetIds.has(proxy)) errors.push(`proxy.id "${proxy}" is not an asset in specs/`);
  for (const [state, swaps] of Object.entries(spec.materialStates ?? {})) {
    for (const [from, to] of Object.entries(swaps)) if (from === to) errors.push(`materialStates.${state} swaps "${from}" for itself`);
  }
  // Colliders ride on the root or a pivot; cut-away upper nodes are visual only.
  const cutNodes = new Set(entry.cut?.nodes ?? []);
  const nodes = new Map((entry.nodes ?? []).filter((n) => !cutNodes.has(n.name)).map((n) => [n.name, n]));
  const fp = spec.footprint;
  for (const [i, c] of (spec.colliders ?? []).entries()) {
    const where = `colliders[${i}]${c.name ? ` "${c.name}"` : ''}`;
    const node = c.node ?? 'root';
    if (node !== 'root' && !nodes.has(node)) { errors.push(`${where}: node "${node}" is not the root or a pivot (have: root, ${[...nodes.keys()].join(', ')})`); continue; }
    const half = c.shape === 'box' ? (c.size ?? [0, 0, 0]).map((v) => v / 2)
      : c.shape === 'sphere' ? [c.radius, c.radius, c.radius] : [c.radius, (c.height ?? 0) / 2, c.radius];
    const local = rotationEuler(c.rot ?? [0, 0, 0]);
    let corners = [];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      corners.push(transformPoint(local, [sx * half[0], sy * half[1], sz * half[2]]).map((v, k) => v + (c.at ?? [0, 0, 0])[k]));
    }
    // Up the pivot chain in the rest pose (the state written in the file).
    for (let n = nodes.get(node); n; n = n.parent ? nodes.get(n.parent) : null) {
      corners = corners.map((p) => qrot(n.rotation ?? [0, 0, 0, 1], p).map((v, k) => v + (n.translation ?? [0, 0, 0])[k]));
    }
    const lo = [0, 1, 2].map((k) => Math.min(...corners.map((p) => p[k]))), hi = [0, 1, 2].map((k) => Math.max(...corners.map((p) => p[k])));
    const m = COLLIDER_MARGIN;
    if (lo[0] < -fp.w / 2 - m || hi[0] > fp.w / 2 + m || lo[2] < -fp.d / 2 - m || hi[2] > fp.d / 2 + m || lo[1] < -m || hi[1] > fp.h + m) {
      errors.push(`${where}: spans [${lo.map(round5)}]..[${hi.map(round5)}], outside the footprint plus ${m} m`);
    }
  }
  return errors;
}

// A self-crossing outline (a bowtie) triangulates into overlapping faces; checked on extrude and lathe profiles.
export function selfCrossing(profile) {
  const n = profile.length;
  const orient = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const [a, b, c, d] = [profile[i], profile[(i + 1) % n], profile[j], profile[(j + 1) % n]];
      const d1 = orient(c, d, a), d2 = orient(c, d, b), d3 = orient(a, b, c), d4 = orient(a, b, d);
      if (((d1 > 1e-12 && d2 < -1e-12) || (d1 < -1e-12 && d2 > 1e-12)) && ((d3 > 1e-12 && d4 < -1e-12) || (d3 < -1e-12 && d4 > 1e-12))) return [i, j];
    }
  }
  return null;
}
