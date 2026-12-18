#!/usr/bin/env node
// Writes clips/<name>.json for rig humanoid-v2. Usage: node tools/make-clips.mjs [names...]
// Legs are solved per frame with two-bone IK so a planted ankle moves backward at exactly the clip's speed:
// the clips are in place, the entity moves, and the clip cancels that motion under the planted foot.
// Speeds are m/s only; which game gait uses which clip is the game's business (targets/<game>.json).
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { clearArms } from './arm-tidy.mjs';
import { authoringRig, bodyScale, scaleClip, solveLeg, solveArm, forward, qAxis, qMul, qInv, qNorm, qRotate, qFromBasis, v3 } from '../engine/skeleton.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const FPS = 30;
// Authored at the pre-scale size; writeClip scales to the rig's bodyScale (scale fix 2026-12-18).
const rig = authoringRig(ROOT, 'humanoid-v2');
const SCALE = bodyScale(rig);
const ANKLE_Y = rig.byName.get('leftFoot').head[1];
const HIP_X = rig.byName.get('leftUpperLeg').head[0];
const HIPS_Y = rig.byName.get('hips').head[1];
const TAU = Math.PI * 2;

const r6 = (v) => { const r = Math.round(v * 1e6) / 1e6; return r === 0 ? 0 : r; };
const r4 = (v) => { const r = Math.round(v * 1e4) / 1e4; return r === 0 ? 0 : r; };
const smooth = (s) => s * s * (3 - 2 * s);
const q = (axis, deg) => qAxis(axis, deg);
const qs = (...list) => list.reduce((a, b) => qMul(a, b));

const REFS = {
  gait: [
    'Stance (duty factor) falls with speed: about 58% of the cycle at 1.0 m/s, 56% at 1.34 m/s (walking gait datasets, PMC1866234 table 1 and PMC8217618 table 3).',
    'Running is a duty factor under 0.5 with a flight phase (Patoz et al., Front. Physiol. 2022, doi:10.3389/fphys.2022.1044363).',
    "Walk timing: about half a second per step (12 frames per step at 24 fps); key poses contact, down (recoil), passing, up (Williams, The Animator's Survival Kit; SIGGRAPH HyperGraph 'Learning to Walk'; en.wikipedia.org/wiki/Walk_cycle).",
    "In-place clips must match the mover's speed or feet slide; foot locking removes the rest (Unity and Unreal forum practice; Heuvel, 'The Right Foot in the Wrong Place', SIGGRAPH 2021).",
  ],
  still: ['Idle: breathing and a weight shift keep a still character alive while both feet stay locked.'],
};

// Arms: in the T-pose rest they point along ±X. Lower them first (about Z), then swing about X in the chest frame.
// Elbows bend about the upper arm's local Y, which after lowering is the sideways hinge axis.
function armPose(pose, side, { down = 78, swing = 0, elbow = 10, out = 0, hand = 6 }) {
  const s = side === 'left' ? 1 : -1;
  pose[`${side}UpperArm`] = { r: qs(q('x', swing), q('z', -s * (down - out))) };
  pose[`${side}LowerArm`] = { r: q('y', -s * elbow) };
  pose[`${side}Hand`] = { r: q('y', -s * hand) };
}

