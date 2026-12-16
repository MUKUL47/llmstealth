// Character concepts. Local frame: metres, figure faces +x, y is the lateral axis.
let LW = 0.015, INK = '#222', SHC = 'rgba(0,0,0,.3)', SHB = 5, SHX = 2, SHY = 3;

export const hex = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const mix = (a, b, t) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
export const shade = (h, f) => f < 1 ? mix(h, '#000000', 1 - f) : mix(h, '#ffffff', f - 1);

const E = (cx, cy, rx, ry, rot = 0) => c => c.ellipse(cx, cy, rx, ry, rot, 0, 7);
const R = (cx, cy, w, h, r = 0.02) => c => c.roundRect(cx - w / 2, cy - h / 2, w, h, r);
const PL = (pts) => c => { c.moveTo(...pts[0]); for (let i = 1; i < pts.length; i++) c.lineTo(...pts[i]); c.closePath(); };

function fp(c, path, fill, o = {}) {
  c.beginPath(); path(c);
  if (fill) {
    c.save(); c.fillStyle = fill;
    if (o.sh) { c.shadowColor = SHC; c.shadowBlur = SHB; c.shadowOffsetX = SHX; c.shadowOffsetY = SHY; }
    c.fill(); c.restore();
  }
  if (o.ink !== false) { c.lineWidth = o.lw || LW; c.lineJoin = 'round'; c.strokeStyle = INK; c.stroke(); }
}
function stroke(c, path, col, w) { c.beginPath(); path(c); c.lineWidth = w; c.lineCap = 'round'; c.strokeStyle = col; c.stroke(); }
const arcP = (cx, cy, r, a0, a1) => c => c.arc(cx, cy, r, a0, a1);
const star = (r, n = 5) => PL(Array.from({ length: n * 2 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / n, rr = i % 2 ? r * 0.45 : r; return [Math.cos(a) * rr, Math.sin(a) * rr]; }));
const rot = (c, a, f) => { c.save(); c.rotate(a); f(); c.restore(); };

// ---------- 1 Refined: shoulders + head with nose, hair/cap, hands ----------
function c1(c, role, po, k) {
  const col = role === 'body' ? k.body : k[role], dk = shade(col, .78);
  const cr = po.crouch, st = po.st || 0;
  if (po.lying) {
    for (const s of [-1, 1]) fp(c, R(-.56, s * .085, .6, .15, .07), '#4a5060', { sh: 1 });
    for (const s of [-1, 1]) fp(c, R(0, s * .235, .46, .09, .045), dk, { sh: 1 });
    fp(c, R(0, 0, .5, .34, .1), col, { sh: 1 });
    for (const s of [-1, 1]) fp(c, E(.26, s * .235, .045, .045), k.skin);
    fp(c, E(.37, 0, .1, .1), k.skin); fp(c, E(.35, 0, .092, .098), k.hair, { ink: false });
    return;
  }
  if (st) for (const s of [-1, 1]) fp(c, E(.17 + st * s * .08, s * .085, .075, .05), '#363b47');
  for (const s of [-1, 1]) {
    const sw = st * s * .07;
    fp(c, R(.05 + sw / 2, s * (cr ? .205 : .25), cr ? .22 : .3, .09, .045), dk, { sh: 1 });
    fp(c, R((cr ? .08 : .13) + sw, s * (cr ? .205 : .25), .03, .1, .012), shade(col, 1.3), { ink: false });
    fp(c, E((cr ? .15 : .2) + sw, s * (cr ? .17 : .225), .05, .05), role === 'guard' || role === 'captain' ? '#2d3340' : k.skin);
  }
  const bw = cr ? .2 : .235;
  fp(c, R(cr ? .02 : 0, 0, cr ? .23 : .25, bw * 2, .11), col, { sh: 1 });
  stroke(c, PL([[.115, -bw * .55], [.115, bw * .55]]), shade(col, 1.25), .02);
  if (role === 'captain') for (const s of [-1, 1]) fp(c, R(0, s * (bw - .04), .1, .06, .02), k.gold);
  if (role === 'guard') for (const s of [-1, 1]) fp(c, R(0, s * (bw - .04), .09, .05, .02), shade(col, .7));
  const hx = cr ? .1 : .03;
  if (role === 'guard' || role === 'captain') {
    fp(c, E(hx, 0, .113, .113), role === 'guard' ? shade(col, .72) : shade(col, .6));
    fp(c, c2 => c2.roundRect(hx + .07, -.085, .125, .17, [.02, .06, .06, .02]), shade(col, .5));
    if (role === 'captain') { stroke(c, arcP(hx, 0, .088, -2.3, 2.3), k.gold, .022); fp(c, E(hx + .09, 0, .03, .03), k.gold); }
    else stroke(c, arcP(hx, 0, .088, -1.4, 1.4), shade(col, 1.25), .018);
  } else {
    fp(c, E(hx + .115, 0, .03, .03), k.skin);
    fp(c, E(hx, 0, .105, .105), k.skin);
    for (const s of [-1, 1]) fp(c, E(hx - .0, s * .105, .022, .03), k.skin);
    if (role === 'player') {
      fp(c, E(hx - .015, 0, .108, .108), shade(col, .62));
      stroke(c, arcP(hx - .015, 0, .102, -1.15, 1.15), shade(col, 1.3), .03);
    } else fp(c, E(hx - .035, 0, .098, .1), k.hair, { ink: false });
  }
}

