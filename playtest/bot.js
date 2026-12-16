// Playtester bot. Injected into the game's own block scope in a generated copy (run.cjs), so it reads internals
// (guards, doors, lights) like a player with full knowledge, but moves only through real key input and step().
(() => {
window.__eval = s => eval(s);
const L2on = () => typeof L2 !== 'undefined' && L2.on;
const SPEED = { walk: 70, crouch: 32, run: 140 };
let rnd = Math.random;

/* ---------- input ---------- */
const held = new Set();
function hold(codes) {
  for (const c of [...held]) if (!codes.has(c)) { dispatchEvent(new KeyboardEvent('keyup', { code: c })); held.delete(c); }
  for (const c of codes) if (!held.has(c)) { dispatchEvent(new KeyboardEvent('keydown', { code: c })); held.add(c); }
}
function tapE() { dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' })); held.delete('KeyE'); }

/* ---------- player grid and A* ---------- */
function pmask() {
  const m = new Uint8Array(GW * GH);
  for (let i = 0; i < m.length; i++) m[i] = free[i];
  // A door the player can't open is a wall for planning; other closed doors he opens with E on the way.
  for (const d of doors) if (d.locked && !(d.key && L1.keys.has(d.key)))
    for (let i = 0; i < m.length; i++) if (m[i] && rectDist({ x: cx(i), y: cy(i) }, d.r) < 10) m[i] = 0;
  return m;
}
function nearCell(m, x, y) {
  const s = cellOf(x, y); if (m[s]) return s;
  let best = -1, bd = 1e9;
  for (let i = 0; i < m.length; i++) if (m[i]) { const d = Math.hypot(cx(i) - x, cy(i) - y); if (d < bd) { bd = d; best = i; } }
  return best;
}
function pathTo(m, from, to) {
  const s = nearCell(m, from.x, from.y), t = nearCell(m, to.x, to.y);
  if (s < 0 || t < 0) return null;
  const g = new Float32Array(m.length).fill(1e9), prev = new Int32Array(m.length).fill(-1), done = new Uint8Array(m.length);
  const h = i => Math.hypot(cx(i) - cx(t), cy(i) - cy(t)) / C;
  const open = [[h(s), s]]; g[s] = 0;
  while (open.length) {
    let bi = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[bi][0]) bi = i;
    const [, k] = open[bi]; open[bi] = open[open.length - 1]; open.pop();
    if (done[k]) continue; done[k] = 1;
    if (k === t) break;
    const x = k % GW, y = (k / GW) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
      const n = ny * GW + nx; if (!m[n] || done[n]) continue;
      if (dx && dy && (!m[y * GW + nx] || !m[ny * GW + x])) continue;
      const c = g[k] + (dx && dy ? 1.414 : 1);
      if (c < g[n]) { g[n] = c; prev[n] = k; open.push([c + h(n), n]); }
    }
  }
  if (!done[t]) return null;
  const out = []; for (let k = t; k !== -1; k = prev[k]) out.push({ x: cx(k), y: cy(k) });
  out.reverse(); out.push({ x: to.x, y: to.y });
  return out;
}

/* ---------- guard prediction and space-time planner ---------- */
// g.spd is the guard's seeded speed factor from the sim; his current pause (g.wait) is read as is, later pauses use their mean.
const gSpeed = g => (g.spd ?? 1) * (g.l2 && !g.l2.suspended ? (g.state === 'alert' ? 85 : 65) : ({ calm: 42, wary: 42, returning: 48, investigating: 58, suspicious: 0, alert: 92 })[g.state] ?? 40);
const HORIZON = 21; // seconds the planner looks ahead
let PDT = 0.3, HS = 70, PRED = [];
// Guards are simulated along their patrol route, including the 1.4 s waypoint pauses and G2's post pause at D5.
function predict(g) {
  const poses = [];
  const calmish = ['calm', 'wary', 'returning'].includes(g.state) && !(g.l2 && !g.l2.suspended);
  const pause = g.state === 'wary' ? 0 : 1.4;
  let x = g.x, y = g.y, a = g.a, v = gSpeed(g), wait = g.state === 'calm' ? Math.max(0, g.wait || 0) : 0;
  const pts = (g.path || []).map(p => ({ x: p.x, y: p.y }));
  if (calmish) {
    const waiting = g.state === 'calm' && g.wait > 0;
    let prev = pts.length ? pts[pts.length - 1] : { x, y };
    for (let k = waiting ? 1 : 0; k < 40; k++) {
      const w = g.route[(g.wi + k) % g.route.length], to = { x: w[0], y: w[1], pause };
      if (g.id === TUNE.postGuard && L1.on && g.state === 'calm' && Math.abs(prev.y - 306) < 4 && Math.abs(to.y - 306) < 4 && (prev.x - TUNE.postX) * (to.x - TUNE.postX) < 0)
        pts.push({ x: TUNE.postX, y: 306, pause: (TUNE.postWaitMin + TUNE.postWaitMax) / 2 });
      pts.push(to); prev = to;
    }
  }
  let i = 0;
  for (let k = 0; k <= HS; k++) {
    poses.push({ x, y, a, state: g.state, still: v === 0 || i >= pts.length || wait > 0 });
    let budget = v * PDT;
    if (wait > 0) { wait -= PDT; if (wait > 0) continue; budget = Math.min(budget, -wait * v); wait = 0; }
    while (budget > 0 && i < pts.length) {
      const p = pts[i], dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy);
      if (d > 0.01) a = Math.atan2(dy, dx);
      if (d <= budget) { x = p.x; y = p.y; budget -= d; i++; if (p.pause) { wait = p.pause; break; } }
      else { x += dx / d * budget; y += dy / d * budget; budget = 0; }
    }
  }
  return poses;
}
function refreshPred() { PRED = S.guards.filter(g => g.alive).map(g => ({ g, poses: predict(g) })); }
function dangerAt(pt, k, ignore) {
  k = Math.max(0, Math.min(HS, k));
  for (const { g, poses } of PRED) {
    const q = poses[k], dx = pt.x - q.x, dy = pt.y - q.y, d = Math.hypot(dx, dy);
    if (d < 30 && g !== ignore) return g;
    let [r0, half] = vis(q); const r = (on('disguise') && dg.on ? 95 : hook.visRange(q, pt, r0) + 25);
    // A standing guard sweeps his gaze; a walking one looks where he goes.
    half += q.still ? (q.state === 'calm' ? 0.6 : 1.4) : 0.2;
    if (d > r || Math.abs(diff(q.a, Math.atan2(dy, dx))) > half) continue;
    // A patrolling guard opens a closed door as he reaches it, so a door next to his predicted spot no longer blocks his view.
    const sv = hook.solids; hook.solids = sv.filter(r => !doors.some(dd => dd.r === r && rectDist(q, dd.r) < 45));
    const clear = firstHit(q.x, q.y, pt.x, pt.y) >= 1; hook.solids = sv;
    if (clear) return g;
  }
  return null;
}

