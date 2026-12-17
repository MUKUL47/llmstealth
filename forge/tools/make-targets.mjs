#!/usr/bin/env node
// Writes targets/ghost-ledger-characters.json from the game's own config, read only.
//   node tools/make-targets.mjs [--game <dir>] [--metres-per-tile 1.25] [--check]
// Game speeds are units per tick; m/s = units per tick × ticks per second / units per tile × metres per tile.
// Clip speeds stay m/s in clips/; this file only says which clip plays each game gait and at what rate.
// --check exits 1 when the written file differs from what the game config gives now (stale targets).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const arg = (name, dflt) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : dflt; };
// Relative default: the forge sits beside the game in the owner's layout; FORGE_GAME_DIR overrides it.
export const GAME_DIR = arg('--game', process.env.FORGE_GAME_DIR ?? join(ROOT, '..', 'game'));
const GAME = GAME_DIR;
const OUT = join(ROOT, 'targets', 'ghost-ledger-characters.json');
const BAND = [0.8, 1.25];

const src = (rel, game = GAME) => {
  const p = join(game, rel);
  if (!existsSync(p)) throw new Error(`${p} missing (game repo moved?)`);
  return readFileSync(p, 'utf8');
};
// Small regex reads: the game is TypeScript and must not be imported or built from here.
const grab = (text, re, what) => {
  const m = text.match(re);
  if (!m) throw new Error(`could not read ${what}`);
  return Number(m[1]);
};

// The text from `start` to its matching closing brace, so a key missing from one block can't be read from the next.
function block(text, start, what) {
  const i = text.indexOf(start);
  if (i < 0) throw new Error(`could not find ${what}`);
  const open = text.indexOf('{', i);
  let depth = 0;
  for (let k = open; k < text.length; k++) {
    if (text[k] === '{') depth++;
    else if (text[k] === '}' && --depth === 0) return text.slice(open, k + 1);
  }
  throw new Error(`${what}: no closing brace`);
}

export function readGame(game = GAME) {
  const fixed = src('packages/core/src/fixed.ts', game);
  const level = src('packages/headless/src/level.ts', game);
  const actions = src('packages/actions/src/config.ts', game);
  const npc = src('packages/npc/src/spec.ts', game);
  const combat = src('packages/combat/src/config.ts', game);
  const mover = src('packages/gameplay-base/src/mover.ts', game);
  const speeds = actions.match(/move:\s*\{\s*speeds:\s*\{([^}]*)\}/);
  if (!speeds) throw new Error('could not read actions move.speeds');
  const player = Object.fromEntries([...speeds[1].matchAll(/(\w+):\s*(\d+)/g)].map((m) => [m[1], Number(m[2])]));
  const guardBlock = block(npc, 'GUARD_SPEC', 'GUARD_SPEC');
  const civBlock = block(npc, 'civilian: {', 'NPC_ROLE_SPECS.civilian');
  return {
    unitsPerTile: grab(fixed, /UNITS_PER_TILE\s*=\s*(\d+)/, 'UNITS_PER_TILE'),
    ticksPerSecond: grab(level, /TICK_RATE\s*=\s*(\d+)/, 'TICK_RATE'),
    moverRadius: grab(mover, /defaults:[^\n]*radius:\s*(\d+)/, 'Mover default radius'),
    sources: {
      moverRadius: 'game/packages/gameplay-base/src/mover.ts Mover.defaults radius',
      unitsPerTile: 'game/packages/core/src/fixed.ts UNITS_PER_TILE',
      ticksPerSecond: 'game/packages/headless/src/level.ts TICK_RATE',
      player: 'game/packages/actions/src/config.ts DEFAULT_ACTIONS_CONFIG.move.speeds',
      guard: 'game/packages/npc/src/spec.ts GUARD_SPEC walkSpeed / cautiousSpeed / runSpeed',
      civilian: 'game/packages/npc/src/spec.ts NPC_ROLE_SPECS.civilian walkSpeed / runSpeed',
      drag: 'game/packages/combat/src/config.ts drag.speed',
    },
    unitsPerTick: {
      'player.crouch': player.crouch,
      'player.sneak': player.sneak,
      'player.walk': player.walk,
      'player.run': player.run,
      'guard.walk': grab(guardBlock, /walkSpeed:\s*(\d+)/, 'guard walkSpeed'),
      'guard.cautious': grab(guardBlock, /cautiousSpeed:\s*(\d+)/, 'guard cautiousSpeed'),
      'guard.run': grab(guardBlock, /runSpeed:\s*(\d+)/, 'guard runSpeed'),
      'civilian.walk': grab(civBlock, /walkSpeed:\s*(\d+)/, 'civilian walkSpeed'),
      'civilian.run': grab(civBlock, /runSpeed:\s*(\d+)/, 'civilian runSpeed'),
      'player.drag': grab(combat, /drag:\s*\{[^}]*?speed:\s*(\d+)/, 'drag.speed'),
    },
  };
}

