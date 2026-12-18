#!/usr/bin/env node
// Key-pose clips for rig humanoid-v2 (critic round 4, NI4-4): stop clips and the owner's simple stealth set.
//   node tools/make-keyclips.mjs [names...]
// A clip is a few body keys (a pose taken from an existing clip's frame, plus bone offsets, hand IK and a root
// transform) and, per foot, its own keys on the floor. Between keys the body eases; a foot whose flat position does
// not change stays planted (it only rolls about its heel or toe), otherwise it swings on an arc. Legs are solved per
// frame with two-bone IK, so planted soles do not move in the world and the root carries the travel (root motion).
// Reads clips/*.json written by tools/make-clips.mjs and tools/derive-clips.mjs; run it after them.
import { writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { authoringRig, bodyScale, scaleClip, solveLeg, solveArm, forward, qAxis, qMul, qInv, qNorm, qRotate, qFromBasis, handPose, v3 } from '../engine/skeleton.mjs';
import { clipPose, footContacts } from '../engine/character.mjs';
import { clearArms } from './arm-tidy.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const FPS = 30;
// Authored at the pre-scale size: source clips are scaled down on read, results up on write (scale fix 2026-12-18).
const rig = authoringRig(ROOT, 'humanoid-v2');
const SCALE = bodyScale(rig);
const HIPS_Y = rig.byName.get('hips').head[1];
const HIP_OFFSET = rig.byName.get('leftUpperLeg').offset;
const LEG = v3.len(rig.byName.get('leftLowerLeg').offset) + v3.len(rig.byName.get('leftFoot').offset);
const CONTACT_REACH = Math.cos((2 * Math.PI) / 180) * LEG;
const HEEL = rig.footContacts.heel, TOE = rig.footContacts.toe;
const SIDES = ['left', 'right'];

const r6 = (v) => { const r = Math.round(v * 1e6) / 1e6; return r === 0 ? 0 : r; };
const r4 = (v) => { const r = Math.round(v * 1e4) / 1e4; return r === 0 ? 0 : r; };
const q = (axis, deg) => qAxis(axis, deg);
const qs = (...l) => l.reduce((a, b) => qMul(a, b));
const qE = (x, y, z) => qs(q('z', z), q('y', y), q('x', x));
const lerp = (a, b, s) => a + (b - a) * s;
const lerp3 = (a, b, s) => [0, 1, 2].map((k) => lerp(a[k], b[k], s));
const EASES = {
  smooth: (s) => s * s * (3 - 2 * s),
  out: (s) => 1 - (1 - s) ** 2,
  in: (s) => s * s,
  linear: (s) => s,
};
function nlerp(a, b, s) {
  const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const bb = d < 0 ? b.map((v) => -v) : b;
  return qNorm(a.map((v, k) => lerp(v, bb[k], s)));
}
const clip = (name) => scaleClip(JSON.parse(readFileSync(join(ROOT, 'clips', `${name}.json`), 'utf8')), 1 / SCALE);
const deg = (rad) => (rad * 180) / Math.PI;

// A clip frame as a full pose, finger joints included, so a key blends the hand pose too.
function framePose(c, f) {
  const pose = clipPose(c, f);
  for (const side of SIDES) {
    for (const [b, r] of Object.entries(handPose(rig, side, c.hands?.[side] ?? rig.hands.default))) if (!pose[b]) pose[b] = { r, t: [0, 0, 0] };
  }
  return pose;
}
const copyPose = (p) => Object.fromEntries(Object.entries(p).map(([b, l]) => [b, { r: [...(l.r ?? [0, 0, 0, 1])], t: [...(l.t ?? [0, 0, 0])] }]));
// Local rotation offsets (degrees, X then Y then Z) applied after the bone's own rotation.
function offset(pose, offs, w = 1) {
  const out = copyPose(pose);
  for (const [b, [x, y, z]] of Object.entries(offs)) out[b] = { ...(out[b] ?? { t: [0, 0, 0] }), r: qNorm(qMul(out[b]?.r ?? [0, 0, 0, 1], qE(x * w, y * w, z * w))) };
  return out;
}
const withFingers = (pose, side, name) => {
  const out = copyPose(pose);
  for (const [b, r] of Object.entries(handPose(rig, side, name))) out[b] = { r, t: [0, 0, 0] };
  return out;
};

// --- feet -------------------------------------------------------------------------------------------------------
// A foot on the floor is { flat, yaw, pitch }: `flat` is where its ankle sits with the sole flat (pitch 0), in the
// clip's start frame (the entity at frame 0). Pitch < 0 lifts the toe and rolls about the heel; pitch > 0 lifts the
// heel and rolls about the toe, so the contact point stays put while the pitch changes.
const pivotOf = (pitch) => (pitch < 0 ? HEEL : TOE);
function ankleOf(foot) {
  if (!foot.pitch) return foot.flat;
  const pv = pivotOf(foot.pitch);
  const ground = v3.add(foot.flat, qRotate(q('y', foot.yaw), pv));
  return v3.sub(ground, qRotate(qMul(q('y', foot.yaw), q('x', foot.pitch)), pv));
}
// Foot state from a posed foot joint (world position and rotation in the clip's start frame).
function footFrom(w) {
  const fwd = qRotate(w.q, [0, 0, 1]);
  const yaw = deg(Math.atan2(fwd[0], fwd[2]));
  const pitch = deg(Math.asin(Math.max(-1, Math.min(1, -fwd[1]))));
  // A foot on (or within 2 cm of) the floor is set on it: mocap gaits plant a few millimetres up.
  const sole = Math.min(...[HEEL, TOE].map((pt) => v3.add(w.p, qRotate(w.q, pt))[1]));
  if (sole < 0.02) w = { p: [w.p[0], w.p[1] - sole, w.p[2]], q: w.q };
  if (Math.abs(pitch) < 0.5) return { flat: [...w.p], yaw, pitch: 0 };
  const pv = pivotOf(pitch);
  const ground = v3.add(w.p, qRotate(w.q, pv));
  return { flat: v3.sub(ground, qRotate(q('y', yaw), pv)), yaw, pitch };
}
const rootXf = (root) => ({ p: [root.t[0], 0, root.t[2]], q: q('y', root.yaw ?? 0) });
// Feet of a pose placed with this root transform.
function feetOf(pose, root = { t: [0, 0, 0], yaw: 0 }) {
  const w = forward(rig, { ...pose, root: { r: [0, 0, 0, 1], t: [0, 0, 0] } });
  const R = rootXf(root);
  const out = {};
  for (const side of SIDES) {
    const f = w[`${side}Foot`];
    out[side] = footFrom({ p: v3.add(R.p, qRotate(R.q, f.p)), q: qMul(R.q, f.q) });
  }
  return out;
}
const near = (a, b, tol = 0.01) => v3.len(v3.sub(a.flat, b.flat)) < tol && Math.abs(a.yaw - b.yaw) < 1;

function footAt(keys, f) {
  if (f <= keys[0].f) return { ...keys[0].foot, swing: false };
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1], b = keys[i];
    if (f > b.f) continue;
    const s = (f - a.f) / (b.f - a.f);
    if (near(a.foot, b.foot)) return { flat: a.foot.flat, yaw: a.foot.yaw, pitch: lerp(a.foot.pitch, b.foot.pitch, EASES.smooth(s)), swing: false };
    // Swing: the foot leaves the floor before it travels and lands before it stops (lift on a sine arc).
    const e = EASES.smooth(Math.max(0, Math.min(1, (s - 0.1) / 0.8)));
    const A = ankleOf(a.foot), B = ankleOf(b.foot);
    const lift = (b.lift ?? 0.07) * Math.sin(Math.PI * s);
    return { ankle: [lerp(A[0], B[0], e), lerp(A[1], B[1], e) + lift, lerp(A[2], B[2], e)], yaw: lerp(a.foot.yaw, b.foot.yaw, e), pitch: lerp(a.foot.pitch, b.foot.pitch, e), swing: true };
  }
  return { ...keys[keys.length - 1].foot, swing: false };
}

