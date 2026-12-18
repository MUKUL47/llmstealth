#!/usr/bin/env node
// Turns clips-imported/raw/<name>.json (written by tools/retarget.py) into clips-imported/<name>.json in the
// clips/ schema, and writes clips-imported/index.json (provenance + foot-slide numbers).
//   node tools/retarget-clean.mjs [names...]
// Loops: pick one gait cycle (mocap), make it in place (speed kept as data), close it exactly, start it on left-foot
// contact, then lock planted feet with two-bone IK so the soles hold still at the authored speed.
// One-shots: the hips' ground-plane travel (low-passed) moves to `root`, the rest stays on the hips.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { relaxWrists } from './arm-tidy.mjs';
import { authoringRig, bodyScale, scaleClip, forward, solveLeg, qMul, qInv, qNorm, qRotate, qAxis, v3, REACH } from '../engine/skeleton.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const OUT = join(ROOT, 'clips-imported');
const FPS = 30;
const jobs = JSON.parse(readFileSync(join(ROOT, 'tools', 'retarget-jobs.json'), 'utf8')).clips;
// Raw retargets and the lock run at the pre-scale size; clips are written at the rig's bodyScale (scale fix 2026-12-18).
const rig = authoringRig(ROOT, 'humanoid-v2');
// Finger joints come from the hand pose at library build time, never from the source.
const BODY = rig.bones.filter((b) => !b.curl);
const HIPS_REST = rig.byName.get('hips').head;
const SOLE = rig.footContacts;
const FEET = ['left', 'right'];

const LICENCE = {
  'quaternius-ual': { library: 'Quaternius Universal Animation Library (Standard, v3.0)', licence: 'CC0 1.0', url: 'https://quaternius.itch.io/universal-animation-library' },
  kaykit: { library: 'KayKit Character Animations 1.1 (Kay Lousberg)', licence: 'CC0 1.0', url: 'https://kaylousberg.itch.io/kaykit-character-animations' },
  'cmu-mocap': { library: 'CMU Graphics Lab Motion Capture Database (BVH conversion by B. Hahne)', licence: 'CMU: free for all uses; may be included in commercial products, not resold as data', url: 'http://mocap.cs.cmu.edu/' },
  '100style': { library: '100STYLE locomotion dataset (Mason, Starke, Komura 2022)', licence: 'CC BY 4.0', url: 'https://zenodo.org/records/8127870' },
};

// An in-place clip's root may wander less than this (metres); validate/imported.test.mjs holds clips/ to it too.
export const IN_PLACE_SPAN = 0.01;
const r6 = (v) => { const r = Math.round(v * 1e6) / 1e6; return r === 0 ? 0 : r; };
export const slerp = (a, b, s) => {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const bb = d < 0 ? b.map((v) => -v) : b;
  d = Math.abs(d);
  if (d > 0.9995) return qNorm(a.map((v, i) => v + (bb[i] - v) * s));
  const th = Math.acos(d), sn = Math.sin(th);
  const wa = Math.sin((1 - s) * th) / sn, wb = Math.sin(s * th) / sn;
  return qNorm(a.map((v, i) => v * wa + bb[i] * wb));
};
export const yawOf = (q) => { const f = qRotate(q, [0, 0, 1]); return Math.atan2(f[0], f[2]); };
const yawQ = (rad) => qAxis('y', (rad * 180) / Math.PI);

// frames: [{ r: {bone: q}, hips: [x,y,z] world }] -> FK world per frame, with the entity's travel added.
export function fk(frames) {
  return frames.map((fr) => {
    const pose = {};
    for (const b of rig.bones) pose[b.name] = { r: fr.r[b.name] ?? [0, 0, 0, 1] };
    pose.root.t = fr.root ?? [0, 0, 0];
    pose.hips.t = v3.sub(fr.hips, HIPS_REST);
    return forward(rig, pose);
  });
}
const solePoints = (w, side) => ['heel', 'toe'].map((k) => v3.add(w[`${side}Foot`].p, qRotate(w[`${side}Foot`].q, SOLE[k])));
const lowest = (w, side) => Math.min(...solePoints(w, side).map((p) => p[1]));

