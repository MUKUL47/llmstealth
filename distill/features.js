// Feature encoder shared by training (Node) and the game (bundled into model.js). Score-each-option design:
// every option gets [situation features, option features]; the model scores each and softmaxes the shortlist.
(function (g) {
  const TRIGGERS = ['body_found', 'guard_missing', 'power_out', 'door_open', 'disguise_suspected'];
  const KINDS = ['restore', 'post_exit', 'post_doc', 'sweep_vault', 'cabinets', 'lock', 'search', 'sweep', 'hold'];
  const HIST = ['body_found', 'disguise_blown', 'guard_missing', 'objective_taken', 'disguise_suspected', 'power_out', 'lights_off', 'door_found_open'];
  const cap = v => Math.min(1, v);
  function situationVec(x) {
    const v = TRIGGERS.map(t => +(x.trigger === t));
    v.push(x.nAlert / 4, x.nBusy / 4, x.nWary / 4, x.nOrdered / 4, x.nLive / 4,
      +x.sees, +x.docTaken, +x.powerOut, x.lightsOff / 3, cap(x.bodiesKnown / 3), x.permLeft / 3, +x.disguised);
    // Recency decays over a minute, matching how the history lines fade out of the snapshot.
    for (const h of HIST) { const e = x.hist[h]; v.push(e ? Math.exp(-e.age / 60) : 0, e ? cap(e.n / 3) : 0); }
    return v;
  }
  function optionVec(x, o) {
    const gs = o.guards.map(id => x.guards.find(g => g.id === id)).filter(Boolean);
    const any = f => +gs.some(f);
    return [...KINDS.map(k => +(o.kind === k)), o.pos / 3, gs.length / 2,
      any(g => g.state === 'alert'), any(g => !!g.order), any(g => g.room === x.room), +(!!o.room && o.room === x.room)];
  }
  function encode(x) { const s = situationVec(x); return x.options.map(o => s.concat(optionVec(x, o))); }
  const api = { encode, TRIGGERS, KINDS, DIM: 5 + 12 + 16 + 9 + 6 };
  g.TinyFeatures = api;
  if (typeof module !== 'undefined') module.exports = api;
})(globalThis);