function reachNeed(hipsT, hipsR, side, ankle) {
  const off = [side === 'left' ? HIP_OFFSET[0] : -HIP_OFFSET[0], HIP_OFFSET[1], HIP_OFFSET[2]];
  const H = v3.add([hipsT[0], HIPS_Y + hipsT[1], hipsT[2]], qRotate(hipsR, off));
  const v = v3.sub(ankle, H);
  if (v3.len(v) <= CONTACT_REACH) return 0;
  return H[1] - ankle[1] - Math.sqrt(Math.max(0, CONTACT_REACH ** 2 - Math.hypot(v[0], v[2]) ** 2));
}

// Lowest sole point of a posed foot over the floor by more than 1 cm.
function airborne(pose, side) {
  const w = forward(rig, { ...pose, root: { r: [0, 0, 0, 1], t: [0, 0, 0] } })[`${side}Foot`];
  return Math.min(...[HEEL, TOE].map((pt) => v3.add(w.p, qRotate(w.q, pt))[1])) > 0.01;
}

// --- arms -------------------------------------------------------------------------------------------------------
const GRIP = (side) => [side === 'left' ? rig.hands.grip[0] : -rig.hands.grip[0], rig.hands.grip[1], rig.hands.grip[2]];
function handFrame(side, fingers, palm) {
  const f = v3.norm(fingers);
  const X = side === 'left' ? f : v3.scale(f, -1);
  const np = v3.scale(palm, -1);
  const Y = v3.norm(v3.sub(np, v3.scale(f, v3.dot(np, f))));
  return qFromBasis(X, Y, v3.cross(X, Y));
}
// Puts a hand's grip point on `target` (root frame of the pose) with the chest where this pose has it.
function reach(pose, side, { target, fingers, palm, pole }) {
  const w = forward(rig, { ...pose, root: { r: [0, 0, 0, 1], t: [0, 0, 0] } });
  // solveArm answers in the chest frame and assumes the shoulder joint at rest (no clip keys it).
  const arm = solveArm(rig, side, w.chest, target, handFrame(side, fingers, palm), GRIP(side), pole);
  const out = copyPose(pose);
  out[`${side}UpperArm`] = { r: arm.upper, t: [0, 0, 0] };
  out[`${side}LowerArm`] = { r: arm.lower, t: [0, 0, 0] };
  out[`${side}Hand`] = { r: arm.hand, t: [0, 0, 0] };
  return out;
}

// The knee's direction off the hip-ankle line in a key's own pose (hips frame of the root), cached on the key.
function kneePole(key, side) {
  key.poles ??= {};
  if (!(side in key.poles)) {
    const w = forward(rig, { ...key.pose, root: { r: [0, 0, 0, 1], t: [0, 0, 0] } });
    const H = w[`${side}UpperLeg`].p, K = w[`${side}LowerLeg`].p, A = w[`${side}Foot`].p;
    const d = v3.norm(v3.sub(A, H));
    const k = v3.sub(K, H);
    const perp = v3.sub(k, v3.scale(d, v3.dot(k, d)));
    key.poles[side] = v3.len(perp) > 0.01 ? v3.norm(perp) : null;
  }
  return key.poles[side];
}

