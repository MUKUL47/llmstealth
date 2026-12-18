#!/usr/bin/env node
// Writes rigs/humanoid-v2.json: humanoid-v1's legs and contacts unchanged, a shorter torso and lower arms for the
// chunky cartoon bodies, VRM shoulder bones, and two joints per finger whose positions are the CC0 base hand's own
// joints scaled about the wrist by HAND_SCALE (bases/ubc-chunky.json scales the hand mesh by the same number).
//   node tools/make-rig-v2.mjs
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const r4 = (v) => { const x = Math.round(v * 1e4) / 1e4; return x === 0 ? 0 : x; };
export const HAND_SCALE = 1.3;
// Scale fix 2026-12-18 (critique/scale-fix.md): characters stand 1.70 m (were 1.91). Every number below is the
// authoring size; the file is written at BODY_SCALE, and the generators author at 1 / BODY_SCALE (authoringRig).
export const BODY_SCALE = 0.889;
const r6 = (v) => { const x = Math.round(v * 1e6) / 1e6; return x === 0 ? 0 : x; };
const sc = (p) => p.map((v) => r6(v * BODY_SCALE));
const ARM_Y = 1.4;
const WRIST = [0.695, ARM_Y, 0];
// Source joints (glTF axes) of the Quaternius Superhero_Male left hand, read in Blender 5.3; the source wrist is
// hand_l. Each forge finger joint takes the source joint of the same name; the tip is the next joint (or the leaf).
const SRC_WRIST = [0.7065, 1.4555, -0.0654];
const SRC = {
  thumb: [[0.7403, 1.428, -0.0243], [0.7714, 1.4088, -0.0093], [0.8537, 1.358, 0.0304]],
  index: [[0.8239, 1.4483, -0.0248], [0.8565, 1.4471, -0.0252], [0.9325, 1.4442, -0.0264]],
  middle: [[0.8219, 1.4508, -0.0503], [0.8594, 1.4494, -0.0512], [0.9505, 1.4459, -0.0532]],
  ring: [[0.8159, 1.4507, -0.0778], [0.8519, 1.4494, -0.0776], [0.9383, 1.4461, -0.0771]],
  little: [[0.805, 1.4495, -0.1], [0.8366, 1.4483, -0.101], [0.907, 1.4456, -0.1033]],
};
// The source finger bones' local X in model axes: curling about it closes the finger towards the palm.
const CURL = { thumb: [0.4368, 0.874, 0.213], index: [-0.0142, 0, -0.9999], middle: [-0.0239, 0, -0.9997], ring: [0.0051, 0, -1], little: [-0.0309, 0, -0.9995] };
const JOINTS = { thumb: ['ThumbMetacarpal', 'ThumbProximal'], index: ['IndexProximal', 'IndexIntermediate'], middle: ['MiddleProximal', 'MiddleIntermediate'], ring: ['RingProximal', 'RingIntermediate'], little: ['LittleProximal', 'LittleIntermediate'] };

const at = (p) => p.map((v, k) => r4(WRIST[k] + HAND_SCALE * (v - SRC_WRIST[k])));
const mx = (p) => [r4(-p[0]) || 0, p[1], p[2]];
const unit = (v) => { const l = Math.hypot(...v); return v.map((x) => r4(x / l)); };

const bones = [
  { name: 'root', parent: null, head: [0, 0, 0], tail: [0, 0, 0.25] },
  { name: 'hips', parent: 'root', head: [0, 0.95, 0], tail: [0, 1.04, 0] },
  { name: 'spine', parent: 'hips', head: [0, 1.04, 0], tail: [0, 1.22, 0] },
  { name: 'chest', parent: 'spine', head: [0, 1.22, 0], tail: [0, 1.47, 0] },
  { name: 'neck', parent: 'chest', head: [0, 1.47, 0], tail: [0, 1.535, 0] },
  { name: 'head', parent: 'neck', head: [0, 1.535, 0], tail: [0, 1.84, 0] },
];
for (const side of ['left', 'right']) {
  const m = side === 'left' ? (p) => p : mx;
  bones.push(
    { name: `${side}Shoulder`, parent: 'chest', head: m([0.045, ARM_Y, 0]), tail: m([0.21, ARM_Y, 0]) },
    { name: `${side}UpperArm`, parent: `${side}Shoulder`, head: m([0.21, ARM_Y, 0]), tail: m([0.46, ARM_Y, 0]) },
    { name: `${side}LowerArm`, parent: `${side}UpperArm`, head: m([0.46, ARM_Y, 0]), tail: m(WRIST) },
    { name: `${side}Hand`, parent: `${side}LowerArm`, head: m(WRIST), tail: m([0.84, ARM_Y, 0]) },
  );
  for (const [finger, [j0, j1]] of Object.entries(JOINTS)) {
    const [a, b, tip] = SRC[finger].map(at);
    const curl = side === 'left' ? unit(CURL[finger]) : (([x, y, z]) => [x, r4(-y) || 0, r4(-z) || 0])(unit(CURL[finger]));
    bones.push(
      { name: `${side}${j0}`, parent: `${side}Hand`, head: m(a), tail: m(b), curl },
      { name: `${side}${j1}`, parent: `${side}${j0}`, head: m(b), tail: m(tip), curl },
    );
  }
}
for (const side of ['left', 'right']) {
  const x = side === 'left' ? 0.1 : -0.1;
  bones.push(
    { name: `${side}UpperLeg`, parent: 'hips', head: [x, 0.92, 0], tail: [x, 0.5, 0] },
    { name: `${side}LowerLeg`, parent: `${side}UpperLeg`, head: [x, 0.5, 0], tail: [x, 0.09, 0] },
    { name: `${side}Foot`, parent: `${side}LowerLeg`, head: [x, 0.09, 0], tail: [x, 0.0, 0.2] },
  );
}

