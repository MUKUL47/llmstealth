#!/usr/bin/env node
// Promotes retargeted mocap from clips-imported/ into clips/ (the main library), fitted to the speeds games need.
//   node tools/derive-clips.mjs [names...]
// Mocap is the base and procedural maths is only the fit (critic round 1, NI1): retime the cycle (cadence), warp the
// stride (scale the feet's fore-aft path, so the planted foot moves at the new speed: Heuvel, "The Right Foot in the
// Wrong Place", SIGGRAPH 2021), lower the hips, lean the torso, tuck the arms, then lock the feet again with the same
// two-bone IK as tools/retarget-clean.mjs. Clip speeds stay m/s; targets/<game>-characters.json maps game gaits.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { authoringRig, bodyScale, scaleClip, forward, qMul, qInv, qNorm, qRotate, qAxis, qFromBasis, v3 } from '../engine/skeleton.mjs';
import { fk, applyIk, lockFeet, slide, slerp } from './retarget-clean.mjs';
import { clearArms, clampClipWrists } from './arm-tidy.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const FPS = 30;
// Authored at the pre-scale size: imported clips are scaled down to it on load and back up on write (scale fix 2026-12-18).
const rig = authoringRig(ROOT, 'humanoid-v2');
const SCALE = bodyScale(rig);
const BODY = rig.bones.filter((b) => !b.curl);
const HIPS_REST = rig.byName.get('hips').head;
const FEET = ['left', 'right'];
const r6 = (v) => { const r = Math.round(v * 1e6) / 1e6; return r === 0 ? 0 : r; };
const q = qAxis;

function load(name) {
  const clip = scaleClip(JSON.parse(readFileSync(join(ROOT, 'clips-imported', `${name}.json`), 'utf8')), 1 / SCALE);
  const prov = JSON.parse(readFileSync(join(ROOT, 'clips-imported', 'index.json'), 'utf8')).clips.find((c) => c.name === name);
  const frames = [];
  for (let f = 0; f < clip.frames; f++) {
    const r = {};
    for (const b of BODY) r[b.name] = clip.tracks[b.name].rotation[f].slice(1);
    frames.push({ r, hips: v3.add(HIPS_REST, clip.tracks.hips.translation[f].slice(1)) });
  }
  return { clip, prov, frames };
}

// Cyclic resample to m frames: slerp rotations, lerp the hips.
function retime(frames, m) {
  const n = frames.length;
  return Array.from({ length: m }, (_, j) => {
    const t = (j * n) / m, a = Math.floor(t) % n, b = (a + 1) % n, s = t - Math.floor(t);
    const r = {};
    for (const k of Object.keys(frames[a].r)) r[k] = slerp(frames[a].r[k], frames[b].r[k], s);
    return { r, hips: frames[a].hips.map((v, i) => v + (frames[b].hips[i] - v) * s) };
  });
}

const sideSign = (side) => (side === 'left' ? 1 : -1);

// Body edits that do not touch the feet; the legs are re-solved afterwards.
function shape(frames, o) {
  // Mean upper-arm pose, so a reduced swing keeps the clip's own carry instead of collapsing to the T-pose.
  const meanArm = {};
  for (const side of FEET) {
    for (const bone of [`${side}UpperArm`, `${side}LowerArm`]) {
      let acc = frames[0].r[bone];
      frames.forEach((fr, i) => { if (i) acc = slerp(acc, fr.r[bone], 1 / (i + 1)); });
      meanArm[bone] = acc;
    }
  }
  const meanY = frames.reduce((a, fr) => a + fr.hips[1], 0) / frames.length;
  return frames.map((fr) => {
    const r = { ...fr.r };
    // bobScale damps the take's vertical hip travel (a careful walk that lunges 12 cm); the leg IK re-solves under it.
    if (o.bobScale !== undefined) fr = { ...fr, hips: [fr.hips[0], meanY + (fr.hips[1] - meanY) * o.bobScale, fr.hips[2]] };
    if (o.lean) {
      r.spine = qNorm(qMul(q('x', o.lean * 0.5), r.spine));
      r.chest = qNorm(qMul(q('x', o.lean * 0.5), r.chest));
      // Head stays level and looks ahead: undo most of the added lean at the neck and head (critic N10).
      const keep = o.headKeep ?? 0.15;
      r.neck = qNorm(qMul(q('x', -o.lean * (1 - keep) * 0.4), r.neck));
      r.head = qNorm(qMul(q('x', -o.lean * (1 - keep) * 0.6), r.head));
    }
    for (const side of FEET) {
      const s = sideSign(side);
      if (o.armSwing !== undefined) {
        r[`${side}UpperArm`] = slerp(meanArm[`${side}UpperArm`], r[`${side}UpperArm`], o.armSwing);
        r[`${side}LowerArm`] = slerp(meanArm[`${side}LowerArm`], r[`${side}LowerArm`], o.armSwing);
      }
      // Negative X in the chest frame carries the arm forward (make-clips armPose convention).
      if (o.armForward) r[`${side}UpperArm`] = qNorm(qMul(q('x', -o.armForward), r[`${side}UpperArm`]));
      if (o.armIn) r[`${side}UpperArm`] = qNorm(qMul(q('z', -s * o.armIn), r[`${side}UpperArm`]));
      if (o.elbow) r[`${side}LowerArm`] = qNorm(qMul(r[`${side}LowerArm`], q('y', -s * o.elbow)));
    }
    return { ...fr, r, hips: [fr.hips[0], fr.hips[1] - (o.hipDrop ?? 0), fr.hips[2]] };
  });
}