// --- the clip solver --------------------------------------------------------------------------------------------
// spec: { frames, body: [{ f, pose, root: { t, yaw }, ease }], feet: { left: [{ f, foot, lift }], right }, rootAt?(f) }
function solve(spec) {
  const out = [];
  for (let f = 0; f < spec.frames; f++) {
    let i = spec.body.findIndex((k) => k.f >= f);
    if (i < 0) i = spec.body.length - 1;
    const b = spec.body[i], a = spec.body[Math.max(0, i - 1)];
    const s = b === a ? 1 : EASES[b.ease ?? 'smooth']((f - a.f) / (b.f - a.f));
    const pose = {};
    for (const name of new Set([...Object.keys(a.pose), ...Object.keys(b.pose)])) {
      const pa = a.pose[name] ?? { r: [0, 0, 0, 1], t: [0, 0, 0] }, pb = b.pose[name] ?? pa;
      pose[name] = { r: nlerp(pa.r ?? [0, 0, 0, 1], pb.r ?? [0, 0, 0, 1], s), t: lerp3(pa.t ?? [0, 0, 0], pb.t ?? [0, 0, 0], s) };
    }
    const root = spec.rootAt ? spec.rootAt(f) : { t: lerp3(a.root?.t ?? [0, 0, 0], b.root?.t ?? [0, 0, 0], s), yaw: lerp(a.root?.yaw ?? 0, b.root?.yaw ?? 0, s) };
    pose.root = { r: q('y', root.yaw), t: [root.t[0], 0, root.t[2]] };
    const R = rootXf(root), inv = qInv(R.q);
    const toLocal = (p) => qRotate(inv, v3.sub(p, R.p));
    const feet = Object.fromEntries(SIDES.map((side) => {
      const ft = footAt(spec.feet[side], f);
      return [side, { ankle: toLocal(ft.ankle ?? ankleOf(ft)), yaw: ft.yaw - root.yaw, pitch: ft.pitch }];
    }));
    const poleS = b === a ? 1 : s;
    const hipsT = [...pose.hips.t], hipsR = pose.hips.r;
    hipsT[1] -= Math.max(0, ...SIDES.map((side) => reachNeed(hipsT, hipsR, side, feet[side].ankle)));
    pose.hips = { r: hipsR, t: hipsT };
    const hipsWorld = { p: [hipsT[0], HIPS_Y + hipsT[1], hipsT[2]], q: hipsR };
    for (const side of SIDES) {
      const ft = feet[side];
      const rad = (ft.yaw * Math.PI) / 180;
      // Knee points where the foot points (plus a little of the body's forward), as in make-clips.
      // Knee direction blends between the keys' own knees, so a mocap key (a run's swing leg) keeps its knee plane.
      const pa = kneePole(a, side), pb = kneePole(b, side);
      const pole = pa && pb ? v3.norm(lerp3(pa, pb, poleS)) : v3.norm(v3.add([Math.sin(rad), 0, Math.cos(rad)], [0, 0, 0.3]));
      const leg = solveLeg(rig, side, hipsWorld, ft.ankle, pole);
      pose[`${side}UpperLeg`] = { r: leg.thigh, t: [0, 0, 0] };
      pose[`${side}LowerLeg`] = { r: leg.shin, t: [0, 0, 0] };
      pose[`${side}Foot`] = { r: qNorm(qMul(qInv(leg.shinWorld), qMul(q('y', ft.yaw), q('x', ft.pitch)))), t: [0, 0, 0] };
    }
    out.push(pose);
  }
  return out;
}

// Left and right bone names swap in a mirrored pose or offset set.
const swapSide = (b) => (b.startsWith('left') ? 'right' + b.slice(4) : b.startsWith('right') ? 'left' + b.slice(5) : b);

function writeClip(name, { label, loop = false, poses, references, rootMotion, hands, events, prop, clear = false }) {
  const tracks = {};
  poses.forEach((pose, f) => {
    for (const b of rig.bones) {
      const l = pose[b.name];
      if (!l) continue;
      const tr = (tracks[b.name] ??= {});
      (tr.rotation ??= []).push([f, ...qNorm(l.r).map(r6)]);
      if (['root', 'hips'].includes(b.name)) (tr.translation ??= []).push([f, ...(l.t ?? [0, 0, 0]).map(r6)]);
    }
  });
  const c = {
    $schema: '../schema/clip.schema.json', clipVersion: 1, name, label, rig: rig.name, fps: FPS, frames: poses.length, loop, layer: 'base',
    ...(hands ? { hands } : {}), ...(events ? { events: structuredClone(events) } : {}), ...(prop ? { prop } : {}),
    references, rootMotion: structuredClone(rootMotion), source: 'tools/make-keyclips.mjs', tracks,
  };
  scaleClip(c, SCALE);
  // Stops blend gait arms into idle arms; the in-betweens can still graze the body (tools/arm-tidy.mjs).
  if (clear) clearArms(c);
  const text = JSON.stringify(c, null, 1).replace(/\[\n\s+([^[\]{}]*?)\n\s*\]/g, (m, inner) => `[${inner.replace(/\s*\n\s*/g, ' ')}]`);
  writeFileSync(join(ROOT, 'clips', `${name}.json`), text + '\n');
  const d = c.rootMotion.delta ? ` delta ${c.rootMotion.delta.map((v) => v.toFixed(2)).join(',')}` : '';
  console.log(`${name.padEnd(20)} ${String(poses.length).padStart(3)} frames${d}`);
}
const rootTrack = (poses) => {
  const a = poses[0].root.t, b = poses[poses.length - 1].root.t;
  return [r6(b[0] - a[0]), 0, r6(b[2] - a[2])];
};

