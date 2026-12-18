// Pose sanity for clips/ (critic round 1, N14): the plumbing tests cannot see bent-knee walks, locked arms or
// gait tiers that look alike from the iso camera. Numbers come from validate/pose-metrics.mjs (engine FK).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { metrics } from './pose-metrics.mjs';
import { loadRig, forward, qRotate, qInv, qMul, qEuler, handPose, v3, KNEE_MIN_DEG } from '../engine/skeleton.mjs';
import { readGlb } from './glb-read.mjs';
import { clipPose } from '../engine/character.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const rig = loadRig(ROOT, 'humanoid-v2');
const clips = new Map(readdirSync(join(ROOT, 'clips')).filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(join(ROOT, 'clips', f), 'utf8'))).map((c) => [c.name, c]));
const base = [...clips.values()].filter((c) => c.layer === 'base');
const m = new Map(base.map((c) => [c.name, metrics(c, rig)]));

test('pose: no knee straighter than the IK floor, none folded past 140°', () => {
  for (const [name, x] of m) {
    assert.ok(x.kneeMin >= KNEE_MIN_DEG - 0.05, `${name}: knee ${x.kneeMin.toFixed(1)}° is straighter than ${KNEE_MIN_DEG}°`);
    assert.ok(x.kneeMax <= 140, `${name}: knee folds to ${x.kneeMax.toFixed(1)}°`);
  }
});

test('pose: procedural walks land on a near-straight knee and extend the hip at toe-off', () => {
  for (const name of ['walk', 'walk_brisk', 'walk_player']) {
    const x = m.get(name);
    assert.ok(Math.max(...x.kneeContact) <= 8, `${name}: knee ${x.kneeContact} at heel strike (real walking 0-5°)`);
    assert.ok(x.thighMin <= -8, `${name}: thigh only reaches ${x.thighMin.toFixed(1)}° behind vertical`);
  }
});

test('pose: arm extremes trail the foot contacts (overlap, not locked to the legs)', () => {
  for (const name of ['walk', 'walk_brisk', 'walk_player', 'crouch_walk', 'jog', 'run', 'sneak_fast']) {
    const x = m.get(name);
    assert.ok(x.armLagFrames >= 1, `${name}: arm extreme lands on the contact frame`);
  }
  // Chest moves through the cycle (dip on the down pose), not a fixed tilt.
  const w = m.get('walk');
  assert.ok(w.chestPitch[1] - w.chestPitch[0] >= 1, `walk chest pitch range ${(w.chestPitch[1] - w.chestPitch[0]).toFixed(2)}°`);
});

test('pose: height tiers read from above (standing, sneak 15%+ lower, crouch 25%+ lower)', () => {
  const walk = m.get('walk').headTopRatio;
  assert.ok(walk >= 0.95, `walk head top at ${walk}`);
  for (const name of ['sneak_fast', 'sneak']) assert.ok(m.get(name).headTopRatio <= 0.87, `${name} head top ${(m.get(name).headTopRatio * 100).toFixed(0)}% of standing`);
  for (const name of ['crouch_walk', 'crouch_idle']) assert.ok(m.get(name).headTopRatio <= 0.75, `${name} head top ${(m.get(name).headTopRatio * 100).toFixed(0)}% of standing`);
});

// Hands against each character's own torso (critic N2-6): the profile comes from the built glb's skinned body,
// clothes, bag and belts (every vertex mostly on hips, spine or chest), in that bone's rest frame. A hand centre more
// than 1 cm inside fails. Every base clip the character lists at every 2nd frame, plus each overlay over the base
// clips the game plays it on (targets) and over idle.
const targets = JSON.parse(readFileSync(join(ROOT, 'targets', 'ghost-ledger-characters.json'), 'utf8'));
const manifest = JSON.parse(readFileSync(join(ROOT, 'out', 'manifest.json'), 'utf8'));
const TORSO = ['hips', 'spine', 'chest'];
const BIN_Y = 0.03, BIN_A = 20;

