// Shared scene in metres (x right, y down, origin = outer top-left of the wall shell).
// Styles A and C draw this list; B rebuilds the same layout in 3D from the same constants.
export const W = 8.4, H = 6.6, WT = 0.2;
export const GUARD = { x: 5.0, y: 5.5, a: Math.PI, range: 3.8, half: 0.56 };
export const CORR = [0.2, 4.6, 8.2, 6.4];

const rotPts = (pts, cx, cy, a) => { const c = Math.cos(a), s = Math.sin(a);
  return pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]); };
export function rr(cx, cy, w, h, r = 0.03, a = 0) {
  r = Math.min(r, w / 2, h / 2); const p = [];
  for (const [ox, oy, a0] of [[1, -1, -90], [1, 1, 0], [-1, 1, 90], [-1, -1, 180]])
    for (let i = 0; i <= 4; i++) { const t = (a0 + i * 22.5) * Math.PI / 180;
      p.push([cx + ox * (w / 2 - r) + Math.cos(t) * r, cy + oy * (h / 2 - r) + Math.sin(t) * r]); }
  return a ? rotPts(p, cx, cy, a) : p;
}
export function ell(cx, cy, rx, ry, a = 0, n = 28) {
  const p = []; for (let i = 0; i < n; i++) { const t = i / n * Math.PI * 2; p.push([cx + Math.cos(t) * rx, cy + Math.sin(t) * ry]); }
  return a ? rotPts(p, cx, cy, a) : p;
}
export function arc(cx, cy, r, a0, a1, n = 14) {
  const p = []; for (let i = 0; i <= n; i++) { const t = a0 + (a1 - a0) * i / n; p.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r]); }
  return p;
}
// Sutherland-Hodgman against an axis-aligned rect
export function clipRect(poly, [x0, y0, x1, y1]) {
  const edges = [[p => p[0] >= x0, (a, b) => [x0, a[1] + (b[1] - a[1]) * (x0 - a[0]) / (b[0] - a[0])]],
    [p => p[0] <= x1, (a, b) => [x1, a[1] + (b[1] - a[1]) * (x1 - a[0]) / (b[0] - a[0])]],
    [p => p[1] >= y0, (a, b) => [a[0] + (b[0] - a[0]) * (y0 - a[1]) / (b[1] - a[1]), y0]],
    [p => p[1] <= y1, (a, b) => [a[0] + (b[0] - a[0]) * (y1 - a[1]) / (b[1] - a[1]), y1]]];
  for (const [inside, cut] of edges) { const out = [];
    poly.forEach((cur, i) => { const prev = poly[(i + poly.length - 1) % poly.length];
      if (inside(cur)) { if (!inside(prev)) out.push(cut(prev, cur)); out.push(cur); } else if (inside(prev)) out.push(cut(prev, cur)); });
    poly = out; }
  return poly;
}
export function conePoly() {
  const g = GUARD, fan = [[g.x, g.y], ...arc(g.x, g.y, g.range, g.a - g.half, g.a + g.half, 24)];
  return clipRect(fan, CORR);
}

const place = (pts, cx, cy, th) => { const c = Math.cos(th), s = Math.sin(th); return pts.map(([u, v]) => [cx + u * c - v * s, cy + u * s + v * c]); };