// Reference speeds in m/s (references/02-locomotion.md): walk 1.30-1.46 m/s at 100-120 steps/min with ~60% stance;
// crouch hips ~40% lower. bob is the hip's half-height swing (walk: ~5 cm peak to peak, two per cycle); sway the
// sideways half-swing, one per cycle. The legs are kept within reach: wherever a foot's target would need a knee under
// KNEE_MIN_DEG the hips come down (smoothly), so knees straighten at contact the way the inverted pendulum does.
// Jog, run, sneak and the quiet stride come from mocap (tools/derive-clips.mjs); these are the exact-speed fits.
// Secondary motion (critic round 1, N4/NI2): arms trail the opposite leg by armLag frames and the forearm and hand
// trail further on a damped spring; the chest counter-rotates `counter` degrees against the pelvis (counter-rotation
// grows with speed: Lamoth et al. 2002, Bruijn et al. 2008), dips on the down pose, and the head settles on a spring.
const GAITS = {
  walk: {
    label: 'Walk: natural pace, the civilian walk (1.56 m/s)', ship: 1.5625, frames: 28, stance: 0.6, lift: 0.09, drop: 0.005, bob: 0.02, bobLag: 0.06, sway: 0.02,
    lean: 3, hipYaw: 6, hipRoll: 3, armSwing: 20, elbow: 12, back: 0.03, toeOut: 5, heel: 18, toe: 30, counter: 4, armLag: 2.5, dip: 1.5,
  },
  // Guard patrol and civilian walk at 1.25 m per tile (2.34 and 1.95 m/s). Near the walk-run transition (about
  // 2.0 m/s, Froude 0.5): a long, quick step with a big pelvis turn and a strong arm drive, still always one foot down.
  // Critic N2-12: the old 32° chest-vs-pelvis twist swaggered; about half reads natural (hipYaw 5 + counter 3 -> 16°).
  walk_brisk: {
    label: 'Brisk walk: long quick steps, strong arm drive (2.1 m/s)', speed: 2.1, frames: 26, stance: 0.56, lift: 0.1, drop: 0.005, bob: 0.02, bobLag: 0.06, sway: 0.015,
    lean: 5, hipYaw: 5, hipRoll: 3, armSwing: 30, elbow: 28, back: 0.04, toeOut: 4, heel: 22, toe: 36, counter: 3, armLag: 2, dip: 2,
  },
  // Player walk (loco polish 2026-12-17): the game's walk (2.81 m/s) is a jog, so walk and run read alike. At about
  // 2.0 m/s (the human walk-run transition, Froude 0.5) a real walk: always one foot down, near-straight arms swinging
  // wide from the shoulder, a chunky-cartoon bounce and hip roll. It differs from the run by flight, the bent pumping
  // arms and the lean. Proposed in targets locomotion.proposed until the owner sets the game speed.
  walk_player: {
    label: 'Player walk: brisk, bouncy, arms swinging wide and loose (1.72 m/s)', ship: 1.71875, frames: 26, stance: 0.57, lift: 0.1, drop: 0.045, bob: 0.025, bobLag: 0.06, sway: 0.025,
    lean: 4, hipYaw: 6, hipRoll: 4, armSwing: 34, elbow: 18, armOut: 6, back: 0.04, toeOut: 5, heel: 20, toe: 34, counter: 4, armLag: 2, dip: 2.5,
  },
  // Guard-only patrol (owner 2026-12-17: the guard gets their own walk), re-authored for speed set B at the game's
  // 0.94 m/s, a night stroll: 35 frames = 103 spm and 0.55 m steps, so it plays at 1.0. The guard reads by a heavy
  // heel strike, a square upright torso and little sway. Critic round 3: the bob must stay under 5 cm.
  walk_guard: {
    label: 'Guard patrol walk: heavy heel, square upright torso, little sway (0.94 m/s)', ship: 0.9375, frames: 35, stance: 0.62, lift: 0.085, drop: 0.08, bob: 0.008, bobLag: 0.05, sway: 0.008,
    lean: 1, hipYaw: 4, hipRoll: 2, armSwing: 14, elbow: 16, back: 0.0, toeOut: 7, heel: 26, toe: 30, counter: 2, armLag: 2, dip: 2.5, stanceWidth: 0.02,
  },
  // Player sneak (owner 2026-12-17, critic N2-2 option 1): a grounded quiet stride, re-timed for speed set B at the
  // game's 1.41 m/s. Duty factor over 0.5 so a foot is always down, hips low and knees bent through stance, short foot
  // lift, rolling heel-to-toe, arms tucked and bent. 28 frames = 129 steps a minute, 0.65 m steps (a walk cadence now).
  sneak_fast: {
    label: 'Quiet stride: a grounded low stride with no flight phase, always one foot down (1.41 m/s)', ship: 1.40625, frames: 28, stance: 0.53, lift: 0.06, drop: 0.195, bob: 0.01, bobLag: 0.05, sway: 0.01,
    lean: 40, hipYaw: 6, hipRoll: 2, armSwing: 16, armSwing0: -10, elbow: 75, armOut: 12, back: 0.03, toeOut: 4, heel: 8, toe: 22, counter: 3, armLag: 2, dip: 1.5, headUp: -2, hands: { left: 'fist', right: 'fist' },
  },
  // Crouch tier: hips ~40% lower and 35-45° of lean (references/02 rule 11; critic N3), so the iso silhouette is
  // about 60-65% of standing height. Head level or slightly down, never looking at the ceiling (critic N10).
  crouch_walk: {
    label: 'Crouch walk: low, leaning, slowest (0.9 m/s)', speed: 0.9, frames: 36, stance: 0.66, lift: 0.07, drop: 0.4, bob: 0.008, bobLag: 0.1, sway: 0.012,
    lean: 54, hipYaw: 5, hipRoll: 2, armSwing: 8, elbow: 55, toeOut: 8, headUp: 6, stanceWidth: 0.04, armOut: 8, heel: 6, toe: 22, counter: 3, armLag: 3, dip: 1,
    slowPlace: 0.6,
  },
  // Dragging a body: a short backward walk, knees bent and leaning back against the load, both hands low in front
  // where they grip the collar. Authored forward and played reversed (rootMotion.direction -z).
  // Critic N2-2: 0.63 m backward steps read as strolling; 0.45 m at about 124 spm reads as effort. At the game speed.
  drag_body: {
    label: 'Drag body: short backward steps, leaning back, hands low in front (0.94 m/s, travels -Z)', ship: 0.9375, frames: 29, stance: 0.7, lift: 0.05, drop: 0.09, bob: 0.01, bobLag: 0.08, sway: 0.015,
    lean: -6, hipYaw: 4, hipRoll: 2, armSwing: 0, armSwing0: -38, elbow: 18, armOut: -12, toeOut: 6, heel: 10, toe: 24, counter: 2, armLag: 2, dip: 1, headUp: 8,
    reverse: true, hands: { left: 'grip', right: 'grip' },
  },
};

// Scale fix 2026-12-18: `ship` is the shipped speed in m/s, the game gait's own speed so the clip plays at rate 1.0 on
// the 1.70 m body; the authoring speed is ship / SCALE, a stride about 12% longer for the leg than before.
for (const p of Object.values(GAITS)) if (p.ship) p.speed = p.ship / SCALE;

