// Arm clean-up for locomotion clips on the chunky bodies (loco polish, 2026-12-17).
//   clearArms(clip): per frame, swings each arm outward (the shoulder-to-hand line toward the body's side, plus a
//     humeral twist when the elbow is bent)
//     by the least amount that keeps the hand and forearm skin off every role body's torso and thighs, eased over
//     neighbouring frames. Mocap and procedural arms were authored for slimmer bodies: the round-4 torso (1.22-1.32x)
//     and mitten hands put run fists 8 cm inside the belly and walk forearms 5 cm inside the hips.
//   relaxWrists(frames): a hand that trails the forearm by two frames on a relaxed base bend, with the bend and twist
//     clamped. CMU BVH wrists carry a constant ~90° offset after the T-pose retarget (fingers point up or sideways).
// The body envelopes are read from the built role characters (out/<id>.glb), so run the character build first.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadRig, forward, qAxis, qMul, qInv, qNorm, qRotate, handPose, v3 } from '../engine/skeleton.mjs';
import { clipPose } from '../engine/character.mjs';
import { readGlb } from '../validate/glb-read.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const rig = loadRig(ROOT, 'humanoid-v2');
const SIDES = ['left', 'right'];
const D = 180 / Math.PI;
const TORSO = ['hips', 'spine', 'chest'];
const BIN_Y = 0.03, BIN_A = 20;
export const CLEAR_TORSO = 0.02, CLEAR_THIGH = 0.01;

const r6 = (v) => { const r = Math.round(v * 1e6) / 1e6; return r === 0 ? 0 : r; };
const sector = (x, z) => Math.floor((((Math.atan2(x, z) * D) + 360) % 360) / BIN_A);
const sgn = (side) => (side === 'left' ? 1 : -1);

// One envelope per role body: a union would carry the civilian's satchel onto every body.
let ENVS = null;
export function bodyEnvelopes() {
  if (ENVS) return ENVS;
  const targets = JSON.parse(readFileSync(join(ROOT, 'targets', 'ghost-ledger-characters.json'), 'utf8'));
  ENVS = Object.values(targets.characters).map((id) => {
    const file = join(ROOT, 'out', `${id}.glb`);
    if (!existsSync(file)) throw new Error(`arm-tidy: ${id} is not built (out/${id}.glb); build the characters first`);
    return { id, ...envelopeOf(readGlb(readFileSync(file))) };
  });
  return ENVS;
}
export function envelopeOf({ json: g, accessor }) {
  const torso = [], thigh = { left: [], right: [] }, hand = { left: [], right: [] }, fore = { left: [], right: [] };
  const names = g.skins[0].joints.map((j) => g.nodes[j].name);
  for (const prim of g.meshes[g.nodes.find((n) => n.skin === 0).mesh].primitives) {
    const P = accessor(prim.attributes.POSITION).data, J = accessor(prim.attributes.JOINTS_0).data, W = accessor(prim.attributes.WEIGHTS_0).data;
    for (let v = 0; v < P.length / 3; v++) {
      let best = -1, bw = 0;
      for (let i = 0; i < 4; i++) if (W[v * 4 + i] > bw) { bw = W[v * 4 + i]; best = J[v * 4 + i]; }
      const b = names[best], p = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
      if (TORSO.includes(b)) torso.push(p);
      for (const side of SIDES) {
        if (b === `${side}UpperLeg`) thigh[side].push(p);
        if (b === `${side}Hand` || (b.startsWith(side) && rig.byName.get(b)?.curl)) hand[side].push({ p, b });
        if (b === `${side}LowerArm`) fore[side].push({ p, b });
      }
    }
  }
  // Torso: per 3 cm band an axis at x = 0, z mid-band, and the largest radius per 20° sector.
  const zr = new Map(), bins = new Map();
  for (const [, y, z] of torso) { const ky = Math.floor(y / BIN_Y); const r = zr.get(ky) ?? [Infinity, -Infinity]; zr.set(ky, [Math.min(r[0], z), Math.max(r[1], z)]); }
  for (const [x, y, z] of torso) {
    const ky = Math.floor(y / BIN_Y), zc = (zr.get(ky)[0] + zr.get(ky)[1]) / 2, key = `${ky}:${sector(x, z - zc)}`;
    bins.set(key, Math.max(bins.get(key) ?? 0, Math.hypot(x, z - zc)));
  }
  // Thighs: largest radius about the hip-knee axis per 3 cm along it.
  const legs = {};
  for (const side of SIDES) {
    const H = rig.byName.get(`${side}UpperLeg`).head, ax = v3.norm(v3.sub(rig.byName.get(`${side}LowerLeg`).head, H));
    const prof = new Map();
    for (const p of thigh[side]) { const d = v3.sub(p, H), t = v3.dot(d, ax), kk = Math.floor(t / 0.03); prof.set(kk, Math.max(prof.get(kk) ?? 0, v3.len(v3.sub(d, v3.scale(ax, t))))); }
    legs[side] = { H, ax, prof };
  }
  return { zr, bins, legs, hand, fore };
}