// Feet keep their own path (stride-scaled fore-aft) and rotation while the body above them changed.
// `lift` scales each foot's height above its lowest point: a higher swing (knee lift) for the run (critic N2-3).
function refit(orig, shaped, k, lift = 1) {
  const w = fk(orig);
  const low = Object.fromEntries(FEET.map((side) => [side, Math.min(...w.map((wf) => wf[`${side}Foot`].p[1]))]));
  const targets = w.map((wf) => Object.fromEntries(FEET.map((side) => {
    const p = wf[`${side}Foot`].p;
    return [side, { p: [p[0], low[side] + (p[1] - low[side]) * lift, p[2] * k], q: wf[`${side}Foot`].q, w: 1 }];
  })));
  return applyIk(shaped, targets);
}

// Head level (critic N2-8): mocap heads look at the floor; turn neck and head so the face's mean pitch is `pitch`
// (0 = level) and keep half of the take's own head motion around it.
function levelHead(frames, pitch = 0) {
  const w = fk(frames);
  const pitchOf = (wf) => { const f = qRotate(wf.head.q, [0, 0, 1]); return Math.atan2(-f[1], Math.hypot(f[0], f[2])) * 180 / Math.PI; };
  const p = w.map(pitchOf);
  const mean = p.reduce((a, b) => a + b, 0) / p.length;
  return frames.map((fr, i) => {
    const fix = (mean - pitch) + 0.5 * (p[i] - mean);
    return { ...fr, r: { ...fr.r, neck: qNorm(qMul(q('x', -fix * 0.4), fr.r.neck)), head: qNorm(qMul(q('x', -fix * 0.6), fr.r.head)) } };
  });
}

function derive(name, spec) {
  const { clip: src, prov, frames: base } = load(spec.from);
  let frames = spec.frames && spec.frames !== base.length ? retime(base, spec.frames) : base;
  const n = frames.length;
  const retimedSpeed = (src.rootMotion.speed * base.length) / n;
  const speed = spec.ship ? spec.ship / SCALE : spec.speed ?? retimedSpeed;
  const k = speed / retimedSpeed;
  let shaped = shape(frames, spec);
  if (spec.headLevel !== undefined) shaped = levelHead(shaped, spec.headLevel);
  frames = refit(frames, shaped, k, spec.lift ?? 1);
  const locked = lockFeet(frames, speed, true, speed === 0);
  frames = locked.frames;
  const after = slide(frames, speed, true);
  const tracks = {};
  for (const b of BODY) tracks[b.name] = { rotation: frames.map((fr, f) => [f, ...(b.name === 'root' ? [0, 0, 0, 1] : qNorm(fr.r[b.name])).map(r6)]) };
  tracks.hips.translation = frames.map((fr, f) => [f, ...v3.sub(fr.hips, HIPS_REST).map(r6)]);
  if (spec.reverse) {
    // Played backwards: the body walks toward -Z while facing +Z (a body drag). Frame 0 stays frame 0.
    for (const tr of Object.values(tracks)) for (const key of ['rotation', 'translation']) {
      if (!tr[key]) continue;
      const vals = tr[key].map((row) => row.slice(1));
      tr[key] = vals.map((_, f) => [f, ...vals[(n - f) % n]]);
    }
  }
  const period = n / FPS, cycle = speed * period;
  const stance = Math.round(((locked.stance.left + locked.stance.right) / 2) * 100) / 100;
  const sp = spec.ship ? speed : Math.round(speed * 1000) / 1000;
  const clip = {
    $schema: '../schema/clip.schema.json',
    clipVersion: 1,
    name,
    label: spec.label,
    ...(spec.hands ? { hands: spec.hands } : {}),
    rig: rig.name,
    fps: FPS,
    frames: n,
    loop: true,
    layer: 'base',
    source: 'tools/derive-clips.mjs',
    references: [
      `Derived from clips-imported/${spec.from}.json: ${prov.library}, clip "${prov.original}"; licence ${prov.licence}; ${prov.url}.`,
      ...src.references.filter((r) => r.startsWith('The data used')),
      `Fit: ${base.length} → ${n} frames, stride × ${k.toFixed(3)}, hips ${-(spec.hipDrop ?? 0)} m, lean ${spec.lean ?? 0}°, arm swing × ${spec.armSwing ?? 1}; feet re-locked with two-bone IK (tools/retarget-clean.mjs).`,
      ...(spec.references ?? []),
    ],
    rootMotion: {
      mode: 'in-place', direction: spec.reverse ? '-z' : '+z', speed: sp,
      stride: {
        speed: sp, period: Math.round(period * 1e4) / 1e4, cycle: Math.round(sp * period * 1e4) / 1e4, step: Math.round((sp * period / 2) * 1e4) / 1e4,
        stance, cadence: Math.round((120 / period) * 10) / 10,
        maths: `${n} frames ÷ 30 fps = ${period.toFixed(4)} s per cycle (two steps); ${sp.toFixed(4)} m/s × ${period.toFixed(4)} s = ${cycle.toFixed(4)} m per cycle, ${(cycle / 2).toFixed(4)} m per step. Mocap cycle retimed and stride-warped to this speed; planted feet re-locked.`,
      },
    },
    tracks,
  };
  scaleClip(clip, SCALE, { label: !spec.ship });
  if (spec.ship) clip.rootMotion.speed = clip.rootMotion.stride.speed = spec.ship;
  clampClipWrists(clip);
  clearArms(clip);
  writeFileSync(join(ROOT, 'clips', `${name}.json`), JSON.stringify(clip) + '\n');
  console.log(`${name.padEnd(14)} ${String(n).padStart(3)} f  ${clip.rootMotion.speed} m/s  from ${spec.from} (stride × ${k.toFixed(3)})  slide L ${after.left} mm R ${after.right} mm`);
}