const STILL = {
  // Contrapposto (critic N9): weight on the left leg, its knee near straight; the free right leg forward and out with
  // a soft knee; the pelvis drops on the free side; sway under 3 cm; small arm and head motion.
  idle: {
    label: 'Idle: weight on one leg, breathing, small arm and head motion', frames: 120, lean: 1, sway: 0.01, breath: 1.4,
    weight: 'left', shift: 0.035, roll: 4, feet: { left: [0.02, 0, 6], right: [-0.05, 0.09, -14] }, elbow: 9, armDrift: 1.5, headDrift: 3,
  },
  crouch_idle: {
    label: 'Crouch idle: low, leaning, still, breathing', frames: 120, drop: 0.4, lean: 52, sway: 0.006, breath: 1.2, headUp: 6,
    feet: { left: [0.06, 0.1, 9], right: [-0.06, -0.1, -9] }, elbow: 50, armSwing0: -25, armOut: 10,
  },
  look_around: {
    label: 'Look around: idle stance, scan left then right', frames: 150, lean: 1, sway: 0.008, breath: 1.2,
    weight: 'left', shift: 0.035, roll: 4, feet: { left: [0.02, 0, 6], right: [-0.05, 0.09, -14] }, elbow: 9, armDrift: 1,
    // [time 0..1, yaw degrees], eased between keys; positive turns toward the character's left (+X).
    look: [[0, 0], [0.12, 0], [0.3, 62], [0.45, 62], [0.68, -62], [0.83, -62], [1, 0]],
  },
};

function lookAt(keys, t) {
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i][0]) {
      const [t0, a] = keys[i - 1], [t1, b] = keys[i];
      return a + (b - a) * smooth((t - t0) / (t1 - t0));
    }
  }
  return keys[keys.length - 1][1];
}

const qEulerXYZ = (x, y, z) => qs(q('z', z), q('y', y), q('x', x));

// Damped spring run over a looping signal until it settles, so the lag is the steady-state one and the loop closes.
function springLoop(values, hz, zeta) {
  const n = values.length, sub = 8, dt = 1 / FPS / sub, w = TAU * hz;
  let x = values[0], v = 0;
  const out = new Array(n);
  for (let lap = 0; lap < 8; lap++) {
    for (let f = 0; f < n; f++) {
      const a = values[f], b = values[(f + 1) % n];
      for (let k = 0; k < sub; k++) {
        const u = a + (b - a) * (k / sub);
        v += (w * w * (u - x) - 2 * zeta * w * v) * dt;
        x += v * dt;
      }
      if (lap === 7) out[(f + 1) % n] = x;
    }
  }
  return out;
}

// Per-frame secondary-motion signals for a cyclic clip of n frames. phaseOf(f) is the leg phase 0..1.
function overlap(p, n, hipsY) {
  const lag = (p.armLag ?? 0) / n;
  const arm = Array.from({ length: n }, (_, f) => (p.armSwing ?? 0) * Math.cos(TAU * (f / n - lag)));
  const fore = springLoop(arm, 2.6, 0.55);
  const mean = hipsY.reduce((s, v) => s + v, 0) / n;
  const amp = Math.max(1e-6, ...hipsY.map((v) => Math.abs(v - mean)));
  const down = hipsY.map((v) => (mean - v) / amp);
  const downLag = springLoop(down, 2.2, 0.7);
  return { arm, fore, down: downLag, nod: downLag.map((v, f) => v - down[f]) };
}

function upperBody(pose, p, { hipYaw = 0, look = 0, breathe = 0, sig = null, f = 0, chestYaw = 0, armDrift = 0, headDrift = 0 }) {
  const lean = p.lean ?? 0;
  const dip = sig ? (p.dip ?? 0) * sig.down[f] : 0;
  // Pelvis turns with the legs; the spine takes back part of it and the chest ends counter-rotated (world yaw chestYaw).
  const spineYaw = -0.6 * hipYaw;
  pose.spine = { r: qEulerXYZ(lean * 0.45, spineYaw + look * 0.15, 0) };
  pose.chest = { r: qEulerXYZ(lean * 0.35 - breathe + dip, chestYaw - hipYaw - spineYaw + look * 0.25, 0) };
  // The head stays level and forward: undo the torso's pitch and turn, then add the look and a lagging nod.
  const torsoPitch = lean * 0.8 - breathe + dip;
  const nod = sig ? 2.5 * sig.nod[f] : 0;
  pose.neck = { r: qEulerXYZ(-torsoPitch * 0.4 + (p.headUp ?? 0) * 0.4, -chestYaw * 0.4 + look * 0.3, 0) };
  pose.head = { r: qEulerXYZ(-torsoPitch * 0.6 + (p.headUp ?? 0) * 0.6 + nod, -chestYaw * 0.4 + look * 0.3 + headDrift, 0) };
  // Each arm swings against its own leg (left leg leads at phase 0, so the left arm is back), trailing by armLag;
  // the forearm follows on a spring, so it bends as the arm comes forward and lags at the turn-around.
  const swing = sig ? sig.arm[f] : 0, fore = sig ? sig.fore[f] : 0;
  const base = (p.armSwing0 ?? 0) + armDrift;
  for (const [side, s] of [['left', 1], ['right', -1]]) {
    const a = s * swing, fa = s * fore;
    armPose(pose, side, {
      swing: base + a + breathe * 0.5,
      elbow: (p.elbow ?? 8) + Math.max(0, -fa) * 0.55,
      out: p.armOut ?? 0,
      hand: 6 + (a - fa) * 0.3,
    });
  }
}