// Which clip plays each gait. Chosen so every rate sits in the band at 1.0 m per tile (forge-wide scale);
// the test recomputes the rates, so a changed game speed or clip speed fails loudly instead of sliding feet.
// `kind` picks the naturalness band validate/speed-band.test.mjs holds the effective gait to (critic N2-2, NI2-2):
// walk and jog/run cadence and step bands, and `quiet` gaits must keep a foot on the floor (no flight phase).
const PLAN = {
  'player.crouch': { clip: 'crouch_walk', kind: 'crouch', quiet: true },
  'player.sneak': { clip: 'sneak_fast', kind: 'run', quiet: true, note: 'Grounded quiet run at the game speed (owner, 2026-12-17): low, no flight phase, always one foot down.' },
  'player.walk': { clip: 'jog', kind: 'jog', note: 'At 1.0 m per tile the game walk is 2.81 m/s, above the human walk-run transition (about 2.0 m/s), so it plays the CMU jog slowed down. Game tuning, not a forge scale question.' },
  'player.run': { clip: 'run', kind: 'run' },
  'player.drag': { clip: 'drag_body', kind: 'walk', quiet: true, note: 'Backward drag (direction -z): the attacker walks backwards; the victim pair clip is still to come (references/03 rule 7).' },
  'guard.walk': { clip: 'walk_guard', kind: 'walk', overlays: ['hold_torch_R', 'hand_belt_L'], note: 'Guard-only patrol walk (owner, 2026-12-17).' },
  'guard.cautious': { clip: 'walk_cautious', kind: 'walk', quiet: true, overlays: ['hold_torch_R'] },
  'guard.run': { clip: 'run', kind: 'run', overlays: ['hold_torch_R'] },
  'civilian.walk': { clip: 'walk', kind: 'walk', overlays: ['hold_strap_L'] },
  'civilian.run': { clip: 'jog', kind: 'jog' },
};