// Contact runs per foot: low and nearly still in world space (entity travel included). Cyclic for loops.
export function plants(worlds, speed, loop, side) {
  const n = worlds.length;
  const travel = (f) => [0, 0, (speed * f) / FPS];
  const h = worlds.map((w) => lowest(w, side));
  // Low percentile, not the minimum: one deep frame in a long take would push every other contact above the band.
  const floor = [...h].sort((a, b) => a - b)[Math.floor(h.length * 0.05)];
  const pos = worlds.map((w, f) => v3.add(w[`${side}Foot`].p, travel(f)));
  const still = pos.map((p, f) => {
    const a = loop ? pos[(f - 1 + n) % n] : pos[Math.max(0, f - 1)];
    const b = loop ? pos[(f + 1) % n] : pos[Math.min(n - 1, f + 1)];
    const wrapA = loop && f === 0 ? [0, 0, -speed * n / FPS] : [0, 0, 0];
    const wrapB = loop && f === n - 1 ? [0, 0, speed * n / FPS] : [0, 0, 0];
    const d = v3.sub(v3.add(b, wrapB), v3.add(a, wrapA));
    return Math.hypot(d[0], d[2]) * FPS / 2;
  });
  const down = h.map((y, f) => y < floor + 0.035 && still[f] < Math.max(0.3, speed * 0.25));
  return { down, floor };
}

export function runs(down, loop) {
  const n = down.length, out = [];
  if (down.every(Boolean)) return [[0, n - 1]];
  for (let f = 0; f < n; f++) {
    if (!down[f] || (loop ? down[(f - 1 + n) % n] : f > 0 && down[f - 1])) continue;
    let k = f;
    while ((loop ? down[(k + 1) % n] : k + 1 < n && down[k + 1]) && k - f < n) k++;
    if (k - f >= 1) out.push([f, k]);
  }
  return out;
}

// Make a loop of frames[0..n] (frame n is the pose that should equal frame 0): remove the linear hips drift, spread
// the rotation mismatch over the cycle, and drop frame n.
export function closeLoop(frames) {
  const n = frames.length - 1;
  const D = v3.sub(frames[n].hips, frames[0].hips);
  return frames.slice(0, n).map((fr, f) => {
    const s = f / n;
    const r = {};
    for (const [b, q] of Object.entries(fr.r)) {
      const fix = qNorm(qMul(frames[0].r[b], qInv(frames[n].r[b])));
      r[b] = qNorm(qMul(slerp([0, 0, 0, 1], fix, s), q));
    }
    return { r, hips: v3.sub(fr.hips, v3.scale(D, s)) };
  });
}

function rotateYaw(frames, rad, about) {
  const q = yawQ(rad);
  return frames.map((fr) => ({
    ...fr,
    r: { ...fr.r, hips: qNorm(qMul(q, fr.r.hips)) },
    hips: v3.add(qRotate(q, v3.sub(fr.hips, about)), [about[0], 0, about[2]]).map((v, i) => (i === 1 ? fr.hips[1] : v)),
  }));
}

// Two-bone IK foot lock. targets[f][side] = { p: ankle world (clip space), q: foot world } or null.
export function applyIk(frames, targets) {
  const worlds = fk(frames);
  const reach = rig.byName.get('leftLowerLeg').offset, reach2 = rig.byName.get('leftFoot').offset;
  // A hair inside REACH so float error at the limit never trips solveLeg's refusal.
  const maxReach = (REACH - 1e-6) * (v3.len(reach) + v3.len(reach2));
  // Lower the hips where a locked ankle is out of reach; smoothed so the drop does not pop.
  const need = frames.map((fr, f) => {
    let d = 0;
    for (const side of FEET) {
      const t = targets[f][side];
      if (!t) continue;
      const H = v3.add(worlds[f].hips.p, qRotate(worlds[f].hips.q, rig.byName.get(`${side}UpperLeg`).offset));
      const v = v3.sub(t.p, H);
      const horiz = Math.hypot(v[0], v[2]);
      if (v3.len(v) > maxReach) d = Math.max(d, -v[1] - Math.sqrt(Math.max(0, maxReach ** 2 - horiz ** 2)));
    }
    return d;
  });
  const n = frames.length;
  const drop = need.map((_, f) => {
    let m = 0;
    for (let k = -4; k <= 4; k++) m = Math.max(m, need[(f + k + n) % n] * (1 - Math.abs(k) / 5));
    return m;
  });
  return frames.map((fr, f) => {
    const out = { ...fr, r: { ...fr.r }, hips: [fr.hips[0], fr.hips[1] - drop[f], fr.hips[2]] };
    const w = fk([out])[0];
    for (const side of FEET) {
      const t = targets[f][side];
      if (!t) continue;
      // The thigh's own forward axis, not hip-to-knee: that line is nearly parallel to the leg once knees straighten.
      const pole = qRotate(w[`${side}UpperLeg`].q, [0, 0, 1]);
      let goal = t.p;
      const H = v3.add(w.hips.p, qRotate(w.hips.q, rig.byName.get(`${side}UpperLeg`).offset));
      const v = v3.sub(goal, H);
      if (v3.len(v) > maxReach) goal = v3.add(H, v3.scale(v3.norm(v), maxReach));
      const leg = solveLeg(rig, side, w.hips, goal, pole);
      out.r[`${side}UpperLeg`] = leg.thigh;
      out.r[`${side}LowerLeg`] = leg.shin;
      out.r[`${side}Foot`] = qNorm(qMul(qInv(leg.shinWorld), t.q));
    }
    return out;
  });
}