// Binary heap on parallel arrays: the search pushes hundreds of thousands of nodes per replan.
class Heap {
  constructor() { this.f = []; this.v = []; }
  get size() { return this.f.length; }
  push(f, v) {
    const F = this.f, V = this.v; let c = F.length; F.push(f); V.push(v);
    while (c > 0) { const p = (c - 1) >> 1; if (F[p] <= f) break; F[c] = F[p]; V[c] = V[p]; c = p; }
    F[c] = f; V[c] = v;
  }
  pop() {
    const F = this.f, V = this.v, top = V[0], lf = F.pop(), lv = V.pop(), n = F.length;
    if (n) { let c = 0; for (;;) { let m = 2 * c + 1; if (m >= n) break; if (m + 1 < n && F[m + 1] < F[m]) m++; if (F[m] >= lf) break; F[c] = F[m]; V[c] = V[m]; c = m; } F[c] = lf; V[c] = lv; }
    return top;
  }
}
const NC = GW * GH, MAXS = 80;
function bfs(m, from) {
  const hd = new Int16Array(NC).fill(9999); hd[from] = 0;
  for (let q = [from], i = 0; i < q.length; i++) {
    const c = q[i], x = c % GW, y = (c / GW) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy; if ((!dx && !dy) || nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
      const nc = ny * GW + nx; if (!m[nc] || hd[nc] < 9999) continue;
      if (dx && dy && (!m[y * GW + nx] || !m[ny * GW + x])) continue;
      hd[nc] = hd[c] + 1; q.push(nc);
    }
  }
  return hd;
}
// Nearest cell from which the player can throw at `at` and stay unseen for the next few seconds.
function standSpot(m, at, ignore) {
  refreshPred(); PDT = 0.3;
  const hp = bfs(m, nearCell(m, S.p.x, S.p.y)); let best = null, bs = 1e9;
  for (let c = 0; c < NC; c++) {
    if (!m[c] || hp[c] > 200) continue;
    const pt = { x: cx(c), y: cy(c) }, d = Math.hypot(pt.x - at.x, pt.y - at.y);
    if (d < 70 || d > THROW_R - 30 || hp[c] >= bs) continue;
    let ok = true; for (let k = 0; k <= 16 && ok; k++) if (dangerAt(pt, k, ignore)) ok = false;
    if (ok) { bs = hp[c]; best = pt; }
  }
  return best;
}