function torsoProfile(file) {
  const { json: g, accessor } = readGlb(readFileSync(join(ROOT, 'out', file)));
  const names = g.skins[0].joints.map((j) => g.nodes[j].name);
  const pts = [];
  for (const prim of g.meshes[g.nodes.find((n) => n.skin === 0).mesh].primitives) {
    const P = accessor(prim.attributes.POSITION).data, J = accessor(prim.attributes.JOINTS_0).data, W = accessor(prim.attributes.WEIGHTS_0).data;
    for (let v = 0; v < P.length / 3; v++) {
      let best = -1, bw = 0;
      for (let k = 0; k < 4; k++) if (W[v * 4 + k] > bw) { bw = W[v * 4 + k]; best = J[v * 4 + k]; }
      if (TORSO.includes(names[best])) pts.push([P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]);
    }
  }
  // One rest-pose profile: per height band an axis at x = 0 and the middle of the band's z extent, and the largest
  // radius per 20° sector round it.
  const zr = new Map(), bins = new Map();
  for (const [, y, z] of pts) { const k = Math.floor(y / BIN_Y); const r = zr.get(k) ?? [Infinity, -Infinity]; zr.set(k, [Math.min(r[0], z), Math.max(r[1], z)]); }
  for (const [x, y, z] of pts) {
    const ky = Math.floor(y / BIN_Y), zc = (zr.get(ky)[0] + zr.get(ky)[1]) / 2;
    const key = `${ky}:${sector(x, z - zc)}`;
    bins.set(key, Math.max(bins.get(key) ?? 0, Math.hypot(x, z - zc)));
  }
  return { zr, bins };
}
const sector = (x, z) => Math.floor((((Math.atan2(x, z) * 180) / Math.PI + 360) % 360) / BIN_A);

// How deep (m) a world point sits inside the torso under this pose; <= 0 means outside. The point goes back to the
// rest pose through the torso bone at its height (chest above the chest joint, then spine, then hips).
function depthInside({ zr, bins }, w, point) {
  const rest = (b) => v3.add(rig.byName.get(b).head, qRotate(qInv(w[b].q), v3.sub(point, w[b].p)));
  let p = rest('chest');
  if (p[1] < rig.byName.get('chest').head[1]) p = rest('spine');
  if (p[1] < rig.byName.get('spine').head[1]) p = rest('hips');
  const [x, y, z] = p;
  const ky = Math.floor(y / BIN_Y), band = zr.get(ky);
  if (!band) return -Infinity;
  const zc = (band[0] + band[1]) / 2, ka = sector(x, z - zc), n = 360 / BIN_A;
  // The decimated mesh leaves some cells empty: fall back to the mean of the filled neighbours.
  let r = bins.get(`${ky}:${ka}`);
  if (r === undefined) {
    const near = [];
    for (const dy of [-1, 0, 1]) for (const da of [-1, 0, 1]) { const v = bins.get(`${ky + dy}:${(ka + da + n) % n}`); if (v !== undefined) near.push(v); }
    if (!near.length) return -Infinity;
    r = near.reduce((a, b) => a + b, 0) / near.length;
  }
  return r - Math.hypot(x, z - zc);
}

const handCentre = (w, side) => v3.add(w[`${side}Hand`].p, qRotate(w[`${side}Hand`].q, [side === 'left' ? 0.07 : -0.07, 0, 0]));

for (const role of Object.keys(targets.characters)) {
  const id = targets.characters[role];
  const entry = manifest.characters?.find((c) => c.id === id);
  const spec = JSON.parse(readFileSync(join(ROOT, 'characters', `${id}.json`), 'utf8'));
  test(`pose: ${id} hands stay outside its own torso (real body, 1 cm tolerance)`, { skip: !entry && 'not built' }, () => {
    const prof = torsoProfile(entry.file);
    const pairs = [];
    for (const name of spec.clips) if (clips.get(name)?.layer === 'base') pairs.push([name, []]);
    for (const [gait, g] of Object.entries(targets.gaits)) {
      if (gait.split('.')[0] !== role || !g.overlays) continue;
      pairs.push([g.clip, g.overlays], ['idle', g.overlays]);
    }
    const bad = [];
    for (const [name, overlays] of pairs) {
      const c = clips.get(name);
      for (let f = 0; f < c.frames; f += 2) {
        const pose = Object.assign(clipPose(c, f), ...overlays.map((o) => clipPose(clips.get(o), 0)));
        const w = forward(rig, pose);
        for (const side of ['left', 'right']) {
          const d = depthInside(prof, w, handCentre(w, side));
          if (d > 0.01) bad.push(`${[name, ...overlays].join('+')} f${f} ${side} ${(d * 100).toFixed(1)} cm`);
        }
      }
    }
    assert.deepEqual(bad.slice(0, 12), [], `${bad.length} hand-in-torso frames`);
  });
}

