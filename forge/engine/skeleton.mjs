// Quaternions [x, y, z, w], rig forward kinematics and a two-bone leg solver. Pure JS, no Blender.
// Joint rest rotations are identity (see rigs/humanoid-v1.json), so every local frame starts as the model frame.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const qId = () => [0, 0, 0, 1];

export function qMul(a, b) {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

export const qInv = (q) => [-q[0], -q[1], -q[2], q[3]];

export function qAxis(axis, deg) {
  const h = (deg * Math.PI) / 360;
  const s = Math.sin(h);
  return [axis === 'x' ? s : 0, axis === 'y' ? s : 0, axis === 'z' ? s : 0, Math.cos(h)];
}

// Same order as a part's `rot`: about X, then Y, then Z (fixed axes).
export const qEuler = ([x, y, z]) => qMul(qAxis('z', z), qMul(qAxis('y', y), qAxis('x', x)));

export function qRotate(q, v) {
  const p = qMul(qMul(q, [v[0], v[1], v[2], 0]), qInv(q));
  return [p[0], p[1], p[2]];
}

// Inverse of qEuler; fine away from Y = ±90°.
export function qToEuler(q) {
  const [x, y, z, w] = q;
  const m20 = 2 * (x * z - w * y);
  const m21 = 2 * (y * z + w * x), m22 = 1 - 2 * (x * x + y * y);
  const m10 = 2 * (x * y + w * z), m00 = 1 - 2 * (y * y + z * z);
  const D = 180 / Math.PI;
  return [Math.atan2(m21, m22) * D, Math.asin(Math.max(-1, Math.min(1, -m20))) * D, Math.atan2(m10, m00) * D];
}

// Columns are the frame's X, Y, Z axes in the parent space.
export function qFromBasis(X, Y, Z) {
  const [m00, m10, m20] = X, [m01, m11, m21] = Y, [m02, m12, m22] = Z;
  const tr = m00 + m11 + m22;
  let q;
  if (tr > 0) {
    const s = Math.sqrt(tr + 1) * 2;
    q = [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4];
  } else if (m00 > m11 && m00 > m22) {
    const s = Math.sqrt(1 + m00 - m11 - m22) * 2;
    q = [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s];
  } else if (m11 > m22) {
    const s = Math.sqrt(1 + m11 - m00 - m22) * 2;
    q = [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s];
  } else {
    const s = Math.sqrt(1 + m22 - m00 - m11) * 2;
    q = [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s];
  }
  return qNorm(q);
}

export function qNorm(q) {
  const l = Math.hypot(...q);
  // Keep w >= 0 so the same rotation always writes the same numbers.
  return q.map((v) => (q[3] < 0 ? -v : v) / l);
}

const vsub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vadd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vscale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const vlen = (a) => Math.hypot(a[0], a[1], a[2]);
const vnorm = (a) => vscale(a, 1 / vlen(a));

export function loadRig(root, name) {
  const rig = JSON.parse(readFileSync(join(root, 'rigs', `${name}.json`), 'utf8'));
  rig.byName = new Map(rig.bones.map((b) => [b.name, b]));
  for (const b of rig.bones) {
    if (b.parent !== null && !rig.byName.has(b.parent)) throw new Error(`rig ${name}: ${b.name} has unknown parent ${b.parent}`);
    if (b.parent !== null && rig.bones.indexOf(rig.byName.get(b.parent)) > rig.bones.indexOf(b)) {
      throw new Error(`rig ${name}: ${b.name} is listed before its parent`);
    }
    b.offset = b.parent === null ? b.head : vsub(b.head, rig.byName.get(b.parent).head);
  }
  return rig;
}

// Body scale (scale fix 2026-12-18): rigs/*.json, clips/ and clips-imported/ hold the shipped size. The generators
// author at the pre-scale size (every metre in their tables, the base fit, the role props) and scale on write, because
// a uniform scale about the floor origin leaves every rotation unchanged: foot locks, arm IK and the gait maths hold.
export const bodyScale = (rig) => rig.bodyScale ?? 1;

/** The rig at authoring size: positions divided by bodyScale, the same object shape as loadRig. */
export function authoringRig(root, name) {
  const rig = loadRig(root, name);
  const s = bodyScale(rig);
  if (s === 1) return rig;
  const k = (p) => p.map((v) => v / s);
  const out = {
    ...rig,
    height: rig.height / s,
    footContacts: { ...rig.footContacts, heel: k(rig.footContacts.heel), toe: k(rig.footContacts.toe) },
    ...(rig.hands ? { hands: { ...rig.hands, grip: k(rig.hands.grip) } } : {}),
    bones: rig.bones.map((b) => ({ ...b, head: k(b.head), tail: k(b.tail), offset: k(b.offset) })),
  };
  out.byName = new Map(out.bones.map((b) => [b.name, b]));
  return out;
}

const r6s = (v) => { const r = Math.round(v * 1e6) / 1e6; return r === 0 ? 0 : r; };
// Metres in a label or the stride maths ("2.0 m/s", "0.6 m", "1.75 m ahead"); not mm, min or references.
const scaleText = (text, s) => text.replace(/(\d+(?:\.\d+)?)(\s?m)(?![a-z])/g, (all, n, unit) => {
  const d = Math.max(2, (n.split('.')[1] ?? '').length);
  return `${(Number(n) * s).toFixed(d).replace(/(\.\d*?[1-9])0+$|\.0+$/, '$1')}${unit}`;
});

/** A clip scaled about the floor origin by s, in place: root and hips travel, speeds, strides, deltas, offsets. */
export function scaleClip(clip, s, { label = true } = {}) {
  if (s === 1) return clip;
  for (const bone of ['root', 'hips']) {
    const t = clip.tracks[bone]?.translation;
    if (t) for (const key of t) for (let i = 1; i < key.length; i++) key[i] = r6s(key[i] * s);
  }
  const rm = clip.rootMotion;
  rm.speed = r6s(rm.speed * s);
  if (rm.delta) rm.delta = rm.delta.map((v) => r6s(v * s));
  if (rm.stride) {
    for (const k of ['cycle', 'step']) if (typeof rm.stride[k] === 'number') rm.stride[k] = Math.round(rm.stride[k] * s * 1e4) / 1e4;
    if (typeof rm.stride.speed === 'number') rm.stride.speed = rm.speed;
    if (rm.stride.maths) rm.stride.maths = scaleText(rm.stride.maths, s);
  }
  for (const e of clip.events ?? []) if (e.victimOffset) e.victimOffset = e.victimOffset.map((v) => r6s(v * s));
  if (label && clip.label) clip.label = scaleText(clip.label, s);
  return clip;
}

// pose: { [bone]: { r: quat, t: [dx,dy,dz] offset from rest } } -> { [bone]: { p: world pos, q: world rot } }
export function forward(rig, pose) {
  const world = {};
  for (const b of rig.bones) {
    const local = pose[b.name] ?? {};
    const off = local.t ? vadd(b.offset, local.t) : b.offset;
    const r = local.r ?? qId();
    if (b.parent === null) world[b.name] = { p: off, q: r };
    else {
      const P = world[b.parent];
      world[b.name] = { p: vadd(P.p, qRotate(P.q, off)), q: qMul(P.q, r) };
    }
  }
  return world;
}

// Smallest knee bend any clip may ask for. Real walking reaches 0-5° at heel strike (critic round 1, N2), so a 3°
// floor keeps contacts straight-looking while the analytic solve stays away from the singular fully straight leg
// (Orange Duck, "Simple Two Joint IK": clamp just short of full reach).
export const KNEE_MIN_DEG = 3;
// Ankle distance / leg length at that knee angle (two equal-ish segments: d = L cos(knee / 2)).
export const REACH = Math.cos((KNEE_MIN_DEG / 2) * Math.PI / 180);

/**
 * Two-bone leg: places the ankle exactly on `ankle` with the knee bending toward `pole`.
 * Returns local rotations for thigh and shin (relative to their parents) and the shin's world rotation.
 */
export function solveLeg(rig, side, hipsWorld, ankle, pole) {
  // side: 'left' | 'right' (VRM names).
  const thigh = rig.byName.get(`${side}UpperLeg`), shin = rig.byName.get(`${side}LowerLeg`), foot = rig.byName.get(`${side}Foot`);
  const l1 = vlen(shin.offset), l2 = vlen(foot.offset);
  const H = vadd(hipsWorld.p, qRotate(hipsWorld.q, thigh.offset));
  const d = vsub(ankle, H);
  const dist = vlen(d);
  // Past REACH the knee would be under KNEE_MIN_DEG and pop straight: refuse rather than clamp (clamping slides the foot).
  if (dist > REACH * (l1 + l2) + 1e-9) throw new Error(`leg ${side}: ankle ${dist.toFixed(4)} m away, reach is ${(l1 + l2).toFixed(4)} m`);
  const dh = vnorm(d);
  const pOrth = vnorm(vsub(pole, vscale(dh, vdot(pole, dh))));
  const a = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist))));
  const K = vadd(H, vadd(vscale(dh, l1 * Math.cos(a)), vscale(pOrth, l1 * Math.sin(a))));
  const frame = (top, bottom) => {
    const Y = vnorm(vsub(top, bottom));
    const Z = vnorm(vsub(pOrth, vscale(Y, vdot(pOrth, Y))));
    return qFromBasis(vcross(Y, Z), Y, Z);
  };
  const thighW = frame(H, K), shinW = frame(K, ankle);
  return {
    thigh: qNorm(qMul(qInv(hipsWorld.q), thighW)),
    shin: qNorm(qMul(qInv(thighW), shinW)),
    shinWorld: shinW,
    knee: K,
  };
}

