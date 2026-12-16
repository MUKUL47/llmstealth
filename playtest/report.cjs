// node report.cjs results/final.jsonl results/haiku.jsonl : aggregate tables for the playtest report
const fs = require('fs');
const runs = process.argv.slice(2).flatMap(f => fs.readFileSync(f, 'utf8').trim().split('\n').map(JSON.parse));
const key = r => r.layer + (r.mode ? '/' + r.mode : '');
const out = (o) => console.log(o);
const avg = a => a.length ? (a.reduce((x, y) => x + y, 0) / a.length) : NaN;
const f1 = x => Number.isNaN(x) ? '-' : x.toFixed(1);
const groups = {};
for (const r of runs) (groups[r.sid + ' ' + key(r)] ??= []).push(r);
out('| strat | layer | n | win% | caught% | timeout% | avg time (s) | spotted | take-downs | bodies found | director decisions | skipped |');
out('|---|---|---|---|---|---|---|---|---|---|---|---|');
for (const k of Object.keys(groups).sort()) {
  const g = groups[k], [sid, layer] = k.split(' '), n = g.length;
  const w = g.filter(r => r.won).length, c = g.filter(r => r.caught).length;
  out(`| ${sid} ${g[0].name} | ${layer} | ${n} | ${Math.round(100 * w / n)} | ${Math.round(100 * c / n)} | ${Math.round(100 * (n - w - c) / n)} | ${f1(avg(g.map(r => r.time)))} | ${f1(avg(g.map(r => r.spotted)))} | ${f1(avg(g.map(r => r.downs)))} | ${f1(avg(g.map(r => r.found)))} | ${g.reduce((a, r) => a + r.decisions.length, 0)} | ${g.reduce((a, r) => a + r.skipped.length, 0)} |`);
}
out('\nDirector vs layer 1, same strategy and seed (L1 outcome -> L2 outcome, time):');
const res = r => r.won ? 'WON' : r.caught ? 'CAUGHT ' + r.caught : 'timeout';
const l1 = {}; for (const r of runs) if (r.layer === 'L1') l1[r.sid + r.seed] = r;
for (const lay of ['L2/tiny', 'L2/server']) {
  let same = 0, diff = 0, ident = 0; const lines = [];
  for (const r of runs) if (key(r) === lay) {
    const b = l1[r.sid + r.seed]; if (!b) continue;
    const o1 = res(b), o2 = res(r);
    if (o1.split(' ')[0] === o2.split(' ')[0]) same++; else diff++;
    if (r.decisions.length) lines.push(`  ${r.sid} s${r.seed}: ${o1} ${b.time}s -> ${o2} ${r.time}s [${r.decisions.map(d => d.trigger + '>' + d.pick).join(', ')}]`);
    else if (o1 !== o2 || b.time !== r.time) lines.push(`  ${r.sid} s${r.seed}: NO DECISION but differs ${o1} ${b.time}s -> ${o2} ${r.time}s`);
    if (!r.decisions.length) ident++;
  }
  out(`${lay}: same win/lose ${same}, different ${diff}, runs with no director decision ${ident}`);
  for (const l of lines) out(l);
}
out('\nDirector decisions (trigger -> pick), counts by layer:');
for (const lay of ['L2/tiny', 'L2/server']) {
  const c = {}; for (const r of runs) if (key(r) === lay) for (const d of r.decisions) { const kk = d.trigger + ' -> ' + (d.pick ?? d.result); c[kk] = (c[kk] || 0) + 1; }
  out(lay + ': ' + JSON.stringify(c));
}
out('\nSkipped triggers:');
for (const r of runs) for (const s of r.skipped) out(`  ${r.sid} s${r.seed} ${key(r)} t=${s.t} ${s.trigger}: ${s.why}`);
out('\nOrder durations (kind: [dur...]):');
const od = {}; for (const r of runs) for (const o of r.orders) (od[o.kind] ??= []).push(o.dur === null ? 'open' : o.dur);
for (const [k, v] of Object.entries(od)) out(`  ${k}: ${v.join(' ')}`);
out('\nBugs seen in play: (a) missing-after-known ' + runs.reduce((a, r) => a + r.bugs.a.length, 0) + ', (d) stale history lines ' + runs.reduce((a, r) => a + r.bugs.d.length, 0));
const stale = {}; for (const r of runs) for (const b of r.bugs.d) stale[b.why] = (stale[b.why] || 0) + 1; out('  stale kinds: ' + JSON.stringify(stale));
out('Stuck guards: ' + JSON.stringify(runs.flatMap(r => r.stuckGuards.map(s => r.sid + r.seed + ' ' + key(r) + ' ' + JSON.stringify(s)))));
out('Timeouts: ' + runs.filter(r => !r.won && !r.caught).map(r => r.sid + r.seed + key(r)).join(' '));
out('Page errors: ' + runs.filter(r => r.errors.length).map(r => r.sid + r.seed + ' ' + r.errors[0]).join('; '));
out('Waiting (s) avg per strat: ' + Object.entries(groups).map(([k, g]) => k + '=' + f1(avg(g.map(r => r.waits)))).join('  '));