// Role signatures land on their sockets (critic N2-1, NI2-1): the overlay's hand grip point is within 4 cm of the
// socket it was solved to, over idle and the base clips the game plays it on, at four phases.
const GRIP = (side) => [side === 'left' ? rig.hands.grip[0] : -rig.hands.grip[0], rig.hands.grip[1], rig.hands.grip[2]];
const OVERLAY_SOCKETS = { hold_strap_L: ['civilian.basic', 'strap_grip', 'left'], hand_belt_L: ['guard.basic', 'belt_thumb', 'left'], hold_torch_R: ['guard.basic', 'torch_carry', 'right'] };
test('pose: role overlays put the hand on their body socket (within 4 cm) at four phases', () => {
  for (const [o, [id, socket, side]] of Object.entries(OVERLAY_SOCKETS)) {
    const spec = JSON.parse(readFileSync(join(ROOT, 'characters', `${id}.json`), 'utf8'));
    const s = spec.sockets.find((x) => x.name === socket);
    assert.ok(s, `${id} has no socket ${socket}`);
    const bases = ['idle', ...Object.values(targets.gaits).filter((g) => g.overlays?.includes(o)).map((g) => g.clip)];
    for (const name of new Set(bases)) {
      const c = clips.get(name);
      for (const ph of [0, 0.25, 0.5, 0.75]) {
        const w = forward(rig, { ...clipPose(c, Math.floor(ph * c.frames)), ...clipPose(clips.get(o), 0) });
        const grip = v3.add(w[`${side}Hand`].p, qRotate(w[`${side}Hand`].q, GRIP(side)));
        const sock = v3.add(w[s.bone].p, qRotate(w[s.bone].q, s.at));
        const d = v3.len(v3.sub(grip, sock));
        assert.ok(d <= 0.04, `${o} over ${name} at ${ph}: hand ${(d * 100).toFixed(1)} cm from ${id} socket ${socket}`);
      }
    }
  }
});

test('pose: torch carry tucks the elbow at the ribs, holds the fist at the sternum line and aims ahead and down', () => {
  const w = forward(rig, clipPose(clips.get('hold_torch_R'), 0));
  // Critic N2-4: elbow by the ribs (z <= 0.03), forearm about level, fist about 25 cm out: not a low-ready pistol arm.
  assert.ok(w.rightLowerArm.p[2] <= 0.03, `elbow ${w.rightLowerArm.p[2].toFixed(3)} m in front of the shoulder line`);
  const fore = v3.sub(w.rightHand.p, w.rightLowerArm.p);
  const tilt = Math.atan2(fore[1], Math.hypot(fore[0], fore[2])) * 180 / Math.PI;
  assert.ok(Math.abs(tilt) <= 25, `forearm ${tilt.toFixed(1)}° from level`);
  const grip = v3.add(w.rightHand.p, qRotate(w.rightHand.q, GRIP('right')));
  const K = rig.bodyScale ?? 1; // heights set on the 1.92 m body (scale fix 2026-12-18)
  assert.ok(grip[2] >= 0.2 * K && grip[2] <= 0.32 * K && grip[1] > 1.05 * K && grip[1] < 1.3 * K, `fist at ${grip.map((v) => v.toFixed(2))}`);
  // The torch runs along the hand's +Z (thumb side), lens forward.
  const beam = qRotate(w.rightHand.q, [0, 0, 1]);
  const down = Math.asin(-beam[1]) * 180 / Math.PI;
  assert.ok(beam[2] > 0.8 && down > 10 && down < 35, `beam ${beam.map((v) => v.toFixed(2))}`);
});

