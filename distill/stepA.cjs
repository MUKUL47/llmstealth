// Step A: pipeline proof on rule labels, 80/20 split of the 2,000 training lines.
const fs = require('fs'), path = require('path');
const F = require('./features.js'), { train, predict, argmax } = require('./mlp.cjs');
const rows = fs.readFileSync(path.join(__dirname, 'data.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l)).slice(0, 2000);
const ex = rows.map(r => ({ r, X: F.encode(r.sit), y: r.ids.indexOf(r.rule) }));
const cut = Math.round(ex.length * 0.8), tr = ex.slice(0, cut), te = ex.slice(cut);
const t0 = Date.now(), m = train(tr, { epochs: +process.env.EP || 120 });
const acc = s => s.filter(e => argmax(predict(m, e.X)) === e.y).length / s.length;
const per = {}; for (const e of te) { const p = per[e.r.sit.trigger] ??= [0, 0]; p[1]++; if (argmax(predict(m, e.X)) === e.y) p[0]++; }
console.log(`dim ${F.DIM} train ${tr.length} test ${te.length} | train acc ${(acc(tr) * 100).toFixed(1)}% test acc ${(acc(te) * 100).toFixed(1)}% | ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log('per trigger (test):', Object.fromEntries(Object.entries(per).map(([k, [a, n]]) => [k, `${a}/${n}`])));
const wrong = te.filter(e => argmax(predict(m, e.X)) !== e.y).slice(0, 5).map(e => ({ trig: e.r.sit.trigger, nAlert: e.r.sit.nAlert, rule: e.r.sit.options[e.y].kind, got: e.r.sit.options[argmax(predict(m, e.X))].kind, opts: e.r.sit.options.map(o => o.kind).join(',') }));
console.log('sample misses', wrong);