const HIP_OFFSET = rig.byName.get('leftUpperLeg').offset;
const LEG = v3len(rig.byName.get('leftLowerLeg').offset) + v3len(rig.byName.get('leftFoot').offset);
// Knee about 4° at the straightest frame: inside solveLeg's 3° floor (REACH) with room for interpolation.
const CONTACT_REACH = Math.cos((2 * Math.PI) / 180) * LEG;
function v3len(a) { return Math.hypot(a[0], a[1], a[2]); }

// How far the hips must come down so this ankle is within CONTACT_REACH of its hip joint.
function reachNeed(hipsT, hipsR, side, ankle) {
  const off = [side === 'left' ? HIP_OFFSET[0] : -HIP_OFFSET[0], HIP_OFFSET[1], HIP_OFFSET[2]];
  const H = add3([hipsT[0], HIPS_Y + hipsT[1], hipsT[2]], qRotate(hipsR, off));
  const v = [ankle[0] - H[0], ankle[1] - H[1], ankle[2] - H[2]];
  const horiz = Math.hypot(v[0], v[2]);
  if (Math.hypot(...v) <= CONTACT_REACH) return 0;
  return H[1] - ankle[1] - Math.sqrt(Math.max(0, CONTACT_REACH ** 2 - horiz ** 2));
}

// Cyclic max filter with a linear taper, so a reach-limited drop eases in and out instead of popping.
function easeDrops(need, width) {
  const n = need.length;
  return need.map((_, f) => {
    let m = 0;
    for (let k = -width; k <= width; k++) m = Math.max(m, need[(f + k + n) % n] * (1 - (Math.abs(k) / (width + 1)) ** 2));
    return m;
  });
}

function plantFoot(pose, side, hipsWorld, ankle, yaw, pitch) {
  const rad = (yaw * Math.PI) / 180;
  const leg = solveLeg(rig, side, hipsWorld, ankle, [Math.sin(rad), 0, Math.cos(rad)]);
  pose[`${side}UpperLeg`] = { r: leg.thigh };
  pose[`${side}LowerLeg`] = { r: leg.shin };
  pose[`${side}Foot`] = { r: qNorm(qMul(qInv(leg.shinWorld), qMul(q('y', yaw), q('x', pitch)))) };
}

const HEEL = rig.footContacts.heel, TOE = rig.footContacts.toe;
const HEEL_SHARE = 0.15, TOE_SHARE = 0.3; // parts of the stance spent rolling on the heel, then on the toe

// Planted foot at stance fraction u (0 = heel strike, 1 = toe-off). `flat` is where the ankle would be with
// the foot flat; the heel (then the toe) stays on the floor point it would have flat, so the contact never slides.
function stanceFoot(flat, yaw, u, p) {
  let pitch = 0, pivot = null;
  if (u < HEEL_SHARE) { pitch = -p.heel * (1 - u / HEEL_SHARE); pivot = HEEL; }
  else if (u > 1 - TOE_SHARE) { pitch = p.toe * ((u - (1 - TOE_SHARE)) / TOE_SHARE) ** 1.4; pivot = TOE; }
  if (!pivot) return { ankle: flat, pitch };
  const yawQ = q('y', yaw);
  const ground = add3(flat, qRotate(yawQ, pivot));
  return { ankle: add3(ground, qRotate(qMul(yawQ, q('x', pitch)), pivot.map((v) => -v))), pitch };
}
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

// Pelvis, feet and leg targets for one frame, before the reach fit.
function gaitLayout(p, f) {
  const phi = f / p.frames;
  const cycle = p.speed * (p.frames / FPS);
  const half = (p.stance * cycle) / 2;
  // Lowest point: the "down" pose just after contact.
  const bobAt = phi - p.bobLag;
  // The pelvis turns forward on the side of the leading leg (left leads at phi = 0, left hip is at +X)
  // and shifts over the stance leg (left stance first half, so +X then -X).
  const hipYaw = -p.hipYaw * Math.cos(TAU * phi);
  const hipRoll = p.hipRoll * Math.cos(TAU * phi);
  const hipsT = [(p.sway ?? 0) * Math.sin(TAU * phi), -p.drop - p.bob * Math.cos(2 * TAU * bobAt), 0];
  const hipsR = qEulerXYZ(0, hipYaw, hipRoll);
  const feet = {};
  for (const [side, offset, sign] of [['left', 0, 1], ['right', 0.5, -1]]) {
    const ph = (phi + offset) % 1;
    const x = sign * (HIP_X + (p.stanceWidth ?? 0));
    const yaw = sign * p.toeOut;
    // `back` sets the stance window behind the hips, which gives the trailing thigh its extension at toe-off
    // (about 10-20° behind vertical in real gait, critic N2) instead of a knee kept under the hip.
    const flatAt = (u) => [x, ANKLE_Y, half - u * 2 * half - (p.back ?? 0)];
    if (ph < p.stance) feet[side] = { ...stanceFoot(flatAt(ph / p.stance), yaw, ph / p.stance, p), yaw };
    else {
      // Swing from the toe-off pose to the next heel strike, lifted on a sine arc. slowPlace front-loads the swing so
      // the foot reaches out quickly and is set down slowly (sneak timing, critic N10).
      const s = (ph - p.stance) / (1 - p.stance);
      const from = stanceFoot(flatAt(1), yaw, 1, p), to = stanceFoot(flatAt(0), yaw, 0, p);
      const e = smooth(p.slowPlace ? 1 - (1 - s) ** (1 + p.slowPlace) : s);
      feet[side] = {
        ankle: [0, 1, 2].map((k) => from.ankle[k] + (to.ankle[k] - from.ankle[k]) * e + (k === 1 ? p.lift * Math.sin(Math.PI * s) : 0)),
        pitch: from.pitch + (to.pitch - from.pitch) * e,
        yaw,
      };
    }
  }
  return { phi, hipYaw, hipsT, hipsR, feet };
}