/**
 * Two-bone arm: puts the hand's grip point (gripLocal, in the hand's rest frame) on `target` with the hand turned to
 * `handWorld`, the elbow bending towards `pole`. Arms rest along ±X with identity rotations and the elbow hinges
 * about the upper arm's local Y (the forearm swings towards local +Z), so the solved frames keep that hinge.
 * Returns local rotations for upper arm, forearm and hand relative to `parentWorld` (the chest).
 */
export function solveArm(rig, side, parentWorld, target, handWorld, gripLocal, pole) {
  const s = side === 'left' ? 1 : -1;
  const upper = rig.byName.get(`${side}UpperArm`), lower = rig.byName.get(`${side}LowerArm`), hand = rig.byName.get(`${side}Hand`);
  const l1 = vlen(lower.offset), l2 = vlen(hand.offset);
  // Rig v2: the upper arm hangs from a shoulder bone held at rest, so the chest frame still is the arm's parent frame.
  const shoulder = rig.byName.get(`${side}Shoulder`);
  const S = vadd(parentWorld.p, qRotate(parentWorld.q, shoulder ? vadd(shoulder.offset, upper.offset) : upper.offset));
  const W = vsub(target, qRotate(handWorld, gripLocal));
  const d = vsub(W, S), dist = vlen(d);
  if (dist > 0.999 * (l1 + l2)) throw new Error(`arm ${side}: wrist ${dist.toFixed(3)} m from the shoulder, reach ${(l1 + l2).toFixed(3)} m`);
  const dh = vnorm(d);
  const pOrth = vnorm(vsub(pole, vscale(dh, vdot(pole, dh))));
  const a = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist))));
  const E = vadd(S, vadd(vscale(dh, l1 * Math.cos(a)), vscale(pOrth, l1 * Math.sin(a))));
  // Upper arm: local X along the bone (sign by side), local Z towards where the forearm goes, Y completes the frame.
  const X1 = vscale(vnorm(vsub(E, S)), s);
  const toW = vsub(W, E);
  const Z1 = vnorm(vsub(toW, vscale(X1, vdot(toW, X1))));
  const upperW = qFromBasis(X1, vcross(Z1, X1), Z1);
  const bend = Math.acos(Math.max(-1, Math.min(1, vdot(vnorm(vsub(E, S)), vnorm(toW))))) * 180 / Math.PI;
  const lowerLocal = qAxis('y', -s * bend);
  const lowerW = qMul(upperW, lowerLocal);
  return {
    upper: qNorm(qMul(qInv(parentWorld.q), upperW)),
    lower: qNorm(lowerLocal),
    hand: qNorm(qMul(qInv(lowerW), handWorld)),
    elbow: E,
    wrist: W,
  };
}

// Finger joints (rig v2) of one side, and the local rotations that put them in a named hand pose.
export const fingerBones = (rig, side) => rig.bones.filter((b) => b.curl && b.name.startsWith(side));
const FINGER_OF = (name) => ['thumb', 'index', 'middle', 'ring', 'little'].find((f) => name.toLowerCase().includes(f === 'little' ? 'little' : f));
export function handPose(rig, side, pose) {
  const p = rig.hands?.poses?.[pose];
  if (!p) throw new Error(`rig ${rig.name}: no hand pose "${pose}"`);
  const out = {};
  for (const b of fingerBones(rig, side)) {
    const second = rig.byName.get(b.parent)?.curl ? 1 : 0;
    const deg = p[FINGER_OF(b.name)][second];
    const h = (deg * Math.PI) / 360;
    out[b.name] = qNorm([b.curl[0] * Math.sin(h), b.curl[1] * Math.sin(h), b.curl[2] * Math.sin(h), Math.cos(h)]);
  }
  return out;
}

export const v3 = { sub: vsub, add: vadd, scale: vscale, dot: vdot, cross: vcross, len: vlen, norm: vnorm };