// `ship`: the shipped m/s, the game gait's speed, so the clip plays at rate 1.0 on the 1.70 m body (scale fix
// 2026-12-18). The run takes 21 frames (171 spm, was 22 and 164) so its step stays 1.2 m on the shorter legs.
const SPECS = {
  jog: {
    from: 'jog', ship: 2.85, label: 'Jog: CMU mocap 35_17, upright and easy (2.85 m/s; the civilian run plays it at 1.10)', hands: { left: 'relaxed', right: 'relaxed' },
  },
  // Critic N2-3 / N3-7: the run must not be the jog a frame apart at 55 px. Authored at the game run (3.44 m/s, rate 1.0)
  // at 164 spm and a 1.26 m step; round 3 pushes the shape: about 20° trunk lean, arms pumped near 90° at the elbow with a
  // bigger swing, and a higher knee lift (validate/silhouette.mjs gates the walk/run overlap). Loco polish: elbow +10, not
  // +40: the take already bends 96-118°, and 127-151° folded the fists into the chunky chest.
  run: {
    from: 'jog', frames: 21, ship: 3.4375, lean: 20, armSwing: 1.4, elbow: 10, armForward: 4, armIn: -20, lift: 1.6, headKeep: 0.25, hands: { left: 'fist', right: 'fist' },
    label: 'Run: the CMU jog driven harder, 171 steps/min and a 1.20 m step, leaning, arms pumping (3.44 m/s)',
    references: ['Running cadence about 160-170 steps/min with 1.2-1.3 m steps at 3.4 m/s (critic round 2, N2-2); stride frequency ≈ 75 + 3.0 × speed strides/min (wearable-data study, PubMed 31079578).'],
  },
  sneak: {
    from: 'sneak', label: 'Sneak: CMU mocap 139_29, hunched, hands forward, careful placement (0.6 m/s)',
  },
  // Critic N2-2/N2-8: CMU 91_18 "careful walk, looking around" retimed for speed set B to 90 spm at the game's
  // cautious speed (0.47 m/s, rate 1.0, 0.31 m steps: a searching creep), the head brought level so the eyes look ahead rather than at the floor. The
  // take's lunge is flattened (bobScale 0); the leg IK then puts back about 5 cm of bob where the feet need reach.
  walk_cautious: {
    from: 'careful_walk', frames: 40, ship: 0.46875, headLevel: 0, armSwing: 0.8, bobScale: 0,
    label: 'Cautious walk: CMU 91_18 careful walk (window 18-26 s), 90 steps/min, eyes level and ahead (0.47 m/s)',
  },
};

const only = new Set(process.argv.slice(2));
for (const [name, spec] of Object.entries(SPECS)) if (!only.size || only.has(name)) derive(name, spec);