function gaitClip(p) {
  const n = p.frames;
  const lay = Array.from({ length: n }, (_, f) => gaitLayout(p, f));
  const need = lay.map((l) => Math.max(0, ...['left', 'right'].map((s) => reachNeed(l.hipsT, l.hipsR, s, l.feet[s].ankle))));
  const drop = easeDrops(need, Math.max(2, Math.round(n / 10)));
  lay.forEach((l, f) => { l.hipsT = [l.hipsT[0], l.hipsT[1] - drop[f], l.hipsT[2]]; });
  const sig = overlap(p, n, lay.map((l) => l.hipsT[1]));
  const lagC = 1 / n;
  return lay.map((l, f) => {
    const pose = { hips: { t: l.hipsT, r: l.hipsR } };
    const hipsWorld = { p: [l.hipsT[0], HIPS_Y + l.hipsT[1], l.hipsT[2]], q: l.hipsR };
    for (const side of ['left', 'right']) plantFoot(pose, side, hipsWorld, l.feet[side].ankle, l.feet[side].yaw, l.feet[side].pitch);
    // Thorax lags the pelvis by a frame and turns the other way (pelvis leads, thorax last: Lamoth et al. 2002).
    const chestYaw = (p.counter ?? 0) * Math.cos(TAU * (l.phi - lagC));
    upperBody(pose, p, { hipYaw: l.hipYaw, sig, f, chestYaw });
    return pose;
  });
}

// Hips height that puts the weight leg's ankle at CONTACT_REACH from its hip joint (a locked, near-straight knee).
function fitHipsY(hipsT, hipsR, side, ankle) {
  const off = [side === 'left' ? HIP_OFFSET[0] : -HIP_OFFSET[0], HIP_OFFSET[1], HIP_OFFSET[2]];
  const o = qRotate(hipsR, off);
  const horiz = Math.hypot(hipsT[0] + o[0] - ankle[0], hipsT[2] + o[2] - ankle[2]);
  return ankle[1] + Math.sqrt(CONTACT_REACH ** 2 - horiz ** 2) - o[1] - HIPS_Y;
}

function stillClip(p) {
  return Array.from({ length: p.frames }, (_, f) => {
    const t = f / p.frames;
    const pose = {};
    const sway = p.sway * Math.sin(TAU * t);
    const breathe = p.breath * Math.sin(TAU * t * 2);
    const w = p.weight === 'left' ? 1 : p.weight === 'right' ? -1 : 0;
    const hipsR = qEulerXYZ(0, w * -3, w * (p.roll ?? 0) - sway * 60);
    const ankles = {};
    for (const side of ['left', 'right']) {
      const [dx, z, yaw] = p.feet[side];
      ankles[side] = { p: [(side === 'left' ? 1 : -1) * HIP_X + dx, ANKLE_Y, z], yaw };
    }
    const hipsT = [w * (p.shift ?? 0) + sway, 0, 0];
    hipsT[1] = p.weight
      ? fitHipsY(hipsT, hipsR, p.weight, ankles[p.weight].p) - 0.003 * (1 + Math.sin(TAU * t * 2))
      : -p.drop - 0.004 * Math.sin(TAU * t * 2);
    pose.hips = { t: hipsT, r: hipsR };
    const hipsWorld = { p: [hipsT[0], HIPS_Y + hipsT[1], 0], q: hipsR };
    for (const side of ['left', 'right']) plantFoot(pose, side, hipsWorld, ankles[side].p, ankles[side].yaw, 0);
    upperBody(pose, p, {
      look: p.look ? lookAt(p.look, t) : 0, breathe,
      armDrift: (p.armDrift ?? 0) * Math.sin(TAU * t + 1.1), headDrift: (p.headDrift ?? 0) * Math.sin(TAU * t + 0.4),
    });
    // A slightly bent elbow that breathes with the chest keeps idle arms from reading as dead.
    for (const [side, s] of [['left', 1], ['right', -1]]) pose[`${side}LowerArm`] = { r: q('y', -s * ((p.elbow ?? 8) + 2.5 * Math.sin(TAU * t + (s > 0 ? 0 : 2)))) };
    return pose;
  });
}

