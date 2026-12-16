// Labels situations with Haiku through the Claude CLI: one locked-down `claude -p` process per call, calls one at
// a time, progress appended to labels.jsonl so a rerun resumes. Usage: node label.mjs [probe|main|test|scen|repeat]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SYSTEM } from '../director/lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BIN = process.env.CLAUDE_BIN || 'claude', MODEL = 'claude-haiku-5-5', CAP = 220, BATCH = 25, N_MAIN = 2000, N_CHECK = 100;
const LOG = path.join(HERE, 'labels.jsonl');
const rows = fs.readFileSync(path.join(HERE, 'data.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));
const done = fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : [];

const BATCH_NOTE = `

BATCH MODE: the user message holds several numbered situations. Each is a separate game moment; decide each on its
own, as if it were the only one. Return "answers" with exactly one {n, pick} per situation, where n is the
situation number and pick is one of that situation's own option ids. No radio line or reason in this mode.`;
const SCHEMA = { type: 'object', properties: { answers: { type: 'array', items: { type: 'object',
  properties: { n: { type: 'integer' }, pick: { type: 'string', enum: ['o1', 'o2', 'o3', 'o4', 'o5', 'o6'] } },
  required: ['n', 'pick'], additionalProperties: false } } }, required: ['answers'], additionalProperties: false };
const ARGS = ['-p', '--output-format', 'json', '--model', MODEL, '--effort', 'medium',
  '--tools', '', '--safe-mode', '--setting-sources', 'project', '--strict-mcp-config',
  '--no-session-persistence', '--disable-slash-commands', '--permission-mode', 'dontAsk', '--max-budget-usd', '0.5',
  '--system-prompt', SYSTEM + BATCH_NOTE, '--json-schema', JSON.stringify(SCHEMA)];

function call(items) {
  const prompt = items.map((r, k) => `### Situation ${k + 1}\n${r.text}`).join('\n\n') + `\n\nAnswer all ${items.length} situations.`;
  return new Promise(resolve => {
    const t0 = Date.now(), p = spawn(BIN, ARGS, { cwd: HERE, stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '', err = '';
    const tm = setTimeout(() => p.kill(), 240000);
    p.stdout.on('data', d => out += d); p.stderr.on('data', d => err = (err + d).slice(-400));
    p.on('close', code => {
      clearTimeout(tm);
      let ev = null; try { ev = JSON.parse(out); } catch {}
      const ans = ev?.structured_output?.answers || (() => { try { return JSON.parse(ev.result).answers; } catch { return null; } })();
      const picks = {};
      // Every number must come back once with a pick from that situation's own ids; anything else is re-asked.
      for (const a of ans || []) { const r = items[a.n - 1]; if (r && r.ids.includes(a.pick) && !(a.n in picks)) picks[a.n] = a.pick; }
      resolve({ ms: Date.now() - t0, code, err: ev ? (ev.is_error ? ev.subtype : null) : 'no json: ' + err.trim().split('\n').pop(),
        cost: ev?.total_cost_usd, usage: ev?.usage && { in: ev.usage.input_tokens, out: ev.usage.output_tokens, cr: ev.usage.cache_read_input_tokens, cw: ev.usage.cache_creation_input_tokens },
        labels: items.map((r, k) => ({ i: r.i, pick: picks[k + 1] ?? null })) });
    });
    p.stdin.end(prompt);
  });
}
const calls = () => done.length;
async function runCall(phase, items) {
  if (calls() >= CAP) throw new Error('call cap reached');
  const r = await call(items);
  const rec = { phase, call: calls() + 1, t: new Date().toISOString(), ...r };
  done.push(rec); fs.appendFileSync(LOG, JSON.stringify(rec) + '\n');
  const ok = r.labels.filter(l => l.pick).length;
  console.log(`${rec.call} ${phase} n=${items.length} ok=${ok} ${r.ms}ms $${r.cost ?? '?'} ${r.err || ''}`);
  return rec;
}
const has = (phase, key) => done.some(d => d.phase === phase && d.key === key);
const mode = process.argv[2] || 'main';
if (mode === 'probe') {
  const r = await runCall('probe', rows.slice(N_MAIN, N_MAIN + 2));
  console.log(JSON.stringify(r.labels), r.usage);
} else if (mode === 'repeat') {
  // Noise floor: the first 100 again in batches of 25, to compare batch-vs-batch with batch-vs-single.
  for (let b = 0; b < N_CHECK; b += BATCH) if (!done.some(d => d.phase === 'repeat' && d.labels[0].i === rows[b].i)) await runCall('repeat', rows.slice(b, b + BATCH));
} else if (mode === 'scen') {
  const S = JSON.parse(fs.readFileSync(path.join(HERE, 'scenarios.json'), 'utf8')).map((s, i) => ({ ...s, i }));
  if (!done.some(d => d.phase === 'scen')) await runCall('scen', S);
} else if (mode === 'test') {
  // The spare lines become the held-out test set, so every training size up to 2,000 can be scored on unseen data.
  const test = rows.slice(N_MAIN);
  for (let b = 0; b < test.length; b += BATCH) {
    const items = test.slice(b, b + BATCH);
    if (!done.some(d => d.phase === 'test' && d.labels[0].i === items[0].i)) await runCall('test', items);
  }
  for (let round = 0; round < 2; round++) {
    const got = new Set(done.filter(d => d.phase === 'test' || d.phase === 'test_reask').flatMap(d => d.labels.filter(l => l.pick).map(l => l.i)));
    const miss = test.filter(r => !got.has(r.i));
    if (!miss.length) break;
    for (let b = 0; b < miss.length; b += BATCH) await runCall('test_reask', miss.slice(b, b + BATCH));
  }
  console.log('total calls', calls());
} else {
  const check = rows.slice(0, N_CHECK), main = rows.slice(0, N_MAIN);
  // Batching check: the same 100 situations one per call, then in batches of 25.
  for (const r of check) if (!done.some(d => d.phase === 'single' && d.labels[0].i === r.i)) await runCall('single', [r]);
  // Main: all 2,000 in batches of 25 (the first 4 batches are the check's batched half).
  for (let b = 0; b < N_MAIN; b += BATCH) {
    const items = main.slice(b, b + BATCH);
    if (!done.some(d => d.phase === 'batch' && d.labels[0].i === items[0].i)) await runCall('batch', items);
  }
  // Re-ask whatever came back missing or invalid, in later batches.
  for (let round = 0; round < 3; round++) {
    const got = new Set(done.filter(d => d.phase === 'batch' || d.phase === 'reask').flatMap(d => d.labels.filter(l => l.pick).map(l => l.i)));
    const miss = main.filter(r => !got.has(r.i));
    if (!miss.length) break;
    for (let b = 0; b < miss.length; b += BATCH) await runCall('reask', miss.slice(b, b + BATCH));
  }
  console.log('total calls', calls());
}