// ---------- 2 Token: disc + facing wedge + role icon ----------
function c2(c, role, po, k) {
  const col = role === 'body' ? k.body : k[role], cr = po.crouch, st = po.st || 0;
  const r = cr ? .2 : .26;
  if (po.lying) {
    fp(c, E(0, 0, .26, .26), col, { sh: 1 }); fp(c, E(0, 0, .17, .17), shade(col, 1.12), { ink: false });
    for (const a of [.7, -.7]) stroke(c, PL([[-.09, -.09], [.09, .09]]), shade(col, .6), .04) || 0;
    c.save(); c.rotate(.7); stroke(c, PL([[-.11, 0], [.11, 0]]), shade(col, .55), .045); c.rotate(1.57); stroke(c, PL([[-.11, 0], [.11, 0]]), shade(col, .55), .045); c.restore();
    return;
  }
  if (st) for (const s of [-1, 1]) fp(c, E(st * s * .1, s * (r + .005), .075, .042), shade(col, .65), { sh: 1 });
  const wl = cr ? .12 : .17;
  fp(c, PL([[r - .06, -.115], [r + wl, 0], [r - .06, .115]]), '#fff3cf', { sh: 1 });
  fp(c, E(0, 0, r, r), col, { sh: 1 });
  fp(c, E(0, 0, r * .66, r * .66), shade(col, 1.18), { ink: false });
  if (cr) { c.save(); c.setLineDash([.035, .035]); stroke(c, arcP(0, 0, r * .8, 0, 7), shade(col, .6), .018); c.restore(); }
  c.save(); c.lineJoin = 'round';
  if (role === 'player') fp(c, PL([[.1, 0], [-.07, -.1], [-.025, 0], [-.07, .1]]), '#fff', { lw: LW * .8 });
  else if (role === 'guard') fp(c, PL([[-.08, -.085], [.03, -.085], [.1, 0], [.03, .085], [-.08, .085]]), '#fff', { lw: LW * .8 });
  else if (role === 'captain') { c.rotate(Math.PI / 2); fp(c, star(.115), k.gold, { lw: LW * .8 }); }
  else { stroke(c, arcP(0, 0, .065, 0, 7), '#fff', .035); }
  c.restore();
}