for (const b of bones) { b.head = sc(b.head); b.tail = sc(b.tail); }

const rig = {
  $schema: '../schema/rig.schema.json',
  rigVersion: 2,
  name: 'humanoid-v2',
  description: 'Shared humanoid skeleton for the chunky cartoon characters (owner decision 2026-12-17). VRM 1.0 humanBone names plus a non-humanoid `root` on the floor; rest pose the VRM T-pose (on y = 0, facing +Z, arms along X, palms down, the character\'s left at +X); every joint\'s rest rotation is identity. Against humanoid-v1: the legs, feet and foot contacts are identical (so every gait keeps its stride, speed and 0 mm foot lock); the torso is 5 cm shorter and the arms 5 cm lower and 3 cm shorter, for a big-headed stocky build; VRM leftShoulder/rightShoulder sit between chest and upper arm (Godot SkeletonProfileHumanoid requires them); each finger has two joints (proximal and intermediate, the thumb metacarpal and proximal) so hand poses travel as bone keys in every clip. Scale fix 2026-12-18: every position is the authoring rig times `bodyScale` (0.889), so the characters stand 1.70 m; clips and bodies are authored at the old size and scaled uniformly on write. `curl` is the axis a finger joint turns about to close towards the palm; `hands.poses` give the angles per finger joint.',
  height: r6(1.84 * BODY_SCALE),
  bodyScale: BODY_SCALE,
  humanoid: 'vrm-1.0',
  footContacts: { heel: sc([0, -0.09, -0.085]), toe: sc([0, -0.09, 0.175]), note: 'Sole points relative to each foot joint at rest (humanoid-v1\'s, times bodyScale). Characters on this rig put their soles here; clips roll the foot about them and the foot-slide check measures them.' },
  hands: {
    default: 'relaxed',
    grip: sc([0.098, -0.045, 0]),
    note: 'Degrees about each finger joint\'s `curl` axis, [first joint, second joint]. The second joint carries the source finger\'s last two segments, so its angle is about their sum. `grip` is the left hand\'s grip point in the hand bone\'s rest frame (mirror x for the right): where a held object sits and where role overlays put the hand.',
    // Mitten hands (round 4): the four fingers are squeezed into one block, so they curl by the same angles. A
    // staggered curl (index least, little most) splits the block into claw-like spikes; loco polish 2026-12-17.
    poses: {
      relaxed: { thumb: [12, 16], index: [30, 42], middle: [30, 42], ring: [30, 42], little: [30, 42] },
      grip: { thumb: [30, 42], index: [60, 98], middle: [60, 98], ring: [60, 98], little: [60, 98] },
      fist: { thumb: [36, 50], index: [80, 105], middle: [80, 105], ring: [80, 105], little: [80, 105] },
      point: { thumb: [36, 50], index: [4, 6], middle: [80, 105], ring: [80, 105], little: [80, 105] },
    },
  },
  bones,
};
writeFileSync(join(ROOT, 'rigs', 'humanoid-v2.json'), JSON.stringify(rig, null, 1).replace(/\[\n\s+([^[\]{}]*?)\n\s*\]/g, (m, inner) => `[${inner.replace(/\s*\n\s*/g, ' ')}]`) + '\n');
console.log(`rigs/humanoid-v2.json: ${bones.length} bones`);
