// Forward kinematics over a built scene's baked loop, read with the independent glb reader: per character and frame
// the root, feet, head and gaze, for the scene motion tests (round-3 animation NI3-5) and for people to inspect.
//   node validate/scene-motion.mjs out/scenes/<id>.glb [character]
import { readGlb } from './glb-read.mjs';

const mat = (t, r, s) => { const [x, y, z, w] = r; const [sx, sy, sz] = s; return [(1 - 2 * (y * y + z * z)) * sx, (2 * (x * y + z * w)) * sx, (2 * (x * z - y * w)) * sx, 0, (2 * (x * y - z * w)) * sy, (1 - 2 * (x * x + z * z)) * sy, (2 * (y * z + x * w)) * sy, 0, (2 * (x * z + y * w)) * sz, (2 * (y * z - x * w)) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, t[0], t[1], t[2], 1]; };
const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };

export function sceneMotion(bytes) {
  const g = readGlb(bytes);
  const j = g.json;
  const an = j.animations?.[0];
  if (!an) return { duration: 0, fps: 30, characters: {} };
  const parent = {};
  j.nodes.forEach((n, i) => (n.children ?? []).forEach((c) => (parent[c] = i)));
  const ch = {};
  let frames = 0;
  for (const c of an.channels) {
    if (c.target.path === 'weights') continue;
    const s = an.samplers[c.sampler];
    const v = g.floats(s.output);
    frames = g.accessor(s.input).data.length;
    (ch[c.target.node] ??= {})[c.target.path] = v;
  }
  // The scene bakes every channel on one shared 30 fps input, so frame k is key k.
  const local = (n, k) => {
    const nd = j.nodes[n], c = ch[n] ?? {};
    return mat(c.translation ? [...c.translation.slice(k * 3, k * 3 + 3)] : nd.translation ?? [0, 0, 0], c.rotation ? [...c.rotation.slice(k * 4, k * 4 + 4)] : nd.rotation ?? [0, 0, 0, 1], nd.scale ?? [1, 1, 1]);
  };
  const memo = new Map();
  const world = (n, k) => {
    const key = n * 100000 + k;
    if (memo.has(key)) return memo.get(key);
    const m = parent[n] === undefined ? local(n, k) : mul(world(parent[n], k), local(n, k));
    memo.set(key, m);
    return m;
  };
  const byName = Object.fromEntries(j.nodes.map((n, i) => [n.name, i]));
  const fps = an.extras?.forge?.fps ?? 30;
  const out = {};
  for (const n of j.nodes) {
    if (n.skin === undefined) continue;
    const id = n.name;
    const f = n.extras?.forge ?? {};
    const P = (name) => byName[`${id}-${name}`];
    const head = ['socket_gaze', 'socket_eyes', 'socket_head', 'socket_head_top', 'head'].map(P).find((x) => x !== undefined);
    const rows = [];
    for (let k = 0; k < frames; k++) {
      const pos = (i) => { if (i === undefined) return null; const m = world(i, k); return [m[12], m[13], m[14]]; };
      const yaw = (i) => { if (i === undefined) return null; const m = world(i, k); return Math.atan2(m[8], m[10]) * 180 / Math.PI; };
      rows.push({ t: k / fps, root: pos(P('root')), yaw: yaw(P('root')), L: pos(P('leftFoot')), R: pos(P('rightFoot')), headYaw: yaw(head), gaze: yaw(P('gaze')), gazeAt: pos(P('gaze')) });
    }
    out[id] = { patrol: f.patrol ?? null, rows };
  }
  return { duration: an.extras?.forge?.duration, fps, characters: out };
}

const ang = (a) => ((a % 360) + 540) % 360 - 180;
// Per character: worst keyed yaw rate (deg/s), worst planted-foot slide (m/s, 0.1 s windows), worst gap between the
// baked gaze node and the head socket, and how far the gaze leads the body (head-first turns, look-arounds).
export function motionSummary(m) {
  const res = {};
  for (const [id, c] of Object.entries(m.characters)) {
    const r = c.rows;
    const minL = Math.min(...r.map((x) => x.L?.[1] ?? 0)), minR = Math.min(...r.map((x) => x.R?.[1] ?? 0));
    let yawRate = 0, slide = 0, gazeGap = 0, headLead = 0;
    const W = Math.max(1, Math.round(m.fps / 10));
    for (let k = W; k < r.length; k += 1) {
      const a = r[k - W], b = r[k];
      yawRate = Math.max(yawRate, Math.abs(ang(b.yaw - a.yaw)) * m.fps / W);
      for (const [foot, lo] of [['L', minL], ['R', minR]]) {
        if (!a[foot]) continue;
        const planted = r.slice(k - W, k + 1).every((x) => x[foot][1] < lo + 0.03);
        if (planted) slide = Math.max(slide, Math.hypot(b[foot][0] - a[foot][0], b[foot][2] - a[foot][2]) * m.fps / W);
      }
      if (b.gaze !== null && b.headYaw !== null) gazeGap = Math.max(gazeGap, Math.abs(ang(b.gaze - b.headYaw)));
      if (b.gaze !== null) headLead = Math.max(headLead, Math.abs(ang(b.gaze - b.yaw)));
    }
    res[id] = { yawRate: +yawRate.toFixed(1), slide: +slide.toFixed(3), gazeGap: +gazeGap.toFixed(2), headLead: +headLead.toFixed(1), turnCap: c.patrol?.turnCapDegPerS ?? null };
  }
  return res;
}

const isMain = process.argv[1] && new URL(import.meta.url).pathname === new URL(`file://${process.argv[1]}`).pathname;
if (isMain) {
  const { readFileSync } = await import('node:fs');
  console.log(JSON.stringify(motionSummary(sceneMotion(readFileSync(process.argv[2]))), null, 1));
}
