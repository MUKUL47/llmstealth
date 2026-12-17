import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { buildPart, chunkGuard } from './parts.mjs';
import { toPrimitives, bounds, triangulate } from './mesh.mjs';
import { writeGlb, FORGE_VERSION } from './gltf.mjs';
import { preflight } from './lint.mjs';
import { check } from './schema-check.mjs';
import { quatFromFacing, quatFromMatrix, multiply, translation, rotationEuler, transformPoint, polygonNormal, cross, sub, round5 } from './math.mjs';

export const ROOT = new URL('..', import.meta.url).pathname;

export const CONVENTIONS = {
  format: 'glTF 2.0 binary (.glb), core features only',
  units: 'metres',
  up: '+Y',
  front: '+Z',
  origin: 'footprint floor centre',
  handedness: 'right',
  metresPerTile: 1,
  floorTop: 0,
  decalLift: 0.005,
};

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const schemas = {};
function schema(name) {
  return (schemas[name] ??= readJson(join(ROOT, 'schema', `${name}.schema.json`)));
}

export function checkAgainst(name, value, label) {
  const errors = check(schema(name), value);
  if (errors.length) throw new Error(`${label} is not a valid ${name}:\n  ${errors.join('\n  ')}`);
}

export function loadSpec(path) {
  const spec = readJson(path);
  checkAgainst('spec', spec, path);
  return spec;
}

function dataFile(kind, name, root) {
  const path = join(root, kind, `${name}.json`);
  if (!existsSync(path)) {
    const have = readdirSync(join(root, kind)).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
    throw new Error(`unknown ${kind.slice(0, -1)} "${name}"; have: ${have.join(', ')}`);
  }
  return readJson(path);
}

// sha256 of the parsed JSON with sorted keys, so reformatting a file does not count as a change.
export function inputHash(value) {
  const canon = (v) => (Array.isArray(v) ? v.map(canon) : v && typeof v === 'object'
    ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v);
  return createHash('sha256').update(JSON.stringify(canon(value))).digest('hex');
}

export function loadPalette(name, root = ROOT) {
  const p = dataFile('palettes', name, root);
  checkAgainst('palette', p, `palette ${name}`);
  return p;
}

export function loadStyle(name, root = ROOT) {
  const s = dataFile('styles', name, root);
  checkAgainst('style', s, `style ${name}`);
  return s;
}

// glTF colour factors are linear; palettes are written in sRGB hex.
function srgbToLinear(hex) {
  return [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return round5(c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  });
}

export const DETAIL = { low: 1, medium: 2, high: 3 };

// Splits built faces into this node's own faces and its pivot children (placeholders from buildPart).
function splitNodes(faces) {
  const own = [], children = [];
  for (const f of faces) {
    if (!f.node) { own.push(f); continue; }
    children.push({ name: f.node, outer: f.outer, at: f.at, rot: f.rot, ...splitNodes(f.faces) });
  }
  return { own, children };
}

const scaling = ([x, y, z]) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
const nodeMatrix = (n, pose = {}) => multiply(n.outer, multiply(translation(pose.at ?? n.at),
  multiply(rotationEuler(pose.rot ?? n.rot), scaling(pose.scale ?? [1, 1, 1]))));
// Pivots carry no shear, so column lengths are the scale and the normalised columns the rotation.
function trs(m) {
  const sc = [0, 4, 8].map((c) => Math.hypot(m[c], m[c + 1], m[c + 2]));
  const r = m.slice();
  [0, 4, 8].forEach((c, k) => { for (let i = 0; i < 3; i++) r[c + i] /= sc[k] || 1; });
  const out = { translation: [m[12], m[13], m[14]].map(round5), rotation: quatFromMatrix(r) };
  if (sc.some((v) => Math.abs(v - 1) > 1e-6)) out.scale = sc.map(round5);
  return out;
}