// Signed gap (m) from a world point to the torso surface; negative = inside.
export function torsoGap(env, w, point) {
  const rest = (b) => v3.add(rig.byName.get(b).head, qRotate(qInv(w[b].q), v3.sub(point, w[b].p)));
  let p = rest('chest');
  if (p[1] < rig.byName.get('chest').head[1]) p = rest('spine');
  if (p[1] < rig.byName.get('spine').head[1]) p = rest('hips');
  const [x, y, z] = p, ky = Math.floor(y / BIN_Y), band = env.zr.get(ky);
  if (!band) return Infinity;
  const zc = (band[0] + band[1]) / 2, ka = sector(x, z - zc), n = 360 / BIN_A;
  let r = env.bins.get(`${ky}:${ka}`);
  if (r === undefined) {
    const near = [];
    for (const dy of [-1, 0, 1]) for (const da of [-1, 0, 1]) { const v = env.bins.get(`${ky + dy}:${(ka + da + n) % n}`); if (v !== undefined) near.push(v); }
    if (!near.length) return Infinity;
    r = near.reduce((a, b) => a + b, 0) / near.length;
  }
  return Math.hypot(x, z - zc) - r;
}
export function thighGap(env, w, side, point) {
  const { H, ax, prof } = env.legs[side], b = `${side}UpperLeg`;
  const p = v3.add(rig.byName.get(b).head, qRotate(qInv(w[b].q), v3.sub(point, w[b].p)));
  const d = v3.sub(p, H), t = v3.dot(d, ax), r = prof.get(Math.floor(t / 0.03));
  return r === undefined ? Infinity : v3.len(v3.sub(d, v3.scale(ax, t))) - r;
}
const skin = (w, v) => v3.add(w[v.b].p, qRotate(w[v.b].q, v3.sub(v.p, rig.byName.get(v.b).head)));

// Worst gap of one arm against the torso and both thighs, each measured against its own threshold (0 = just clear).
export function armGap(env, w, side) {
  if (Array.isArray(env)) return Math.min(...env.map((e) => armGap(e, w, side)));
  let g = Infinity;
  for (const v of env.hand[side]) {
    const p = skin(w, v);
    g = Math.min(g, torsoGap(env, w, p) - CLEAR_TORSO, thighGap(env, w, 'left', p) - CLEAR_THIGH, thighGap(env, w, 'right', p) - CLEAR_THIGH);
  }
  for (const v of env.fore[side]) g = Math.min(g, torsoGap(env, w, skin(w, v)) - CLEAR_TORSO);
  return g;
}