const REF = {
  stop: [
    "A stop plants the lead foot, brings the trailing foot up through the air and sets it down beside it, while the body decelerates over the planted feet: no foot moves on the floor (critic round 4, N4-2 option a; Heuvel, 'The Right Foot in the Wrong Place', SIGGRAPH 2021: a foot lands and lifts without sliding while its base is still).",
    'Picked by the contact the gait ends on (left or right heel strike, manifest `contacts`) and started at that frame; the root carries the stopping distance (Epic, Distance Matching in Unreal Engine: stops are driven by the distance left, so the clip states it as `rootMotion.delta`).',
  ],
  keys: ["Key poses first, then the in-betweens (Williams, The Animator's Survival Kit, from memory); built from existing clip frames with offsets, legs solved with two-bone IK so planted feet stay put (critic round 4, NI4-4)."],
};

const wanted = new Set(process.argv.slice(2));
const want = (n) => !wanted.size || wanted.has(n);
const IDLE = clip('idle'), CROUCH = clip('crouch_idle');
const idle0 = framePose(IDLE, 0), crouch0 = framePose(CROUCH, 0);

// --- stops ------------------------------------------------------------------------------------------------------
// One per gait and lead foot. Walks stop in one step (the trailing foot closes); runs take a braking step past the
// lead foot and close with the other. The root eases from the gait speed to rest with a cubic (zero end jerk).
const STOPS = {
  walk_guard: { end: 'idle', steps: 1 },
  // The cautious mocap walk steps narrow, nearly crossing: a one-step stop would slide the hips 10-19 cm sideways.
  walk_cautious: { end: 'idle', steps: 2, brake: 0.12 },
  walk: { end: 'idle', steps: 1 },
  walk_player: { end: 'idle', steps: 1 },
  crouch_walk: { end: 'crouch_idle', steps: 1 },
  jog: { end: 'idle', steps: 2, brake: 0.45 },
  run: { end: 'idle', steps: 2, brake: 0.55 },
};
function stopClip(gaitName, lead, p) {
  const g = clip(gaitName), endC = clip(p.end);
  const v = g.rootMotion.speed;
  const contacts = footContacts(rig, g);
  const f0 = contacts[lead][0];
  const trail = lead === 'left' ? 'right' : 'left';
  const start = framePose(g, f0);
  const end = framePose(endC, 0);
  const sF = feetOf(start), eF = feetOf(end);
  // The end stance is the end clip's, placed so the lead foot ends where the gait put it (walks) or one braking
  // step further on (runs, where both feet move).
  const along = p.steps === 1 ? sF[lead].flat[2] - eF[lead].flat[2] : sF[lead].flat[2] + p.brake - eF[trail].flat[2];
  const D = Math.max(0.15, along);
  // Ease z = D (1 - (1 - s)^k) starts at k D / T = v; k between 1.5 and 3 keeps the stop firm but not abrupt.
  const T = Math.max(Math.min((3 * D) / v, 0.9), Math.max(0.4, (1.5 * D) / v));
  const k = (v * T) / D;
  const frames = Math.round((T + 0.2) * FPS);
  const fT = Math.round(T * FPS);
  // Walks: the root also takes the lead foot's small sideways offset, so the end stance is the end clip's exactly.
  const DX = p.steps === 1 ? sF[lead].flat[0] - eF[lead].flat[0] : 0;
  const fin = feetOf(end, { t: [DX, 0, D], yaw: 0 });
  // The trailing foot of a walk is still on its toe at the lead's heel strike; it leaves on the gait's own timing.
  const period = g.frames / FPS;
  const stance = g.rootMotion.stride?.stance ?? 0.5;
  const trailLeft = Math.max(0, Math.round((stance - 0.5) * period * FPS));
  const swing = Math.max(8, Math.round((1 - stance) * period * FPS * 1.15));
  const feet = { [lead]: [], [trail]: [] };
  const leadFlat = { ...sF[lead], pitch: 0 };
  if (p.steps === 1) {
    feet[lead] = [{ f: 0, foot: sF[lead] }, { f: 5, foot: leadFlat }, { f: frames - 1, foot: leadFlat }];
    const lift = { ...sF[trail], pitch: Math.max(sF[trail].pitch, 25) };
    const tk = [{ f: 0, foot: sF[trail] }];
    if (trailLeft > 0 && !airborne(start, trail)) tk.push({ f: trailLeft, foot: lift });
    const land = Math.min(fT, tk[tk.length - 1].f + swing);
    tk.push({ f: land, foot: { ...fin[trail], flat: [fin[trail].flat[0], fin[trail].flat[1], fin[trail].flat[2]] }, lift: 0.06 }, { f: frames - 1, foot: fin[trail] });
    feet[trail] = tk;
  } else {
    // Run: the trailing foot is in the air at the lead's strike, lands one braking step ahead, then the lead closes.
    const land1 = Math.round(swing * 0.8);
    const land2 = Math.min(fT, land1 + swing);
    feet[trail] = [{ f: 0, foot: sF[trail] }, { f: land1, foot: fin[trail], lift: 0.08 }, { f: frames - 1, foot: fin[trail] }];
    feet[lead] = [{ f: 0, foot: sF[lead] }, { f: 4, foot: leadFlat }, { f: Math.min(land1 + 2, land2 - 6), foot: { ...leadFlat, pitch: 25 } }, { f: land2, foot: fin[lead], lift: 0.06 }, { f: frames - 1, foot: fin[lead] }];
  }
  const ease = (s) => 1 - (1 - s) ** k;
  return {
    frames,
    body: [{ f: 0, pose: start, root: { t: [0, 0, 0] } }, { f: fT, pose: end, root: { t: [DX, 0, D] }, ease: 'out' }, { f: frames - 1, pose: end, root: { t: [DX, 0, D] } }],
    feet,
    rootAt: (f) => ({ t: [DX * EASES.smooth(Math.min(1, f / fT)), 0, D * ease(Math.min(1, f / fT))], yaw: 0 }),
    meta: { gait: gaitName, lead, startFrame: f0, speed: v, distance: r4(D), duration: r4(frames / FPS), end: p.end, hands: endC.hands },
  };
}
for (const [gait, p] of Object.entries(STOPS)) {
  for (const lead of SIDES) {
    const name = `${gait}_stop_${lead === 'left' ? 'L' : 'R'}`;
    if (!want(name)) continue;
    const spec = stopClip(gait, lead, p);
    const poses = solve(spec);
    writeClip(name, {
      label: `Stop from ${gait} (${spec.meta.speed} m/s) on the ${lead} heel strike (gait frame ${spec.meta.startFrame}): ${p.steps === 1 ? 'the trailing foot steps up beside it' : 'a braking step, then the feet close'}, ends in ${p.end} ${spec.meta.distance} m on`,
      poses, references: [...REF.stop, ...REF.keys],
      rootMotion: { mode: 'root', direction: '+z', speed: 0, delta: rootTrack(poses) }, clear: true,
      events: [{ name: 'from', frame: 0, gait, gaitFrame: spec.meta.startFrame, foot: lead, note: `start this clip at ${gait} frame ${spec.meta.startFrame} (the ${lead} heel strike), rate 1, with the entity's speed handed to the root` }],
    });
  }
}