const CUT_EPS = 1e-6;
const wyNormal = (n, wy) => wy(n) - wy([0, 0, 0]);
// Splits one face by the world plane y = at. `wy` maps a local point to its world height. Each straddling
// triangle of a closed solid also yields the directed edge where its lower piece meets the plane.
function splitFace(f, wy, at, segs) {
  const d = f.pts.map((p) => wy(p) - at);
  if (d.every((v) => Math.abs(v) <= CUT_EPS)) {
    // A face lying on the plane goes with the side it faces: tops stay below, bottoms go up.
    return wyNormal(polygonNormal(f.pts), wy) >= 0 ? [[f], []] : [[], [f]];
  }
  if (d.every((v) => v <= CUT_EPS)) return [[f], []];
  if (d.every((v) => v >= -CUT_EPS)) return [[], [f]];
  const below = [], above = [];
  // Triangulate first so concave outlines clip safely; each triangle clips to a convex piece per side.
  for (const tri of triangulate(f.pts)) {
    const pts = tri.map((i) => f.pts[i]), dd = tri.map((i) => d[i]), nn = f.nrm && tri.map((i) => f.nrm[i]);
    for (const [sign, out] of [[-1, below], [1, above]]) {
      const P = [], N = [], on = [];
      for (let i = 0; i < 3; i++) {
        const j = (i + 1) % 3, a = dd[i] * sign, b = dd[j] * sign;
        if (a >= -CUT_EPS) { if (Math.abs(a) <= CUT_EPS) on.push(P.length); P.push(pts[i]); if (nn) N.push(nn[i]); }
        if ((a > CUT_EPS && b < -CUT_EPS) || (a < -CUT_EPS && b > CUT_EPS)) {
          const t = a / (a - b);
          on.push(P.length);
          P.push(pts[i].map((v, k) => v + (pts[j][k] - v) * t));
          if (nn) N.push(nn[i].map((v, k) => v + (nn[j][k] - v) * t));
        }
      }
      if (P.length < 3) continue;
      out.push({ ...f, pts: P, ...(nn ? { nrm: N } : {}) });
      if (sign < 0 && f.solid !== undefined && on.length === 2) {
        // Boundary edge a->b of the lower piece; the cap across it runs b->a.
        const [i0, i1] = on;
        const [a, b] = (i1 === (i0 + 1) % P.length) ? [P[i0], P[i1]] : [P[i1], P[i0]];
        segs.push({ solid: f.solid, slot: f.slot, from: b, to: a });
      }
    }
  }
  return [below, above];
}

const keyOf = (p) => p.map((v) => Math.round(v * 1e5)).join(',');
// Chains each solid's directed cut edges into closed loops and fills them as upward faces (the poché cap).
// slot 'own': each cap takes its solid's slot and is shaded darker, so a cut prop shows its own colour on the cut
// instead of a background-coloured hole (art round 4, A4-2).
const OWN_CAP = 'own';
function capFaces(segs, wy, slot) {
  const faces = [];
  const bySolid = new Map();
  for (const s of segs) { if (!bySolid.has(s.solid)) bySolid.set(s.solid, []); bySolid.get(s.solid).push(s); }
  for (const list of bySolid.values()) {
    const next = new Map();
    for (const s of list) if (keyOf(s.from) !== keyOf(s.to)) next.set(keyOf(s.from), s);
    const used = new Set();
    for (const start of next.values()) {
      if (used.has(start)) continue;
      const loop = [];
      let s = start;
      while (s && !used.has(s)) { used.add(s); loop.push(s.from); s = next.get(keyOf(s.to)); }
      if (s !== start || loop.length < 3) continue;
      // Drop collinear points (a cut through a quad's diagonal leaves one) so the outline triangulates.
      const pts = loop.filter((p, i) => {
        const a = loop[(i + loop.length - 1) % loop.length], c = loop[(i + 1) % loop.length];
        return Math.hypot(...cross(sub(p, a), sub(c, p))) > 1e-9;
      });
      if (pts.length < 3) continue;
      const own = slot === OWN_CAP;
      faces.push({ slot: own ? list[0].slot : slot, cap: true, ...(own ? { ownCap: true } : {}), pts: wyNormal(polygonNormal(pts), wy) >= 0 ? pts : pts.slice().reverse() });
    }
  }
  return faces;
}

