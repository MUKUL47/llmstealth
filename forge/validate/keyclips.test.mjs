// Key-pose clips (tools/make-keyclips.mjs) and the round-4 locomotion contract: stops, mirrored turns, the simple
// stealth set and the imported-clip fixes. Plain FK on the clip JSON (engine/skeleton.mjs); the generic foot-slide,
// channel and floor tests in character.test.mjs and pose.test.mjs cover these clips too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadRig, forward, qRotate, v3 } from '../engine/skeleton.mjs';
import { clipPose } from '../engine/character.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const rig = loadRig(ROOT, 'humanoid-v2');
const json = (...p) => JSON.parse(readFileSync(join(ROOT, ...p), 'utf8'));
const clip = (n) => json('clips', `${n}.json`);
const imported = (n) => json('clips-imported', `${n}.json`);
const targets = json('targets', 'ghost-ledger-characters.json');
const BODY = rig.bones.filter((b) => !b.curl).map((b) => b.name);
const world = (c, f) => forward(rig, clipPose(c, f));
// Largest joint distance between two poses, each taken relative to its own root.
function poseGap(a, b, bones = BODY) {
  let worst = 0;
  for (const n of bones) worst = Math.max(worst, v3.len(v3.sub(v3.sub(a[n].p, a.root.p), v3.sub(b[n].p, b.root.p))));
  return worst;
}
const soles = (w, side) => ['heel', 'toe'].map((k) => v3.add(w[`${side}Foot`].p, qRotate(w[`${side}Foot`].q, rig.footContacts[k])));

const STOP_GAITS = ['walk_guard', 'walk_cautious', 'walk', 'crouch_walk', 'jog', 'run'];
for (const gait of STOP_GAITS) {
  for (const s of ['L', 'R']) {
    const name = `${gait}_stop_${s}`;
    test(`stop ${name}: starts on the gait's contact frame, plants its feet, ends in the end idle`, () => {
      const c = clip(name), g = clip(gait);
      const from = c.events.find((e) => e.name === 'from');
      assert.equal(from.gait, gait);
      // Legs and trunk at frame 0 match the gait frame it starts from (mocap feet roll a little: 10 cm on runs).
      const gap0 = poseGap(world(c, 0), world(g, from.gaitFrame));
      assert.ok(gap0 < (['jog', 'run'].includes(gait) ? 0.1 : 0.03), `start is ${(gap0 * 100).toFixed(1)} cm off ${gait} frame ${from.gaitFrame}`);
      const end = gait === 'crouch_walk' ? clip('crouch_idle') : clip('idle');
      const gapE = poseGap(world(c, c.frames - 1), world(end, 0));
      assert.ok(gapE < 0.02, `end is ${(gapE * 100).toFixed(1)} cm off ${end.name} frame 0`);
      // The root leaves at the gait speed (within 20%) and comes to rest.
      const z = (f) => world(c, f).root.p[2];
      const v0 = (z(2) - z(0)) * c.fps / 2, vEnd = (z(c.frames - 1) - z(c.frames - 3)) * c.fps / 2;
      assert.ok(Math.abs(v0 - g.rootMotion.speed) <= 0.2 * g.rootMotion.speed, `root leaves at ${v0.toFixed(2)} m/s, gait is ${g.rootMotion.speed}`);
      assert.ok(Math.abs(vEnd) < 0.05, `root still moves ${vEnd.toFixed(2)} m/s at the end`);
      assert.ok(Math.abs(c.rootMotion.delta[2] - (z(c.frames - 1) - z(0))) < 1e-3, 'rootMotion.delta is the root travel');
      // Critic round 4, N4-2/N4-8: a planted sole moves under 0.5 m/s frame to frame (the scene test allows 1.5).
      let worst = 0;
      for (let f = 1; f < c.frames; f++) {
        const a = world(c, f - 1), b = world(c, f);
        for (const side of ['left', 'right']) {
          soles(a, side).forEach((p, k) => {
            const q = soles(b, side)[k];
            if (p[1] < 0.004 && q[1] < 0.004) worst = Math.max(worst, Math.hypot(q[0] - p[0], q[2] - p[2]) * c.fps);
          });
        }
      }
      assert.ok(worst < 0.5, `a planted sole moves ${worst.toFixed(2)} m/s`);
    });
  }
}