// --- transitions between stances (crouch in and out) --------------------------------------------------------------
// The anchor foot stays planted; the root moves so the end stance has the anchor where it already is; the other foot
// steps. So the end pose is the target clip's frame 0 exactly, and a cross-fade into it slides nothing.
function stance(fromPose, toPose, { anchor, frames, mid, stepAt = [0.15, 0.75], extraKeys = [] }) {
  const other = anchor === 'left' ? 'right' : 'left';
  const sF = feetOf(fromPose), eRel = feetOf(toPose);
  const d = v3.sub(sF[anchor].flat, eRel[anchor].flat);
  const rootEnd = { t: [d[0], 0, d[2]], yaw: 0 };
  const eF = feetOf(toPose, rootEnd);
  const body = [{ f: 0, pose: fromPose, root: { t: [0, 0, 0], yaw: 0 } }, ...extraKeys, { f: frames - 1, pose: toPose, root: rootEnd, ease: 'smooth' }];
  if (mid) body.splice(1, 0, { ...mid, root: { t: lerp3([0, 0, 0], rootEnd.t, mid.f / (frames - 1)), yaw: 0 } });
  return {
    frames,
    body,
    feet: {
      [anchor]: [{ f: 0, foot: sF[anchor] }, { f: frames - 1, foot: { ...sF[anchor], pitch: eF[anchor].pitch } }],
      [other]: near(sF[other], eF[other]) ? [{ f: 0, foot: sF[other] }, { f: frames - 1, foot: sF[other] }]
        : [{ f: 0, foot: sF[other] }, { f: Math.round(stepAt[0] * (frames - 1)), foot: sF[other] }, { f: Math.round(stepAt[1] * (frames - 1)), foot: eF[other], lift: 0.05 }, { f: frames - 1, foot: eF[other] }],
    },
    rootEnd,
  };
}
const CROUCH_REF = ['Stand to crouch about 0.35 s: the hips drop about 40% while the free foot steps back, so one knee ends forward (critic round 4, section 5).', ...REF.keys];
if (want('crouch_in')) {
  const spec = stance(idle0, crouch0, { anchor: 'left', frames: 12, stepAt: [0.05, 0.8] });
  const poses = solve(spec);
  writeClip('crouch_in', { label: 'Stand to crouch (0.4 s): hips drop, the right foot steps back, ends in crouch_idle', poses, references: CROUCH_REF, rootMotion: { mode: 'root', direction: '+z', speed: 0, delta: rootTrack(poses) } });
}
if (want('crouch_out')) {
  const spec = stance(crouch0, idle0, { anchor: 'left', frames: 15, stepAt: [0.1, 0.85] });
  const poses = solve(spec);
  writeClip('crouch_out', { label: 'Crouch to stand (0.5 s): rise over the front foot, the back foot steps up, ends in idle', poses, references: CROUCH_REF, rootMotion: { mode: 'root', direction: '+z', speed: 0, delta: rootTrack(poses) } });
}