// Cut-away: every node's faces above `at` (world, rest pose) move to a child node `<name>_upper`
// (`upper` for the root), so a game hides those nodes instead of squashing the asset. Each cut solid gets
// a flat cap in `capSlot` on the stub, inside the upper volume while that is shown.
function applyCut(tree, at, capSlot) {
  const made = [];
  const walk = (n, m, name) => {
    const wy = (p) => transformPoint(m, p)[1];
    const below = [], above = [], segs = [];
    for (const f of n.own) {
      // `stub` parts (identity decals on the cap, kick plates) stay with the stub whatever their height.
      if (f.stub) { below.push(f); continue; }
      const [b, a] = splitFace(f, wy, at, segs);
      below.push(...b); above.push(...a);
    }
    below.push(...capFaces(segs, wy, capSlot));
    n.children.forEach((c) => walk(c, multiply(m, nodeMatrix(c)), c.name));
    n.own = below;
    if (above.length) {
      const upper = name ? `${name}_upper` : 'upper';
      made.push(upper);
      n.children.push({ name: upper, outer: IDENTITY, at: [0, 0, 0], rot: [0, 0, 0], own: above, children: [] });
    }
  };
  walk(tree, IDENTITY, null);
  return made;
}
// Walls-down band (art round 4, A4-1): each cut node is split again at `low`; what is above moves into a child
// `<cut node>_low`, so a game hides those level-wide (walls at about 0.9 m) and the whole cut node only in focus.
function applyLowCut(tree, cutNodes, low, capSlot) {
  const made = [];
  const cutSet = new Set(cutNodes);
  const walk = (n, m) => {
    if (cutSet.has(n.name)) {
      const wy = (p) => transformPoint(m, p)[1];
      const below = [], above = [], segs = [];
      for (const f of n.own) {
        const [b, a] = splitFace(f, wy, low, segs);
        below.push(...b); above.push(...a);
      }
      below.push(...capFaces(segs, wy, capSlot));
      n.own = below;
      if (above.length) {
        made.push(`${n.name}_low`);
        n.children.push({ name: `${n.name}_low`, outer: IDENTITY, at: [0, 0, 0], rot: [0, 0, 0], own: above, children: [] });
      }
      return;
    }
    n.children.forEach((c) => walk(c, multiply(m, nodeMatrix(c))));
  };
  walk(tree, IDENTITY);
  return made;
}
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smoothstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash01 = (str) => {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 10007) / 10006;
};
const round4 = (v) => Math.round(v * 1e4) / 1e4;

// Baked vertex shading (COLOR_0, a linear multiplier on the base colour, as the KayKit gradient atlas does with a
// texture): a height gradient from a cool shade to a warm light, darkening where a part meets the floor or another
// part, a small per-part value jitter so copies differ, and a lighter chamfer. Glowing slots and cut caps stay 1.
function bakeShade(tree, sh, { height, floor, wall, id, glow }) {
  const items = [];
  const walk = (n, m) => { for (const f of n.own) items.push({ f, m }); n.children.forEach((c) => walk(c, multiply(m, nodeMatrix(c)))); };
  walk(tree, IDENTITY);
  const world = items.map(({ f, m }) => f.pts.map((p) => transformPoint(m, p)));
  const boxes = new Map();
  items.forEach(({ f }, i) => {
    if (f.solid === undefined || f.cap) return;
    let b = boxes.get(f.solid);
    if (!b) boxes.set(f.solid, b = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] });
    for (const p of world[i]) for (let k = 0; k < 3; k++) { b.min[k] = Math.min(b.min[k], p[k]); b.max[k] = Math.max(b.max[k], p[k]); }
  });
  const list = [...boxes.entries()];
  const r = sh.touchReach;
  const touches = (p, own) => list.some(([sid, b]) => sid !== own
    && p[0] >= b.min[0] - r && p[0] <= b.max[0] + r && p[1] >= b.min[1] - r && p[1] <= b.max[1] + r && p[2] >= b.min[2] - r && p[2] <= b.max[2] + r);
  const [lo, hi] = sh.gradient;
  items.forEach(({ f }, i) => {
    if (f.ownCap) { f.col = f.pts.map(() => [sh.cap ?? 0.78, sh.cap ?? 0.78, sh.cap ?? 0.78]); return; }
    if (f.cap || glow.has(f.slot)) { f.col = f.pts.map(() => [1, 1, 1]); return; }
    const up = Math.max(0, polygonNormal(world[i])[1]);
    const jit = f.solid === undefined ? 1 : 1 - sh.jitter * hash01(`${id}|${f.solid}`);
    f.col = world[i].map((p) => {
      const t = floor ? 1 : clamp01(p[1] / height);
      let k = (lo + (hi - lo) * t) * jit;
      // Kit walls peak at the rail and darken toward the coping, so tall back walls stay under the floor's value.
      if (wall && sh.wall && p[1] > sh.wall.peak) {
        const at = clamp01((p[1] - sh.wall.peak) / Math.max(1e-6, height - sh.wall.peak));
        k = (lo + (hi - lo) * clamp01(sh.wall.peak / height)) * jit * (1 - (1 - sh.wall.top) * at);
      }
      if (!floor) k *= 1 - (1 - sh.contact) * (1 - smoothstep(0, sh.contactReach, p[1])) * (1 - up);
      if (f.solid !== undefined && touches(p, f.solid)) k *= sh.touch;
      if (f.edge) k *= sh.edge;
      return [0, 1, 2].map((c) => round4(clamp01(k * (sh.shadeTint[c] + (sh.lightTint[c] - sh.shadeTint[c]) * t))));
    });
  });
}