const gCost = new Float32Array(NC * (MAXS + 1)), parent = new Int32Array(NC * (MAXS + 1)), dmemo = new Int8Array(NC * (MAXS + 1));
let EXPANDED = 0;
// A* over (cell, time step): moving or waiting both cost one step, a step inside a predicted cone costs 80 more,
// so the cheapest plan hides or waits rather than crosses a cone, and only crosses when nothing else exists.
function plan(m, goal, speed, ignore) {
  PDT = 21 / speed; HS = Math.min(MAXS, Math.round(HORIZON / PDT));
  refreshPred();
  const s0 = nearCell(m, S.p.x, S.p.y), tc = nearCell(m, goal.x, goal.y), tx = tc % GW, ty = (tc / GW) | 0;
  const n1 = HS + 1; gCost.fill(1e9, 0, NC * n1); dmemo.fill(0, 0, NC * n1);
  const danger = (c, k) => {
    const id = k * NC + c; let r = dmemo[id]; if (r) return r === 2;
    let bad = false; const pt = { x: cx(c), y: cy(c) };
    for (let j = k - 1; j <= k + 1 && !bad; j++) bad = !!dangerAt(pt, j, ignore);
    // Opening a normally-closed door puts it in view: a calm guard who sees it open comes to check.
    if (!bad) for (const d of doors) if (d.normal === 'closed' && !d.open && rectDist(pt, d.r) < DOOR_R + 8) {
      const sv = hook.solids; hook.solids = sv.filter(r => r !== d.r);
      for (let j = k - 1; j <= k + 1 && !bad; j++) bad = !!dangerAt(d.c, j, ignore);
      hook.solids = sv;
    }
    dmemo[id] = bad ? 2 : 1; return bad;
  };
  // Real walking distance in steps (walls respected): a straight-line heuristic parks the plan against a wall.
  const hd = bfs(m, tc);
  const h = c => hd[c];
  const heap = new Heap(), start = s0; gCost[start] = 0; parent[start] = -1; heap.push(1.3 * h(s0), start);
  let end = -1, bestH = 1e9;
  while (heap.size) {
    const id = heap.pop(), k = (id / NC) | 0, c = id - k * NC; EXPANDED++;
    if (c === tc) { end = id; break; }
    if (k === HS) { end = id; break; }
    const x = c % GW, y = (c / GW) | 0, g0 = gCost[id];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
      const nc = ny * GW + nx; if (!m[nc]) continue;
      if (dx && dy && (!m[y * GW + nx] || !m[ny * GW + x])) continue;
      const nid = (k + 1) * NC + nc;
      const g2 = g0 + 1 + (danger(nc, k + 1) ? 80 : 0) + (dx || dy ? 0 : 0.02);
      if (g2 < gCost[nid]) { gCost[nid] = g2; parent[nid] = id; heap.push(g2 + 1.3 * h(nc), nid); }
    }
  }
  if (end < 0) return null;
  const nodes = []; let risk = 0;
  for (let id = end; id >= 0; id = parent[id]) { const k = (id / NC) | 0, c = id - k * NC; nodes.push({ x: cx(c), y: cy(c), k, c }); }
  nodes.reverse();
  for (const nd of nodes) if (nd.k > 0 && danger(nd.c, nd.k)) risk++;
  return { nodes, dt: PDT, t0: S.t, risk, reached: nodes[nodes.length - 1].c === tc };
}