export function lockFeet(frames, speed, loop, still = false) {
  const n = frames.length;
  let worlds = fk(frames);
  const targets = frames.map(() => ({ left: null, right: null }));
  const stats = {};
  for (const side of FEET) {
    // Idles hold each foot on one spot for the whole clip; contact flicker would hop it between anchors.
    const down = still ? worlds.map(() => true) : plants(worlds, speed, loop, side).down;
    const spans = runs(down, loop);
    stats[side] = down.filter(Boolean).length / n;
    for (const [a, b] of spans) {
      const idx = [];
      for (let f = a; ; f++) { idx.push(f % n); if (f === b || idx.length > n) break; }
      // Planted ankle in world space (entity travel added; frames past the loop end are one cycle further on).
      const mid = idx[Math.floor(idx.length / 2)];
      // A near-flat foot is laid flat and its ankle pinned. A tilted one (toe-strike runs, falls) keeps its own
      // rotation and pins its lowest sole point instead, on the floor unless it is resting higher (a fall).
      const yawFlat = yawQ(yawOf(worlds[mid][`${side}Foot`].q));
      const tilt = (q) => 2 * Math.acos(Math.min(1, Math.abs(qMul(qInv(yawFlat), q)[3])));
      const standing = tilt(worlds[mid][`${side}Foot`].q) < (35 * Math.PI) / 180;
      const pts = solePoints(worlds[mid], side);
      const pin = standing ? [0, 0, 0] : SOLE[pts[0][1] < pts[1][1] ? 'heel' : 'toe'];
      const world = idx.map((f, k) => {
        const foot = worlds[f][`${side}Foot`];
        return v3.add(v3.add(foot.p, qRotate(foot.q, pin)), [0, 0, (speed * (a + k)) / FPS]);
      });
      const meanY = world.reduce((s, p) => s + p[1], 0) / world.length;
      const anchor = [world.reduce((s, p) => s + p[0], 0) / world.length, standing ? rig.byName.get(`${side}Foot`).head[1] : meanY < 0.05 ? 0 : meanY, world.reduce((s, p) => s + p[2], 0) / world.length];
      const BLEND = 3;
      for (let k = -BLEND; k < idx.length + BLEND; k++) {
        if (!loop && (a + k < 0 || a + k >= n)) continue;
        const f = (((a + k) % n) + n) % n;
        const w = k < 0 ? (k + BLEND + 1) / (BLEND + 1) : k >= idx.length ? (idx.length + BLEND - k) / (BLEND + 1) : 1;
        const orig = worlds[f][`${side}Foot`];
        const flat = standing ? yawFlat : orig.q;
        const q = w === 1 ? flat : slerp(orig.q, flat, w);
        const lockP = v3.sub(v3.sub(anchor, [0, 0, (speed * (a + k)) / FPS]), qRotate(q, pin));
        const p = w === 1 ? lockP : v3.add(v3.scale(orig.p, 1 - w), v3.scale(lockP, w));
        const prev = targets[f][side];
        if (!prev || prev.w < w) targets[f][side] = { p, q, w };
      }
    }
  }
  // Free feet keep their motion but never go through the floor or skim it (which would read as a sliding contact).
  for (let f = 0; f < n; f++) {
    for (const side of FEET) {
      if (targets[f][side]?.w === 1) continue;
      const t = targets[f][side];
      const foot = worlds[f][`${side}Foot`];
      const p = t ? t.p : foot.p, q = t ? t.q : foot.q;
      const minY = Math.min(...['heel', 'toe'].map((k) => v3.add(p, qRotate(q, SOLE[k]))[1]));
      // Always a target, so a hips drop for the other leg cannot push this foot through the floor.
      targets[f][side] = { p: minY < 0.006 ? v3.add(p, [0, 0.006 - minY, 0]) : p, q, w: t?.w ?? 0 };
    }
  }
  return { frames: applyIk(frames, targets), stance: stats };
}