test('targets: every gait with a stop names both stop clips, the gait table and foot-lock ranges reach the manifest', () => {
  const loco = targets.locomotion;
  for (const g of Object.values(targets.gaits)) {
    if (!STOP_GAITS.includes(g.clip)) continue;
    const st = loco.stops[g.clip];
    assert.ok(st, `${g.clip} has no stops entry`);
    for (const side of ['left', 'right']) {
      const c = clip(st[side].clip);
      assert.equal(st[side].fromFrame, c.events.find((e) => e.name === 'from').gaitFrame);
      assert.ok(json('out', 'manifest.json').animationLibraries.some((l) => l.clips.some((x) => x.name === st[side].clip && x.events)), `${st[side].clip} not in a library with its events`);
    }
  }
  assert.equal(loco.gaits['guard.walk'].speed, 0.9375);
  assert.equal(loco.gaits['guard.walk'].clip, 'walk_guard');
  for (const r of Object.values(loco.footLock).filter((x) => typeof x === 'object')) for (const side of ['left', 'right']) assert.ok(r[side].length >= 1, 'a foot-lock entry without ranges');
  for (const ch of json('out', 'manifest.json').characters.filter((c) => c.locomotion)) assert.deepEqual(ch.locomotion.gaits, loco.gaits, `${ch.id}: manifest locomotion is stale`);
});

test('turns: left and right 135 and 180 exist, turn the stated way, and mirror each other', () => {
  const pairs = [['turn_90_L', 'turn_90_R', 90], ['turn_135_L', 'turn_135_R', 135], ['turn_180', 'turn_180_R', 180]];
  for (const [l, r, deg] of pairs) {
    assert.equal(clip(l).rootMotion.turn, deg);
    assert.equal(clip(r).rootMotion.turn, -deg);
    const a = world(clip(l), clip(l).frames - 1), b = world(clip(r), clip(r).frames - 1);
    const fa = qRotate(a.root.q, [0, 0, 1]), fb = qRotate(b.root.q, [0, 0, 1]);
    assert.ok(Math.abs(fa[0] + fb[0]) < 1e-3 && Math.abs(fa[2] - fb[2]) < 1e-3, `${l}/${r} end headings are not mirrored`);
  }
  for (const k of ['left90', 'right90', 'left135', 'right135', 'left180', 'right180']) assert.ok(existsSync(join(ROOT, 'clips', `${targets.locomotion.turnClips[k]}.json`)), k);
});

test('transitions end exactly on the clip they hand over to', () => {
  const cases = [['crouch_in', 'crouch_idle'], ['crouch_out', 'idle'], ['body_pickup', 'drag_body'], ['body_drop', 'idle'], ['strike', 'idle'], ['hide_out', 'idle'], ['use_high', 'idle']];
  for (const [n, to] of cases) {
    const c = clip(n);
    const gap = poseGap(world(c, c.frames - 1), world(clip(to), 0));
    assert.ok(gap < 0.02, `${n} ends ${(gap * 100).toFixed(1)} cm off ${to}`);
  }
  // The hide entry ends turned round, in idle.
  const h = clip('hide_in');
  assert.equal(h.rootMotion.turn, 180);
  const w = world(h, h.frames - 1), i = world(clip('idle'), 0);
  const local = (x) => Object.fromEntries(BODY.map((n) => [n, { p: qRotate([0, 1, 0, 0], v3.sub(x[n].p, x.root.p)) }]));
  const gap = Math.max(...BODY.map((n) => v3.len(v3.sub(local(w)[n].p, v3.sub(i[n].p, i.root.p)))));
  assert.ok(gap < 0.02, `hide_in ends ${(gap * 100).toFixed(1)} cm off idle`);
});