// Turning and path rules every game gait shares (critic round 3, N3-1/N3-2; owner rates 2026-12-17, critic defaults).
// A walking entity's yaw may change at most `turnRate` deg/s, so a patrol corner is a fillet of radius
// speed / turnRate (in radians), never under `minCornerRadius`; an on-the-spot turn over `stepTurnAboveDeg` plays a
// stepping turn clip instead of a keyed spin. Starts and stops ease the root speed over `accel` / `decel` seconds and
// scale the gait's playback rate with the speed (distance matching), so the planted foot never slides; a stop ends on
// the clip's next foot contact (`contacts`, in frames, per clip in the manifest).
const LOCOMOTION = {
  turnRate: { relaxed: 120, alerted: 180, note: 'degrees per second (owner question 1, critic recommendation)' },
  stepTurnAboveDeg: 45,
  turnClips: {
    left90: 'turn_90_L', right90: 'turn_90_R', left135: 'turn_135_L', right135: 'turn_135_R', left180: 'turn_180', right180: 'turn_180_R', turn180: 'turn_180',
    note: 'authored at the relaxed rate; play at 1.5x when alerted; rootMotion.turn gives the yaw to add to the entity at the end (positive = left). Pick by the signed turn: under 45° key the yaw, 45-112° the 90 clip, 112-157° the 135 clip, over 157° the 180 clip of that side, so at most about 22° is keyed on top (critic round 4, N4-3). turn180 is the old name of left180.',
  },
  minCornerRadius: 0.4,
  accel: 0.4,
  decel: 0.45,
  idle: {
    guard: { clip: 'idle', overlays: ['hold_torch_R', 'hand_belt_L'] },
    civilian: { clip: 'idle', overlays: ['hold_strap_L'] },
    player: { clip: 'crouch_idle', overlays: [] },
    note: 'Role idles: the overlays a scene or game plays with each role idle, so the role signature (torch carry, belt thumb, strap grip) never drops out (critic N3-4).',
  },
  // Imported clips a role plays with an overlay on top (critic round 4, N4-7: the seated civilian's hand went into her bag).
  clipOverlays: {
    civilian: { imp_sit_chair_down: ['hold_strap_L'], imp_sit_chair_idle: ['hold_strap_L'], imp_sit_chair_up: ['hold_strap_L'], imp_sit_enter: ['hold_strap_L'], imp_sit_idle: ['hold_strap_L'], imp_sit_exit: ['hold_strap_L'] },
    note: 'Play these imported clips with these overlays for this role; validate/pose.test.mjs checks the civilian satchel over them.',
  },
  // Not the game's table (that is `gaits`, read from the game config): forge proposals waiting on an owner answer.
  proposed: {
    'player.walk': { speed: 2.0, clip: 'walk_player', rate: 1, turnRate: 120, cornerRadius: 0.95 },
    note: 'OPEN OWNER QUESTION (loco polish 2026-12-17): the game walk is 2.81 m/s, above the human walk-run transition (about 2.0 m/s, Froude 0.5), so gaits[player.walk] plays the jog and walk and run read alike. walk_player is a real walk authored at 2.0 m/s (always one foot down, straight arms swinging wide). The viewer walk mode plays this entry; the game keeps gaits[player.walk] until the owner sets the walk speed (about 2.0 m/s recommended), then make-targets maps player.walk to walk_player.',
  },
};
const STOP_NOTE = 'Stop clips (critic round 4, N4-2): when a gait ends, play the stop of the foot whose heel strike comes next (manifest `contacts`) from that gait frame (its `from` event), at rate 1, and move the entity by the clip root (rootMotion delta; the root carries the stopping distance and the feet stay planted). Then idle. No speed blend into idle is needed.';
const FOOT_LOCK_NOTE = 'Foot lock contract (for a baker or runtime that keys its own stops or turns): per clip, the frame ranges [first, last] in which each foot sole is on the floor (lowest sole point under 1 cm). Inside a range hold that foot\'s world XZ and solve the leg with two-bone IK; release it at the end of the range. Stop clips need none (they are authored planted).';
const ALERTED = new Set(['guard.cautious', 'guard.run', 'player.run', 'civilian.run']);

// Planted ranges per foot of a clip on disk (lowest sole point under 1 cm), for the foot-lock contract.
async function plantRanges(name) {
  const { loadRig, forward, qRotate, v3 } = await import('../engine/skeleton.mjs');
  const { clipPose } = await import('../engine/character.mjs');
  const rig = loadRig(ROOT, 'humanoid-v2');
  const c = JSON.parse(readFileSync(join(ROOT, 'clips', `${name}.json`), 'utf8'));
  const out = {};
  for (const side of ['left', 'right']) {
    const down = Array.from({ length: c.frames }, (_, f) => {
      const w = forward(rig, clipPose(c, f))[`${side}Foot`];
      return Math.min(...['heel', 'toe'].map((k) => v3.add(w.p, qRotate(w.q, rig.footContacts[k]))[1])) < 0.01;
    });
    const ranges = [];
    for (let f = 0; f < c.frames; f++) if (down[f] && (f === 0 || !down[f - 1])) { let e = f; while (e + 1 < c.frames && down[e + 1]) e++; ranges.push([f, e]); }
    out[side] = ranges;
  }
  return out;
}