// Same measure as validate/character.test.mjs: heel and toe sole points within 3 mm of the floor must hold still.
export function slide(frames, speed, loop) {
  const worlds = fk(frames);
  const n = frames.length, period = n / FPS;
  const out = {};
  for (const side of FEET) {
    let worst = 0;
    for (const point of ['heel', 'toe']) {
      const pos = worlds.map((w, f) => v3.add(v3.add(w[`${side}Foot`].p, qRotate(w[`${side}Foot`].q, SOLE[point])), [0, 0, (speed * f) / FPS]));
      const down = pos.map((p) => p[1] <= 0.003);
      for (let f0 = 0; f0 < n; f0++) {
        if (!down[f0] || (loop ? down[(f0 - 1 + n) % n] && !down.every(Boolean) : f0 > 0 && down[f0 - 1])) continue;
        const p0 = pos[f0];
        for (let k = 1; k < n && (loop ? down[(f0 + k) % n] : f0 + k < n && down[f0 + k]); k++) {
          const f = f0 + k;
          const p = v3.add(pos[f % n], [0, 0, f >= n ? speed * period : 0]);
          worst = Math.max(worst, Math.hypot(p[0] - p0[0], p[2] - p0[2]));
        }
        if (down.every(Boolean)) break;
      }
    }
    out[side] = Math.round(worst * 1e4) / 10; // mm
  }
  return out;
}

// Before the lock the soles rarely sit within 3 mm of the floor, so measure the drift of the lowest sole point over
// each detected contact instead (what a player would see sliding).
function contactDrift(frames, speed, loop) {
  const worlds = fk(frames);
  const n = frames.length, out = {};
  for (const side of FEET) {
    const { down } = plants(worlds, speed, loop, side);
    let worst = 0;
    for (const [a, b] of runs(down, loop)) {
      const at = (f) => {
        const w = worlds[f % n], pts = solePoints(w, side);
        const p = pts[0][1] < pts[1][1] ? pts[0] : pts[1];
        return v3.add(p, [0, 0, (speed * f) / FPS]);
      };
      const p0 = at(a);
      for (let f = a + 1; f <= (b < a ? b + n : b); f++) { const p = at(f); worst = Math.max(worst, Math.hypot(p[0] - p0[0], p[2] - p0[2])); }
    }
    out[side] = Math.round(worst * 1e4) / 10;
  }
  return out;
}

export function ground(frames) {
  const worlds = fk(frames);
  const lo = Math.min(...worlds.map((w) => Math.min(lowest(w, 'left'), lowest(w, 'right'))));
  return frames.map((fr) => ({ ...fr, hips: [fr.hips[0], fr.hips[1] - lo, fr.hips[2]] }));
}

// Left-foot contact times in a mocap take (world space, no entity travel).
function leftContacts(frames) {
  const worlds = fk(frames);
  const { down } = plants(worlds, 0, false, 'left');
  const out = [];
  for (let f = 1; f < down.length; f++) if (down[f] && !down[f - 1]) out.push(f);
  return out;
}

// Critic N2-13: long mocap one-shots stand still for seconds before and after the action. Keep from `lead` frames
// before the body first moves to `tail` frames after it settles (motion = summed bone turn plus hips travel per frame).
function trimStill(frames, { lead = 6, tail = 9, threshold = 1.2 } = {}) {
  const ang = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))) * 180 / Math.PI;
  const move = frames.map((fr, f) => (f === 0 ? 0 : Object.keys(fr.r).reduce((s, k) => s + ang(fr.r[k], frames[f - 1].r[k]), 0)
    + 100 * Math.hypot(...v3.sub(fr.hips, frames[f - 1].hips))));
  const first = move.findIndex((m) => m > threshold);
  let last = move.length - 1;
  while (last > 0 && move[last] <= threshold) last--;
  if (first < 0) return frames;
  return frames.slice(Math.max(0, first - lead), Math.min(frames.length, last + tail + 1));
}