// ---------- 3 Operative: hood/cap, backpack, shoulder pads ----------
function c3(c, role, po, k) {
  const col = role === 'body' ? k.body : k[role], dk = shade(col, .72), cr = po.crouch, st = po.st || 0;
  const gear = role === 'body' ? shade(k.body, .8) : '#3d4454';
  if (po.lying) {
    for (const s of [-1, 1]) fp(c, R(-.56, s * .085, .6, .15, .07), '#454b5a', { sh: 1 });
    if (role === 'player') fp(c, R(-.05, 0, .2, .3, .05), gear, { sh: 1 });
    for (const s of [-1, 1]) fp(c, R(.0, s * .235, .46, .09, .045), dk, { sh: 1 });
    fp(c, R(.02, 0, .46, .34, .1), col, { sh: 1 });
    for (const s of [-1, 1]) fp(c, E(.04, s * .2, .075, .075), shade(col, .62));
    fp(c, E(.37, 0, .105, .105), role === 'player' ? dk : k.hair);
    fp(c, E(.45, 0, .05, .06), k.skin);
    return;
  }
  const px = cr ? .0 : -.02;
  if (role === 'player') {
    fp(c, R(-.2, 0, .22, .36, .06), gear, { sh: 1 });
    fp(c, R(-.33, 0, .06, .4, .03), shade(gear, 1.35));
    stroke(c, PL([[-.1, -.12], [-.3, -.12]]), shade(gear, .6), .014); stroke(c, PL([[-.1, .12], [-.3, .12]]), shade(gear, .6), .014);
  } else if (role === 'guard') {
    fp(c, R(-.17, 0, .16, .3, .04), gear, { sh: 1 });
    fp(c, R(-.2, .0, .035, .2, .015), '#ffcf3a', { ink: false });
  } else if (role === 'captain') {
    fp(c, R(-.15, 0, .12, .26, .04), shade(col, .55), { sh: 1 });
  } else {
    fp(c, R(-.03, .27, .18, .13, .035), '#b88a57', { sh: 1 });
  }
  if (st) for (const s of [-1, 1]) fp(c, E(.17 + st * s * .08, s * .09, .075, .05), '#2e3340');
  for (const s of [-1, 1]) {
    const sw = st * s * .07, fx = (cr ? .15 : .21) + sw;
    fp(c, R(.1 + sw / 2, s * (cr ? .175 : .19), (cr ? .17 : .22), .075, .035), dk, { sh: 1 });
    const gl = role === 'player' ? shade(col, .55) : role === 'civ' || role === 'body' ? k.skin : '#262b36';
    fp(c, E(fx, s * (cr ? .15 : .16), .05, .05), gl);
  }
  if (role === 'guard') { const fy = .16 * (cr ? .9 : 1); fp(c, R(.3, fy, .16, .05, .02), '#454b5a'); fp(c, E(.38, fy, .022, .028), '#ffd84a', { ink: false }); }
  fp(c, E(px, 0, .125, cr ? .2 : .215), col, { sh: 1 });
  const padc = role === 'captain' ? k.gold : shade(col, .6);
  for (const s of [-1, 1]) {
    fp(c, R(px, s * (cr ? .19 : .205), .13, .08, .04), padc);
    if (role !== 'civ' && role !== 'body') stroke(c, PL([[px - .03, s * (cr ? .19 : .205)], [px + .03, s * (cr ? .19 : .205)]]), shade(padc, 1.35), .014);
  }
  if (role === 'guard') fp(c, R(px + .09, -.06, .04, .1, .01), '#ffcf3a', { ink: false });
  const hx = cr ? .09 : .03;
  if (role === 'player') {
    fp(c, PL([[hx - .1, -.07], [hx - .24, 0], [hx - .1, .07]]), dk);
    fp(c, E(hx, 0, .125, .125), dk);
    fp(c, c2 => c2.ellipse(hx + .075, 0, .055, .07, 0, 0, 7), k.skin);
    fp(c, E(hx + .095, 0, .03, .045), shade(k.skin, .7), { ink: false });
    stroke(c, arcP(hx, 0, .105, -1.2, 1.2), shade(dk, 1.5), .014);
  } else if (role === 'guard') {
    fp(c, E(hx, 0, .125, .125), shade(col, .5));
    fp(c, c2 => c2.roundRect(hx + .02, -.09, .14, .18, [.03, .08, .08, .03]), '#1c2029');
    fp(c, R(hx + .09, 0, .035, .13, .015), '#7ee0ff', { ink: false });
    stroke(c, PL([[hx - .09, 0], [hx + .02, 0]]), shade(col, .9), .02);
  } else if (role === 'captain') {
    fp(c, E(hx, 0, .125, .125), shade(col, .5));
    fp(c, c2 => c2.roundRect(hx + .08, -.095, .13, .19, [.02, .07, .07, .02]), '#2a1210');
    stroke(c, arcP(hx, 0, .098, -2.4, 2.4), k.gold, .022); fp(c, star(.04), k.gold, { lw: LW * .6 }) || 0;
  } else {
    fp(c, E(hx + .115, 0, .03, .03), k.skin);
    fp(c, E(hx, 0, .105, .105), k.skin);
    fp(c, E(hx - .035, 0, .1, .102), k.hair, { ink: false });
  }
}

