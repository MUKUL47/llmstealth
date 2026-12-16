// Local director server. POST /director with a game snapshot, get {pick, radio, reason}. GET /health.
// Backends: cli (default, local Claude Code login), api (Anthropic SDK, needs credentials), mock (DIRECTOR_MOCK=1, free).
import http from 'node:http';
import { MODEL, askClaude, mockPick, checkSnapshot, DirectorError } from './lib.mjs';
import { cli, CLI_MODEL } from './cli.mjs';

const PORT = Number(process.env.DIRECTOR_PORT) || 8787;
const MOCK = process.env.DIRECTOR_MOCK === '1';
const BACKEND = MOCK ? 'mock' : (process.env.DIRECTOR_BACKEND || 'cli');
if (!['cli', 'api', 'mock'].includes(BACKEND)) { console.error(`DIRECTOR_BACKEND must be cli or api, got ${BACKEND}`); process.exit(1); }
const MODEL_NAME = BACKEND === 'mock' ? 'mock' : BACKEND === 'cli' ? CLI_MODEL : MODEL;
const ask = s => BACKEND === 'mock' ? { ...mockPick(s), model: 'mock' } : BACKEND === 'cli' ? cli.ask(s) : askClaude(s);

function send(res, status, body) {
  // The game is opened from file://, whose origin is "null", so CORS must be open; the server only listens on localhost.
  res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' });
  res.end(JSON.stringify(body));
}

const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, {});
  if (req.method === 'GET' && req.url === '/health') return send(res, 200, { ok: true, mock: MOCK, backend: BACKEND, model: MODEL_NAME });
  if (req.method !== 'POST' || req.url !== '/director') return send(res, 404, { error: 'not_found' });
  let raw = '';
  req.on('data', c => { raw += c; if (raw.length > 64_000) req.destroy(); });
  req.on('end', async () => {
    let s;
    try { s = JSON.parse(raw); } catch { return send(res, 400, { error: 'bad_json' }); }
    const bad = checkSnapshot(s);
    if (bad) return send(res, 400, { error: 'bad_snapshot', message: bad });
    const t0 = Date.now();
    try {
      const out = await ask(s);
      const latency_ms = Date.now() - t0;
      console.log(`${new Date().toISOString()} ${s.cause ?? '-'} -> ${out.pick} (${latency_ms} ms${out.cold ? ', cold start' : ''}${out.usage ? `, in ${out.usage.input} out ${out.usage.output} cache_read ${out.usage.cache_read}${out.usage.cost_usd_list != null ? ` list cost $${out.usage.cost_usd_list}` : ''}` : ''})`);
      send(res, 200, { ...out, latency_ms });
    } catch (e) {
      const status = e instanceof DirectorError ? e.status : 500;
      console.log(`${new Date().toISOString()} ${s.cause ?? '-'} failed: ${e.code ?? 'error'} ${e.message}`);
      send(res, status, { error: e.code ?? 'error', message: e.message, latency_ms: Date.now() - t0 });
    }
  });
});
server.listen(PORT, '127.0.0.1', () => {
  console.log(`director on http://localhost:${PORT} (backend ${BACKEND}, model ${MODEL_NAME})`);
  // Spawn the CLI now so its start-up is paid before the first body is found.
  if (BACKEND === 'cli') cli.start();
});
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { cli.stop(); process.exit(0); });