function clean(job) {
  const raw = JSON.parse(readFileSync(join(OUT, 'raw', `${job.name}.json`), 'utf8'));
  let frames = raw.frames.map((fr) => ({ r: fr.r, hips: fr.hips }));
  // A pose (KayKit Death_*_Pose) is one frame: hold it for a second so it loops like any still.
  if (frames.length === 1) frames = Array.from({ length: FPS + 1 }, () => frames[0]);
  if (job.window) frames = frames.slice(job.window[0], job.window[1]);
  else if (job.trim) frames = trimStill(frames, job.trim);
  if (job.armAdduct) {
    // Wide sources (KayKit's broad torso) hold the arms out from our narrower body; turn them in about the chest's Z.
    frames = frames.map((fr) => ({ ...fr, r: { ...fr.r,
      leftUpperArm: qNorm(qMul(qAxis('z', -job.armAdduct), fr.r.leftUpperArm)),
      rightUpperArm: qNorm(qMul(qAxis('z', job.armAdduct), fr.r.rightUpperArm)) } }));
  }
  let speed = 0, note = '';
  if (job.loop) {
    if (raw.rig === 'cmu' || raw.rig === '100style') {
      // Mocap take: keep the straightest full cycle between two left-foot contacts.
      const g = ground(frames);
      const c = leftContacts(g);
      let best = null;
      for (let i = 0; i + 1 < c.length; i++) {
        const [a, b] = [c[i], c[i + 1]];
        if (b - a < 20) continue;
        const turn = Math.abs(yawOf(frames[b].r.hips) - yawOf(frames[a].r.hips));
        if (!best || turn < best.turn) best = { a, b, turn };
      }
      if (!best) throw new Error(`${job.name}: no full left-foot cycle found (contacts ${c.join(',')})`);
      frames = frames.slice(best.a, best.b + 1);
      note = `cycle frames ${best.a}-${best.b} of the 30 fps window (turn ${((best.turn * 180) / Math.PI).toFixed(1)} deg)`;
    }
    const n = frames.length - 1;
    const D = v3.sub(frames[n].hips, frames[0].hips);
    const dist = Math.hypot(D[0], D[2]);
    // Face the travel (or, in place, the hips' mean facing) along +Z.
    const yaw = dist > 0.1 ? Math.atan2(D[0], D[2]) : yawOf(frames[0].r.hips);
    const c0 = frames[0].hips;
    frames = rotateYaw(frames, -yaw, c0).map((fr) => ({ ...fr, hips: [fr.hips[0] - c0[0], fr.hips[1], fr.hips[2] - c0[2]] }));
    frames = closeLoop(frames);
    frames = ground(frames);
    if (dist > 0.1) speed = dist / (n / FPS);
    else {
      // In-place source: the planted foot's backward speed is the authored speed.
      const worlds = fk(frames);
      const v = [];
      for (const side of FEET) {
        const h = worlds.map((w) => lowest(w, side)), lo = Math.min(...h);
        for (let f = 0; f < n; f++) if (h[f] < lo + 0.02 && h[(f + 1) % n] < lo + 0.02) {
          const dz = worlds[(f + 1) % n][`${side}Foot`].p[2] - worlds[f][`${side}Foot`].p[2];
          if (dz < 0) v.push(-dz * FPS);
        }
      }
      v.sort((a, b) => a - b);
      speed = job.still ? 0 : v.length > 4 ? v[Math.floor(v.length / 2)] : 0;
    }
    if (job.still) speed = 0;
    // Recentre the hips over the mean so the loop sits on the entity's origin.
    const mx = frames.reduce((s, fr) => s + fr.hips[0], 0) / frames.length, mz = frames.reduce((s, fr) => s + fr.hips[2], 0) / frames.length;
    frames = frames.map((fr) => ({ ...fr, hips: [fr.hips[0] - mx, fr.hips[1], fr.hips[2] - mz] }));
    if (speed > 0) {
      const { down } = plants(fk(frames), speed, true, 'left');
      const start = runs(down, true)[0]?.[0] ?? 0;
      frames = [...frames.slice(start), ...frames.slice(0, start)];
    }
  } else {
    const yaw = yawOf(frames[0].r.hips);
    const c0 = frames[0].hips;
    frames = rotateYaw(frames, -yaw, c0).map((fr) => ({ ...fr, hips: [fr.hips[0] - c0[0], fr.hips[1], fr.hips[2] - c0[2]] }));
    const w0 = fk([frames[0]])[0];
    const lo = Math.min(lowest(w0, 'left'), lowest(w0, 'right'));
    frames = frames.map((fr) => ({ ...fr, hips: [fr.hips[0], fr.hips[1] - lo, fr.hips[2]] }));
  }

  const before = contactDrift(frames, speed, job.loop);
  const locked = lockFeet(frames, speed, job.loop, !!job.still);
  frames = locked.frames;
  if (!job.loop) {
    // Root motion for one-shots: the hips' ground-plane path, low-passed, rides on `root`.
    const n = frames.length, R = 6;
    const path = frames.map((_, f) => {
      let x = 0, z = 0, c = 0;
      for (let k = -R; k <= R; k++) { const g = frames[Math.min(n - 1, Math.max(0, f + k))].hips; x += g[0]; z += g[2]; c++; }
      return [x / c, 0, z / c];
    });
    const p0 = path[0];
    frames = frames.map((fr, f) => {
      const t = v3.sub(path[f], p0);
      return { ...fr, root: t, hips: v3.sub(fr.hips, t) };
    });
  }
  const after = slide(frames, speed, job.loop);
  // Mean body facing relative to +Z: near 0 for forward gaits, near 90 for a sidestep.
  const facing = Math.round((Math.atan2(frames.reduce((s, fr) => s + Math.sin(yawOf(fr.r.hips)), 0), frames.reduce((s, fr) => s + Math.cos(yawOf(fr.r.hips)), 0)) * 180) / Math.PI);
  if (job.lieFlat) frames = lieFlat(frames, job.lieFlat);
  // CMU BVH wrists come through the T-pose retarget with a constant ~90° bend (the hands point up or sideways), so
  // they are replaced by a relaxed hand that trails the forearm (loco polish 2026-12-17).
  if (raw.rig === 'cmu') frames = relaxWrists(frames, { loop: !!job.loop });
  return { raw, frames, speed, before, after, stance: locked.stance, note: `${note}${note ? '; ' : ''}facing ${facing} deg` };
}