// Static overlays: one pose on a mask, played over any base clip. Role overlays are solved with arm IK so the hand's grip
// point lands on a socket of the character's own body (critic N2-1, NI2-1), and the clip names the hand morph to show.
// Sockets are read from characters/*.json; the arm hangs from the chest, so the pose is solved with the chest at rest.
const HAND_GRIP = (side) => [side === 'left' ? rig.hands.grip[0] : -rig.hands.grip[0], rig.hands.grip[1], rig.hands.grip[2]];
// An overlay that names a hand pose owns that side's finger joints too, so the pose plays over any base clip.
const withFingers = (mask, side) => [...mask, ...rig.bones.filter((b) => b.curl && b.name.startsWith(side)).map((b) => b.name)];
const socketWorld = (charId, name) => {
  const spec = JSON.parse(readFileSync(join(ROOT, 'characters', `${charId}.json`), 'utf8'));
  const s = spec.sockets.find((x) => x.name === name);
  if (!s) throw new Error(`${charId} has no socket ${name}`);
  return v3.add(rig.byName.get(s.bone).head, s.at);
};
const unit = (v) => v3.norm(v);
// Hand world rotation from where the fingers point and which way the palm faces (palm is the hand's -Y).
function handFrame(side, fingers, palm) {
  const f = unit(fingers);
  const X = side === 'left' ? f : v3.scale(f, -1);
  const Y = unit(v3.sub(v3.scale(palm, -1), v3.scale(f, v3.dot(v3.scale(palm, -1), f))));
  return qFromBasis(X, Y, v3.cross(X, Y));
}
function solvedOverlay({ side, socket, fingers, palm, pole, standoff = [0, 0, 0] }) {
  const chest = { p: rig.byName.get('chest').head, q: [0, 0, 0, 1] };
  const target = v3.add(socketWorld(...socket), standoff);
  const handW = handFrame(side, fingers, palm);
  const arm = solveArm(rig, side, chest, target, handW, HAND_GRIP(side), pole);
  const pose = { [`${side}UpperArm`]: { r: arm.upper }, [`${side}LowerArm`]: { r: arm.lower }, [`${side}Hand`]: { r: arm.hand } };
  return pose;
}
const OVERLAYS = {
  // Guard: left hand on the belt at the front of the left hip, fingers down, palm on the hip, elbow out and back.
  hand_belt_L: {
    label: 'Overlay: left hand rests on the belt at the front of the hip, fingers down, elbow out (solved to guard.basic socket belt_thumb)',
    mask: withFingers(['leftUpperArm', 'leftLowerArm', 'leftHand'], 'left'), hands: { left: 'relaxed' },
    pose: () => solvedOverlay({ side: 'left', socket: ['guard.basic', 'belt_thumb'], fingers: [0.15, -1, 0.1], palm: [-0.55, 0, -0.83], pole: [1, -0.2, -0.7] }),
  },
  // Civilian: left fist round the bag strap where it crosses the chest, palm to the chest, elbow down by the side.
  hold_strap_L: {
    label: 'Overlay: left fist holds the bag strap where it crosses the chest (solved to civilian.basic socket strap_grip)',
    mask: withFingers(['leftUpperArm', 'leftLowerArm', 'leftHand'], 'left'), hands: { left: 'grip' },
    pose: () => solvedOverlay({ side: 'left', socket: ['civilian.basic', 'strap_grip'], fingers: [-0.45, 0.85, 0.1], palm: [0, -0.15, -1], pole: [0.35, -1, -0.15] }),
  },
  // Guard torch (critic N2-4): elbow at the ribs, forearm about level, fist at the sternum line about 25 cm out, the
  // torch leaving the thumb side of the fist and aimed ahead and 25° down. The beam leads, not the arm.
  hold_torch_R: {
    label: 'Overlay: right fist carries the torch at the sternum, elbow tucked at the ribs, beam ahead and 25° down (solved to guard.basic socket torch_carry)',
    mask: withFingers(['rightUpperArm', 'rightLowerArm', 'rightHand'], 'right'), hands: { right: 'grip' },
    pose: () => {
      const down = (25 * Math.PI) / 180;
      const beam = [0, -Math.sin(down), Math.cos(down)];
      // The torch runs along the hand's +Z (thumb side); fingers point inwards and up, orthogonal to the beam.
      const f0 = unit([0.8, 0.45, 0]);
      const fingers = unit(v3.sub(f0, v3.scale(beam, v3.dot(f0, beam))));
      const X = v3.scale(fingers, -1);
      const handW = qFromBasis(X, v3.cross(beam, X), beam);
      const chest = { p: rig.byName.get('chest').head, q: [0, 0, 0, 1] };
      const arm = solveArm(rig, 'right', chest, socketWorld('guard.basic', 'torch_carry'), handW, HAND_GRIP('right'), [-0.25, -1, -0.45]);
      return { rightUpperArm: { r: arm.upper }, rightLowerArm: { r: arm.lower }, rightHand: { r: arm.hand } };
    },
  },
};