// ---------- 4 Chunky: big head, small body ----------
function c4(c, role, po, k) {
  const col = role === 'body' ? k.body : k[role], dk = shade(col, .75), cr = po.crouch, st = po.st || 0;
  const L0 = LW * 1.5;
  if (po.lying) {
    for (const s of [-1, 1]) fp(c, R(-.36, s * .06, .34, .1, .05), '#4a5060', { sh: 1, lw: L0 });
    for (const s of [-1, 1]) fp(c, E(.0, s * .17, .12, .045), dk, { sh: 1, lw: L0 });
    fp(c, E(-.03, 0, .2, .15), col, { sh: 1, lw: L0 });
    fp(c, E(.28, 0, .185, .185), k.skin, { sh: 1, lw: L0 });
    fp(c, E(.25, 0, .18, .18), k.hair, { ink: false });
    fp(c, E(.35, .07, .03, .012), shade(k.skin, .6), { ink: false }); fp(c, E(.35, -.07, .03, .012), shade(k.skin, .6), { ink: false });
    return;
  }
  if (st) for (const s of [-1, 1]) fp(c, E(.13 + st * s * .06, s * .1, .075, .055), '#343a46', { lw: L0 });
  for (const s of [-1, 1]) {
    const sw = st * s * .06;
    fp(c, E(.04 + sw, s * (cr ? .17 : .2), .075, .05), dk, { sh: 1, lw: L0 });
    fp(c, E(.15 + sw, s * (cr ? .16 : .19), .048, .048), k.skin, { lw: L0 });
  }
  fp(c, E(-.04, 0, cr ? .12 : .135, cr ? .17 : .195), col, { sh: 1, lw: L0 });
  const hx = cr ? .07 : .03, hr = cr ? .17 : .18;
  if (role === 'guard' || role === 'captain') {
    fp(c, E(hx, 0, hr, hr), role === 'guard' ? shade(col, .72) : shade(col, .6), { sh: 1, lw: L0 });
    fp(c, c2 => c2.roundRect(hx + hr * .5, -hr * .8, hr * .72, hr * 1.6, [.03, .1, .1, .03]), shade(col, .42), { lw: L0 });
    if (role === 'captain') { stroke(c, arcP(hx, 0, hr * .8, -2.4, 2.4), k.gold, .03); fp(c, E(hx + hr * .62, 0, .04, .04), k.gold, { lw: LW }); }
    else fp(c, R(hx + .02, 0, .15, .045, .02), shade(col, 1.3), { ink: false });
  } else {
    fp(c, E(hx, 0, hr, hr), k.skin, { sh: 1, lw: L0 });
    const hc = role === 'player' ? shade(col, .62) : k.hair;
    fp(c, E(hx - .05, 0, hr * .9, hr * .93), hc, { lw: L0 });
    if (role === 'player') { stroke(c, arcP(hx - .05, 0, hr * .86, -.8, .8), shade(col, 1.3), .045); fp(c, E(hx - .13, 0, .045, .045), shade(col, 1.45), { lw: LW }); }
    if (role === 'civ') fp(c, E(hx - .17, 0, .045, .03), k.hair, { lw: LW });
    for (const s of [-1, 1]) fp(c, E(hx + .13, s * .06, .022, .028), '#2a2f3a', { ink: false });
  }
}