// Critic round 4, N4-7: a KayKit lying pose on our longer legs can leave a leg in the air. Swing each thigh about its
// hip (keeping the knee bend and the leg's heading) until the ankle is no higher than `ankle` metres.
function lieFlat(frames, { ankle = 0.1 } = {}) {
  const worlds = fk(frames);
  return frames.map((fr, f) => {
    const w = worlds[f];
    const r = { ...fr.r };
    for (const side of FEET) {
      const H = w[`${side}UpperLeg`].p, A = w[`${side}Foot`].p;
      if (A[1] <= ankle) continue;
      const d = v3.sub(A, H), len = v3.len(d);
      const drop = Math.max(-len, ankle - H[1]);
      const horiz = Math.hypot(d[0], d[2]) || 1e-6;
      const flat = Math.sqrt(Math.max(0, len * len - drop * drop));
      const to = [(d[0] / horiz) * flat, drop, (d[2] / horiz) * flat];
      const turn = qFromTo(v3.norm(d), v3.norm(to));
      const parentQ = w.hips.q, thighQ = w[`${side}UpperLeg`].q;
      r[`${side}UpperLeg`] = qNorm(qMul(qInv(parentQ), qMul(turn, thighQ)));
    }
    return { ...fr, r };
  });
}
function qFromTo(a, b) {
  const c = v3.cross(a, b), d = v3.dot(a, b);
  return qNorm([c[0], c[1], c[2], 1 + d]);
}