// Turn in place with steps (critic round 3, N3-1 / NI3-2; owner rates 2026-12-17: 120°/s relaxed, 180°/s alerted).
// The root bone carries the yaw, eased; each foot lifts and is set down at its new heading, so planted feet stay fixed
// on the floor (solved in the root's turning frame). Eyes and head lead the body by about 0.15 of the turn, the torso
// follows, the feet come last (Williams, The Animator's Survival Kit: a turn leads with the eyes [memory]). Authored at
// the relaxed rate; an alerted turn plays the same clip at 1.5x.
const TURN_RATE = { relaxed: 120, alerted: 180 };
const TURNS = {
  turn_90_L: { label: 'Turn 90° left in place: two steps, head leads (0.8 s at 120°/s; play at 1.5x for an alerted 180°/s)', deg: 90, lead: 'left', steps: 2 },
  turn_90_R: { label: 'Turn 90° right in place: two steps, head leads (0.8 s at 120°/s; play at 1.5x for an alerted 180°/s)', deg: -90, lead: 'right', steps: 2 },
  turn_180: { label: 'Turn 180° (to the left) in place: four steps, head leads (1.55 s at 120°/s; play at 1.5x for an alerted 180°/s)', deg: 180, lead: 'left', steps: 4 },
  // Critic round 4, N4-3: the scheduler found turn_180 only for right turns (the +180/-180 wrap), so left and right
  // 180s are separate clips, and 135° turns stop a 90° clip plus 45° of keyed yaw dragging a planted foot.
  turn_180_R: { label: 'Turn 180° to the right in place: four steps, head leads (1.55 s at 120°/s; play at 1.5x for an alerted 180°/s)', deg: -180, lead: 'right', steps: 4 },
  turn_135_L: { label: 'Turn 135° left in place: three steps, head leads (1.3 s at 120°/s; play at 1.5x for an alerted 180°/s)', deg: 135, lead: 'left', steps: 3 },
  turn_135_R: { label: 'Turn 135° right in place: three steps, head leads (1.3 s at 120°/s; play at 1.5x for an alerted 180°/s)', deg: -135, lead: 'right', steps: 3 },
};
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const yawRot = (deg, v) => qRotate(q('y', deg), v);

function turnClip(p) {
  const turnTime = Math.abs(p.deg) / TURN_RATE.relaxed;
  // A short settle before and after the turn itself, so the clip starts and ends in the idle stance.
  const pre = 0.05, post = 0.12;
  const frames = Math.round((turnTime + pre + post) * FPS);
  const T = (f) => f / frames;
  const t0 = pre / (turnTime + pre + post), t1 = (pre + turnTime) / (turnTime + pre + post);
  const yawAt = (t) => p.deg * ease((t - t0) / (t1 - t0));
  const sides = p.lead === 'left' ? ['left', 'right'] : ['right', 'left'];
  // Step k (alternating feet, lead first) lands the foot at heading deg * (k + 1) / steps, the trailing foot of each
  // pair closing to the same heading; steps overlap a little so one foot lifts as the other lands.
  const n = p.steps, span = (t1 - t0) / (n * 0.8 + 0.2);
  const steps = Array.from({ length: n }, (_, k) => {
    const side = sides[k % 2];
    const a = t0 + k * 0.8 * span, b = a + span;
    const heading = p.deg * Math.min(1, (2 * Math.floor(k / 2) + 2) / n);
    return { side, a, b, heading };
  });
  const placeAt = (side, heading) => {
    const sgn = side === 'left' ? 1 : -1;
    return { p: yawRot(heading, [sgn * HIP_X, ANKLE_Y, 0]), yaw: heading + sgn * 6 };
  };
  const footAt = (side, t) => {
    let cur = placeAt(side, 0);
    for (const st of steps.filter((x) => x.side === side)) {
      const to = placeAt(side, st.heading);
      if (t >= st.b) { cur = to; continue; }
      if (t > st.a) {
        // The foot lifts before it travels and lands before it stops turning, so no planted sole moves.
        const u = ease(((t - st.a) / (st.b - st.a) - 0.2) / 0.6);
        return {
          p: [0, 1, 2].map((k) => cur.p[k] + (to.p[k] - cur.p[k]) * u + (k === 1 ? 0.06 * Math.sin(Math.PI * (t - st.a) / (st.b - st.a)) : 0)),
          yaw: cur.yaw + (to.yaw - cur.yaw) * u, swing: true,
        };
      }
      break;
    }
    return { ...cur, swing: false };
  };
  const out = [];
  for (let f = 0; f <= frames - 1; f++) {
    const t = T(f), yaw = yawAt(t);
    const pose = { root: { r: q('y', yaw) } };
    const feet = Object.fromEntries(['left', 'right'].map((side) => [side, footAt(side, t)]));
    // Weight over the planted foot while the other swings: hips shift about 3 cm toward it and dip 1.5 cm.
    const swinging = ['left', 'right'].find((s) => feet[s].swing);
    const planted = swinging ? (swinging === 'left' ? 'right' : 'left') : null;
    const toLocal = (v) => yawRot(-yaw, v);
    let shift = [0, 0, 0];
    if (planted) {
      const st = steps.find((x) => x.side === swinging && t > x.a && t < x.b);
      const w = Math.sin(Math.PI * (t - st.a) / (st.b - st.a));
      const pl = toLocal(feet[planted].p);
      shift = [pl[0] * 0.3 * w, -0.015 * w, pl[2] * 0.3 * w];
    }
    const hipsT = [shift[0], -0.02 + shift[1], shift[2]];
    const hipsR = q('y', 0);
    // Keep the knees under REACH: lower the hips where a foot target would straighten a leg.
    const need = Math.max(0, ...['left', 'right'].map((s) => reachNeed(hipsT, hipsR, s, toLocal(feet[s].p))));
    hipsT[1] -= need;
    pose.hips = { t: hipsT, r: hipsR };
    const hipsWorld = { p: [hipsT[0], HIPS_Y + hipsT[1], hipsT[2]], q: hipsR };
    for (const side of ['left', 'right']) plantFoot(pose, side, hipsWorld, toLocal(feet[side].p), feet[side].yaw - yaw, 0);
    const look = Math.max(-40, Math.min(40, yawAt(t + 0.15) - yaw));
    upperBody(pose, { lean: 1, elbow: 10, armSwing0: 0 }, { look });
    out.push(pose);
  }
  return out;
}