/* ---------- strategies ---------- */
const DOC = { x: 900, y: 400 }, EXITP = { x: 270, y: 576 }, FUSE = { x: 932, y: 246 };
const STRATS = {
  S1: { name: 'ghost', goals: [['card'], ['go', 210, 236], ['doc'], ['exit']], close: true },
  S2: { name: 'back door', goals: [['go', 420, 420], ['doc'], ['exit']], close: true, noCard: true },
  S3: { name: 'distraction', goals: [['card'], ['lure', 'G2', 90, 306], ['doc'], ['lure', 'G4', 620, 440], ['exit']], close: true },
  S4: { name: 'takedowns', goals: [['card'], ['go', 210, 236], ['down', 'G2'], ['doc'], ['exit']], kill: true, close: true },
  S5: { name: 'hide bodies', goals: [['card'], ['go', 210, 236], ['down', 'G2'], ['doc'], ['exit']], kill: true, hide: true, close: true },
  S6: { name: 'lights', goals: [['fuse'], ['card'], ['go', 210, 236], ['doc'], ['exit']], close: true },
  S7: { name: 'disguise', goals: [['down', 'G1'], ['uniform'], ['card'], ['go', 210, 236], ['doc'], ['exit']], close: true },
  S8: { name: 'reckless', goals: [['card'], ['doc'], ['exit']], reckless: true },
};