test('peeks: in, hold and out join up, and R is the mirror of L', () => {
  for (const s of ['L', 'R']) {
    const pin = clip(`peek_${s}_in`), hold = clip(`peek_${s}_hold`), out = clip(`peek_${s}_out`);
    assert.ok(poseGap(world(pin, pin.frames - 1), world(hold, 0)) < 0.005, `peek_${s}_in does not end where the hold starts`);
    assert.ok(poseGap(world(hold, 0), world(out, 0)) < 0.005, `peek_${s}_out does not start where the hold is`);
    assert.ok(poseGap(world(out, out.frames - 1), world(clip('idle'), 0)) < 0.005, `peek_${s}_out does not end in idle`);
    assert.ok(pin.frames <= 7, 'peek in within 4-6 frames plus the settle (references/03 rule 2)');
  }
  // The lean: the head moves out to the peek side by at least 10 cm, about as far either way (idle is not symmetric).
  const i = world(clip('idle'), 0).head.p[0];
  const dl = world(clip('peek_L_hold'), 0).head.p[0] - i, dr = world(clip('peek_R_hold'), 0).head.p[0] - i;
  assert.ok(dl > 0.1 && dr < -0.1, `head moves ${dl.toFixed(2)} / ${dr.toFixed(2)} m`);
  assert.ok(Math.abs(dl + dr) < 0.03, 'L and R leans differ by more than 3 cm');
});

// Heights were set on the 1.92 m body; K scales them to the shipped one (rig bodyScale, scale fix 2026-12-18).
const K = rig.bodyScale ?? 1;
test('strike: the right hand reaches the victim\'s neck on the impact frame; caught raises both hands; use_high reaches 1.6-1.8 m (x bodyScale)', () => {
  const c = clip('strike');
  const ev = c.events.find((e) => e.name === 'impact');
  const w = world(c, ev.frame);
  const grip = v3.add(w.rightHand.p, qRotate(w.rightHand.q, [-rig.hands.grip[0], rig.hands.grip[1], rig.hands.grip[2]]));
  // Victim 0.7 m ahead of the striker's start, neck about 1.3-1.45 m up.
  assert.ok(Math.abs(grip[2] - ev.victimOffset[2]) < 0.15 && grip[1] > 1.15 * K && grip[1] < 1.5 * K, `hand at ${grip.map((v) => v.toFixed(2))} on impact`);
  const k = clip('caught'), wk = world(k, k.frames - 1);
  assert.ok(wk.leftHand.p[1] > 1.4 * K && wk.rightHand.p[1] > 1.4 * K, 'caught: hands not up');
  const u = clip('use_high'), wu = world(u, u.events[0].frame);
  const reach = v3.add(wu.rightHand.p, qRotate(wu.rightHand.q, [-rig.hands.grip[0], rig.hands.grip[1], rig.hands.grip[2]]));
  assert.ok(reach[1] >= 1.55 * K && reach[1] <= 1.85 * K, `use_high reaches ${reach[1].toFixed(2)} m`);
});

test('body pick up: both hands low in front on the grab frame (a body lying 0.4-0.7 m ahead)', () => {
  const c = clip('body_pickup');
  const w = world(c, c.events.find((e) => e.name === 'grab').frame);
  for (const side of ['left', 'right']) {
    const p = v3.sub(w[`${side}Hand`].p, w.root.p);
    assert.ok(p[1] < 0.6 * K && p[2] > 0.25 * K, `${side} hand at ${p.map((v) => v.toFixed(2))} from the root`);
  }
});

// Critic round 4, N4-7: lying poses keep every leg joint near the floor; the paper prop is named.
test('imported: lying poses lie flat; read_document carries its paper prop', () => {
  for (const [n, f] of [['dead_b', 0], ['lie_idle', 0]]) {
    const c = imported(n);
    const w = world(c, f);
    for (const b of ['leftLowerLeg', 'rightLowerLeg', 'leftFoot', 'rightFoot']) assert.ok(w[b].p[1] <= 0.25 * K, `${n}: ${b} ${w[b].p[1].toFixed(2)} m off the floor`);
  }
  const rd = imported('read_document');
  assert.equal(rd.prop?.asset, 'document.basic');
  assert.ok(existsSync(join(ROOT, 'specs', `${rd.prop.asset}.json`)));
  for (const id of Object.values(targets.characters)) assert.ok(json('characters', `${id}.json`).sockets.some((s) => s.name === rd.prop.socket), `${id} has no ${rd.prop.socket} socket`);
});