export async function locomotionData(gaits) {
  const clipsOnDisk = (n) => existsSync(join(ROOT, 'clips', `${n}.json`));
  const stops = {}, footLock = {};
  for (const g of Object.values(gaits)) {
    if (!footLock[g.clip] && clipsOnDisk(g.clip)) footLock[g.clip] = await plantRanges(g.clip);
    const L = `${g.clip}_stop_L`, R = `${g.clip}_stop_R`;
    if (stops[g.clip] || !clipsOnDisk(L) || !clipsOnDisk(R)) continue;
    const info = (n) => { const c = JSON.parse(readFileSync(join(ROOT, 'clips', `${n}.json`), 'utf8')); return { clip: n, fromFrame: c.events.find((e) => e.name === 'from').gaitFrame, distance: c.rootMotion.delta[2], duration: Math.round((c.frames / c.fps) * 1e4) / 1e4 }; };
    stops[g.clip] = { left: info(L), right: info(R) };
  }
  const proposed = Object.entries(LOCOMOTION.proposed).filter(([k]) => k !== 'note');
  for (const [, g] of proposed) {
    if (!footLock[g.clip] && clipsOnDisk(g.clip)) footLock[g.clip] = await plantRanges(g.clip);
    const L = `${g.clip}_stop_L`, R = `${g.clip}_stop_R`;
    if (stops[g.clip] || !clipsOnDisk(L) || !clipsOnDisk(R)) continue;
    const info = (n) => { const c = JSON.parse(readFileSync(join(ROOT, 'clips', `${n}.json`), 'utf8')); return { clip: n, fromFrame: c.events.find((e) => e.name === 'from').gaitFrame, distance: c.rootMotion.delta[2], duration: Math.round((c.frames / c.fps) * 1e4) / 1e4 }; };
    stops[g.clip] = { left: info(L), right: info(R) };
  }
  for (const n of ['idle', 'crouch_idle', 'turn_90_L', 'turn_90_R', 'turn_135_L', 'turn_135_R', 'turn_180', 'turn_180_R']) if (clipsOnDisk(n)) footLock[n] = await plantRanges(n);
  // The game gait table again, short, so a consumer of the manifest alone (it copies `locomotion`) has speeds and clips.
  const table = Object.fromEntries(Object.entries(gaits).map(([k, g]) => [k, { speed: g.speed, clip: g.clip, rate: g.rate, turnRate: g.turnRate, cornerRadius: g.cornerRadius, ...(g.overlays ? { overlays: g.overlays } : {}), ...(stops[g.clip] ? { stop: { left: stops[g.clip].left.clip, right: stops[g.clip].right.clip } } : {}) }]));
  const prop = Object.fromEntries(proposed.map(([k, g]) => [k, { ...g, ...(stops[g.clip] ? { stop: { left: stops[g.clip].left.clip, right: stops[g.clip].right.clip } } : {}) }]));
  return { gaits: table, proposed: { ...prop, note: LOCOMOTION.proposed.note }, stops: { ...stops, note: STOP_NOTE }, footLock: { ...footLock, note: FOOT_LOCK_NOTE } };
}

