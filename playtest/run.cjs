// Runs the playtester: OUT=file node run.cjs [L1|L2tiny|L2haiku|all] [seeds] [strategies]
// Appends one JSON line per run to OUT (default results.jsonl). Haiku runs use our own server on port 8791.
const { chromium } = require(process.env.PW || '/home/mukul/mukul/narascreen/narascreen-app/node_modules/playwright-core');
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path');
const CHROME = process.env.CHROME || process.env.HOME + '/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome';
const ROOT = path.join(__dirname, '..'), WORK = path.join(__dirname, '.work');
const [which = 'all', nSeeds = '5', only = ''] = process.argv.slice(2);
const STRATS = only ? only.split(',') : ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8'];
const PORT = 8791, CLI_CAP = 40;

function build(name) {
  let html = fs.readFileSync(path.join(ROOT, 'prototype', name), 'utf8');
  const mark = 'window.claude?.hot?.snapshot';
  if (!html.includes(mark)) throw new Error('inject point missing in ' + name);
  html = html.replace(mark, fs.readFileSync(path.join(__dirname, 'bot.js'), 'utf8') + '\n' + mark);
  html = html.replace('src="../distill/model.js"', `src="file://${path.join(ROOT, 'distill', 'model.js')}"`);
  fs.mkdirSync(WORK, { recursive: true });
  const f = path.join(WORK, name); fs.writeFileSync(f, html); return 'file://' + f;
}

(async () => {
  const urls = { L1: build('layer1.html'), L2: build('layer2.html') };
  const b = await chromium.launch({ executablePath: CHROME });
  const out = path.join(__dirname, process.env.OUT || 'results.jsonl');
  let srv = null, cliCalls = 0;
  const jobs = [];
  for (const s of STRATS) for (let seed = 1; seed <= +nSeeds; seed++) {
    if (which === 'all' || which === 'L1') jobs.push({ s, seed, page: 'L1', opt: { layer2: false } });
    if (which === 'all' || which === 'L2tiny') jobs.push({ s, seed, page: 'L2', opt: { layer2: true, mode: 'tiny' } });
  }
  if (which === 'L2haiku') for (const s of STRATS) jobs.push({ s, seed: 1, page: 'L2', opt: { layer2: true, mode: 'server', url: `http://localhost:${PORT}` } });
  if (which === 'L2haiku') {
    srv = spawn(process.execPath, ['server.mjs'], { cwd: path.join(ROOT, 'director'), env: { ...process.env, DIRECTOR_PORT: String(PORT), DIRECTOR_BACKEND: 'cli' } });
    srv.stdout.on('data', d => process.stdout.write('  [server] ' + d));
    await new Promise(r => setTimeout(r, 4000));
  }
  for (const j of jobs) {
    if (j.opt.mode === 'server' && cliCalls >= CLI_CAP) { console.log('CLI cap reached, skipping', j.s); continue; }
    const pg = await b.newPage({ viewport: { width: 1200, height: 900 } });
    const errs = []; pg.on('pageerror', e => errs.push(e.message));
    await pg.route(/fonts\.(googleapis|gstatic)/, r => r.abort());
    await pg.goto(urls[j.page]); await pg.waitForTimeout(300);
    await pg.evaluate(() => document.getElementById('bPause').click());
    if (j.opt.mode === 'server') await pg.evaluate(u => { const x = document.getElementById('dirurl'); x.value = u; x.dispatchEvent(new Event('change')); }, j.opt.url);
    const t0 = Date.now();
    const r = await pg.evaluate(([s, seed, opt]) => window.__play(s, seed, opt), [j.s, j.seed, { ...j.opt, trace: !!process.env.TRACE }]);
    r.wallMs = Date.now() - t0; r.errors = errs; if (j.opt.mode === 'server') { cliCalls += r.calls; r.cliTotal = cliCalls; }
    fs.appendFileSync(out, JSON.stringify(r) + '\n');
    console.log(`${j.s} ${r.name} seed ${j.seed} ${r.layer}${r.mode ? '/' + r.mode : ''}: ${r.won ? 'WON' : r.caught ? 'CAUGHT by ' + r.caught : 'timeout'} ${r.time}s spotted ${r.spotted} downs ${r.downs} found ${r.found} dec ${r.decisions.length} skip ${r.skipped.length} left [${r.goalsLeft}] ${r.wallMs}ms${errs.length ? ' ERR ' + errs[0] : ''}`);
    await pg.close();
  }
  if (srv) srv.kill('SIGTERM');
  await b.close();
})();
