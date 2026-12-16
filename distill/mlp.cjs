// Tiny scorer: one hidden ReLU layer -> scalar per option, softmax over the shortlist, cross-entropy on the pick.
// Plain JS on CPU; Adam; full manual backprop.
function rng(seed) { let a = seed; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function init(D, H, seed = 1) {
  const r = rng(seed), n = () => { let u = 0, v = 0; while (!u) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  return { D, H, W1: Array.from({ length: H * D }, () => n() * Math.sqrt(2 / D)), b1: new Array(H).fill(0),
    w2: Array.from({ length: H }, () => n() * Math.sqrt(1 / H)), b2: 0 };
}
function scores(m, X) {
  const { D, H, W1, b1, w2, b2 } = m;
  return X.map(x => { const h = new Array(H); let s = b2;
    for (let j = 0; j < H; j++) { let a = b1[j]; for (let i = 0; i < D; i++) a += W1[j * D + i] * x[i]; h[j] = a > 0 ? a : 0; s += w2[j] * h[j]; }
    return { s, h }; });
}
function predict(m, X) { const sc = scores(m, X).map(o => o.s); const mx = Math.max(...sc); const e = sc.map(s => Math.exp(s - mx)); const z = e.reduce((a, b) => a + b); return e.map(v => v / z); }
function train(data, { H = 32, epochs = 120, lr = 0.01, l2 = 1e-4, batch = 32, seed = 1 } = {}) {
  const D = data[0].X[0].length, m = init(D, H, seed), r = rng(seed + 99);
  const P = ['W1', 'b1', 'w2'], mo = {}, ve = {}; for (const k of P) { mo[k] = new Array(m[k].length).fill(0); ve[k] = new Array(m[k].length).fill(0); }
  let mb2 = 0, vb2 = 0, t = 0;
  const idx = data.map((_, i) => i);
  for (let ep = 0; ep < epochs; ep++) {
    for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    for (let b = 0; b < idx.length; b += batch) {
      const g = { W1: new Array(m.W1.length).fill(0), b1: new Array(H).fill(0), w2: new Array(H).fill(0) }; let gb2 = 0;
      const part = idx.slice(b, b + batch);
      for (const k of part) {
        const { X, y } = data[k], f = scores(m, X), sc = f.map(o => o.s), mx = Math.max(...sc);
        const e = sc.map(s => Math.exp(s - mx)), z = e.reduce((a, c) => a + c);
        f.forEach((o, q) => {
          const ds = (e[q] / z - (q === y ? 1 : 0)) / part.length; if (!ds) return;
          gb2 += ds;
          for (let j = 0; j < H; j++) { if (o.h[j] <= 0) continue; g.w2[j] += ds * o.h[j];
            const dh = ds * m.w2[j]; g.b1[j] += dh; const x = X[q]; for (let i = 0; i < D; i++) if (x[i]) g.W1[j * D + i] += dh * x[i]; }
        });
      }
      t++; const c1 = 1 - 0.9 ** t, c2 = 1 - 0.999 ** t;
      for (const k of P) { const p = m[k], gr = g[k], M = mo[k], V = ve[k];
        for (let i = 0; i < p.length; i++) { const gg = gr[i] + (k === 'b1' ? 0 : l2 * p[i]); M[i] = 0.9 * M[i] + 0.1 * gg; V[i] = 0.999 * V[i] + 0.001 * gg * gg; p[i] -= lr * (M[i] / c1) / (Math.sqrt(V[i] / c2) + 1e-8); } }
      mb2 = 0.9 * mb2 + 0.1 * gb2; vb2 = 0.999 * vb2 + 0.001 * gb2 * gb2; m.b2 -= lr * (mb2 / c1) / (Math.sqrt(vb2 / c2) + 1e-8);
    }
  }
  return m;
}
const argmax = a => a.indexOf(Math.max(...a));
module.exports = { train, predict, argmax };
