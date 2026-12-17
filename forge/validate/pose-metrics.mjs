// Pose numbers per clip from forward kinematics: knee bend at contact, thigh extension, head height, torso pitch,
// arm swing and where the arm extremes fall against the foot contacts. Used by validate/pose.test.mjs and
// `node validate/pose-metrics.mjs [clips-dir]` (prints a table like the critic's section 5).
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { loadRig, forward, qRotate, v3 } from '../engine/skeleton.mjs';
import { clipPose } from '../engine/character.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const D = 180 / Math.PI;
const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, v3.dot(v3.norm(a), v3.norm(b))))) * D;

export function metrics(clip, rig = loadRig(ROOT, clip.rig)) {
  const headLen = rig.height - rig.byName.get('head').head[1];
  const frames = [];
  for (let f = 0; f < clip.frames; f++) {
    const pose = clipPose(clip, f);
    frames.push(forward(rig, pose));
  }
  const sole = (w, side, k) => v3.add(w[`${side}Foot`].p, qRotate(w[`${side}Foot`].q, rig.footContacts[k]));
  const out = { name: clip.name, speed: clip.rootMotion.speed, kneeContact: [], kneeMin: Infinity, kneeMax: 0, thighMin: Infinity };
  const heads = [], chest = [], arm = { left: [], right: [] }, contacts = [], hipsY = [], headPitch = [];
  let airborne = 0;
  frames.forEach((w, f) => {
    for (const side of ['left', 'right']) {
      const H = w[`${side}UpperLeg`].p, K = w[`${side}LowerLeg`].p, A = w[`${side}Foot`].p;
      const knee = angle(v3.sub(K, H), v3.sub(A, K));
      out.kneeMin = Math.min(out.kneeMin, knee);
      out.kneeMax = Math.max(out.kneeMax, knee);
      const th = v3.sub(K, H);
      // Thigh pitch from vertical in the travel plane; negative = knee behind the hip.
      out.thighMin = Math.min(out.thighMin, Math.atan2(th[2], -th[1]) * D);
      const heelDown = sole(w, side, 'heel')[1] <= 0.003 || sole(w, side, 'toe')[1] <= 0.003;
      const prev = frames[(f - 1 + frames.length) % frames.length];
      const wasDown = sole(prev, side, 'heel')[1] <= 0.003 || sole(prev, side, 'toe')[1] <= 0.003;
      if (heelDown && !wasDown) { out.kneeContact.push(Math.round(knee * 10) / 10); contacts.push({ f, side }); }
      const ua = v3.sub(w[`${side}LowerArm`].p, w[`${side}UpperArm`].p);
      arm[side].push(Math.atan2(ua[2], -ua[1]) * D);
    }
    heads.push(v3.add(w.head.p, qRotate(w.head.q, [0, headLen, 0]))[1]);
    hipsY.push(w.hips.p[1]);
    const face = qRotate(w.head.q, [0, 0, 1]);
    headPitch.push(Math.atan2(-face[1], Math.hypot(face[0], face[2])) * D);
    // Flight: neither foot has a sole point within 1.5 cm of the floor (a quiet gait never leaves the ground).
    const low = (side) => Math.min(sole(w, side, 'heel')[1], sole(w, side, 'toe')[1]);
    if (low('left') > 0.015 && low('right') > 0.015) airborne++;
    chest.push(angle(qRotate(w.chest.q, [0, 1, 0]), [0, 1, 0]));
  });
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  out.headTop = mean(heads);
  out.flight = airborne / frames.length;
  out.hipBob = Math.max(...hipsY) - Math.min(...hipsY);
  out.headPitch = { mean: mean(headPitch), min: Math.min(...headPitch), max: Math.max(...headPitch) };
  if (clip.rootMotion.speed > 0 && clip.loop) {
    const period = clip.frames / clip.fps;
    out.cadence = 120 / period;
    out.step = (clip.rootMotion.speed * period) / 2;
  }
  out.headTopRatio = out.headTop / rig.height;
  out.chestPitch = [Math.min(...chest), Math.max(...chest)];
  out.armSwing = Math.max(...arm.left) - Math.min(...arm.left);
  // Frames between a foot contact and the nearest extreme of the opposite arm (0 = locked to the contact).
  const ext = (a) => [a.indexOf(Math.max(...a)), a.indexOf(Math.min(...a))];
  const lag = [];
  for (const c of contacts) {
    const other = c.side === 'left' ? 'right' : 'left';
    const n = clip.frames;
    lag.push(Math.min(...ext(arm[other]).map((e) => Math.min((e - c.f + n) % n, (c.f - e + n) % n))));
  }
  out.armLagFrames = lag.length ? Math.min(...lag) : null;
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = join(ROOT, process.argv[2] ?? 'clips');
  const rows = readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'index.json').sort();
  const f1 = (v) => (v === null || v === undefined ? '-' : Number(v).toFixed(1));
  console.log('clip            m/s   knee@contact   knee min-max  thigh min  headTop  chest°      armSwing  armLag  spm   step  flight  bob   headPitch');
  for (const file of rows) {
    const clip = JSON.parse(readFileSync(join(dir, file), 'utf8'));
    if (clip.layer !== 'base') continue;
    const m = metrics(clip);
    console.log(`${clip.name.padEnd(15)} ${f1(m.speed).padStart(4)}  ${(m.kneeContact.length ? `${Math.min(...m.kneeContact).toFixed(1)}-${Math.max(...m.kneeContact).toFixed(1)}` : '-').padEnd(13)}  ${f1(m.kneeMin)}-${f1(m.kneeMax)}`.padEnd(64)
      + `${f1(m.thighMin).padStart(6)}   ${m.headTop.toFixed(2)} (${Math.round(m.headTopRatio * 100)}%)  ${f1(m.chestPitch[0])}-${f1(m.chestPitch[1])}`.padEnd(40)
      + `${f1(m.armSwing).padStart(6)}  ${String(m.armLagFrames ?? '-').padEnd(6)}  ${f1(m.cadence).padStart(5)}  ${m.step ? m.step.toFixed(2) : '-'}  ${(m.flight * 100).toFixed(0).padStart(3)}%  ${(m.hipBob * 100).toFixed(1)}cm  ${f1(m.headPitch.mean)} (${f1(m.headPitch.min)}..${f1(m.headPitch.max)})`);
  }
}