function toClip(job, res) {
  const { raw, frames, speed } = res;
  const n = frames.length;
  const lic = LICENCE[raw.source];
  const tracks = {};
  for (const b of BODY) {
    tracks[b.name] = { rotation: frames.map((fr, f) => [f, ...(b.name === 'root' ? [0, 0, 0, 1] : qNorm(fr.r[b.name])).map(r6)]) };
  }
  tracks.hips.translation = frames.map((fr, f) => [f, ...v3.sub(fr.hips, HIPS_REST).map(r6)]);
  if (!job.loop) tracks.root.translation = frames.map((fr, f) => [f, ...fr.root.map(r6)]);
  const original = raw.action ?? raw.file.split('/').pop();
  const clip = {
    $schema: '../schema/clip.schema.json',
    clipVersion: 1,
    name: job.name,
    label: job.label ?? `${job.name} (retargeted from ${lic.library}: ${original})`,
    rig: rig.name,
    fps: FPS,
    frames: n,
    loop: !!job.loop,
    layer: 'base',
    source: 'tools/retarget.py + tools/retarget-clean.mjs',
    references: [
      `Source: ${lic.library}, clip "${original}" (${raw.file}); licence ${lic.licence}; ${lic.url}.`,
      ...(raw.source === 'cmu-mocap' ? ['The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.'] : []),
      ...(raw.source === '100style' ? ['100STYLE dataset, I. Mason, S. Starke, T. Komura, "Real-Time Style Modelling of Human Locomotion via Feature-Wise Transformations and Local Motion Phases", Proc. ACM CGIT 5(1), 2022; CC BY 4.0, https://zenodo.org/records/8127870. Retargeted, trimmed to one cycle, feet locked.'] : []),
      'Retarget: world-space rotation deltas from the source T-pose onto the forge T-pose rest, legs scaled by leg length; planted feet locked with two-bone IK (references/02-locomotion.md rules 6-8).',
    ],
    rootMotion: { mode: 'in-place', direction: '+z', speed: Math.round(speed * 1000) / 1000 },
    ...(job.prop ? { prop: job.prop } : {}),
    tracks,
  };
  // Engines hold in-place clips still on the capsule, so a one-shot whose root travels says so (T2-7).
  const rootT = tracks.root.translation?.map((k) => k.slice(1)) ?? [];
  const span = rootT.length ? Math.max(...[0, 1, 2].map((k) => Math.max(...rootT.map((p) => p[k])) - Math.min(...rootT.map((p) => p[k])))) : 0;
  if (span >= IN_PLACE_SPAN) {
    clip.rootMotion.mode = 'root';
    clip.rootMotion.delta = rootT[rootT.length - 1].map((v, k) => r6(v - rootT[0][k]));
  }
  if (job.loop && speed > 0) {
    const period = n / FPS, cycle = speed * period;
    const stance = Math.round(((res.stance.left + res.stance.right) / 2) * 100) / 100;
    clip.rootMotion.stride = {
      speed: clip.rootMotion.speed, period: Math.round(period * 1e4) / 1e4, cycle: Math.round(clip.rootMotion.speed * period * 1e4) / 1e4,
      step: Math.round((cycle / 2) * 1e4) / 1e4, stance, cadence: Math.round((120 / period) * 10) / 10,
      maths: `${n} frames ÷ 30 fps = ${period.toFixed(4)} s per cycle (two steps); ${clip.rootMotion.speed} m/s × ${period.toFixed(4)} s = ${cycle.toFixed(4)} m per cycle. Speed measured from the source's own travel (or planted-foot speed for in-place sources), scaled by leg length.`,
    };
  }
  return { clip, provenance: { name: job.name, want: job.want ?? job.name, library: lic.library, licence: lic.licence, url: lic.url, file: raw.file, original, legScale: raw.scale, frames: n, loop: !!job.loop, speed: clip.rootMotion.speed, slideMm: res.after, slideMmBeforeLock: res.before, ...(res.note ? { note: res.note } : {}) } };
}