export function buildTargets(game, metresPerTile, clipSpeed) {
  const perUnit = (game.ticksPerSecond / game.unitsPerTile) * metresPerTile;
  const gaits = {};
  for (const [gait, upt] of Object.entries(game.unitsPerTick)) {
    const plan = PLAN[gait];
    if (!plan) throw new Error(`no clip planned for game gait ${gait}`);
    const speed = Math.round(upt * perUnit * 1e4) / 1e4;
    const cs = clipSpeed(plan.clip);
    gaits[gait] = {
      unitsPerTick: upt, speed, clip: plan.clip, clipSpeed: cs,
      rate: cs ? Math.round((speed / cs) * 1e3) / 1e3 : null,
      kind: plan.kind,
      turnRate: ALERTED.has(gait) ? LOCOMOTION.turnRate.alerted : LOCOMOTION.turnRate.relaxed,
      cornerRadius: Math.max(LOCOMOTION.minCornerRadius, Math.round((speed / ((ALERTED.has(gait) ? LOCOMOTION.turnRate.alerted : LOCOMOTION.turnRate.relaxed) * Math.PI / 180)) * 100) / 100),
      ...(plan.quiet ? { quiet: true } : {}),
      ...(plan.overlays ? { overlays: plan.overlays } : {}),
      ...(plan.note ? { note: plan.note } : {}),
    };
  }
  return {
    $comment: 'Generated by tools/make-targets.mjs from the game config (read only); do not edit by hand. m/s = unitsPerTick × ticksPerSecond / unitsPerTile × metresPerTile. Playback rate = speed / clipSpeed and must stay within band (references/02-locomotion.md rule 6); validate/speed-band.test.mjs checks it.',
    game: 'ghost-ledger',
    unitsPerTile: game.unitsPerTile,
    ticksPerSecond: game.ticksPerSecond,
    metresPerTile,
    metresPerTileNote: 'Forge-wide scale, 1 tile = 1 m (tech critic round 2, T2-1; DECISIONS.md 2026-12-17). Props and kits sit on snap.grid 1, so this must equal every asset snap.grid; validate/speed-band.test.mjs checks it.',
    band: BAND,
    // The character collider a game at this scale expects (capsule radius in metres).
    colliderRadius: Math.round((game.moverRadius / game.unitsPerTile) * metresPerTile * 1e4) / 1e4,
    sources: game.sources,
    characters: { guard: 'guard.basic', civilian: 'civilian.basic', player: 'player.basic' },
    locomotion: LOCOMOTION,
    gaits,
  };
}

// Each character lists every clip and overlay its role's gaits play (critic N2-11, T2-9), so the floor test, the
// previews and the viewer cover them. Only the `clips` line is rewritten; clips already listed keep their order.
export function syncCharacterClips(t, root = ROOT) {
  for (const [role, id] of Object.entries(t.characters)) {
    const p = join(root, 'characters', `${id}.json`);
    const text = readFileSync(p, 'utf8');
    const have = JSON.parse(text).clips;
    const all = [...Object.entries(t.gaits), ...Object.entries(t.locomotion?.proposed ?? {}).filter(([k]) => k !== 'note')];
    const want = all.filter(([g]) => g.split('.')[0] === role).flatMap(([, g]) => [g.clip, ...(g.overlays ?? [])]);
    const add = [...new Set(want)].filter((c) => !have.includes(c));
    if (!add.length) continue;
    const line = `"clips": ${JSON.stringify([...have, ...add]).replace(/","/g, '", "')}`;
    writeFileSync(p, text.replace(/"clips": \[[^\]]*\]/, line));
    console.log(`${id}: clips + ${add.join(', ')}`);
  }
}

const clipSpeedFromDisk = (name) => {
  const p = join(ROOT, 'clips', `${name}.json`);
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')).rootMotion.speed : null;
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const mpt = Number(arg('--metres-per-tile', existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')).metresPerTile ?? 1 : 1));
  const built = buildTargets(readGame(), mpt, clipSpeedFromDisk);
  Object.assign(built.locomotion, await locomotionData(built.gaits));
  const text = JSON.stringify(built, null, 1) + '\n';
  if (process.argv.includes('--check')) {
    const same = existsSync(OUT) && readFileSync(OUT, 'utf8') === text;
    console.log(same ? 'targets up to date' : 'targets stale: run node tools/make-targets.mjs');
    process.exit(same ? 0 : 1);
  }
  writeFileSync(OUT, text);
  const t = JSON.parse(text);
  syncCharacterClips(t);
  for (const [g, v] of Object.entries(t.gaits)) {
    const ok = v.rate !== null && v.rate >= BAND[0] && v.rate <= BAND[1];
    console.log(`${g.padEnd(15)} ${String(v.unitsPerTick).padStart(3)} u/t  ${v.speed.toFixed(3)} m/s  ${v.clip.padEnd(13)} ${v.clipSpeed ?? '-'} m/s  rate ${v.rate ?? '-'}${ok ? '' : '  OUT OF BAND'}`);
  }
}