// --- peeks (upper body only, over a frozen idle frame or the idle loop) -----------------------------------------------
// Lean to the character's left: spine and chest roll toward +X (negative Z rotation), the head rolls back to level and
// turns a little into the gap. The R set is the exact mirror.
const PEEK = { spine: [0, 4, -12], chest: [0, 6, -15], neck: [0, 6, 10], head: [0, 6, 14], leftUpperArm: [0, 0, 6], rightUpperArm: [0, 0, 8] };
const PEEK_REF = ['Peek: a short lean out of a corner, in within 4-6 frames at 30 fps, a hold, then back (references/03-stealth-actions.md rule 2; mocaponline stealth pack listings).', 'Spine and chest roll 20-25° toward the side, the head counter-rolls to level, feet stay put (critic round 4, section 5).'];
// The idle under a peek is not symmetric (contrapposto), so the R set mirrors the offsets, not the whole pose.
const mirrorOffsets = (offs) => Object.fromEntries(Object.entries(offs).map(([b, [x, y, z]]) => [swapSide(b), [x, -y, -z]]));
function peekPoses(kind, side) {
  const P = side === 'R' ? mirrorOffsets(PEEK) : PEEK;
  if (kind === 'in') return Array.from({ length: 7 }, (_, f) => offset(idle0, P, EASES.out(f / 6)));
  if (kind === 'out') return Array.from({ length: 9 }, (_, f) => offset(idle0, P, 1 - EASES.smooth(f / 8)));
  // Hold: the idle loop (breathing, weight) under the lean, so it loops where idle loops.
  return Array.from({ length: IDLE.frames }, (_, f) => offset(framePose(IDLE, f), P));
}
for (const kind of ['in', 'hold', 'out']) {
  for (const side of ['L', 'R']) {
    const name = `peek_${side}_${kind}`;
    if (!want(name)) continue;
    const poses = peekPoses(kind, side);
    writeClip(name, {
      label: `Peek ${side === 'L' ? 'left' : 'right'}, ${kind}: ${kind === 'in' ? 'lean out in 0.2 s' : kind === 'out' ? 'back to idle in 0.27 s' : 'hold the lean over the idle loop'}`,
      loop: kind === 'hold', poses, references: PEEK_REF, rootMotion: { mode: 'in-place', direction: '+z', speed: 0 },
    });
  }
}

// --- listen ---------------------------------------------------------------------------------------------------------
if (want('listen')) {
  const LISTEN = { chest: [3, 6, -3], neck: [-2, 10, 6], head: [-4, 12, 12], rightUpperArm: [0, 0, 3] };
  const poses = Array.from({ length: IDLE.frames }, (_, f) => offset(framePose(IDLE, f), LISTEN, 1 + 0.12 * Math.sin((2 * Math.PI * f) / IDLE.frames)));
  writeClip('listen', { label: 'Listen: idle stance, head tilted about 15° and turned toward the sound, a slow lean (loop)', loop: true, poses,
    references: ['Listen: idle plus a head tilt of about 15° and a slow chest lean, the gaze socket follows the head (critic round 4, section 5).'],
    rootMotion: { mode: 'in-place', direction: '+z', speed: 0 } });
}

// --- caught -----------------------------------------------------------------------------------------------------------
if (want('caught')) {
  // A flinch (shoulders up, head down, hips dip) as the hands come up palms out, then a settled hold.
  const up = (pose, flinch) => {
    let p = offset(pose, { spine: [4 * flinch, 0, 0], chest: [2 * flinch, 0, 0], neck: [6 + 4 * flinch, 0, 0], head: [6 + 4 * flinch, 0, 0] });
    p.hips = { ...p.hips, t: v3.add(p.hips.t, [0, -0.025 * flinch, -0.01]) };
    for (const [side, s] of [['left', 1], ['right', -1]]) p = reach(p, side, { target: [s * 0.44, 1.62, 0.08], fingers: [s * 0.1, 1, 0], palm: [0, 0, 1], pole: [s, -1, -0.2] });
    return p;
  };
  const flinch = up(idle0, 1), hold = up(idle0, 0.25);
  const fr = 26;
  const spec = { frames: fr, body: [{ f: 0, pose: idle0 }, { f: 8, pose: flinch, ease: 'out' }, { f: 20, pose: hold }, { f: fr - 1, pose: hold }], feet: { left: [], right: [] } };
  const F = feetOf(idle0);
  for (const side of SIDES) spec.feet[side] = [{ f: 0, foot: F[side] }, { f: fr - 1, foot: F[side] }];
  writeClip('caught', { label: 'Caught: hands up palms out with a flinch (0.27 s), settles and holds the last frame (0.87 s)', poses: solve(spec),
    references: ['Caught: arms to shoulder height, palms out, head down about 10°, then hold (critic round 4, section 5).', ...REF.keys],
    rootMotion: { mode: 'in-place', direction: '+z', speed: 0 }, events: [{ name: 'hold', frame: fr - 1, note: 'hold this frame while caught' }] });
}

// --- use high ---------------------------------------------------------------------------------------------------------
if (want('use_high')) {
  const reachUp = (pose, dy) => reach(offset(pose, { chest: [-3, 0, 0], head: [-14, 0, 0], neck: [-8, 0, 0] }), 'right', { target: [-0.14, 1.66 + dy, 0.36], fingers: [0, 0.3, 1], palm: [0, -0.2, 1], pole: [-1, -0.6, -0.4] });
  const a = reachUp(idle0, 0), b = reachUp(idle0, -0.03);
  const fr = 40;
  const F = feetOf(idle0);
  const spec = { frames: fr, body: [{ f: 0, pose: idle0 }, { f: 12, pose: a }, { f: 20, pose: b }, { f: 27, pose: a }, { f: fr - 1, pose: idle0 }],
    feet: Object.fromEntries(SIDES.map((s) => [s, [{ f: 0, foot: F[s] }, { f: fr - 1, foot: F[s] }]])) };
  writeClip('use_high', { label: 'Use high: the right hand reaches to about 1.75 m ahead (a shelf, a switch, a vent), works it, comes back (1.3 s)', poses: solve(spec),
    references: ['Use high: interact with the hand IK target at 1.6-1.8 m (critic round 4, section 5).', ...REF.keys],
    rootMotion: { mode: 'in-place', direction: '+z', speed: 0 }, events: [{ name: 'use', frame: 14, hand: 'right', note: 'the hand reaches the target: fire the interaction here' }] });
}

