// Game gaits map onto clips at a playback rate inside the band, recomputed here from the raw game units.
// Also: the targets file still matches the game config when the game repo is on this machine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { GAME_DIR } from '../tools/make-targets.mjs';

const ROOT = new URL('..', import.meta.url).pathname;
const targets = JSON.parse(readFileSync(join(ROOT, 'targets', 'ghost-ledger-characters.json'), 'utf8'));
const clip = (name) => {
  const p = join(ROOT, 'clips', `${name}.json`);
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : null;
};

test('targets: every game gait plays a base clip at 0.8-1.25x', () => {
  const [lo, hi] = targets.band;
  assert.deepEqual([lo, hi], [0.8, 1.25]);
  const perUnit = (targets.ticksPerSecond / targets.unitsPerTile) * targets.metresPerTile;
  const out = [];
  for (const [gait, g] of Object.entries(targets.gaits)) {
    const speed = g.unitsPerTick * perUnit;
    assert.ok(Math.abs(speed - g.speed) < 1e-3, `${gait}: speed ${g.speed} is not ${speed.toFixed(4)} (stale targets)`);
    const c = clip(g.clip);
    assert.ok(c, `${gait}: clip ${g.clip} not in clips/`);
    assert.equal(c.layer, 'base', `${gait}: ${g.clip} is not a base clip`);
    assert.ok(c.rootMotion.speed > 0, `${gait}: ${g.clip} does not move`);
    const rate = speed / c.rootMotion.speed;
    assert.ok(rate >= lo && rate <= hi, `${gait}: ${speed.toFixed(2)} m/s on ${g.clip} (${c.rootMotion.speed} m/s) plays at ${rate.toFixed(3)}x`);
    for (const o of g.overlays ?? []) assert.equal(clip(o)?.layer, 'overlay', `${gait}: overlay ${o} missing`);
    out.push(`${gait} ${rate.toFixed(2)}x`);
  }
  assert.ok(Object.keys(targets.gaits).length >= 10, 'every game gait is mapped');
});

// One world scale (T2-1): the targets, the manifest conventions and every prop's snap grid agree.
test('scale: metresPerTile is one number across targets, manifest and every snap.grid', () => {
  const manifest = JSON.parse(readFileSync(join(ROOT, 'out', 'manifest.json'), 'utf8'));
  assert.equal(manifest.conventions.metresPerTile, targets.metresPerTile, 'manifest conventions and targets disagree');
  for (const a of manifest.assets) {
    if (a.snap) assert.equal(a.snap.grid, targets.metresPerTile, `${a.id}: snap.grid ${a.snap.grid} is not the tile size`);
  }
});

// Each gait's clip and overlays must exist where an engine looks for them (T2-9).
test('targets: every gait clip and overlay is in the built main library', () => {
  const manifest = JSON.parse(readFileSync(join(ROOT, 'out', 'manifest.json'), 'utf8'));
  for (const [gait, g] of Object.entries(targets.gaits)) {
    const role = gait.split('.')[0];
    const char = manifest.characters?.find((c) => c.id === targets.characters[role]);
    assert.ok(char, `${gait}: character ${targets.characters[role]} not built`);
    const lib = manifest.animationLibraries.find((l) => l.file === char.animations);
    for (const c of [g.clip, ...(g.overlays ?? [])]) assert.ok(lib.clips.some((x) => x.name === c), `${gait}: ${c} not in ${lib.file}`);
  }
});

const missingFromCharacters = () => {
  const out = [];
  for (const [gait, g] of Object.entries(targets.gaits)) {
    const spec = JSON.parse(readFileSync(join(ROOT, 'characters', `${targets.characters[gait.split('.')[0]]}.json`), 'utf8'));
    for (const c of [g.clip, ...(g.overlays ?? [])]) if (!spec.clips.includes(c)) out.push(`${spec.id} lacks ${c} (${gait})`);
  }
  return out;
};
// tools/make-targets.mjs writes the lists (syncCharacterClips), so a gait clip missing from its character is a failure.
test('targets: every gait clip and overlay is in its character\'s clip list', () => {
  assert.deepEqual(missingFromCharacters(), []);
});

// Naturalness at the game speed (critic N2-2, NI2-2): the band above only checks the playback rate. Effective cadence
// is the clip's cadence times the rate; the step length does not change with the rate. Bands: walking 90-140 steps a
// minute (references/02: 100-120 at 1.3-1.45 m/s, rising with speed) with steps at most half the body height; a crouch
// 70-130 with steps at most 0.4 of height; jogs 140-175 and runs 155-185 (critic N2-2: 160-170 at 3.4 m/s) with steps
// at most 0.75 of height. A `quiet` gait never has both feet off the floor.
const BANDS = { walk: { spm: [90, 140], step: 0.5 }, crouch: { spm: [70, 130], step: 0.4 }, jog: { spm: [140, 175], step: 0.75 }, run: { spm: [155, 185], step: 0.75 } };
test('targets: every game gait is natural at its game speed (cadence, step length, no flight on quiet gaits)', async () => {
  const { metrics } = await import('./pose-metrics.mjs');
  // The shipped standing height (scale fix 2026-12-18: 1.70 m).
  const height = 1.7;
  const rows = [];
  for (const [gait, g] of Object.entries(targets.gaits)) {
    const c = clip(g.clip);
    const band = BANDS[g.kind];
    assert.ok(band, `${gait}: kind ${g.kind} has no band`);
    const m = metrics(c);
    const spm = m.cadence * g.rate;
    assert.ok(spm >= band.spm[0] && spm <= band.spm[1], `${gait}: ${spm.toFixed(0)} steps/min on ${g.clip} is outside ${band.spm.join('-')} for a ${g.kind}`);
    assert.ok(m.step <= band.step * height + 1e-6, `${gait}: ${m.step.toFixed(2)} m steps are over ${band.step} x height`);
    if (g.quiet) assert.equal(m.flight, 0, `${gait}: ${g.clip} has both feet off the floor in ${(m.flight * 100).toFixed(0)}% of frames`);
    rows.push(`${gait} ${spm.toFixed(0)} spm ${m.step.toFixed(2)} m`);
  }
});

test('targets: generated from the current game config', { skip: !existsSync(GAME_DIR) && 'game repo not on this machine (set FORGE_GAME_DIR)' }, async () => {
  const { readGame } = await import('../tools/make-targets.mjs');
  const game = readGame();
  assert.equal(game.unitsPerTile, targets.unitsPerTile);
  assert.equal(game.ticksPerSecond, targets.ticksPerSecond);
  for (const [gait, upt] of Object.entries(game.unitsPerTick)) {
    assert.equal(targets.gaits[gait]?.unitsPerTick, upt, `${gait}: game says ${upt} units per tick; run node tools/make-targets.mjs`);
  }
});