// Critic N3-6: the archivist's arm swung through the satchel. The bag is rigid on the hips, so in the bag's own box
// frame the left forearm and hand (sampled along the bone, 3 cm arm radius) must stay outside it in every clip she plays.
test('pose: civilian.basic left arm never passes through the satchel', () => {
  const spec = JSON.parse(readFileSync(join(ROOT, 'characters', 'civilian.basic.json'), 'utf8'));
  const box = spec.attachments.find((a) => a.name === 'bag').parts[0];
  const qBag = qEuler(box.rot);
  const inv = qInv(qBag);
  const R = 0.03;
  // She holds the strap in everything but her run (targets locomotion.idle and the civilian gaits), so base clips are
  // checked under the strap overlay and the gaits exactly as the game plays them.
  const plays = [];
  for (const name of spec.clips) if (clips.get(name)?.layer === 'base') plays.push([name, ['hold_strap_L']]);
  for (const [gait, g] of Object.entries(targets.gaits)) if (gait.startsWith('civilian.')) plays.push([g.clip, g.overlays ?? []]);
  // Imported clips she plays with an overlay (critic round 4, N4-7: the seated hand was inside the bag).
  for (const [name, overlays] of Object.entries(targets.locomotion.clipOverlays?.civilian ?? {})) plays.push([name, overlays]);
  const imported = (n) => JSON.parse(readFileSync(join(ROOT, 'clips-imported', `${n.replace(/^imp_/, '')}.json`), 'utf8'));
  const bad = [];
  for (const [name, overlays] of plays) {
    const c = clips.get(name) ?? imported(name);
    for (let f = 0; f < c.frames; f++) {
      const w = forward(rig, Object.assign(clipPose(c, f), ...overlays.map((o) => clipPose(clips.get(o), 0))));
      const hips = w.hips;
      const elbow = w.leftLowerArm.p, wrist = w.leftHand.p, fist = handCentre(w, 'left');
      for (const p of [0.5, 0.75, 1].map((t) => v3.add(elbow, v3.scale(v3.sub(wrist, elbow), t))).concat([fist])) {
        const local = qRotate(inv, v3.sub(qRotate(qInv(hips.q), v3.sub(p, hips.p)), box.at));
        if (local.every((v, k) => Math.abs(v) < box.size[k] / 2 + R)) { bad.push(`${[name, ...overlays].join('+')} f${f}`); break; }
      }
    }
  }
  assert.deepEqual([...new Set(bad.map((b) => b.split(" f")[0]))], [], `${bad.length} frames with the arm in the bag`);
});

// Critic round 3: the guard's patrol walk bobbed 8.8 cm; a walk's hip travel is about 5 cm (references/02-locomotion.md).
test('pose: guard patrol walk bobs under 5 cm', () => {
  const bob = m.get('walk_guard').hipBob;
  assert.ok(bob < 0.05, `walk_guard hip bob ${(bob * 100).toFixed(1)} cm`);
});

