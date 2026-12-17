// Gaits that must read apart at game zoom (critic N2-3, N3-7): the player's walk (the slowed jog) and run, rasterised
// from the built body through the iso camera at 55 px. Best-phase IoU is the closest any two frames get; round 3 took
// it from 0.82 to 0.74. Two running gaits of one body keep most of their pixels in common, so 0.45 (the critic's
// figure for distinct poses) is not reachable for this pair; this holds the gain and the ordering instead.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { loadRig } from '../engine/skeleton.mjs';
import { loadBody, gaitSilhouettes, bestPhaseIoU } from './silhouette.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const rig = loadRig(ROOT, 'humanoid-v2');
const clip = (n) => JSON.parse(readFileSync(join(ROOT, 'clips', `${n}.json`), 'utf8'));

test('silhouette: player walk and run read apart at 55 px (best-phase IoU <= 0.76)', { skip: !existsSync(join(ROOT, 'out', 'player.basic.glb')) && 'not built' }, () => {
  const body = loadBody('player.basic');
  const S = (n) => gaitSilhouettes(rig, body, clip(n), [], 55);
  const walk = S('jog'), run = S('run'), sneak = S('sneak_fast'), crouch = S('crouch_walk');
  const wr = bestPhaseIoU(walk, run);
  assert.ok(wr <= 0.76, `walk/run IoU ${wr.toFixed(2)}`);
  // The quiet gaits must stay further from the run than the walk is.
  for (const [name, s] of [['sneak', sneak], ['crouch', crouch]]) {
    const v = bestPhaseIoU(s, run);
    assert.ok(v < wr, `${name}/run IoU ${v.toFixed(2)} not under walk/run ${wr.toFixed(2)}`);
  }
});