// ---------- 5 Lit silhouette: dark figure + rim light + baked vision wedge ----------
function c5(c, role, po, k) {
  const col = role === 'body' ? k.body : k[role], cr = po.crouch, st = po.st || 0;
  const rim = role === 'body' ? '#cfcdc8' : role === 'captain' ? k.gold : shade(col, 1.15);
  const dark = role === 'body' ? '#7b7a77' : '#323949', dark2 = role === 'body' ? '#8b8a87' : '#414a5f';
  const R_ = { player: .5, guard: 1.05, captain: 1.2, civ: .3, body: 0 }[role] * (cr ? .6 : 1), ang = { player: .38, guard: .5, captain: .55, civ: .35, body: 0 }[role];
  if (po.lying) {
    for (const s of [-1, 1]) fp(c, R(-.56, s * .085, .6, .15, .07), dark, { sh: 1 });
    fp(c, R(0, 0, .5, .34, .1), dark, { sh: 1 });
    fp(c, E(.37, 0, .1, .1), dark2);
    stroke(c, arcP(0, 0, .17, -1.0, -.2), rim, .02);
    return;
  }
  if (R_ > 0) {
    const g = c.createRadialGradient(.1, 0, .05, .1, 0, R_);
    const rgb = hex(col).join(',');
    g.addColorStop(0, `rgba(${rgb},.5)`); g.addColorStop(1, `rgba(${rgb},0)`);
    c.save(); c.beginPath(); c.moveTo(.12, 0); c.arc(.12, 0, R_, -ang, ang); c.closePath(); c.fillStyle = g; c.fill(); c.restore();
  }
  for (const s of [-1, 1]) {
    const sw = st * s * .07;
    fp(c, E(.05 + sw, s * (cr ? .2 : .25), cr ? .11 : .15, .045), dark, { sh: 1 });
    fp(c, E(.19 + sw, s * (cr ? .17 : .225), .04, .04), rim, { lw: LW * .8 });
  }
  if (st) for (const s of [-1, 1]) fp(c, E(.17 + st * s * .08, s * .085, .07, .045), dark);
  const bw = cr ? .2 : .235, bx = cr ? .02 : 0;
  fp(c, E(bx, 0, cr ? .12 : .13, bw), dark, { sh: 1 });
  stroke(c, arcP(bx, 0, 0.0001, 0, 1), rim, 0);
  c.save(); c.beginPath(); c.ellipse(bx, 0, (cr ? .12 : .13) - .018, bw - .018, 0, -1.25, 1.25); c.lineWidth = .03; c.lineCap = 'round'; c.strokeStyle = rim; c.stroke(); c.restore();
  const hx = cr ? .1 : .03;
  fp(c, E(hx, 0, .105, .105), dark2);
  c.save(); c.beginPath(); c.arc(hx, 0, .082, -1.15, 1.15); c.lineWidth = .028; c.lineCap = 'round'; c.strokeStyle = rim; c.stroke(); c.restore();
  if (role === 'guard') fp(c, R(hx + .125, 0, .05, .13, .02), rim);
  if (role === 'captain') { fp(c, R(hx + .125, 0, .05, .13, .02), k.gold); for (const s of [-1, 1]) fp(c, R(0, s * (bw - .04), .08, .045, .015), k.gold, { lw: LW * .7 }); }
}