export function buildAsset(spec, palette, style) {
  const keepSlots = new Set([...Object.entries(palette.slots).filter(([, v]) => v.emissive).map(([k]) => k), ...(spec.cut?.keep ?? []), spec.cut?.cap ?? OWN_CAP]);
  const ctx = { mult: DETAIL[spec.detail ?? 'low'], nextGroup: 0, keepSlots };
  // specVersion 1 output is frozen, so a v1 spec never picks up a style's smooth shading.
  const shading = spec.shading ?? (spec.specVersion >= 2 ? style.shading : undefined) ?? 'flat';
  const problems = preflight(spec, style);
  if (problems.length) throw new Error(`${spec.id}: refused before building:\n  ${problems.join('\n  ')}`);
  const tree = splitNodes(chunkGuard(spec.parts, style).flatMap((p) => buildPart(p, undefined, style, ctx, shading)));
  const cutNodes = spec.cut ? applyCut(tree, spec.cut.at, spec.cut.cap ?? OWN_CAP) : null;
  if (spec.cut && !cutNodes.length) throw new Error(`${spec.id}: cut at ${spec.cut.at} m leaves nothing above it`);
  if (spec.cut?.low !== undefined && !(spec.cut.low > spec.cut.at)) throw new Error(`${spec.id}: cut.low must be above cut.at`);
  const lowNodes = spec.cut?.low !== undefined ? applyLowCut(tree, cutNodes, spec.cut.low, spec.cut.cap ?? OWN_CAP) : null;
  if (style.shade) {
    const glow = new Set(Object.entries(palette.slots).filter(([, v]) => v.emissive).map(([k]) => k));
    bakeShade(tree, style.shade, { height: spec.footprint.h, floor: (spec.tags ?? []).includes('floor'), wall: (spec.tags ?? []).includes('wall'), id: spec.id, glow });
  }
  // Slots still drawn when every cut node is hidden: what the camera keeps of a cut asset.
  const stubSlots = [];
  if (cutNodes) {
    const hidden = new Set(cutNodes);
    const keep = (n) => { if (hidden.has(n.name)) return; for (const f of n.own) if (!stubSlots.includes(f.slot)) stubSlots.push(f.slot); n.children.forEach(keep); };
    keep(tree);
    for (const k of spec.cut.keep ?? []) if (!stubSlots.includes(k)) throw new Error(`${spec.id}: cut.keep slot "${k}" is not on the stub; mark its part "stub": true or move it under cut.at`);
  }
  const pivots = [];
  const toNode = (n, parent) => {
    pivots.push({ ...n, parent });
    return { name: n.name, ...trs(nodeMatrix(n)), primitives: toPrimitives(n.own), children: n.children.map((c) => toNode(c, n.name)) };
  };
  const root = { primitives: toPrimitives(tree.own), children: tree.children.map((c) => toNode(c, undefined)) };
  const names = pivots.map((n) => n.name);
  if (new Set(names).size !== names.length) throw new Error(`${spec.id}: pivot names repeat: ${names.join(', ')}`);

  // Rest-pose world positions, for bounds; prims of each node carry its world matrix.
  const placed = [{ prims: root.primitives, m: null }];
  const place = (n, node, parent) => {
    const m = parent ? multiply(parent, nodeMatrix(n)) : nodeMatrix(n);
    placed.push({ prims: node.primitives, m });
    n.children.forEach((c, i) => place(c, node.children[i], m));
  };
  tree.children.forEach((c, i) => place(c, root.children[i], null));
  const allPrims = placed.flatMap((p) => p.prims);

  const states = {};
  for (const [state, pose] of Object.entries(spec.states ?? {})) {
    for (const node of Object.keys(pose)) if (!names.includes(node)) throw new Error(`${spec.id}: state ${state} moves unknown pivot "${node}"`);
    states[state] = Object.fromEntries(pivots.map((n) => [n.name, trs(nodeMatrix(n, pose[n.name]))]));
  }

  const prims = allPrims;
  const materials = {};
  for (const { slot } of prims) {
    const s = palette.slots[slot];
    if (!s) throw new Error(`${spec.id}: palette ${palette.name} has no slot "${slot}"`);
    const base = srgbToLinear(s.color);
    materials[slot] = {
      baseColor: base,
      roughness: s.roughness ?? style.roughness,
      metallic: s.metallic ?? style.metallic,
      emissive: s.emissive ? base.map((c) => round5(c * s.emissive)) : undefined,
    };
  }
  const materialStates = {};
  for (const [state, swaps] of Object.entries(spec.materialStates ?? {})) {
    if (spec.states && !spec.states[state]) throw new Error(`${spec.id}: materialStates.${state} is not one of states`);
    materialStates[state] = {};
    for (const [from, to] of Object.entries(swaps)) {
      if (!materials[from]) throw new Error(`${spec.id}: materialStates.${state} swaps slot "${from}", which the asset does not use`);
      const t = palette.slots[to];
      if (!t) throw new Error(`${spec.id}: materialStates.${state}: palette ${palette.name} has no slot "${to}"`);
      const base = srgbToLinear(t.color);
      materialStates[state][from.replace(/\./g, '_')] = {
        slot: to, baseColor: base, ...(t.emissive ? { emissive: base.map((c) => round5(c * t.emissive)) } : {}),
        metallic: t.metallic ?? style.metallic, roughness: t.roughness ?? style.roughness,
      };
    }
  }
  if (spec.signal && !materials[`sig.${spec.signal}`]) throw new Error(`${spec.id}: signal "${spec.signal}" needs a part in slot sig.${spec.signal}`);
  const sockets = (spec.sockets ?? []).map((s) => ({
    name: s.name,
    translation: s.at.map(round5),
    rotation: quatFromFacing(s.facing ?? '+z'),
    note: s.note,
  }));
  const glb = writeGlb({
    name: spec.id,
    root,
    materials,
    sockets,
    extras: { forge: { id: spec.id, footprint: { w: spec.footprint.w, d: spec.footprint.d, h: spec.footprint.h }, palette: palette.name } },
  });
  const b = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  for (const { prims: ps, m } of placed) {
    for (const p of ps) {
      for (let i = 0; i < p.positions.length; i += 3) {
        const v = m ? transformPoint(m, [p.positions[i], p.positions[i + 1], p.positions[i + 2]]) : [p.positions[i], p.positions[i + 1], p.positions[i + 2]];
        for (let k = 0; k < 3; k++) { b.min[k] = Math.min(b.min[k], v[k]); b.max[k] = Math.max(b.max[k], v[k]); }
      }
    }
  }
  const triangles = prims.reduce((n, p) => n + p.indices.length / 3, 0);
  const entry = {
    id: spec.id,
    label: spec.label,
    class: spec.class,
    state: spec.state,
    variantOf: spec.variantOf,
    file: `${spec.id}.glb`,
    footprint: { w: spec.footprint.w, d: spec.footprint.d, h: spec.footprint.h },
    bounds: { min: b.min.map(round5), max: b.max.map(round5) },
    triangles,
    ...(spec.snap ? { snap: spec.snap } : {}),
    ...(pivots.length ? { nodes: pivots.map((n) => ({ name: n.name, ...(n.parent ? { parent: n.parent } : {}), ...trs(nodeMatrix(n)) })) } : {}),
    ...(Object.keys(states).length ? { states } : {}),
    ...(Object.keys(materialStates).length ? { materialStates } : {}),
    ...(spec.signal ? { signal: spec.signal } : {}),
    ...(cutNodes ? { cut: { at: spec.cut.at, nodes: cutNodes, cap: spec.cut.cap ?? OWN_CAP, stub: stubSlots.sort(), ...(lowNodes?.length ? { low: { at: spec.cut.low, nodes: lowNodes } } : {}) } } : {}),
    ...(spec.iso ? { iso: spec.iso } : {}),
    ...(spec.proxy ? { proxy: spec.proxy } : {}),
    sockets: sockets.map((s) => ({
      name: s.name, node: `socket_${s.name}`, translation: s.translation, rotation: s.rotation,
      ...(s.note ? { note: s.note } : {}),
    })),
    palette: palette.name,
    materials: [...new Set(prims.map((p) => p.slot))].map((slot) => slot.replace(/\./g, '_')),
    tags: spec.tags ?? [],
    sha256: createHash('sha256').update(glb).digest('hex'),
    specVersion: spec.specVersion,
    inputs: { spec: inputHash(spec), palette: inputHash(palette), style: inputHash(style) },
    engine: { forge: FORGE_VERSION, node: process.version },
  };
  for (const k of ['label', 'class', 'state', 'variantOf']) if (entry[k] === undefined) delete entry[k];
  return { glb, entry };
}