// Loco polish (owner 2026-12-17, "hand movement is weird"): the hand and forearm SKIN, not just the hand centre, stays
// off each role's own torso skin by 1.5 cm and the hand off the thighs by 0.5 cm, in every locomotion clip the role
// plays (game gaits and forge proposals, their stops, idle), on the sides no overlay owns. Fingers are posed as played.
const LOCO_TORSO = 0.015, LOCO_THIGH = 0.005;
function armSkin(file) {
  const { json: g, accessor } = readGlb(readFileSync(join(ROOT, 'out', file)));
  const names = g.skins[0].joints.map((j) => g.nodes[j].name);
  const out = { hand: { left: [], right: [] }, fore: { left: [], right: [] }, thigh: { left: [], right: [] } };
  for (const prim of g.meshes[g.nodes.find((n) => n.skin === 0).mesh].primitives) {
    const P = accessor(prim.attributes.POSITION).data, J = accessor(prim.attributes.JOINTS_0).data, W = accessor(prim.attributes.WEIGHTS_0).data;
    for (let v = 0; v < P.length / 3; v++) {
      let best = -1, bw = 0;
      for (let k = 0; k < 4; k++) if (W[v * 4 + k] > bw) { bw = W[v * 4 + k]; best = J[v * 4 + k]; }
      const b = names[best], p = [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]];
      for (const side of ['left', 'right']) {
        if (b === `${side}Hand` || (b.startsWith(side) && rig.byName.get(b)?.curl)) out.hand[side].push({ p, b });
        if (b === `${side}LowerArm`) out.fore[side].push({ p, b });
        if (b === `${side}UpperLeg`) out.thigh[side].push(p);
      }
    }
  }
  for (const side of ['left', 'right']) {
    const H = rig.byName.get(`${side}UpperLeg`).head, ax = v3.norm(v3.sub(rig.byName.get(`${side}LowerLeg`).head, H));
    const prof = new Map();
    for (const p of out.thigh[side]) { const d = v3.sub(p, H), t = v3.dot(d, ax), k = Math.floor(t / 0.03); prof.set(k, Math.max(prof.get(k) ?? 0, v3.len(v3.sub(d, v3.scale(ax, t))))); }
    out.thigh[side] = { H, ax, prof };
  }
  return out;
}
const skinAt = (w, v) => v3.add(w[v.b].p, qRotate(w[v.b].q, v3.sub(v.p, rig.byName.get(v.b).head)));
function thighDepth(t, w, side, point) {
  const b = `${side}UpperLeg`;
  const p = v3.add(rig.byName.get(b).head, qRotate(qInv(w[b].q), v3.sub(point, w[b].p)));
  const d = v3.sub(p, t.H), u = v3.dot(d, t.ax), r = t.prof.get(Math.floor(u / 0.03));
  return r === undefined ? -Infinity : r - v3.len(v3.sub(d, v3.scale(t.ax, u)));
}
const locoPlays = (role) => {
  const loco = targets.locomotion;
  const entries = [...Object.entries(targets.gaits), ...Object.entries(loco.proposed ?? {}).filter(([k]) => k !== 'note')].filter(([k]) => k.split('.')[0] === role);
  const out = [['idle', []]];
  for (const [, g] of entries) {
    out.push([g.clip, g.overlays ?? []]);
    const st = loco.stops?.[g.clip];
    if (st) out.push([st.left.clip, g.overlays ?? []], [st.right.clip, g.overlays ?? []]);
  }
  return out;
};
for (const role of Object.keys(targets.characters)) {
  const id = targets.characters[role];
  const entry = manifest.characters?.find((c) => c.id === id);
  test(`pose: ${id} hand and forearm skin clear its torso (${LOCO_TORSO * 100} cm) and thighs (${LOCO_THIGH * 100} cm) in locomotion`, { skip: !entry && 'not built' }, () => {
    const prof = torsoProfile(entry.file), skin = armSkin(entry.file);
    const bad = [];
    let worst = Infinity;
    for (const [name, overlays] of locoPlays(role)) {
      const c = clips.get(name);
      const owned = new Set(overlays.flatMap((o) => (clips.get(o).mask ?? []).filter((b) => /Hand$/.test(b)).map((b) => b.replace('Hand', ''))));
      for (let f = 0; f < c.frames; f++) {
        const pose = clipPose(c, f);
        for (const side of ['left', 'right']) for (const [b, r] of Object.entries(handPose(rig, side, c.hands?.[side] ?? rig.hands.default))) if (!pose[b]) pose[b] = { r };
        const w = forward(rig, pose);
        for (const side of ['left', 'right']) {
          if (owned.has(side)) continue;
          let gap = Infinity;
          for (const v of skin.hand[side]) {
            const p = skinAt(w, v);
            gap = Math.min(gap, -depthInside(prof, w, p) - LOCO_TORSO, ...['left', 'right'].map((t) => -thighDepth(skin.thigh[t], w, t, p) - LOCO_THIGH));
          }
          for (const v of skin.fore[side]) gap = Math.min(gap, -depthInside(prof, w, skinAt(w, v)) - LOCO_TORSO);
          worst = Math.min(worst, gap);
          if (gap < 0) bad.push(`${name} f${f} ${side} ${(gap * 100).toFixed(1)} cm short`);
        }
      }
    }
    assert.deepEqual(bad.slice(0, 12), [], `${bad.length} frames with an arm against the body`);
  });
}

// CMU wrists came through the retarget bent about 90° (fingers up or sideways); locomotion wrists stay near the forearm.
test('pose: locomotion wrists bend at most 25° and twist at most 12° off the forearm', () => {
  const names = new Set(['idle', 'crouch_idle']);
  for (const g of [...Object.values(targets.gaits), ...Object.values(targets.locomotion.proposed ?? {})]) if (g.clip) names.add(g.clip);
  const bad = [];
  for (const name of names) {
    const c = clips.get(name);
    for (let f = 0; f < c.frames; f++) {
      for (const side of ['left', 'right']) {
        const q = clipPose(c, f)[`${side}Hand`]?.r ?? [0, 0, 0, 1];
        const qq = q[3] < 0 ? q.map((v) => -v) : q;
        const twist = 2 * Math.atan2(Math.abs(qq[0]), qq[3]) * 180 / Math.PI;
        const x = qRotate(qq, [1, 0, 0]);
        const bend = Math.acos(Math.max(-1, Math.min(1, x[0]))) * 180 / Math.PI;
        if (bend > 25.5 || twist > 12.5) bad.push(`${name} f${f} ${side} bend ${bend.toFixed(0)}° twist ${twist.toFixed(0)}°`);
      }
    }
  }
  assert.deepEqual(bad.slice(0, 10), []);
});