// ---------- 6 Geometric: capsule + head offset forward ----------
function c6(c, role, po, k) {
  const col = role === 'body' ? k.body : k[role], cr = po.crouch, st = po.st || 0;
  const head = role === 'body' ? shade(col, 1.15) : role === 'civ' ? shade(col, 1.35) : role === 'captain' ? '#f4ecdf' : shade(col, 1.3);
  const w = cr ? .25 : .29, h = cr ? .4 : .5;
  if (po.lying) {
    fp(c, R(-.2, 0, .9, .27, .135), col, { sh: 1 });
    fp(c, E(.38, 0, .1, .1), head, { sh: 1 });
    return;
  }
  c.save(); c.rotate(st * .1);
  fp(c, R(0, 0, w, h, w / 2), col, { sh: 1 });
  if (role === 'captain') { fp(c, R(-.02, 0, .045, h * .78, .02), k.gold, { ink: false }); }
  if (role === 'guard') { for (const s of [-1, 1]) fp(c, R(-.02, s * .09, .035, .12, .015), shade(col, .62), { ink: false }); }
  if (role === 'player') fp(c, R(-.07, 0, .08, h * .55, .03), shade(col, .68), { ink: false });
  c.restore();
  const hx = cr ? .13 : .18, hr = .105;
  fp(c, E(hx, 0, hr, hr), head, { sh: 1 });
  if (role === 'captain') stroke(c, arcP(hx, 0, hr - .02, 0, 7), k.gold, .02);
  fp(c, E(hx + .055, 0, .028, .028), shade(col, .45), { ink: false });
}

export const CONCEPTS = [
  { id: 1, name: 'Refined', blurb: 'shoulders, head with nose, hair / cap, hands', fn: c1, face: 'nose bump, cap brim, hands reach forward' },
  { id: 2, name: 'Token', blurb: 'disc, bright facing wedge, role icon', fn: c2, face: 'cream wedge on the rim, icon points forward' },
  { id: 3, name: 'Operative', blurb: 'hood, backpack, shoulder pads, gear', fn: c3, face: 'visor / face opening forward, pack behind' },
  { id: 4, name: 'Chunky', blurb: 'big head, small body, bold outline', fn: c4, face: 'eyes and brim at the front of a huge head' },
  { id: 5, name: 'Lit silhouette', blurb: 'dark body, rim light, baked vision wedge', fn: c5, face: 'rim light on the front arc plus a light wedge' },
  { id: 6, name: 'Capsule', blurb: 'pill body, head offset forward, colour only', fn: c6, face: 'head sits ahead of the body, white eye dot' },
];

export const PAL = {
  A: { floor: '#efece5', ink: '#2a2f3a', skin: '#f3d0b0', hair: '#4a4036', player: '#2f6dff', guard: '#e03c31', captain: '#8f1f19', gold: '#ffb400', civ: '#16a387', body: '#a9a7a2', furn: '#dad5ca', furn2: '#bcb8af', screen: '#4b5360', paper: '#f7f5f0', shadow: 'rgba(42,47,58,.30)' },
  C: { floor: '#ecd8b0', ink: '#2b2220', skin: '#efc5a0', hair: '#4a3426', player: '#2c64c8', guard: '#c8372d', captain: '#7a1f1a', gold: '#f0a81c', civ: '#2e9a7c', body: '#a89f90', furn: '#cdb48f', furn2: '#a89073', screen: '#4a4a52', paper: '#f6efde', shadow: 'rgba(60,40,25,.32)' },
};

// x,y in px; ang in radians (0 = facing right); S = px per metre
export function drawChar(c, concept, role, po, k0, x, y, ang, S, inkPx = 2.5) {
  let k = k0;
  if (role === 'body') k = { ...k0, skin: mix(k0.skin, '#a9a7a2', .55), hair: '#6b6862', gold: k0.gold };
  c.save(); c.translate(x, y); c.rotate(ang); c.scale(S, S);
  LW = inkPx / S; INK = k.ink; SHC = k.shadow; SHB = inkPx > 2 ? 6 : 3; SHX = inkPx > 2 ? 2.5 : 1.2; SHY = inkPx > 2 ? 3.5 : 1.8;
  // canvas shadow offsets ignore the transform, so the light stays fixed while figures rotate
  concept.fn(c, role, po, k);
  c.restore();
}