/* ---------- one run ---------- */
window.__play = async (sid, seed, opt = {}) => {
  let a = seed >>> 0; rnd = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const st = STRATS[sid];
  setSeed(seed); reset(); hold(new Set());
  if (typeof L2 !== 'undefined') { L2.on = !!opt.layer2; if (opt.mode) L2.mode = opt.mode; if (opt.url) L2.url = opt.url; }
  const R = { sid, name: st.name, seed, layer: opt.layer2 ? 'L2' : 'L1', mode: opt.mode || null, tl: [], decisions: [], skipped: [], bugs: { a: [], c: [], d: [] }, orders: [], goals: [], stuckGuards: [], waits: 0, risky: 0, notes: [] };
  const known = {}, orderT = {};
  const T = () => +S.t.toFixed(1);
  const lg = s => R.tl.push(T() + ' ' + s);
  const off = bus.on('*', e => {
    if (opt.trace && !['tick', 'sight', 'check'].includes(e.type)) R.ev = (R.ev || []).concat(`${T()} ${e.type} ${JSON.stringify({ ...e, type: undefined, t: undefined })}`);
    switch (e.type) {
      case 'body_found': if (!e.known) lg(`body ${e.victim} found by ${e.g}${e.where ? ' in ' + e.where : ''}`); if (!(e.body in known)) known[e.body] = T(); break;
      case 'kill_witnessed': { const b = S.bodies.find(b => b.victim === e.victim); if (b && !(b.id in known)) known[b.id] = T(); lg(`${e.g} saw the take-down of ${e.victim}`); break; }
      case 'kill': lg(`player takes down ${e.victim}`); break;
      case 'guard_missing': {
        const b = S.bodies.find(b => b.victim === e.missing) || cabs.map(c => c.body).find(b => b && b.victim === e.missing);
        lg(`${e.g} reports ${e.missing} missing`);
        if (b && b.id in known) R.bugs.a.push({ t: T(), g: e.g, missing: e.missing, knownSince: known[b.id] });
        break; }
      case 'power_out': case 'lights_on': lg(e.type + ' by ' + e.by); break;
      case 'caught': lg('caught by ' + e.g); break;
      case 'mission_won': lg('mission won'); break;
      case 'objective_taken': lg('document taken'); break;
      case 'key_picked': lg('keycard picked up'); break;
      case 'disguise_on': lg('uniform on'); break;
      case 'disguise_blown': lg('disguise blown by ' + e.g); break;
      case 'director_call': {
        const s = L2.lastSnap; if (!s) break;
        for (const h of s.history) {
          let stale = null;
          if (/power cut/.test(h) && !lights.fuse.cut) stale = 'power is back on';
          const lo = h.match(/(\w+) lights went off/); if (lo && lights.sw.find(x => x.zone === lo[1])?.lit) stale = lo[1] + ' lights are back on';
          const dm = h.match(/found (D\d) left open/); if (dm && !doors.find(d => d.id === dm[1]).open) stale = dm[1] + ' is closed again';
          if (stale) R.bugs.d.push({ t: T(), trigger: s.trigger, line: h, why: stale });
        }
        break; }
      case 'director_order': {
        R.decisions.push({ t: T(), trigger: e.trigger, pick: e.kind, order: e.order, result: 'executed', latency: e.latency });
        lg(`DIRECTOR ${e.trigger} -> ${e.order}`);
        for (const g of S.guards) if (g.l2 && g.l2.t0 === S.t) orderT[g.id] = { kind: g.l2.kind, t0: T(), until: +g.l2.until.toFixed(1) };
        break; }
      case 'director_fallback': R.decisions.push({ t: T(), trigger: L2.dec[0]?.trigger, pick: null, result: 'fallback: ' + e.why }); break;
      case 'director_skipped': R.skipped.push({ t: T(), trigger: e.trigger, why: e.why.replace(/, [\d.]+ s left/, '') }); break;
      case 'state':
        if (orderT[e.g] && /order time is up|swept|restored|checked|lights are back/.test(e.why || '')) {
          const o = orderT[e.g]; R.orders.push({ g: e.g, kind: o.kind, dur: +(S.t - o.t0).toFixed(1), why: e.why }); delete orderT[e.g];
        }
        break;
    }
  });

  const goals = st.goals.map(x => x.slice());
  // The only per-seed variation: how long the bot idles first, which shifts every guard's patrol phase.
  goals.unshift(['wait', 1 + rnd() * 39]);
  let path = null, pl = null, pmode = 'go', target = null, gT0 = 0, waited = 0, lastE = -9, lastPos = { x: S.p.x, y: S.p.y, t: 0 }, nudge = 0, firstWait = 0;
  const gpos = {}; const flagged = new Set();
  const maxT = opt.maxT || 300;
  const near = (pt, r) => Math.hypot(S.p.x - pt.x, S.p.y - pt.y) < r;
  let tick = 0;
  while (!S.caught && !ms.won && S.t < maxT) {
    // A real model answers in real time: while a call is in flight, run the game at real speed.
    if (L2on() && L2.inflight) await new Promise(r => setTimeout(r, 1000 / 30));
    else if (tick % 60 === 0) await new Promise(r => setTimeout(r, 0));
    tick++;
    const m = pmask(), p = S.p;
    let gl = goals[0];
    const codes = new Set();
    // ---- goal bookkeeping ----
    const doneGoal = why => { R.goals.push(`${T()} ${gl[0]}${gl[1] && typeof gl[1] === 'string' ? ' ' + gl[1] : ''}: ${why}`); goals.shift(); gT0 = S.t; waited = 0; path = null; };
    if (!gl) break;
    if (gl[0] === 'wait') { if (S.t - gT0 >= gl[1]) doneGoal('done'); hold(codes); step(); continue; }
    if (gl[0] === 'card' && (L1.keys.has('vault') || !card)) { doneGoal('done'); continue; }
    if (gl[0] === 'doc' && ms.has) { doneGoal('done'); continue; }
    if (gl[0] === 'fuse' && lights.fuse.cut) { doneGoal('done'); continue; }
    if (gl[0] === 'uniform' && dg.on) { doneGoal('done'); continue; }
    if (gl[0] === 'down' && !G(gl[1]).alive) {
      if (st.hide && !gl.hidden) { gl.hidden = 1; goals.splice(1, 0, ['hide', gl[1]]); }
      doneGoal('done'); continue;
    }
    if (gl[0] === 'hide') { const b = S.bodies.find(b => b.victim === gl[1]); if (!b) { doneGoal('hidden'); hold(codes); continue; } }
    if (gl[0] === 'go' && near({ x: gl[1], y: gl[2] }, 12)) { doneGoal('done'); continue; }
    if (gl[0] === 'lure' && gl.thrown && (S.t - gl.thrown > 6 || ['investigating', 'suspicious'].includes(G(gl[1]).state))) { doneGoal(`thrown, ${gl[1]} ${G(gl[1]).state}`); continue; }
    if ((gl[0] === 'down' || gl[0] === 'lure' || gl[0] === 'uniform' || gl[0] === 'hide') && S.t - gT0 > 70) { doneGoal('gave up'); continue; }
    // ---- target point ----
    let tgt = null, ignore = null;
    switch (gl[0]) {
      case 'card': tgt = card; break;
      case 'doc': tgt = ms.doc; break;
      case 'exit': tgt = EXITP; break;
      case 'fuse': tgt = FUSE; break;
      case 'go': tgt = { x: gl[1], y: gl[2] }; break;
      case 'down': { const g = G(gl[1]); tgt = { x: g.x - Math.cos(g.a) * 16, y: g.y - Math.sin(g.a) * 16 }; ignore = g;
        if (near(g, KILL_R - 4) && !seesPt(g, p) && S.t - lastE > 0.3) { tapE(); lastE = S.t; } break; }
      case 'uniform': { const b = S.bodies.find(b => !b.stripped && !b.dragged); if (!b) { doneGoal('no body'); continue; } tgt = b;
        if (near(b, 20) && S.t - lastE > 0.3) { tapE(); lastE = S.t; } break; }
      case 'hide': {
        const b = S.bodies.find(b => b.victim === gl[1]);
        if (!b.dragged) { tgt = b; if (near(b, 20)) codes.add('KeyF'); }
        else { codes.add('KeyF'); const c = cabs.filter(c => !c.body).sort((x, y) => dist(x, b) - dist(y, b))[0]; tgt = c;
          if (c && near(c, 30) && S.t - lastE > 0.3) { tapE(); lastE = S.t; } }
        break; }
      case 'lure': {
        const at = { x: gl[2], y: gl[3] }, g = G(gl[1]);
        if (!gl.thrown && (!gl.stand || tick % 15 === 1)) gl.stand = standSpot(m, at, null) || gl.stand;
        tgt = gl.stand || at;
        if (!gl.thrown && near(tgt, 16) && dist(g, at) < 170 && firstHit(g.x, g.y, at.x, at.y) >= 1 && p.cd <= 0) {
          let safe = true; for (let k = 0; k <= 8 && safe; k++) if (dangerAt(p, k, null)) safe = false;
          if (safe) { throwAt(at.x, at.y); gl.thrown = S.t; lg(`throws at (${at.x},${at.y}) to lure ${g.id}`); }
        }
        break; }
    }
    if (!tgt) { doneGoal('no target'); continue; }
    if (gl[0] === 'fuse' && near(FUSE, 24) && S.t - lastE > 0.3) { tapE(); lastE = S.t; }
    if (gl[0] === 'doc' && ms.doc && near(ms.doc, 24) && S.t - lastE > 0.3) { tapE(); lastE = S.t; }
    // ---- replan every 0.5 s ----
    const slow = gl[0] === 'hide' && S.bodies.some(b => b.dragged);
    const vmove = st.reckless ? SPEED.run : slow ? SPEED.walk * 0.45 : SPEED.walk;
    if (tick % 15 === 1 || !path) {
      if (st.reckless) { path = pathTo(m, p, tgt); pmode = 'go'; pl = null; }
      else {
        pl = plan(m, tgt, vmove, ignore);
        pmode = 'go';
        if (pl) {
          const n = pl.nodes;
          // Standing still for the first steps of a plan is the "wait or hide" case.
          pmode = n.length > 2 && n[1].c === n[0].c && n[2].c === n[0].c ? 'wait' : 'go';
          if (pl.risk) { R.risky++; }
          if (pmode === 'wait' && !pl.reached) waited += 0.5; else waited = 0;
          if (waited > 8 && st.kill && gl[0] !== 'down') {
            const blocker = S.guards.filter(g => g.alive && g.state === 'calm' && dist(g, p) < 400 && !goals.some(x => x[0] === 'down' && x[1] === g.id)).sort((x, y) => dist(x, p) - dist(y, p))[0];
            if (blocker) { goals.unshift(['down', blocker.id]); gT0 = S.t; waited = 0; R.notes.push(`${T()} blocked: take down ${blocker.id}`); }
          }
        } else { pmode = 'wait'; waited += 0.5; }
        if (pmode === 'wait') R.waits += 0.5;
        path = pl ? pl.nodes : null;
      }
      if (opt.trace) R.trace = (R.trace || []).concat(`${T()} ${gl[0]} p(${Math.round(p.x)},${Math.round(p.y)}) ${pmode}${pl ? ' r' + pl.risk + ' [' + pl.nodes.filter((_, i) => i % 6 === 0).map(n => (n.x | 0) + ',' + (n.y | 0)).join(' ') + ']' : ''} ${S.guards.filter(g => g.alive).map(g => `${g.id}:${g.state[0]}(${Math.round(g.x)},${Math.round(g.y)})${g.seeing ? '!' : ''}`).join(' ')}`);
    }
    // Position the plan wants us at now.
    let aim = tgt, ahead = [], doorOk = true;
    if (pl && pl.nodes.length && !st.reckless) {
      const idx = Math.min(pl.nodes.length - 1, Math.floor((S.t - pl.t0) / pl.dt) + 1);
      aim = idx >= pl.nodes.length - 1 && pl.reached ? tgt : pl.nodes[idx];
      ahead = pl.nodes.slice(idx, idx + 4);
      // A door opens only on a step that really moves toward it, never while the plan is waiting for a guard to pass.
      doorOk = idx + 1 < pl.nodes.length && pl.nodes[idx + 1].c !== pl.nodes[idx].c;
    } else if (path) ahead = path.slice(0, 4);
    // ---- doors: open closed ones on the path, close normally-closed ones behind ----
    if (S.t - lastE > 0.4) {
      const d = doorOk && doors.find(d => !d.open && rectDist(p, d.r) < DOOR_R - 2 && (ahead.some(q => rectDist(q, d.r) < 12) || rectDist(aim, d.r) < 12));
      if (d && (!d.locked || L1.keys.has(d.key))) { tapE(); lastE = S.t; if (opt.trace) R.notes.push(`${T()} E on ${d.id} p(${p.x | 0},${p.y | 0}) aim(${aim.x | 0},${aim.y | 0}) ahead ${ahead.map(q => (q.x | 0) + ',' + (q.y | 0)).join(' ')} ${pmode}`); }
      else if (st.close) {
        const b = doors.find(d => d.open && d.normal === 'closed' && rectDist(p, d.r) > 12 && rectDist(p, d.r) < DOOR_R - 2 && !ahead.some(q => rectDist(q, d.r) < 14) && doorwayClear(d) && !(gl[0] === 'hide'));
        if (b) { tapE(); lastE = S.t; }
      }
    }
    // ---- movement ----
    if (st.reckless && path) {
      while (path.length > 1 && Math.hypot(path[0].x - p.x, path[0].y - p.y) < 6) path.shift();
      aim = path[0];
    }
    if ((pmode !== 'wait' || st.reckless) && aim) {
      let vx = aim.x - p.x, vy = aim.y - p.y; const l = Math.hypot(vx, vy);
      if (l > 3) {
        if (nudge > 0) { nudge--; [vx, vy] = [-vy, vx]; }
        if (Math.abs(vx) > 0.38 * l) codes.add(vx > 0 ? 'KeyD' : 'KeyA');
        if (Math.abs(vy) > 0.38 * l) codes.add(vy > 0 ? 'KeyS' : 'KeyW');
      }
      const close = S.guards.some(g => g.alive && dist(g, p) < 50);
      if (st.reckless) codes.add('ShiftLeft');
      else if (close && !(on('disguise') && dg.on) && gl[0] !== 'down') codes.add('KeyC');
    }
    if (slow) codes.add('KeyF');
    hold(codes);
    step();
    // ---- stuck detection (player and guards) ----
    if (tick % 30 === 0) {
      if (pmode === 'go' && Math.hypot(p.x - lastPos.x, p.y - lastPos.y) < 1) nudge = 12;
      lastPos = { x: p.x, y: p.y };
      for (const g of S.guards) {
        if (!g.alive) continue;
        const h = gpos[g.id] ??= []; h.push({ t: S.t, x: g.x, y: g.y, st: g.state, o: !!g.l2 });
        if (h.length > 20) h.shift();
        const moving = h.length === 20 && h.every(s => !s.o && ['calm', 'wary', 'returning', 'investigating'].includes(s.st));
        // Every sample must sit within 3 px: a patrol that happens to loop back to the same spot is not stuck.
        if (moving && h.every(q => Math.hypot(h[0].x - q.x, h[0].y - q.y) < 3) && !flagged.has(g.id)) { flagged.add(g.id); R.stuckGuards.push({ g: g.id, t: T(), state: g.state, x: Math.round(g.x), y: Math.round(g.y) }); }
      }
    }
  }
  hold(new Set());
  off?.();
  Object.assign(R, { won: !!ms.won, caught: S.caught || null, time: T(), spotted: ms.spotted, downs: ms.downs, found: ms.found.size,
    goalsLeft: goals.map(x => x[0]), calls: typeof L2 !== 'undefined' ? L2.calls : 0 });
  for (const [g, o] of Object.entries(orderT)) R.orders.push({ g, kind: o.kind, dur: null, why: 'still running at end', planned: +(o.until - o.t0).toFixed(1) });
  return R;
};
})();