const framePose = (clip, f) => {
  const pose = clipPose(clip, f);
  for (const side of SIDES) for (const [b, r] of Object.entries(handPose(rig, side, clip.hands?.[side] ?? rig.hands.default))) if (!pose[b]) pose[b] = { r, t: [0, 0, 0] };
  return pose;
};
const axisAngle = (ax, deg) => { const h = (deg / D) / 2; return [ax[0] * Math.sin(h), ax[1] * Math.sin(h), ax[2] * Math.sin(h), Math.cos(h)]; };
const turned = (r, side, ax, abd, tw) => qNorm(qMul(qMul(axisAngle(ax, abd), r), qAxis('x', TWIST_OUT[side] * tw)));
// The axis (in the shoulder's frame) that swings the shoulder-to-hand line straight toward the body's outside: the
// Z axis for a hanging arm, nearly vertical for one swung forward, where a turn about Z would only roll it.
function outAxis(w, side) {
  const P = w[`${side}Shoulder`].q;
  const dir = qRotate(qInv(P), v3.sub(w[`${side}Hand`].p, w[`${side}UpperArm`].p));
  const out = qRotate(qInv(P), qRotate(w.chest.q, [sgn(side), 0, 0]));
  const ax = v3.cross(v3.norm(dir), out);
  return v3.len(ax) < 1e-3 ? [0, 0, sgn(side)] : v3.norm(ax);
}

// Which twist sign about the upper arm's own axis carries a forward-bent forearm away from the body (outward).
const TWIST_OUT = Object.fromEntries(SIDES.map((side) => {
  const s = sgn(side);
  const pose = { [`${side}UpperArm`]: { r: qAxis('z', -s * 80) }, [`${side}LowerArm`]: { r: qAxis('y', -s * 90) } };
  const handX = (t) => { pose[`${side}UpperArm`].r = qMul(qAxis('z', -s * 80), qAxis('x', t)); return s * forward(rig, pose)[`${side}Hand`].p[0]; };
  return [side, handX(20) > handX(-20) ? 1 : -1];
}));

// Cyclic (or clamped) max filter with a quadratic taper, so a correction eases in and out over `width` frames.
function ease(vals, width, loop) {
  const n = vals.length;
  return vals.map((_, f) => {
    let m = 0;
    for (let k = -width; k <= width; k++) {
      const i = f + k;
      const j = loop ? (i + n) % n : i;
      if (j < 0 || j >= n) continue;
      m = Math.max(m, vals[j] * (1 - (Math.abs(k) / (width + 1)) ** 2));
    }
    return m;
  });
}

export function clearArms(clip) {
  const env = bodyEnvelopes();
  const n = clip.frames, loop = !!clip.loop;
  const base = Array.from({ length: n }, (_, f) => framePose(clip, f));
  const corr = {};
  for (const side of SIDES) {
    const up = `${side}UpperArm`;
    const abd = new Array(n).fill(0), tw = new Array(n).fill(0);
    const axes = base.map((pose) => outAxis(forward(rig, pose), side));
    for (let f = 0; f < n; f++) {
      const pose = base[f];
      const r0 = pose[up].r;
      const gapAt = (a, t) => { pose[up] = { ...pose[up], r: turned(r0, side, axes[f], a, t) }; const g = armGap(env, forward(rig, pose), side); pose[up] = { ...pose[up], r: r0 }; return g; };
      if (gapAt(0, 0) >= 0) continue;
      // A bent elbow clears mostly by twisting the forearm out; a hanging arm only by abduction.
      const w0 = forward(rig, pose), ua = v3.sub(w0[`${side}LowerArm`].p, w0[up].p), fa = v3.sub(w0[`${side}Hand`].p, w0[`${side}LowerArm`].p);
      const bent = Math.acos(Math.max(-1, Math.min(1, v3.dot(v3.norm(ua), v3.norm(fa))))) * D > 45;
      let best = null;
      for (let t = 0; t <= (bent ? 30 : 0); t += 5) {
        for (let a = 0; a <= 35; a += 1) {
          const cost = a + t * 0.5;
          if (best && cost >= best.cost) break;
          if (gapAt(a, t) >= 0) { best = { a, t, cost }; break; }
        }
      }
      best ??= { a: 35, t: bent ? 30 : 0 };
      abd[f] = best.a; tw[f] = best.t;
    }
    const width = Math.max(2, Math.round(n / 8));
    let A = ease(abd, width, loop);
    const T = ease(tw, width, loop);
    // The eased curve can dip below a frame's own need between two peaks; top up until every frame is clear.
    for (let pass = 0; pass < 30; pass++) {
      let ok = true;
      for (let f = 0; f < n; f++) {
        const pose = { ...base[f], [up]: { ...base[f][up], r: turned(base[f][up].r, side, axes[f], A[f], T[f]) } };
        if (armGap(env, forward(rig, pose), side) < 0 && A[f] < 45) { abd[f] = A[f] + 1; ok = false; }
      }
      if (ok) break;
      A = ease(abd, width, loop);
    }
    corr[side] = { A, T, axes };
  }
  for (const side of SIDES) {
    const up = `${side}UpperArm`, { A, T, axes } = corr[side];
    if (!clip.tracks[up]?.rotation || clip.tracks[up].rotation.length !== n) throw new Error(`${clip.name}: ${up} is not keyed on every frame`);
    clip.tracks[up].rotation = clip.tracks[up].rotation.map((row, f) => [row[0], ...turned(row.slice(1), side, axes[f], A[f], T[f]).map(r6)]);
  }
  return { abd: SIDES.map((s) => Math.max(...corr[s].A)), twist: SIDES.map((s) => Math.max(...corr[s].T)) };
}

