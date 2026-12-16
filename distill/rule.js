// Rule labeler: a hand-written director used to label bot data (step A) and as a baseline. Works on the
// structured situation from layer2.html's situation(). Loads in Node (require) and in a page (global).
(function (g) {
  function rulePick(x) {
    const has = k => x.options.find(o => o.kind === k);
    const first = (...ks) => { for (const k of ks) { const o = has(k); if (o) return o.id; } return x.options.find(o => o.kind === 'hold').id; };
    if (x.trigger === 'power_out') return first('restore', 'post_doc', 'sweep_vault', 'post_exit');
    if (x.nAlert >= 3) return first('hold');
    switch (x.trigger) {
      case 'body_found':
        if (x.docTaken) return first('post_exit', 'sweep', 'search');
        if (x.bodiesKnown >= 2) return first('post_doc', 'sweep_vault', 'post_exit', 'sweep');
        return first('sweep', 'search', 'cabinets');
      case 'guard_missing': return first('search', 'cabinets', 'sweep');
      case 'door_open': return (x.hist.door_found_open?.n || 0) >= 2 ? first('lock', 'search') : first('search', 'post_exit');
      case 'disguise_suspected': return x.nAlert === 0 ? first('hold') : first('post_exit', 'post_doc');
    }
    return first('hold');
  }
  g.rulePick = rulePick;
  if (typeof module !== 'undefined') module.exports = { rulePick };
})(globalThis);