function strideMaths(p) {
  const period = p.frames / FPS;
  const cycle = p.speed * period;
  return {
    speed: p.speed,
    period: r4(period),
    cycle: r4(cycle),
    step: r4(cycle / 2),
    stance: p.stance,
    cadence: r4(120 / period),
    maths: `${p.frames} frames ÷ ${FPS} fps = ${r4(period)} s per cycle (two steps). `
      + `Cycle length = ${r4(p.speed)} m/s × ${r4(period)} s = ${r4(cycle)} m, so one step is ${r4(cycle / 2)} m at ${r4(120 / period)} steps/min. `
      + `Each foot is planted for ${Math.round(p.stance * 100)}% of the cycle and slides back ${r4(p.stance * cycle)} m in the clip `
      + `while the entity moves forward the same distance, so it stays still on the floor. The foot rolls heel (${Math.round(HEEL_SHARE * 100)}% of stance) to flat to toe (${Math.round(TOE_SHARE * 100)}%) about fixed sole points.`,
  };
}

function writeClip(name, p, poses, extra) {
  const tracks = {};
  for (let f = 0; f < p.frames; f++) {
    const pose = poses[f];
    for (const b of rig.bones) {
      const l = pose[b.name];
      if (!l) continue;
      const tr = (tracks[b.name] ??= {});
      if (l.r) (tr.rotation ??= []).push([f, ...qNorm(l.r).map(r6)]);
      if (l.t) (tr.translation ??= []).push([f, ...l.t.map(r6)]);
    }
  }
  const clip = {
    $schema: '../schema/clip.schema.json',
    clipVersion: 1,
    name,
    label: p.label,
    rig: rig.name,
    fps: FPS,
    frames: p.frames,
    loop: true,
    ...extra,
    source: 'tools/make-clips.mjs',
    tracks,
  };
  scaleClip(clip, SCALE, { label: !p.ship });
  if (p.ship) clip.rootMotion.speed = clip.rootMotion.stride.speed = p.ship;
  // Arms off the chunky bodies (tools/arm-tidy.mjs); overlays are solved onto sockets and keep their pose.
  if (clip.layer === 'base') clearArms(clip);
  const text = JSON.stringify(clip, null, 1).replace(/\[\n\s+([^[\]{}]*?)\n\s*\]/g, (m, inner) => `[${inner.replace(/\s*\n\s*/g, ' ')}]`);
  writeFileSync(join(ROOT, 'clips', `${name}.json`), text + '\n');
  console.log(`${name.padEnd(13)} ${String(p.frames).padStart(3)} frames  ${clip.rootMotion.speed} m/s  ${extra.layer}`);
}

mkdirSync(join(ROOT, 'clips'), { recursive: true });
const wanted = new Set(process.argv.slice(2));
const want = (n) => !wanted.size || wanted.has(n);
for (const [name, p] of Object.entries(GAITS)) {
  if (!want(name)) continue;
  let poses = gaitClip(p);
  // Played backwards (frame f shows the forward pose at -f), so the body travels -Z while it faces +Z.
  if (p.reverse) poses = poses.map((_, f) => poses[(p.frames - f) % p.frames]);
  writeClip(name, p, poses, {
    layer: 'base', references: REFS.gait, ...(p.hands ? { hands: p.hands } : {}),
    rootMotion: { mode: 'in-place', direction: p.reverse ? '-z' : '+z', speed: p.speed, stride: strideMaths(p) },
  });
}
for (const [name, p] of Object.entries(STILL)) {
  if (!want(name)) continue;
  writeClip(name, p, stillClip(p), { layer: 'base', references: REFS.still, rootMotion: { mode: 'in-place', direction: '+z', speed: 0 } });
}
for (const [name, p] of Object.entries(TURNS)) {
  if (!want(name)) continue;
  const poses = turnClip(p);
  writeClip(name, { label: p.label, frames: poses.length }, poses, {
    layer: 'base', loop: false,
    references: [
      'Turn in place with steps instead of a turntable spin (critic round 3, N3-1, NI3-2); rates from the owner decision 2026-12-17 (120°/s relaxed, 180°/s alerted, anything over 45° steps).',
      "Head and eyes lead the turn, then the torso, then the feet (Williams, The Animator's Survival Kit, from memory); feet solved with two-bone IK in the root's turning frame so planted soles never slide.",
    ],
    rootMotion: { mode: 'root', direction: '+z', speed: 0, delta: [0, 0, 0], turn: p.deg },
  });
}
for (const [name, o] of Object.entries(OVERLAYS)) {
  if (!want(name)) continue;
  const pose = o.pose();
  writeClip(name, { label: o.label, frames: 30 }, Array.from({ length: 30 }, () => pose), {
    layer: 'overlay', mask: o.mask, hands: o.hands, rootMotion: { mode: 'in-place', direction: '+z', speed: 0 },
    references: ['Solved with two-bone arm IK (engine/skeleton.mjs solveArm) so the hand grip point lands on the named body socket (critic round 2, N2-1/N2-4, NI2-1).'],
  });
}