// --- strike (single character) ----------------------------------------------------------------------------------------
if (want('strike')) {
  // Half step in with the left foot as the right hand winds up beside the head, a chop down and forward to the neck
  // of someone 0.7 m ahead (impact at 0.3 s), then the right foot closes up.
  const F0 = feetOf(idle0);
  const wind = reach(offset(idle0, { spine: [2, -10, 0], chest: [0, -14, 0], neck: [0, 12, 0], head: [0, 10, 0] }), 'right', { target: [-0.3, 1.68, -0.02], fingers: [0, 1, 0.2], palm: [1, 0, 0], pole: [-1, 0.2, -1] });
  let hit = offset(idle0, { spine: [10, 8, 0], chest: [8, 12, 0], neck: [-8, -10, 0], head: [-8, -8, 0] });
  hit.hips = { ...hit.hips, t: v3.add(hit.hips.t, [0, -0.06, 0.06]) };
  hit = reach(hit, 'right', { target: [-0.02, 1.28, 0.6], fingers: [0.2, -0.3, 1], palm: [1, 0, 0], pole: [-1, -0.5, -0.3] });
  const step = 0.32;
  const fr = 22;
  const lf = { ...F0.left, flat: v3.add(F0.left.flat, [0, 0, step]) }, rf = { ...F0.right, flat: v3.add(F0.right.flat, [0, 0, step]) };
  const spec = {
    frames: fr,
    body: [{ f: 0, pose: idle0, root: { t: [0, 0, 0] } }, { f: 5, pose: wind, root: { t: [0, 0, 0.08] }, ease: 'out' }, { f: 9, pose: hit, root: { t: [0, 0, 0.22] }, ease: 'in' }, { f: 14, pose: hit, root: { t: [0, 0, 0.27] } }, { f: fr - 1, pose: idle0, root: { t: [0, 0, step] } }],
    feet: { left: [{ f: 0, foot: F0.left }, { f: 8, foot: lf, lift: 0.05 }, { f: fr - 1, foot: lf }], right: [{ f: 0, foot: F0.right }, { f: 12, foot: F0.right }, { f: 19, foot: rf, lift: 0.05 }, { f: fr - 1, foot: rf }] },
  };
  writeClip('strike', { label: 'Strike from behind (single character, 0.73 s): half step in, right-hand chop to the neck at 0.3 s, recover. The victim plays its own fall from the impact event', poses: solve(spec), hands: { right: 'grip' },
    references: ['Owner 2026-12-17: no paired takedowns; a takedown is one strike plus the victim\'s existing fall (knocked_down) started on the impact event, victim about 0.7 m ahead (critic round 4, section 5).', 'Anticipation, action, follow-through: wind-up at 0.15 s, contact at 0.3 s (Williams, The Animator\'s Survival Kit, from memory).', ...REF.keys],
    rootMotion: { mode: 'root', direction: '+z', speed: 0, delta: [0, 0, step] },
    events: [{ name: 'impact', frame: 9, victim: 'knocked_down', victimOffset: [0, 0, 0.7], note: 'start the victim\'s fall clip (imported knocked_down or death_a) on this frame, the victim 0.7 m ahead facing away' }] });
}

// --- body pick up and drop (single character) ----------------------------------------------------------------------
{
  const DRAG = clip('drag_body');
  const drag0 = framePose(DRAG, 0);
  // Deep squat over the body, back bent, both hands under the arms of someone lying 0.55 m ahead.
  let low = offset(crouch0, { spine: [14, 0, 0], chest: [10, 0, 0], neck: [-14, 0, 0], head: [-10, 0, 0] });
  low.hips = { ...low.hips, t: v3.add(low.hips.t, [0, -0.06, -0.04]) };
  for (const [side, s] of [['left', 1], ['right', -1]]) low = withFingers(reach(low, side, { target: [s * 0.17, 0.42, 0.52], fingers: [-s * 0.3, -0.7, 0.6], palm: [-s, 0, 0], pole: [s, -0.3, -0.6] }), side, 'grip');
  const pickup = (dir) => {
    const from = dir > 0 ? idle0 : drag0, to = dir > 0 ? drag0 : idle0;
    // Feet come from the plain crouch stance: the squat's extra hip drop bends the knees, it does not sink the feet.
    const s1 = stance(from, crouch0, { anchor: 'left', frames: 14, stepAt: [0.05, 0.8] });
    const sF = feetOf(from);
    const lowFeet = feetOf(crouch0, s1.rootEnd);
    const rel = feetOf(to);
    const d = v3.sub(lowFeet.left.flat, rel.left.flat);
    const endRoot = { t: [d[0], 0, d[2]], yaw: 0 };
    const eF = feetOf(to, endRoot);
    const fr = 36;
    const feet = {
      left: [{ f: 0, foot: sF.left }, { f: fr - 1, foot: { ...sF.left, pitch: eF.left.pitch } }],
      right: [{ f: 0, foot: sF.right }, { f: 1, foot: sF.right }, { f: 11, foot: lowFeet.right, lift: 0.05 }, { f: 24, foot: lowFeet.right }, { f: 33, foot: eF.right, lift: 0.05 }, { f: fr - 1, foot: eF.right }],
    };
    const lowKey = { pose: low, root: s1.rootEnd };
    const body = [{ f: 0, pose: from, root: { t: [0, 0, 0] } }, { f: 13, ...lowKey }, { f: 20, ...lowKey }, { f: fr - 1, pose: to, root: endRoot }];
    return { frames: fr, body, feet };
  };
  if (want('body_pickup')) {
    const poses = solve(pickup(1));
    writeClip('body_pickup', { label: 'Pick up a body (1.2 s): squat over it, hands under its arms, rise into the drag_body pose (single character)', poses, hands: { left: 'grip', right: 'grip' },
      references: ['Body pick up: kneel frame, grab under the arms, stand into drag_body; no synced choreography, the victim\'s root follows the drag socket and it plays one lying pose (critic round 4, section 5; references/03 rule 7).', ...REF.keys],
      rootMotion: { mode: 'root', direction: '+z', speed: 0, delta: rootTrack(poses) },
      events: [{ name: 'grab', frame: 16, note: 'hands reach the body: parent the victim to the dragger from here; play drag_body from frame 0 at the end' }] });
  }
  if (want('body_drop')) {
    const poses = solve(pickup(-1));
    writeClip('body_drop', { label: 'Drop a body (1.2 s): from the drag_body pose, squat and lay it down, stand up into idle (single character)', poses, hands: { left: 'grip', right: 'grip' },
      references: ['Body drop: the pick up keys in reverse order with their own timing (critic round 4, section 5).', ...REF.keys],
      rootMotion: { mode: 'root', direction: '+z', speed: 0, delta: rootTrack(poses) },
      events: [{ name: 'release', frame: 20, note: 'hands leave the body: unparent the victim here (it keeps its lying pose)' }] });
  }
}