// Plausibility gate (critic round 1, N6): a retarget can be faithful and still show a motion no person makes.
// Leg length L is the rest hip-joint height. Step limits: walking about 1.0 L at most (a 0.9 m step on a 0.92 m leg);
// jogs 1.35 L (the CMU 35_17 jog, which reads right, measures 1.26 L); faster runs 1.8 L. Cadence bands follow
// references/02 (walk 100-120, jog 150-165, run 160-190 spm) widened for sneaks and stylised takes. Facing within 15°
// of travel unless the job says the sidestep is the point (`allowFacing`).
const LEG = rig.byName.get('leftUpperLeg').head[1];
const SLIDE_BEFORE_LOCK_MM = 60;
function gate(job, clip, res) {
  const reasons = [];
  const s = clip.rootMotion.stride;
  const facing = Number((res.note.match(/facing (-?\d+) deg/) ?? [0, 0])[1]);
  const out = { ok: true };
  if (s) {
    const v = s.speed, ratio = s.step / LEG;
    const [maxStep, spm] = v < 2.0 ? [1.0, [40, 140]] : v < 4.0 ? [1.35, [140, 200]] : [1.8, [150, 210]];
    out.stepPerLeg = Math.round(ratio * 100) / 100;
    out.cadence = s.cadence;
    if (ratio > maxStep) reasons.push(`step ${s.step.toFixed(2)} m is ${ratio.toFixed(2)} leg lengths at ${v} m/s (max ${maxStep})`);
    if (s.cadence < spm[0] || s.cadence > spm[1]) reasons.push(`cadence ${s.cadence} spm outside ${spm[0]}-${spm[1]} at ${v} m/s`);
  }
  out.facing = facing;
  if (job.loop && Math.abs(facing) > 15 && !job.allowFacing) reasons.push(`body faces ${facing} deg off the travel`);
  // Torso: a crouch keeps the chest within about 45° of vertical (references/02 rule 11, critic N3: 35-45° lean).
  const tilt = fk(res.frames).map((w) => Math.acos(Math.max(-1, Math.min(1, qRotate(w.chest.q, [0, 1, 0])[1]))) * 180 / Math.PI);
  out.chestTiltMax = Math.round(Math.max(...tilt));
  // `allowLean` names why a held pose is far from upright on purpose (lying, kneeling over a body); locomotion never.
  if (job.loop && !(job.allowLean && job.still) && tilt.reduce((a, b) => a + b, 0) / tilt.length > 60) reasons.push(`chest leans ${Math.round(tilt.reduce((a, b) => a + b, 0) / tilt.length)} deg from vertical on average (max 60)`);
  if (job.reject) reasons.push(job.reject);
  // The lock makes "0 mm slide" true by construction; the slide it had to remove is the real retarget quality (T2-18).
  if (job.loop && s) {
    const limit = Math.round(SLIDE_BEFORE_LOCK_MM * Math.max(1, s.speed / 1.35));
    const worst = Math.max(res.before.left, res.before.right);
    if (worst > limit) out.warnings = [`feet slid ${worst} mm before the lock (warn above ${limit} mm at ${s.speed} m/s)`];
  }
  out.ok = reasons.length === 0;
  if (reasons.length) out.reasons = reasons;
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
const only = new Set(process.argv.slice(2));
const indexPath = join(OUT, 'index.json');
const index = existsSync(indexPath) ? JSON.parse(readFileSync(indexPath, "utf8")) : { clips: [] };
index.clips = index.clips.filter((c) => jobs.some((j) => j.name === c.name));
for (const job of jobs) {
  if (only.size && !only.has(job.name)) continue;
  if (!existsSync(join(OUT, 'raw', `${job.name}.json`))) continue;
  let res;
  try { res = clean(job); } catch (e) { console.log(`${job.name}: skipped, ${e.message}`); continue; }
  const { clip, provenance } = toClip(job, res);
  provenance.gate = gate(job, clip, res);
  if (!provenance.gate.ok) provenance.excluded = provenance.gate.reasons.join('; ');
  scaleClip(clip, bodyScale(rig));
  provenance.speed = clip.rootMotion.speed;
  writeFileSync(join(OUT, `${job.name}.json`), JSON.stringify(clip) + '\n');
  index.clips = index.clips.filter((c) => c.name !== job.name).concat(provenance).sort((a, b) => a.name.localeCompare(b.name));
  console.log(`${job.name.padEnd(15)} ${String(clip.frames).padStart(4)} f  ${clip.rootMotion.speed.toFixed(3)} m/s  slide L ${res.after.left} mm R ${res.after.right} mm (before lock ${res.before.left}/${res.before.right})${res.note ? '  ' + res.note : ''}${provenance.excluded ? '  EXCLUDED: ' + provenance.excluded : ''}`);
}
index.note = 'Excluded clips (failed the plausibility gate in tools/retarget-clean.mjs) stay on disk but are left out of the imported library. Clips retargeted onto rigs/humanoid-v2.json from free sources (see sources/SOURCES.md). Same schema as clips/. slideMm: worst planted heel/toe drift per foot at the authored speed, measured like validate/character.test.mjs.';
writeFileSync(indexPath, JSON.stringify(index, null, 1) + '\n');
}