// frames: [{ r: { bone: q } }]. The hand follows the forearm two frames late (drag), on a relaxed 6° bend; the bend
// is held to `maxBend` and the twist about the forearm to `maxTwist` degrees.
export function relaxWrists(frames, { loop = true, maxBend = 20, maxTwist = 8 } = {}) {
  const n = frames.length;
  const pose = (fr) => Object.fromEntries(Object.entries(fr.r).map(([b, r]) => [b, { r }]));
  const w = frames.map((fr) => forward(rig, pose(fr)));
  return frames.map((fr, f) => {
    const r = { ...fr.r };
    for (const side of SIDES) {
      const s = sgn(side), lo = `${side}LowerArm`;
      const prev = w[loop ? (f - 2 + n) % n : Math.max(0, f - 2)][lo].q;
      // Half of the forearm's turn over the last two frames, felt as the hand lagging behind it.
      const lag = qNorm(qMul(qInv(w[f][lo].q), prev));
      const half = qNorm([lag[0] * 0.5, lag[1] * 0.5, lag[2] * 0.5, 1 + (lag[3] - 1) * 0.5]);
      r[`${side}Hand`] = limitWrist(qMul(half, qAxis('y', -s * 6)), maxBend, maxTwist);
    }
    return { ...fr, r };
  });
}

// Swing-twist split about the hand's bone axis (local x), each part clamped.
export function limitWrist(q, maxBend, maxTwist) {
  q = qNorm(q[3] < 0 ? q.map((v) => -v) : q);
  const tl = Math.hypot(q[0], q[3]);
  const twist = tl > 1e-9 ? [q[0] / tl, 0, 0, q[3] / tl] : [0, 0, 0, 1];
  const swing = qMul(q, qInv(twist));
  const clampQ = (p, max) => {
    const ang = 2 * Math.acos(Math.min(1, Math.abs(p[3]))) * D;
    if (ang <= max) return p;
    const k = Math.sin((max / D) / 2) / Math.max(1e-9, Math.hypot(p[0], p[1], p[2]));
    return qNorm([p[0] * k, p[1] * k, p[2] * k, Math.cos((max / D) / 2) * Math.sign(p[3] || 1)]);
  };
  return qNorm(qMul(clampQ(swing, maxBend), clampQ(twist, maxTwist)));
}

// Clamp every keyed wrist of a clip (bend, twist), in place.
export function clampClipWrists(clip, maxBend = 25, maxTwist = 12) {
  for (const side of SIDES) {
    const tr = clip.tracks[`${side}Hand`];
    if (tr?.rotation) tr.rotation = tr.rotation.map((row) => [row[0], ...limitWrist(row.slice(1), maxBend, maxTwist).map(r6)]);
  }
}
