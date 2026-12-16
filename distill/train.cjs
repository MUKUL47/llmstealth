// Step B: train on Haiku labels at 500/1,000/1,500/2,000 lines, score on the Haiku-labelled spare lines, compare
// with baselines, run the scenarios, and export the 2,000-line model to model.js. Writes results.json.
const fs = require('fs'), path = require('path');
const F = require('./features.js'), { train, predict, argmax } = require('./mlp.cjs'), { rulePick } = require('./rule.js'), { exportModel } = require('./export.cjs');
const rd = f => fs.readFileSync(path.join(__dirname, f), 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l));
const rows = rd('data.jsonl'), logs = rd('labels.jsonl');
const lab = phases => { const m = new Map(); for (const d of logs) if (phases.includes(d.phase)) for (const l of d.labels) if (l.pick) m.set(l.i, l.pick); return m; };
const haiku = lab(['batch', 'reask']), haikuTest = lab(['test', 'test_reask']), single = lab(['single']);
const ex = (r, y) => ({ r, X: F.encode(r.sit), y: r.ids.indexOf(y) });
const trainAll = rows.slice(0, 2000).filter(r => haiku.has(r.i)).map(r => ex(r, haiku.get(r.i)));
const test = rows.slice(2000).filter(r => haikuTest.has(r.i)).map(r => ex(r, haikuTest.get(r.i)));
const pct = (a, n) => n ? +(100 * a / n).toFixed(1) : null;
const accOf = (pickFn, set) => pct(set.filter(e => pickFn(e) === e.y).length, set.length);
const perTrig = (pickFn, set) => { const o = {}; for (const e of set) { const p = o[e.r.sit.trigger] ??= [0, 0]; p[1]++; if (pickFn(e) === e.y) p[0]++; } return Object.fromEntries(Object.entries(o).map(([k, [a, n]]) => [k, `${pct(a, n)}% (${n})`])); };
const res = { counts: { trainLabelled: trainAll.length, test: test.length } };

// Batching check.
const chk = rows.slice(0, 100).filter(r => single.has(r.i) && haiku.has(r.i));
res.batching = { n: chk.length, agree: pct(chk.filter(r => single.get(r.i) === haiku.get(r.i)).length, chk.length) };

// Pick hyperparameters on a validation slice of the training data only (never on the test set).
const val = trainAll.slice(1800), fit = trainAll.slice(0, 1800);
const grid = [{ epochs: 40, l2: 1e-3 }, { epochs: 80, l2: 1e-3 }, { epochs: 40, l2: 1e-2 }, { epochs: 120, l2: 1e-4 }];
res.grid = grid.map(c => { const m = train(fit, c); return { ...c, val: accOf(e => argmax(predict(m, e.X)), val) }; });
const best = res.grid.reduce((a, b) => (b.val > a.val ? b : a));
res.config = { H: 32, ...best };
const SEEDS = [1, 2, 3];
res.curve = [500, 1000, 1500, 2000].map(n => {
  const accs = SEEDS.map(seed => { const m = train(trainAll.slice(0, n), { ...best, seed }); return accOf(e => argmax(predict(m, e.X)), test); });
  return { n: Math.min(n, trainAll.length), mean: +(accs.reduce((a, b) => a + b) / accs.length).toFixed(1), seeds: accs };
});
const model = train(trainAll, { ...best, seed: 1 });
const mp = e => argmax(predict(model, e.X));
res.final = { test: accOf(mp, test), perTrigger: perTrig(mp, test) };
res.baselines = {
  alwaysHold: accOf(e => e.r.sit.options.findIndex(o => o.kind === 'hold'), test),
  alwaysFirst: accOf(() => 0, test),
  ruleVsHaiku: accOf(e => e.r.ids.indexOf(rulePick(e.r.sit)), test),
  rulePerTrigger: perTrig(e => e.r.ids.indexOf(rulePick(e.r.sit)), test),
};
// Haiku's own pick mix on the test set, per trigger.
res.haikuMix = {}; for (const e of test) { const t = res.haikuMix[e.r.sit.trigger] ??= {}; const k = e.r.sit.options[e.y].kind; t[k] = (t[k] || 0) + 1; }
// Scenarios.
const S = JSON.parse(fs.readFileSync(path.join(__dirname, 'scenarios.json'), 'utf8'));
const scen = lab(['scen']);
res.scenarios = S.map((s, i) => { const k = argmax(predict(model, F.encode(s.sit))); const tiny = s.sit.options[k].kind, h = scen.get(i), hk = h && s.sit.options.find(o => o.id === h).kind;
  return { name: s.name, expect: s.expect.join('/'), tiny, tinyOk: s.expect.includes(tiny), haiku: hk || null, haikuOk: hk ? s.expect.includes(hk) : null }; });
const t0 = process.hrtime.bigint(); for (const e of test) predict(model, e.X); res.inferUs = Number(process.hrtime.bigint() - t0) / 1000 / test.length;
res.params = model.W1.length + model.b1.length + model.w2.length + 1;
res.modelBytes = exportModel(model, { note: `trained on ${trainAll.length} Haiku labels; held-out agreement ${res.final.test}%`, n: trainAll.length, test: res.final.test, dim: F.DIM, hidden: 32 });
fs.writeFileSync(path.join(__dirname, 'results.json'), JSON.stringify(res, null, 1));
console.log(JSON.stringify(res, null, 1));
