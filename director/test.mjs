// Mock-mode checks: no API calls. Starts the server with DIRECTOR_MOCK=1 on a spare port.
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { buildSchema, renderSnapshot, mockPick, checkSnapshot } from './lib.mjs';

const snap = {
  cause: 'body:B1', event: 'G3 found the body of G1 in Office', t: 42, permanent_left: 3,
  history: ['30 s ago: lights off in Lounge'], npcs: [{ id: 'G3', room: 'Office', state: 'alert', traits: 'lazy, curious' }],
  alert: '2 of 3 guards alert', options: [{ id: 'o1', kind: 'search', text: 'G2 searches Storage' }, { id: 'o2', kind: 'hold', text: 'everyone holds' }],
};
assert.deepEqual(buildSchema(['o1', 'o2']).properties.pick.enum, ['o1', 'o2']);
assert.match(renderSnapshot(snap), /o1: G2 searches Storage/);
assert.equal(mockPick(snap).pick, 'o1');
assert.equal(mockPick({ ...snap, mock_force: 'invalid' }).pick, 'o9');
assert.equal(mockPick({ ...snap, mock_force: 'hold' }).pick, 'o2');
assert.equal(checkSnapshot({}), 'event missing');
const power = { ...snap, trigger: 'power_out', npcs: [{ ...snap.npcs[0], order: 'post at the exit, 40 s left' }],
  options: [{ id: 'o1', kind: 'restore', text: 'G2 restores the power at the fuse box' }, { id: 'o2', kind: 'hold', text: 'everyone holds' }] };
assert.match(renderSnapshot(power), /Trigger: power_out/);
assert.match(renderSnapshot(power), /order: post at the exit, 40 s left/);
assert.match(mockPick(power).radio, /power/);

const port = 8799;
const srv = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, DIRECTOR_MOCK: '1', DIRECTOR_PORT: String(port) }, stdio: ['ignore', 'pipe', 'inherit'] });
await new Promise(r => srv.stdout.once('data', r));
const url = `http://localhost:${port}`;
try {
  const h = await (await fetch(url + '/health')).json();
  assert.equal(h.mock, true); assert.equal(h.backend, 'mock');
  const r = await fetch(url + '/director', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(snap) });
  assert.equal(r.status, 200);
  const a = await r.json();
  assert.equal(a.pick, 'o1'); assert.equal(typeof a.radio, 'string'); assert.equal(typeof a.latency_ms, 'number');
  const bad = await fetch(url + '/director', { method: 'POST', body: '{nope' });
  assert.equal(bad.status, 400);
  const pre = await fetch(url + '/director', { method: 'OPTIONS' });
  assert.equal(pre.headers.get('access-control-allow-origin'), '*');
  console.log('director mock tests: all passed');
} finally { srv.kill(); }
