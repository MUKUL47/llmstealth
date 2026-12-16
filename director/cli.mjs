// CLI backend: one long-running `claude -p` (stream-json in and out) answers director requests one at a time,
// using the local Claude Code login instead of an API key. Restarted every MAX_TURNS turns, on crash and on timeout.
import { spawn } from 'node:child_process';
import readline from 'node:readline';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SYSTEM, renderSnapshot, buildSchema, DirectorError } from './lib.mjs';

export const CLI_MODEL = process.env.DIRECTOR_MODEL || 'claude-haiku-5-5';
const BIN = process.env.CLAUDE_BIN || 'claude';
const HERE = path.dirname(fileURLToPath(import.meta.url));
// Each turn adds to the conversation (earlier snapshots can leak into later reasons), so the process is recycled.
const MAX_TURNS = Number(process.env.DIRECTOR_CLI_TURNS) || 20, TURN_TIMEOUT_MS = 20000;
// --json-schema is fixed for the life of the process, so the enum is the superset o1..o6; each answer is then
// checked against that request's own ids.
const SCHEMA = buildSchema(['o1', 'o2', 'o3', 'o4', 'o5', 'o6']);

const ARGS = [
  '-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose',
  '--model', CLI_MODEL, '--effort', 'low',
  // Locked down: no tools, no customisations, no project/user settings, no MCP, no saved session, small budget.
  '--tools', '', '--safe-mode', '--setting-sources', 'project', '--strict-mcp-config',
  '--no-session-persistence', '--disable-slash-commands', '--permission-mode', 'dontAsk', '--max-budget-usd', '0.25',
  '--system-prompt', SYSTEM + '\n\nEvery user message is a new, independent decision. Ignore earlier messages.',
  '--json-schema', JSON.stringify(SCHEMA),
];

class CliDirector {
  proc = null; turns = 0; waiting = null; chain = Promise.resolve(); spawnedAt = 0; stats = { starts: 0, calls: 0 };

  start() {
    this.stop();
    this.turns = 0; this.spawnedAt = Date.now(); this.stats.starts++;
    const p = spawn(BIN, ARGS, { cwd: HERE, stdio: ['pipe', 'pipe', 'pipe'] });
    this.proc = p;
    let errTail = '';
    p.stderr.on('data', d => { errTail = (errTail + d).slice(-600); });
    readline.createInterface({ input: p.stdout }).on('line', line => {
      let ev; try { ev = JSON.parse(line); } catch { return; }
      if (ev.type === 'result' && this.waiting) { const w = this.waiting; this.waiting = null; w.resolve(ev); }
    });
    p.on('error', e => this.fail(p, new DirectorError(502, 'cli_spawn', `cannot start ${BIN}: ${e.message}`)));
    p.on('exit', code => this.fail(p, new DirectorError(502, 'cli_exit', `claude exited (${code})${errTail ? ': ' + errTail.trim().split('\n').pop() : ''}`)));
  }
  fail(p, err) {
    if (this.proc === p) this.proc = null;
    if (this.waiting) { const w = this.waiting; this.waiting = null; w.reject(err); }
  }
  stop() { if (this.proc) { const p = this.proc; this.proc = null; p.kill(); } }

  ask(s) {
    const run = this.chain.then(() => this.turn(s));
    this.chain = run.catch(() => {});
    return run;
  }
  async turn(s) {
    if (!this.proc || this.turns >= MAX_TURNS) this.start();
    const ids = s.options.map(o => o.id), proc = this.proc, cold = this.turns === 0;
    this.turns++; this.stats.calls++;
    const ev = await new Promise((resolve, reject) => {
      const tm = setTimeout(() => { this.waiting = null; this.stop(); reject(new DirectorError(504, 'cli_timeout', `no answer in ${TURN_TIMEOUT_MS / 1000} s`)); }, TURN_TIMEOUT_MS);
      this.waiting = { resolve: v => { clearTimeout(tm); resolve(v); }, reject: e => { clearTimeout(tm); reject(e); } };
      proc.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content: renderSnapshot(s) } }) + '\n');
    });
    if (ev.is_error || ev.subtype !== 'success') throw new DirectorError(502, 'cli_error', `claude: ${ev.subtype}${ev.api_error_status ? ' ' + ev.api_error_status : ''}`);
    if (ev.stop_reason === 'refusal') throw new DirectorError(422, 'refusal', 'Refused.');
    let out = ev.structured_output;
    if (!out) { try { out = JSON.parse(ev.result); } catch { throw new DirectorError(502, 'bad_json', 'Answer was not JSON.'); } }
    if (!ids.includes(out.pick)) throw new DirectorError(502, 'bad_pick', `Pick ${out.pick} not in shortlist.`);
    const u = ev.usage || {};
    return { pick: out.pick, radio: out.radio, reason: out.reason, model: CLI_MODEL, cold,
      usage: { input: u.input_tokens, output: u.output_tokens, cache_read: u.cache_read_input_tokens, cache_write: u.cache_creation_input_tokens, cost_usd_list: ev.total_cost_usd, cli_ms: ev.duration_ms, api_ms: ev.duration_api_ms } };
  }
}
export const cli = new CliDirector();