// --- hide in and out (locker) ------------------------------------------------------------------------------------------
{
  const F0 = feetOf(idle0);
  const depth = 0.6;
  const at = (f, yaw, x, z) => ({ flat: [x, f.flat[1], z], yaw, pitch: 0 });
  const R180 = feetOf(idle0, { t: [0, 0, depth], yaw: 180 });
  const look = (y) => offset(idle0, { neck: [0, y * 0.4, 0], head: [0, y * 0.6, 0], chest: [0, y * 0.2, 0] });
  if (want('hide_in')) {
    const fr = 36;
    const spec = {
      frames: fr,
      body: [{ f: 0, pose: idle0, root: { t: [0, 0, 0], yaw: 0 } }, { f: 10, pose: offset(look(30), { spine: [6, 0, 0] }), root: { t: [0, 0, 0.3], yaw: 30 } }, { f: 22, pose: look(30), root: { t: [0, 0, 0.55], yaw: 130 } }, { f: fr - 1, pose: idle0, root: { t: [0, 0, depth], yaw: 180 } }],
      feet: {
        right: [{ f: 0, foot: F0.right }, { f: 2, foot: F0.right }, { f: 11, foot: at(F0.right, 25, -0.08, 0.38), lift: 0.08 }, { f: 18, foot: at(F0.right, 25, -0.08, 0.38) }, { f: 29, foot: R180.right, lift: 0.06 }, { f: fr - 1, foot: R180.right }],
        left: [{ f: 0, foot: F0.left }, { f: 9, foot: F0.left }, { f: 20, foot: at(F0.left, 110, 0.06, 0.66), lift: 0.08 }, { f: 26, foot: at(F0.left, 110, 0.06, 0.66) }, { f: 34, foot: R180.left, lift: 0.05 }, { f: fr - 1, foot: R180.left }],
      },
    };
    writeClip('hide_in', { label: 'Hide in (a locker or cabinet, 1.2 s): step in 0.6 m, turn 180° to face out, ends in idle; close the door on the end event', poses: solve(spec),
      references: ['Hide enter: step in, turn 180, settle; a door close or a fade covers the inside (references/03 rule list "hide_enter_<spot>"; critic round 4, section 5). The prop\'s hide socket is the end root.', ...REF.keys],
      rootMotion: { mode: 'root', direction: '+z', speed: 0, delta: [0, 0, depth], turn: 180 },
      events: [{ name: 'inside', frame: fr - 1, note: 'the root is on the hide socket facing out: close the door' }] });
  }
  if (want('hide_out')) {
    const fr = 30;
    const E = feetOf(idle0, { t: [0, 0, depth], yaw: 0 });
    const spec = {
      frames: fr,
      body: [{ f: 0, pose: idle0, root: { t: [0, 0, 0] } }, { f: 14, pose: offset(idle0, { spine: [5, 0, 0] }), root: { t: [0, 0, 0.35] } }, { f: fr - 1, pose: idle0, root: { t: [0, 0, depth] } }],
      feet: {
        left: [{ f: 0, foot: F0.left }, { f: 3, foot: F0.left }, { f: 12, foot: at(F0.left, F0.left.yaw, F0.left.flat[0], 0.36), lift: 0.08 }, { f: 18, foot: at(F0.left, F0.left.yaw, F0.left.flat[0], 0.36) }, { f: 27, foot: E.left, lift: 0.05 }, { f: fr - 1, foot: E.left }],
        right: [{ f: 0, foot: F0.right }, { f: 9, foot: F0.right }, { f: 21, foot: E.right, lift: 0.08 }, { f: fr - 1, foot: E.right }],
      },
    };
    writeClip('hide_out', { label: 'Hide out (1.0 s): open the door on the start event, two steps forward 0.6 m out of the hiding spot, ends in idle', poses: solve(spec),
      references: ['Hide exit: a step out (critic round 4, section 5).', ...REF.keys],
      rootMotion: { mode: 'root', direction: '+z', speed: 0, delta: [0, 0, depth] },
      events: [{ name: 'open', frame: 0, note: 'open the door as the clip starts' }] });
  }
}
