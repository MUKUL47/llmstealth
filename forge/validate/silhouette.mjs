// Game-zoom silhouettes without a browser: pose a built character with linear blend skinning (rig FK, the glb's
// skin weights), project it through the game's iso camera (35° down, 45° yaw, orthographic) and rasterise it so the
// standing figure is `px` pixels tall. Used to gate gaits that must read apart at 55 px (critic N2-3 / N3-7).
//   node validate/silhouette.mjs [character] [px]   prints best-phase IoU for every pair of that character's gaits
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readGlb } from './glb-read.mjs';
import { loadRig, forward, qRotate } from '../engine/skeleton.mjs';
import { clipPose } from '../engine/character.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const D = Math.PI / 180;

export function loadBody(id) {
  const g = readGlb(readFileSync(join(ROOT, 'out', `${id}.glb`)));
  const j = g.json;
  const node = j.nodes.find((n) => n.skin !== undefined);
  const skin = j.skins[node.skin];
  const names = skin.joints.map((i) => j.nodes[i].name);
  const ibm = g.accessor(skin.inverseBindMatrices).data;
  const pos = [], jw = [], tris = [];
  for (const p of j.meshes[node.mesh].primitives) {
    const P = g.accessor(p.attributes.POSITION).data, J = g.accessor(p.attributes.JOINTS_0).data, W = g.accessor(p.attributes.WEIGHTS_0).data;
    const I = g.accessor(p.indices).data, base = pos.length;
    for (let i = 0; i < P.length / 3; i++) {
      pos.push([P[3 * i], P[3 * i + 1], P[3 * i + 2]]);
      jw.push([0, 1, 2, 3].map((k) => [names[J[4 * i + k]], W[4 * i + k]]).filter(([, w]) => w > 0));
    }
    for (let k = 0; k < I.length; k += 3) tris.push([base + I[k], base + I[k + 1], base + I[k + 2]]);
  }
  // Inverse binds are pure translations (character.test.mjs checks it): rest joint position = -translation.
  const rest = Object.fromEntries(names.map((n, k) => [n, [-ibm[16 * k + 12], -ibm[16 * k + 13], -ibm[16 * k + 14]]]));
  return { pos, jw, tris, rest };
}

export function skinned(body, world) {
  return body.pos.map((p, i) => {
    const out = [0, 0, 0];
    for (const [n, w] of body.jw[i]) {
      const r = body.rest[n], W = world[n];
      const v = qRotate(W.q, [p[0] - r[0], p[1] - r[1], p[2] - r[2]]);
      for (let k = 0; k < 3; k++) out[k] += w * (W.p[k] + v[k]);
    }
    return out;
  });
}

// Screen axes of the iso camera (yaw 45° about +Y, elevation 35°): right and up, in model space.
const YAW = 45 * D, EL = 35 * D;
const RIGHT = [Math.cos(YAW), 0, -Math.sin(YAW)];
const UP = [-Math.sin(EL) * Math.sin(YAW), Math.cos(EL), -Math.sin(EL) * Math.cos(YAW)];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function raster(points, tris, px, height) {
  const s = px / (height * Math.cos(EL));
  const W = Math.ceil(px * 1.6), H = Math.ceil(px * 1.5);
  const img = new Uint8Array(W * H);
  const scr = points.map((p) => [W / 2 + dot(p, RIGHT) * s, H * 0.9 - dot(p, UP) * s]);
  for (const [a, b, c] of tris) {
    const A = scr[a], B = scr[b], C = scr[c];
    const x0 = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(A[0], B[0], C[0])));
    const y0 = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
    const area = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]);
    if (Math.abs(area) < 1e-12) continue;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px_ = x + 0.5, py = y + 0.5;
      const w0 = ((B[0] - px_) * (C[1] - py) - (C[0] - px_) * (B[1] - py)) / area;
      const w1 = ((C[0] - px_) * (A[1] - py) - (A[0] - px_) * (C[1] - py)) / area;
      if (w0 >= 0 && w1 >= 0 && w0 + w1 <= 1) img[y * W + x] = 1;
    }
  }
  return img;
}

export const iou = (a, b) => {
  let i = 0, u = 0;
  for (let k = 0; k < a.length; k++) { i += a[k] & b[k]; u += a[k] | b[k]; }
  return u ? i / u : 0;
};

export function gaitSilhouettes(rig, body, clip, overlays, px, phases = 8) {
  return Array.from({ length: phases }, (_, k) => {
    const pose = Object.assign(clipPose(clip, Math.floor((k / phases) * clip.frames)), ...overlays.map((o) => clipPose(o, 0)));
    return raster(skinned(body, forward(rig, pose)), body.tris, px, rig.height);
  });
}

// Highest IoU over every pair of phases: how close the two gaits can look in a single frame.
export function bestPhaseIoU(A, B) {
  let best = 0;
  for (const a of A) for (const b of B) best = Math.max(best, iou(a, b));
  return best;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const id = process.argv[2] ?? 'player.basic', px = Number(process.argv[3] ?? 55);
  const rig = loadRig(ROOT, 'humanoid-v2');
  const targets = JSON.parse(readFileSync(join(ROOT, 'targets', 'ghost-ledger-characters.json'), 'utf8'));
  const who = id.split('.')[0];
  const gaits = Object.entries(targets.gaits).filter(([k]) => k.startsWith(`${who}.`));
  const clip = (n) => JSON.parse(readFileSync(join(ROOT, 'clips', `${n}.json`), 'utf8'));
  const body = loadBody(id);
  const sil = gaits.map(([k, g]) => [k, gaitSilhouettes(rig, body, clip(g.clip), (g.overlays ?? []).map(clip), px)]);
  for (let i = 0; i < sil.length; i++) for (let j = i + 1; j < sil.length; j++) {
    console.log(`${sil[i][0].padEnd(16)} ${sil[j][0].padEnd(16)} ${bestPhaseIoU(sil[i][1], sil[j][1]).toFixed(2)}`);
  }
}