export function buildItems() {
  const it = [];
  const P = (pts, fill, layer, o = {}) => it.push({ t: 'poly', pts, fill, layer, ...o });
  const L = (pts, layer, o = {}) => it.push({ t: 'line', pts, layer, ...o });

  P(rr(4.2, 2.3, 8, 4.2, 0), 'floorO', -1, { ink: false });
  P(rr(4.2, 5.5, 8, 1.8, 0), 'floorC', -1, { ink: false });

  it.push({ t: 'walls', layer: 1, shadow: true, rects: [
    [0, 0, W, WT], [0, 0, WT, H], [W - WT, 0, WT, H], [0, H - WT, W, WT],
    [0.2, 4.4, 1.0, 0.2], [2.1, 4.4, 4.6, 0.2], [7.6, 4.4, 0.6, 0.2]] });
  it.push({ t: 'room', layer: 0.5, text: 'OFFICE', x: 0.5, y: 3.95, align: 'left' });
  it.push({ t: 'room', layer: 0.5, text: 'CORRIDOR', x: 7.9, y: 6.1, align: 'right' });

  P(rr(2.9, 2.8, 2.6, 1.7, 0.04), 'rug', 0);
  L([...rr(2.9, 2.8, 2.3, 1.4, 0.03), rr(2.9, 2.8, 2.3, 1.4, 0.03)[0]], 0, { stroke: 'rugLine' });

  P(rr(2.4, 0.6, 1.5, 0.75, 0.03), 'furn', 1, { shadow: true });
  P(ell(2.0, 1.3, 0.24, 0.24), 'furn2', 1, { shadow: true });
  P(rr(2.0, 1.58, 0.42, 0.09, 0.045), 'furn2', 1, { shadow: true });
  P(rr(2.0, 0.78, 0.42, 0.14, 0.02), 'paper', 2, { shadow: true });
  P(rr(2.0, 0.43, 0.5, 0.05, 0.01), 'screen', 2, { shadow: true });
  P(rr(2.0, 0.52, 0.12, 0.1, 0.02), 'screen', 2);
  P(rr(2.58, 0.70, 0.32, 0.22, 0.02), 'paper', 2, { shadow: true });
  P(rr(2.58, 0.57, 0.32, 0.04, 0.01), 'screen', 2);
  P(rr(2.58, 0.73, 0.12, 0.07, 0.01), 'furn', 2, { ink: false });
  P(rr(2.98, 0.68, 0.17, 0.22, 0.04), 'screen', 2, { shadow: true });
  P(rr(2.98, 0.68, 0.05, 0.19, 0.025), 'paper', 2, { ink: false });
  for (const r of [0.19, 0.28, 0.37]) {
    L(arc(2.98, 0.68, r, -0.7, 0.7, 8), 2.2, { stroke: 'amber' });
    L(arc(2.98, 0.68, r, Math.PI - 0.7, Math.PI + 0.7, 8), 2.2, { stroke: 'amber' });
  }

  const bc = rr(6.9, 0.4, 1.6, 0.4, 0.02);
  P(bc, 'furn', 1, { shadow: true });
  for (const x of [6.5, 6.9, 7.3]) L([[x, 0.2], [x, 0.6]], 1.1);
  L([[6.1, 0.4], [7.7, 0.4]], 1.1);

  P(rr(5.8, 2.2, 1.2, 0.7, 0.03), 'furn', 1, { shadow: true });
  const leafAt = (cx, cy) => { P(ell(cx, cy, 0.14, 0.14, 0, 18), 'pot', 1, { shadow: true });
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + 0.3;
      P(ell(cx + Math.cos(a) * 0.12, cy + Math.sin(a) * 0.12, 0.13, 0.055, a, 14), 'leaf', 1.2, { shadow: true }); }
    P(ell(cx, cy, 0.05, 0.05, 0, 10), 'leaf', 1.3); };
  leafAt(0.62, 0.62);

  P(ell(8.0, 3.7, 0.16, 0.16, 0, 20), 'furn2', 1, { shadow: true });
  P(ell(8.0, 3.7, 0.115, 0.115, 0, 20), 'furn', 1.1);

  P(rr(4.6, 0.3, 0.1, 0.14, 0.015), 'amber', 2);
  P(ell(4.6, 0.3, 0.17, 0.17, 0, 20), 'amberSoft', 1.9, { stroke: 'amber', ink: false });

  const doorLeaf = rr(1.235, 4.95, 0.07, 0.9, 0.015);
  P([[1.2, 4.5], ...arc(1.2, 4.5, 0.9, 0, Math.PI / 2, 12)], 'amberSoft', 1.9, { ink: false });
  L(arc(1.2, 4.5, 0.9, 0, Math.PI / 2, 12), 1.95, { stroke: 'amber', dash: true });
  P(doorLeaf, 'amber', 2, { shadow: true });
  P(rr(7.15, 4.5, 0.9, 0.12, 0.02), 'amber', 2, { shadow: true });
  P(ell(7.48, 4.5, 0.035, 0.035, 0, 8), 'paper', 2.1, { ink: false });

  P(rr(5.95, 2.2, 0.17, 0.11, 0.015, 0.35), 'amber', 2, { shadow: true });
  P(ell(5.95, 2.2, 0.2, 0.2, 0, 20), 'amberSoft', 1.9, { stroke: 'amber', ink: false });

  // lying body: head at u<0, feet at u>0
  const lay = (pts) => place(pts, 3.3, 3.0, 0.08);
  for (const s of [-1, 1]) P(lay(rr(0.58, s * 0.09, 0.55, 0.15, 0.07)), 'under', 1.5, { shadow: true });
  for (const s of [-1, 1]) P(lay(rr(-0.05, s * 0.24, 0.5, 0.09, 0.045)), 'skin', 1.5, { shadow: true });
  P(lay(rr(0, 0, 0.5, 0.34, 0.1)), 'under', 1.5, { shadow: true });
  P(lay(ell(-0.4, 0, 0.11, 0.11, 0, 16)), 'skin', 1.5);
  P(lay(ell(-0.43, 0, 0.09, 0.1, 0, 16)), 'hair', 1.55, { ink: false });
  P(rr(4.6, 3.55, 0.5, 0.4, 0.04, -0.2), 'uniform', 2, { shadow: true });
  L([[4.4, 3.5], [4.55, 3.6], [4.7, 3.5]], 2.05);
  P(ell(4.6, 3.55, 0.32, 0.32, 0, 20), 'amberSoft', 1.9, { stroke: 'amber', ink: false });

  it.push({ t: 'cone', layer: 2.5, pts: conePoly() });

  const person = (cx, cy, th, body, cap) => {
    for (const s of [-1, 1]) P(place(rr(0.07, s * 0.255, 0.28, 0.095, 0.047), cx, cy, th), body, 3, { shadow: true });
    P(place(ell(0, 0, 0.125, 0.235, 0, 20), cx, cy, th), body, 3.1, { shadow: true });
    P(place(ell(0.015, 0, 0.105, 0.105, 0, 16), cx, cy, th), 'skin', 3.2);
    if (cap) { P(place(ell(0, 0, 0.112, 0.112, 0, 16), cx, cy, th), 'cap', 3.3);
      P(place(rr(0.115, 0, 0.07, 0.15, 0.03), cx, cy, th), 'cap', 3.3); }
    else P(place(ell(-0.03, 0, 0.095, 0.1, 0, 16), cx, cy, th), 'hair', 3.3, { ink: false });
  };
  person(2.0, 1.22, -Math.PI / 2, 'civ', false);
  person(6.6, 3.4, 1.1, 'player', false);
  person(GUARD.x, GUARD.y, GUARD.a, 'guard', true);

  it.push({ t: 'prompt', layer: 4, x: 7.15, y: 3.95, key: 'E', label: 'open' });
  return it.sort((a, b) => a.layer - b.layer);
}
